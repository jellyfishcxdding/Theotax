from __future__ import annotations

import json
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from core.supabase_store import fetch_session_bundle_from_supabase, is_supabase_enabled
from engine.economy_engine import (
    calculate_next_state,
    clamp,
    compute_rcp_demand,
    risk_tier_from_protest,
    summarize_zones,
)
from engine.world_grid import create_initial_world, total_population
from models.db_models import CityState, GameSession


def _load_clusters_for_session(session: GameSession) -> List[Dict[str, Any]]:
    try:
        parsed = json.loads(session.world_json or "{}")
    except json.JSONDecodeError:
        parsed = {}
    if not parsed or "clusters" not in parsed:
        parsed = create_initial_world()
    return list(parsed.get("clusters", []))


def get_current_city_state(db: Session, session_id: str) -> Dict[str, Any]:
    """Query active session's latest CityState and 20x20 cluster summary from Supabase (or SQLite fallback).

    Invoked by the AI Advisor / World Director tool-calling loop so the LLM never
    hallucinates current treasury, living costs, or map topology.
    """
    if is_supabase_enabled():
        bundle = fetch_session_bundle_from_supabase(session_id)
        if bundle is None:
            raise ValueError(f"Session '{session_id}' tidak ditemukan di Supabase.")
        s_row = bundle["session"]
        clusters = list(bundle["clusters"]) or create_initial_world()["clusters"]
        city_dict = dict(s_row.get("city_state") or {})
        zone_summary = summarize_zones(clusters)
        non_road = [
            {
                "id": c["id"],
                "name": c["name"],
                "type": c["type"],
                "level": c["level"],
                "occupants": c["occupants"],
                "capacity": c.get("capacity", 20),
                "happiness": c["happiness"],
                "has_road_access": c.get("has_road_access", True),
                "status_badge": c.get("status_badge", "STABIL"),
            }
            for c in clusters
            if c.get("type") != "ROAD"
        ]
        return {
            "session_id": str(s_row["id"]),
            "city_name": str(s_row.get("city_name", "Kota Kampus")),
            "role": str(s_row.get("role", "government")),
            "current_turn": int(s_row.get("current_turn", 1)),
            "population": total_population(clusters),
            "demand": compute_rcp_demand(city_dict, clusters),
            "zone_counts": {
                "residential_equiv": round(zone_summary["r_equiv"], 2),
                "commercial_equiv": round(zone_summary["c_equiv"], 2),
                "public_count": int(zone_summary["p_count"]),
                "disconnected_clusters": sum(1 for c in non_road if not c["has_road_access"]),
            },
            "city_state": city_dict,
            "active_clusters": non_road,
            "_raw_clusters": clusters,
        }

    session = db.query(GameSession).filter(GameSession.id == session_id).first()
    if session is None:
        raise ValueError(f"Session '{session_id}' tidak ditemukan.")

    row = (
        db.query(CityState)
        .filter(CityState.session_id == session_id)
        .order_by(CityState.turn.desc(), CityState.id.desc())
        .first()
    )
    if row is None:
        raise ValueError(f"CityState untuk session '{session_id}' tidak ditemukan.")

    clusters = _load_clusters_for_session(session)
    zone_summary = summarize_zones(clusters)
    city_dict = {
        "turn": row.turn,
        "treasury": row.treasury,
        "vat_rate": row.vat_rate,
        "property_tax_rate": row.property_tax_rate,
        "subsidy_allocation": row.subsidy_allocation,
        "student_kos_cost": row.student_kos_cost,
        "student_food_cost": row.student_food_cost,
        "student_living_cost": row.student_living_cost,
        "student_happiness": row.student_happiness,
        "protest_risk": row.protest_risk,
    }
    non_road = [
        {
            "id": c["id"],
            "name": c["name"],
            "type": c["type"],
            "level": c["level"],
            "occupants": c["occupants"],
            "capacity": c.get("capacity", 20),
            "happiness": c["happiness"],
            "has_road_access": c.get("has_road_access", True),
            "status_badge": c.get("status_badge", "STABIL"),
        }
        for c in clusters
        if c.get("type") != "ROAD"
    ]
    return {
        "session_id": session.id,
        "city_name": session.city_name,
        "role": session.role,
        "current_turn": session.current_turn,
        "population": total_population(clusters),
        "demand": compute_rcp_demand(city_dict, clusters),
        "zone_counts": {
            "residential_equiv": round(zone_summary["r_equiv"], 2),
            "commercial_equiv": round(zone_summary["c_equiv"], 2),
            "public_count": int(zone_summary["p_count"]),
            "disconnected_clusters": sum(1 for c in non_road if not c["has_road_access"]),
        },
        "city_state": city_dict,
        "active_clusters": non_road,
    }


def run_tax_scenario(
    db: Session,
    session_id: str,
    vat_rate: float,
    property_tax_rate: float,
    subsidy: float,
) -> Dict[str, Any]:
    """Run deterministic fiscal simulation (`economy_engine.calculate_next_state`)
    against the session's current treasury and active 20x20 map clusters.
    """
    snapshot = get_current_city_state(db, session_id)
    if "_raw_clusters" in snapshot:
        clusters = snapshot["_raw_clusters"]
    else:
        session = db.query(GameSession).filter(GameSession.id == session_id).first()
        clusters = _load_clusters_for_session(session) if session else None

    projected = calculate_next_state(
        snapshot["city_state"],
        vat_rate=float(vat_rate),
        property_tax_rate=float(property_tax_rate),
        subsidy=float(subsidy),
        clusters=clusters,
    )
    projected["treasury_delta"] = round(
        projected["treasury"] - float(snapshot["city_state"]["treasury"]), 1
    )
    return projected


def evaluate_protest_risk(living_cost: float, happiness: float) -> Dict[str, Any]:
    """Deterministically evaluate protest risk score (0-100) and risk tier
    (`LOW` | `MEDIUM` | `HIGH`) from projected living cost index and student happiness.
    """
    lc = float(living_cost)
    hap = clamp(float(happiness), 0.0, 100.0)
    cost_pressure = max(0.0, (lc - 100.0) * 1.4)
    protest_risk = round(clamp(100.0 - hap + (cost_pressure * 0.35), 0.0, 100.0), 1)
    tier = risk_tier_from_protest(protest_risk)

    if tier == "HIGH":
        advisory = "Risiko demo tinggi (>=65%). Mahasiswa BEM berpotensi turun ke Balai Kota; pertimbangkan tambahan subsidi atau turunkan pajak kos/PPN."
    elif tier == "MEDIUM":
        advisory = "Risiko demo menengah (40-64%). Kondisi masih terkendali namun beban kos/warteg mulai dikeluhkan warga."
    else:
        advisory = "Risiko demo rendah (<40%). Stabilitas sosial Kota Kampus terjaga baik."

    return {
        "living_cost": round(lc, 1),
        "happiness": round(hap, 1),
        "protest_risk": protest_risk,
        "risk_level": tier,
        "advisory": advisory,
    }
