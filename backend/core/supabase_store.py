from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, List, Mapping, Optional

import httpx

from core.config import settings


class SupabaseStoreError(RuntimeError):
    """Raised when a Supabase Data API request returns an unexpected status."""


_ZONE_TO_AGENT_ROLE: Dict[str, str] = {
    "COMMERCIAL": "warung",
    "RESIDENTIAL": "kos",
    "CAMPUS": "campus",
    "GOV": "city_hall",
    "PUBLIC": "public_facility",
    "ROAD": "road",
}


def is_supabase_enabled() -> bool:
    return settings.has_supabase


def classify_intent_type(text: Optional[str], *, is_direct_action: bool = False) -> str:
    if is_direct_action:
        return "EXECUTABLE_ACTION"
    low = (text or "").strip().lower()
    if not low:
        return "GOAL_PLANNING"
    if any(k in low for k in ("jadi ", "naikkan ", "turunkan ", "bangun ", "pindah ", "patungan ", "demo", "petisi")):
        return "EXECUTABLE_ACTION"
    if any(k in low for k in ("keluh", "capek", "stres", "mahal banget", "bingung", "takut")):
        return "SENTIMENT_MOOD"
    return "GOAL_PLANNING"


def _headers(*, prefer: Optional[str] = None) -> Dict[str, str]:
    key = settings.SUPABASE_SERVICE_ROLE_KEY.strip()
    hdrs: Dict[str, str] = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
    }
    if prefer:
        hdrs["Prefer"] = prefer
    return hdrs


def _rest_url(path: str) -> str:
    base = settings.supabase_rest_url
    return f"{base}/{path.lstrip('/')}"


def _cluster_to_row(
    session_id: str,
    c: Mapping[str, Any],
    *,
    prev_price: Optional[float] = None,
) -> Dict[str, Any]:
    ztype = str(c["type"])
    cur_price = float(c.get("monthly_cost_or_revenue", 0.0))
    p_delta = (
        round(cur_price - prev_price, 1)
        if prev_price is not None
        else float(c.get("price_delta", 0.0))
    )
    quote = str(c.get("resident_quote", ""))
    badge = str(c.get("status_badge", "STABIL"))
    reasoning = c.get("reasoning_log")
    if not isinstance(reasoning, list):
        reasoning = (
            [{"badge": badge, "quote": quote}]
            if (quote or badge != "JALAN AKTIF")
            else []
        )

    return {
        "session_id": session_id,
        "cluster_id": str(c["id"]),
        "col": int(c["col"]),
        "row": int(c["row"]),
        "name": str(c["name"]),
        "type": ztype,
        "agent_role": str(c.get("agent_role") or _ZONE_TO_AGENT_ROLE.get(ztype, "infrastructure")),
        "level": int(c.get("level", 1)),
        "occupants": int(c.get("occupants", 0)),
        "capacity": int(c.get("capacity", 0)),
        "monthly_cost_or_revenue": cur_price,
        "price_delta": p_delta,
        "tax_contribution": float(c.get("tax_contribution", 0.0)),
        "happiness": float(c.get("happiness", 72.0)),
        "has_road_access": bool(c.get("has_road_access", True)),
        "status_badge": badge,
        "resident_quote": quote,
        "reasoning_log": reasoning,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }


def _row_to_cluster(row: Mapping[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(row["cluster_id"]),
        "col": int(row["col"]),
        "row": int(row["row"]),
        "name": str(row["name"]),
        "type": str(row["type"]),
        "level": int(row.get("level", 1)),
        "occupants": int(row.get("occupants", 0)),
        "capacity": int(row.get("capacity", 0)),
        "monthly_cost_or_revenue": float(row.get("monthly_cost_or_revenue", 0.0)),
        "tax_contribution": float(row.get("tax_contribution", 0.0)),
        "happiness": float(row.get("happiness", 72.0)),
        "has_road_access": bool(row.get("has_road_access", True)),
        "status_badge": str(row.get("status_badge", "STABIL")),
        "resident_quote": str(row.get("resident_quote", "")),
    }


def create_session_in_supabase(
    *,
    user_id: Optional[str],
    guest_session_id: Optional[str],
    city_name: str,
    role: str,
    game_mode: str,
    status: str,
    hitl_phase: str,
    balance_score: float,
    city_state: Mapping[str, Any],
    student_wallet: Mapping[str, Any],
    clusters: Iterable[Mapping[str, Any]],
) -> Dict[str, Any]:
    session_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()
    cluster_list = list(clusters)

    session_row = {
        "id": session_id,
        "user_id": user_id,
        "guest_session_id": guest_session_id,
        "city_name": city_name,
        "role": role,
        "active_pov": role,
        "game_mode": game_mode,
        "status": status,
        "hitl_phase": hitl_phase,
        "current_turn": 1,
        "balance_score": float(balance_score),
        "debt_balance": 0.0,
        "pinjol_interest_rate": 0.0,
        "upskill_level": 0,
        "petitions_inbox": [],
        "badges": [],
        "city_state": dict(city_state),
        "student_wallet": dict(student_wallet),
        "created_at": now_iso,
        "updated_at": now_iso,
    }

    with httpx.Client(timeout=15.0) as client:
        r_sess = client.post(
            _rest_url("sessions"),
            headers=_headers(prefer="return=representation"),
            json=session_row,
        )
        if r_sess.status_code >= 300:
            raise SupabaseStoreError(f"Supabase insert sessions failed ({r_sess.status_code}): {r_sess.text}")

        if cluster_list:
            cluster_rows = [_cluster_to_row(session_id, c) for c in cluster_list]
            r_cl = client.post(
                _rest_url("clusters"),
                headers=_headers(prefer="return=minimal"),
                json=cluster_rows,
            )
            if r_cl.status_code >= 300:
                raise SupabaseStoreError(f"Supabase insert clusters failed ({r_cl.status_code}): {r_cl.text}")

        init_hitl = "pending_decision" if role == "civilian" else "resolved"
        turn1_row = {
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "turn": 1,
            "month": 1,
            "record_type": "turn_outcome",
            "hitl_status": init_hitl,
            "intent_type": "GOAL_PLANNING",
            "copilot_overridden": False,
            "status": "baseline",
            "city_state": dict(city_state),
            "outcome": None,
            "agent_logs": [],
            "reasoning_steps": [],
            "causal_deltas": {},
            "created_at": now_iso,
        }
        r_th = client.post(
            _rest_url("turn_history"),
            headers=_headers(prefer="return=minimal"),
            json=turn1_row,
        )
        if r_th.status_code >= 300:
            raise SupabaseStoreError(f"Supabase insert turn_history failed ({r_th.status_code}): {r_th.text}")

    return {
        "session": session_row,
        "clusters": [dict(c) for c in cluster_list],
        "history_states": [dict(city_state)],
        "narrative_history": [],
    }


def fetch_session_bundle_from_supabase(
    session_id: str,
    *,
    include_history: bool = False,
) -> Optional[Dict[str, Any]]:
    with httpx.Client(timeout=15.0) as client:
        r_sess = client.get(
            _rest_url("sessions"),
            headers=_headers(),
            params={"id": f"eq.{session_id}", "select": "*"},
        )
        if r_sess.status_code >= 300:
            raise SupabaseStoreError(f"Supabase get session failed ({r_sess.status_code}): {r_sess.text}")
        rows = r_sess.json()
        if not rows:
            return None
        session_row = rows[0]

        r_cl = client.get(
            _rest_url("clusters"),
            headers=_headers(),
            params={"session_id": f"eq.{session_id}", "select": "*", "order": "id.asc"},
        )
        if r_cl.status_code >= 300:
            raise SupabaseStoreError(f"Supabase get clusters failed ({r_cl.status_code}): {r_cl.text}")
        clusters = [_row_to_cluster(r) for r in r_cl.json()]

        history_states: List[Dict[str, Any]] = []
        narrative_history: List[Dict[str, Any]] = []
        r_th = client.get(
            _rest_url("turn_history"),
            headers=_headers(),
            params={
                "session_id": f"eq.{session_id}",
                "record_type": "eq.turn_outcome",
                "select": "turn,month,city_state,outcome",
                "order": "month.asc,created_at.asc",
            },
        )
        if r_th.status_code < 300:
            for item in r_th.json():
                if isinstance(item.get("city_state"), dict) and include_history:
                    history_states.append(item["city_state"])
                if isinstance(item.get("outcome"), dict):
                    out = item["outcome"]
                    narrative_history.append(
                        {
                            "turn": item.get("month") or item.get("turn", 1),
                            "headline": out.get("headline", ""),
                            "narrative": out.get("narrative", ""),
                        }
                    )

    if include_history and not history_states and isinstance(session_row.get("city_state"), dict):
        history_states = [session_row["city_state"]]

    return {
        "session": session_row,
        "clusters": clusters,
        "history_states": history_states,
        "narrative_history": narrative_history[-8:],
    }


def sync_clusters_and_session_in_supabase(
    session_id: str,
    *,
    session_patch: Mapping[str, Any],
    clusters: Optional[Iterable[Mapping[str, Any]]] = None,
    deleted_cluster_id: Optional[str] = None,
) -> None:
    patch = dict(session_patch)
    patch["updated_at"] = datetime.now(timezone.utc).isoformat()

    with httpx.Client(timeout=15.0) as client:
        r_up = client.patch(
            _rest_url("sessions"),
            headers=_headers(prefer="return=minimal"),
            params={"id": f"eq.{session_id}"},
            json=patch,
        )
        if r_up.status_code >= 300:
            raise SupabaseStoreError(f"Supabase update session failed ({r_up.status_code}): {r_up.text}")

        if deleted_cluster_id:
            r_del = client.delete(
                _rest_url("clusters"),
                headers=_headers(prefer="return=minimal"),
                params={
                    "session_id": f"eq.{session_id}",
                    "cluster_id": f"eq.{deleted_cluster_id}",
                },
            )
            if r_del.status_code >= 300:
                raise SupabaseStoreError(f"Supabase delete cluster failed ({r_del.status_code}): {r_del.text}")

        if clusters is not None:
            cluster_rows = [_cluster_to_row(session_id, c) for c in clusters]
            if cluster_rows:
                r_cl = client.post(
                    _rest_url("clusters"),
                    headers=_headers(prefer="resolution=merge-duplicates,return=minimal"),
                    params={"on_conflict": "session_id,cluster_id"},
                    json=cluster_rows,
                )
                if r_cl.status_code >= 300:
                    raise SupabaseStoreError(f"Supabase upsert clusters failed ({r_cl.status_code}): {r_cl.text}")


def create_proposal_in_supabase(
    *,
    session_id: str,
    turn: int,
    user_goal: str,
    revision_notes: Optional[str],
    parent_proposal_id: Optional[str],
    proposed_policy: Mapping[str, Any],
    projected_state: Mapping[str, Any],
    risk_level: str,
    approval_token: str,
    ai_summary: str,
    reasoning_steps: List[Dict[str, Any]],
) -> str:
    proposal_id = str(uuid.uuid4())
    is_override = bool(parent_proposal_id or revision_notes)
    row = {
        "id": proposal_id,
        "session_id": session_id,
        "turn": int(turn),
        "month": int(turn),
        "record_type": "proposal",
        "hitl_status": "pending_approval",
        "intent_type": classify_intent_type(revision_notes or user_goal),
        "copilot_overridden": is_override,
        "user_goal": user_goal,
        "revision_notes": revision_notes,
        "parent_proposal_id": parent_proposal_id,
        "proposed_policy": dict(proposed_policy),
        "projected_state": dict(projected_state),
        "risk_level": risk_level,
        "status": "pending_approval",
        "approval_token": approval_token,
        "ai_summary": ai_summary,
        "agent_logs": reasoning_steps,
        "reasoning_steps": reasoning_steps,
        "causal_deltas": {
            "treasury_delta": projected_state.get("treasury_delta", 0.0),
            "projected_protest_risk": projected_state.get("protest_risk", 0.0),
        },
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    with httpx.Client(timeout=15.0) as client:
        r = client.post(
            _rest_url("turn_history"),
            headers=_headers(prefer="return=minimal"),
            json=row,
        )
        if r.status_code >= 300:
            raise SupabaseStoreError(f"Supabase insert proposal failed ({r.status_code}): {r.text}")

        client.patch(
            _rest_url("sessions"),
            headers=_headers(prefer="return=minimal"),
            params={"id": f"eq.{session_id}"},
            json={"hitl_phase": "pending_approval", "updated_at": datetime.now(timezone.utc).isoformat()},
        )
    return proposal_id


def fetch_proposal_from_supabase(proposal_id: str) -> Optional[Dict[str, Any]]:
    with httpx.Client(timeout=15.0) as client:
        r = client.get(
            _rest_url("turn_history"),
            headers=_headers(),
            params={
                "id": f"eq.{proposal_id}",
                "record_type": "eq.proposal",
                "select": "*",
            },
        )
        if r.status_code >= 300:
            raise SupabaseStoreError(f"Supabase get proposal failed ({r.status_code}): {r.text}")
        rows = r.json()
        return rows[0] if rows else None


def update_proposal_status_in_supabase(
    proposal_id: str,
    *,
    status: str,
    revision_notes: Optional[str] = None,
    session_id: Optional[str] = None,
    session_hitl_phase: Optional[str] = None,
) -> None:
    hitl_map = {
        "approved": "approved",
        "rejected": "rejected",
        "revised": "resolved",
        "pending_approval": "pending_approval",
    }
    patch: Dict[str, Any] = {
        "status": status,
        "hitl_status": hitl_map.get(status, status),
    }
    if status in ("rejected", "revised"):
        patch["copilot_overridden"] = True
    if revision_notes is not None:
        patch["revision_notes"] = revision_notes

    with httpx.Client(timeout=15.0) as client:
        r = client.patch(
            _rest_url("turn_history"),
            headers=_headers(prefer="return=minimal"),
            params={"id": f"eq.{proposal_id}"},
            json=patch,
        )
        if r.status_code >= 300:
            raise SupabaseStoreError(f"Supabase update proposal failed ({r.status_code}): {r.text}")

        if session_id and session_hitl_phase:
            client.patch(
                _rest_url("sessions"),
                headers=_headers(prefer="return=minimal"),
                params={"id": f"eq.{session_id}"},
                json={"hitl_phase": session_hitl_phase, "updated_at": datetime.now(timezone.utc).isoformat()},
            )


def persist_advanced_month_in_supabase(
    *,
    session_id: str,
    completed_turn: int,
    tick: Mapping[str, Any],
    next_hitl_phase: str,
    approved_proposal_id: Optional[str] = None,
    prev_clusters: Optional[Iterable[Mapping[str, Any]]] = None,
    intent_text: Optional[str] = None,
    copilot_overridden: bool = False,
) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    next_city = dict(tick["city_state"])
    next_civ = dict(tick["civilian_state"])
    next_clusters = list(tick["world"].get("clusters", []))
    outcome_dict = tick.get("outcome")

    prev_price_by_id = {
        str(c["id"]): float(c.get("monthly_cost_or_revenue", 0.0))
        for c in (prev_clusters or [])
    }

    causal_deltas: Dict[str, Any] = {}
    if isinstance(outcome_dict, Mapping):
        causal_deltas = {
            "treasury_delta": outcome_dict.get("treasury_delta", 0.0),
            "student_kos_delta": outcome_dict.get("student_kos_delta", 0.0),
            "student_food_delta": outcome_dict.get("student_food_delta", 0.0),
            "happiness_delta": outcome_dict.get("happiness_delta", 0.0),
            "protest_risk_delta": outcome_dict.get("protest_risk_delta", 0.0),
            "savings_delta": outcome_dict.get("savings_delta", 0.0),
            "well_being_delta": outcome_dict.get("well_being_delta", 0.0),
        }

    with httpx.Client(timeout=15.0) as client:
        if approved_proposal_id:
            r_prop = client.patch(
                _rest_url("turn_history"),
                headers=_headers(prefer="return=minimal"),
                params={"id": f"eq.{approved_proposal_id}"},
                json={"status": "approved", "hitl_status": "approved"},
            )
            if r_prop.status_code >= 300:
                raise SupabaseStoreError(f"Supabase approve proposal failed ({r_prop.status_code}): {r_prop.text}")

        session_patch = {
            "current_turn": int(tick["current_turn"]),
            "status": str(tick["status"]),
            "hitl_phase": next_hitl_phase,
            "balance_score": float(tick["balance_score"]),
            "badges": list(tick["badges"]),
            "city_state": next_city,
            "student_wallet": next_civ,
            "updated_at": now_iso,
        }
        r_sess = client.patch(
            _rest_url("sessions"),
            headers=_headers(prefer="return=minimal"),
            params={"id": f"eq.{session_id}"},
            json=session_patch,
        )
        if r_sess.status_code >= 300:
            raise SupabaseStoreError(f"Supabase update session turn failed ({r_sess.status_code}): {r_sess.text}")

        if next_clusters:
            cluster_rows = [
                _cluster_to_row(session_id, c, prev_price=prev_price_by_id.get(str(c["id"])))
                for c in next_clusters
            ]
            r_cl = client.post(
                _rest_url("clusters"),
                headers=_headers(prefer="resolution=merge-duplicates,return=minimal"),
                params={"on_conflict": "session_id,cluster_id"},
                json=cluster_rows,
            )
            if r_cl.status_code >= 300:
                raise SupabaseStoreError(f"Supabase upsert month clusters failed ({r_cl.status_code}): {r_cl.text}")

        outcome_row = {
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "turn": int(completed_turn),
            "month": int(completed_turn),
            "record_type": "turn_outcome",
            "hitl_status": "approved" if approved_proposal_id else "resolved",
            "intent_type": classify_intent_type(intent_text, is_direct_action=not bool(approved_proposal_id)),
            "copilot_overridden": copilot_overridden,
            "status": "completed",
            "city_state": next_city,
            "outcome": dict(outcome_dict) if isinstance(outcome_dict, Mapping) else None,
            "agent_logs": list(outcome_dict.get("cluster_effects", [])) if isinstance(outcome_dict, Mapping) else [],
            "reasoning_steps": [],
            "causal_deltas": causal_deltas,
            "created_at": now_iso,
        }
        r_th = client.post(
            _rest_url("turn_history"),
            headers=_headers(prefer="return=minimal"),
            json=outcome_row,
        )
        if r_th.status_code >= 300:
            raise SupabaseStoreError(f"Supabase insert month outcome failed ({r_th.status_code}): {r_th.text}")
