from __future__ import annotations

from typing import Any, Dict, Iterable, List, Mapping, Optional

from engine.constants import (
    PROP_TAX_MAX,
    PROP_TAX_MIN,
    SUBSIDY_MAX,
    SUBSIDY_MIN,
    VAT_MAX,
    VAT_MIN,
    ZoneType,
)

# Starting layout baseline counts (2 residential Lv.1, 2 commercial Lv.1, 0 public).
# At these counts, scale factors equal 1.0 and the formula reproduces Section 2B exactly.
BASELINE_R_EQUIV = 2.0  # sum of levels across starting R clusters
BASELINE_C_EQUIV = 2.0  # sum of levels across starting C clusters


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def risk_tier_from_protest(protest_risk: float) -> str:
    if protest_risk >= 65.0:
        return "HIGH"
    if protest_risk >= 40.0:
        return "MEDIUM"
    return "LOW"


def compute_balance_score(treasury: float, happiness: float) -> float:
    treasury_score = clamp((treasury / 1500.0) * 100.0, 0.0, 100.0)
    return round((treasury_score * 0.45) + (clamp(happiness, 0.0, 100.0) * 0.55), 1)


def summarize_zones(clusters: Optional[Iterable[Mapping[str, Any]]]) -> Dict[str, float]:
    """Summarize active 20x20 clusters into tax-base and cost modifiers.

    When clusters are None or match the Turn-1 starting layout (2 R Lv.1, 2 C Lv.1, 0 P),
    all modifiers are neutral (multipliers = 1.0, bonuses = 0.0).
    """
    if clusters is None:
        return {
            "r_equiv": BASELINE_R_EQUIV,
            "c_equiv": BASELINE_C_EQUIV,
            "p_count": 0.0,
            "prop_base_mult": 1.0,
            "vat_base_mult": 1.0,
            "extra_kos_relief": 0.0,
            "extra_food_relief": 0.0,
            "public_upkeep": 0.0,
            "public_mood_bonus": 0.0,
        }

    r_equiv = 0.0
    c_equiv = 0.0
    p_count = 0.0
    for c in clusters:
        ztype = str(c.get("type", ""))
        lvl = float(c.get("level", 1))
        road_factor = 1.0 if c.get("has_road_access", c.get("hasRoadAccess", True)) else 0.6
        if ztype == ZoneType.RESIDENTIAL.value:
            r_equiv += lvl * road_factor
        elif ztype == ZoneType.COMMERCIAL.value:
            c_equiv += lvl * road_factor
        elif ztype == ZoneType.PUBLIC.value:
            p_count += lvl

    # Each extra R level expands the property-tax base by +12% and eases rent crowding by 15rb.
    # Each extra C level expands the VAT base by +12% and eases food prices by 20rb (Gov Plan 2A).
    extra_r = r_equiv - BASELINE_R_EQUIV
    extra_c = c_equiv - BASELINE_C_EQUIV

    return {
        "r_equiv": r_equiv,
        "c_equiv": c_equiv,
        "p_count": p_count,
        "prop_base_mult": clamp(1.0 + extra_r * 0.12, 0.5, 3.0),
        "vat_base_mult": clamp(1.0 + extra_c * 0.12, 0.5, 3.0),
        "extra_kos_relief": clamp(extra_r * 15.0, -90.0, 180.0),
        "extra_food_relief": clamp(extra_c * 20.0, -100.0, 220.0),
        "public_upkeep": p_count * 8.0,
        "public_mood_bonus": clamp(p_count * 2.5, 0.0, 15.0),
    }


def calculate_next_state(
    current: Mapping[str, Any],
    vat_rate: float,
    property_tax_rate: float,
    subsidy: float,
    clusters: Optional[Iterable[Mapping[str, Any]]] = None,
) -> Dict[str, Any]:
    """Deterministic monthly baseline economy calculation.

    Without `clusters` (or on the Turn-1 starting grid), this reproduces the exact
    Section 2B formulas from THEOTAX_DEVELOPMENT_PLAN.md. With a 20x20 cluster list,
    extra R/C/P zones built by the player scale the tax base and living costs.
    """
    vat = clamp(float(vat_rate), VAT_MIN, VAT_MAX)
    prop_tax = clamp(float(property_tax_rate), PROP_TAX_MIN, PROP_TAX_MAX)
    sub = clamp(float(subsidy), SUBSIDY_MIN, SUBSIDY_MAX)

    z = summarize_zones(clusters)

    # 1. Government POV: Treasury (juta Rp)
    base_city_expense = 220.0 + z["public_upkeep"]
    tax_revenue = (vat * 22.0 * z["vat_base_mult"]) + (prop_tax * 18.0 * z["prop_base_mult"])
    next_treasury = round(float(current["treasury"]) + tax_revenue - sub - base_city_expense, 1)

    # 2. Student / Civilian POV: Monthly Kos & Food Costs (ribu Rp)
    kos_cost = round(max(500.0, 1100.0 + (prop_tax * 28.0) - (sub * 0.4) - z["extra_kos_relief"]), 1)
    food_cost = round(max(500.0, 1150.0 + (vat * 25.0) - (sub * 0.5) - z["extra_food_relief"]), 1)
    living_cost_index = round(((kos_cost + food_cost) / 2550.0) * 100.0, 1)

    # 3. Happiness & Protest Risk (0 - 100)
    cost_pressure = max(0.0, (living_cost_index - 100.0) * 1.4)
    subsidy_relief = (sub - 150.0) * 0.08
    next_happiness = round(
        clamp(75.0 - cost_pressure + subsidy_relief + z["public_mood_bonus"], 0.0, 100.0),
        1,
    )
    next_protest_risk = round(
        clamp(100.0 - next_happiness + (cost_pressure * 0.35), 0.0, 100.0),
        1,
    )

    # 4. Risk Tier & Balance Score
    risk_level = risk_tier_from_protest(next_protest_risk)
    balance_score = compute_balance_score(next_treasury, next_happiness)

    return {
        "treasury": next_treasury,
        "vat_rate": vat,
        "property_tax_rate": prop_tax,
        "subsidy_allocation": sub,
        "student_kos_cost": kos_cost,
        "student_food_cost": food_cost,
        "student_living_cost": living_cost_index,
        "student_happiness": next_happiness,
        "protest_risk": next_protest_risk,
        "risk_level": risk_level,
        "balance_score": balance_score,
    }


def compute_rcp_demand(
    city_state: Mapping[str, Any],
    clusters: Iterable[Mapping[str, Any]],
) -> Dict[str, int]:
    """Return 0-100 demand bars for Residential (R), Commercial (C), and Public (P)
    for the Government HUD Top Town Stats Bar (Gov Plan Section 4)."""
    cluster_list: List[Mapping[str, Any]] = list(clusters)
    r_occ = sum(int(c.get("occupants", 0)) for c in cluster_list if c.get("type") == ZoneType.RESIDENTIAL.value)
    r_cap = sum(int(c.get("capacity", 0)) for c in cluster_list if c.get("type") == ZoneType.RESIDENTIAL.value)
    z = summarize_zones(cluster_list)

    occupancy_ratio = (r_occ / r_cap) if r_cap > 0 else 1.0
    r_demand = round(clamp(occupancy_ratio * 85.0 - max(0.0, float(city_state["property_tax_rate"]) - 8.0) * 2.5, 10.0, 100.0))

    rc_balance = (z["r_equiv"] / max(0.5, z["c_equiv"])) * 55.0
    c_demand = round(clamp(rc_balance - max(0.0, float(city_state["vat_rate"]) - 11.0) * 2.0, 10.0, 100.0))

    mood_gap = 100.0 - float(city_state["student_happiness"])
    p_demand = round(clamp(mood_gap * 1.15 - z["p_count"] * 12.0, 10.0, 100.0))

    return {"R": int(r_demand), "C": int(c_demand), "P": int(p_demand)}
