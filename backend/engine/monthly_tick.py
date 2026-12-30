from __future__ import annotations

from typing import Any, Dict, Iterable, List, Mapping, Optional

from engine.constants import (
    BANKRUPTCY_TREASURY,
    BURNOUT_WELL_BEING,
    CAMPAIGN_MAX_TURNS,
    CAPACITY_BY_LEVEL,
    LEVEL_DOWN_HAPPINESS_MAX,
    LEVEL_UP_HAPPINESS_MIN,
    MAX_CLUSTER_MOOD_DELTA,
    MAX_FOOD_COST_DELTA,
    MAX_HAPPINESS_DELTA,
    MAX_KOS_COST_DELTA,
    MAX_PROTEST_RISK_DELTA,
    MAX_SAVINGS_DELTA,
    MAX_TREASURY_DELTA,
    MAX_WELL_BEING_DELTA,
    MEAL_COST_MULTIPLIER,
    MEAL_WELL_BEING_DELTA,
    RIOT_PROTEST_RISK,
    WORK_EXTRA_INCOME,
    WORK_WELL_BEING_DELTA,
    GameMode,
    GameStatus,
    MealPlan,
    RoleMode,
    WorkMode,
    ZoneType,
)
from engine.economy_engine import calculate_next_state, clamp, compute_balance_score, risk_tier_from_protest
from engine.world_grid import recompute_road_access


def clamp_simulation_outcome(raw: Mapping[str, Any]) -> Dict[str, Any]:
    """Clamp an AI World Director `SimulationOutcome` payload so LLM deltas can never
    push numbers to absurd jumps in a single month (GDD Section 2.3)."""
    effects_out: List[Dict[str, Any]] = []
    for eff in raw.get("cluster_effects", []) or []:
        lvl_change = int(clamp(float(eff.get("level_change", 0)), -1, 1))
        effects_out.append(
            {
                "cluster_id": str(eff["cluster_id"]),
                "mood_delta": round(clamp(float(eff.get("mood_delta", 0.0)), -MAX_CLUSTER_MOOD_DELTA, MAX_CLUSTER_MOOD_DELTA), 1),
                "level_change": lvl_change,
                "status_badge": str(eff.get("status_badge", "")).strip()[:32] or "TERDAMPAK",
                "resident_quote": str(eff.get("resident_quote", "")).strip()[:220],
            }
        )

    return {
        "headline": str(raw.get("headline", "")).strip()[:160] or "Laporan Bulanan Kota Kampus",
        "narrative": str(raw.get("narrative", "")).strip()[:600],
        "treasury_delta": round(clamp(float(raw.get("treasury_delta", 0.0)), -MAX_TREASURY_DELTA, MAX_TREASURY_DELTA), 1),
        "student_kos_delta": round(clamp(float(raw.get("student_kos_delta", 0.0)), -MAX_KOS_COST_DELTA, MAX_KOS_COST_DELTA), 1),
        "student_food_delta": round(clamp(float(raw.get("student_food_delta", 0.0)), -MAX_FOOD_COST_DELTA, MAX_FOOD_COST_DELTA), 1),
        "happiness_delta": round(clamp(float(raw.get("happiness_delta", 0.0)), -MAX_HAPPINESS_DELTA, MAX_HAPPINESS_DELTA), 1),
        "protest_risk_delta": round(clamp(float(raw.get("protest_risk_delta", 0.0)), -MAX_PROTEST_RISK_DELTA, MAX_PROTEST_RISK_DELTA), 1),
        "savings_delta": round(clamp(float(raw.get("savings_delta", 0.0)), -MAX_SAVINGS_DELTA, MAX_SAVINGS_DELTA), 1),
        "well_being_delta": round(clamp(float(raw.get("well_being_delta", 0.0)), -MAX_WELL_BEING_DELTA, MAX_WELL_BEING_DELTA), 1),
        "cluster_effects": effects_out,
        "next_hitl_prompt": str(raw.get("next_hitl_prompt", "")).strip()[:300],
    }


def compute_civilian_monthly_budget(
    city_state: Mapping[str, Any],
    civilian_state: Mapping[str, Any],
    clusters: Optional[Iterable[Mapping[str, Any]]] = None,
) -> Dict[str, float]:
    """Compute one month of Civilian POV wallet cashflow & baseline well-being shift
    (all currency values in ribu Rp)."""
    meal = MealPlan(str(civilian_state.get("meal_plan", MealPlan.NORMAL.value)))
    work = WorkMode(str(civilian_state.get("work_mode", WorkMode.KULIAH.value)))

    # If the player's home kos cluster has a specific rent, prefer it over the city average.
    kos_rent = float(city_state["student_kos_cost"])
    if clusters is not None:
        home_id = str(civilian_state.get("home_cluster_id", ""))
        home = next((c for c in clusters if c.get("id") == home_id), None)
        if home is not None and float(home.get("monthly_cost_or_revenue", 0.0)) > 0:
            kos_rent = float(home["monthly_cost_or_revenue"])

    income = float(civilian_state["monthly_allowance"]) + WORK_EXTRA_INCOME[work]
    food_expense = round(float(city_state["student_food_cost"]) * MEAL_COST_MULTIPLIER[meal], 1)
    net_delta = round(income - kos_rent - food_expense, 1)

    # Financial stress hurts well-being if monthly cashflow is negative
    deficit_stress = min(0.0, net_delta / 100.0) * 1.5
    wb_delta = round(MEAL_WELL_BEING_DELTA[meal] + WORK_WELL_BEING_DELTA[work] + deficit_stress, 1)

    return {
        "income": round(income, 1),
        "kos_expense": round(kos_rent, 1),
        "food_expense": food_expense,
        "net_savings_delta": net_delta,
        "well_being_delta": wb_delta,
    }


def step_clusters_for_month(
    world: Mapping[str, Any],
    next_city_state: Mapping[str, Any],
    prev_kos_cost: float,
    outcome_effects: Optional[Iterable[Mapping[str, Any]]] = None,
) -> Dict[str, Any]:
    """Advance all 20x20 clusters by one month: sync rents/taxes, apply AI World Director
    `cluster_effects`, and handle road-gated automatic Lv.1 -> Lv.3 progression (GDD Section 3)."""
    clusters: List[Dict[str, Any]] = [dict(c) for c in world.get("clusters", [])]
    recompute_road_access(clusters)

    effect_by_id = {str(e["cluster_id"]): e for e in (outcome_effects or [])}
    kos_shift = float(next_city_state["student_kos_cost"]) - float(prev_kos_cost)
    prop_pct = float(next_city_state["property_tax_rate"]) / 100.0
    vat_pct = float(next_city_state["vat_rate"]) / 100.0
    city_mood = float(next_city_state["student_happiness"])

    for c in clusters:
        ztype = ZoneType(str(c["type"]))
        if ztype == ZoneType.ROAD:
            continue

        # Gently pull cluster mood toward city-wide mood, penalized if disconnected from road
        road_penalty = 0.0 if c["has_road_access"] else -6.0
        blended = (float(c["happiness"]) * 0.65) + (city_mood * 0.35) + road_penalty
        c["happiness"] = round(clamp(blended, 0.0, 100.0), 1)

        eff = effect_by_id.get(str(c["id"]))
        if eff is not None:
            c["happiness"] = round(clamp(float(c["happiness"]) + float(eff.get("mood_delta", 0.0)), 0.0, 100.0), 1)
            if eff.get("status_badge"):
                c["status_badge"] = str(eff["status_badge"])
            if eff.get("resident_quote"):
                c["resident_quote"] = str(eff["resident_quote"])

        # Level progression for R and C clusters (GDD Section 3)
        if ztype in (ZoneType.RESIDENTIAL, ZoneType.COMMERCIAL):
            lvl = int(c["level"])
            if eff is not None and int(eff.get("level_change", 0)) != 0:
                new_lvl = int(clamp(lvl + int(eff["level_change"]), 1, 3))
                # Level-up still requires road access
                if new_lvl > lvl and not c["has_road_access"]:
                    new_lvl = lvl
                lvl = new_lvl
            elif c["has_road_access"] and float(c["happiness"]) >= LEVEL_UP_HAPPINESS_MIN and lvl < 3:
                if int(c["occupants"]) >= int(int(c["capacity"]) * 0.75):
                    lvl += 1
            elif float(c["happiness"]) <= LEVEL_DOWN_HAPPINESS_MAX and lvl > 1:
                lvl -= 1

            c["level"] = lvl
            c["capacity"] = CAPACITY_BY_LEVEL[ztype][lvl]

            # Organic occupancy drift based on mood & road access
            occ_step = 4 if (c["has_road_access"] and float(c["happiness"]) >= 55.0) else (-3 if float(c["happiness"]) < 35.0 else 1)
            c["occupants"] = int(clamp(int(c["occupants"]) + occ_step, 2, c["capacity"]))

            if ztype == ZoneType.RESIDENTIAL:
                c["monthly_cost_or_revenue"] = round(max(500.0, float(c["monthly_cost_or_revenue"]) + kos_shift), 1)
                c["tax_contribution"] = round(
                    (float(c["monthly_cost_or_revenue"]) * int(c["occupants"]) * prop_pct) / 1000.0 * 40.0,
                    2,
                )
            else:  # COMMERCIAL
                c["monthly_cost_or_revenue"] = round(5500.0 + (lvl * 2200.0) + (int(c["occupants"]) * 110.0), 1)
                c["tax_contribution"] = round((float(c["monthly_cost_or_revenue"]) * vat_pct) / 10.0, 2)

    return {"grid_size": int(world.get("grid_size", 20)), "clusters": clusters}


def evaluate_game_status(
    role: RoleMode,
    game_mode: GameMode,
    completed_turn: int,
    city_state: Mapping[str, Any],
    civilian_state: Mapping[str, Any],
) -> GameStatus:
    """Evaluate Early Game Over or Month-12 Term Complete (GDD Section 6)."""
    if role == RoleMode.GOVERNMENT:
        if float(city_state["treasury"]) <= BANKRUPTCY_TREASURY:
            return GameStatus.GAME_OVER_BANKRUPT
        if float(city_state["protest_risk"]) >= RIOT_PROTEST_RISK:
            return GameStatus.GAME_OVER_RIOT
    else:
        if float(civilian_state["savings"]) < 0.0:
            return GameStatus.GAME_OVER_BROKE
        if float(civilian_state["well_being"]) <= BURNOUT_WELL_BEING:
            return GameStatus.GAME_OVER_BURNOUT

    if game_mode == GameMode.CAMPAIGN and completed_turn >= CAMPAIGN_MAX_TURNS:
        return GameStatus.TERM_COMPLETE
    return GameStatus.ACTIVE


def evaluate_badges(
    city_state: Mapping[str, Any],
    civilian_state: Mapping[str, Any],
    world: Mapping[str, Any],
    existing_badges: Optional[Iterable[str]] = None,
) -> List[str]:
    """Award milestone badges named in GDD Section 6 without removing already-earned ones."""
    earned = list(dict.fromkeys(existing_badges or []))

    def _grant(name: str) -> None:
        if name not in earned:
            earned.append(name)

    clusters = list(world.get("clusters", []))
    upgraded = sum(1 for c in clusters if int(c.get("level", 1)) >= 2)

    if upgraded >= 3:
        _grant("Arsitek Kota")
    if float(city_state["treasury"]) >= 1450.0:
        _grant("Kas Surplus")
    if float(city_state["student_happiness"]) >= 78.0 and float(city_state["student_living_cost"]) <= 102.0:
        _grant("Sahabat Mahasiswa")
    if float(city_state["protest_risk"]) < 30.0 and int(city_state.get("turn", 1)) >= 4:
        _grant("Negosiator Andal")
    if float(civilian_state["savings"]) >= 2500.0 and float(civilian_state["well_being"]) >= 70.0:
        _grant("Dompet Tahan Banting")

    return earned


def advance_month(
    *,
    role: RoleMode,
    game_mode: GameMode,
    current_turn: int,
    city_state: Mapping[str, Any],
    civilian_state: Mapping[str, Any],
    world: Mapping[str, Any],
    vat_rate: float,
    property_tax_rate: float,
    subsidy_allocation: float,
    raw_outcome: Optional[Mapping[str, Any]] = None,
    existing_badges: Optional[Iterable[str]] = None,
) -> Dict[str, Any]:
    """Run one complete fiscal month transition (used by Phase 5/6 HITL endpoints).

    1. Deterministic baseline via `calculate_next_state` over the active 20x20 grid.
    2. Optional clamped `SimulationOutcome` deltas from the AI World Director.
    3. Cluster progression & tooltip updates on the 20x20 grid.
    4. Civilian monthly wallet cashflow & well-being update.
    5. Win / lose status & badge evaluation.
    """
    prev_kos = float(city_state["student_kos_cost"])
    base_next = calculate_next_state(
        city_state,
        vat_rate=vat_rate,
        property_tax_rate=property_tax_rate,
        subsidy=subsidy_allocation,
        clusters=world.get("clusters"),
    )

    outcome = clamp_simulation_outcome(raw_outcome) if raw_outcome is not None else None
    if outcome is not None:
        base_next["treasury"] = round(base_next["treasury"] + outcome["treasury_delta"], 1)
        base_next["student_kos_cost"] = round(max(500.0, base_next["student_kos_cost"] + outcome["student_kos_delta"]), 1)
        base_next["student_food_cost"] = round(max(500.0, base_next["student_food_cost"] + outcome["student_food_delta"]), 1)
        base_next["student_living_cost"] = round(
            ((base_next["student_kos_cost"] + base_next["student_food_cost"]) / 2550.0) * 100.0,
            1,
        )
        base_next["student_happiness"] = round(clamp(base_next["student_happiness"] + outcome["happiness_delta"], 0.0, 100.0), 1)
        base_next["protest_risk"] = round(clamp(base_next["protest_risk"] + outcome["protest_risk_delta"], 0.0, 100.0), 1)
        base_next["risk_level"] = risk_tier_from_protest(base_next["protest_risk"])
        base_next["balance_score"] = compute_balance_score(base_next["treasury"], base_next["student_happiness"])

    next_world = step_clusters_for_month(
        world,
        base_next,
        prev_kos_cost=prev_kos,
        outcome_effects=outcome["cluster_effects"] if outcome else None,
    )

    budget = compute_civilian_monthly_budget(base_next, civilian_state, next_world["clusters"])
    next_civ = dict(civilian_state)
    extra_sav = outcome["savings_delta"] if outcome else 0.0
    extra_wb = outcome["well_being_delta"] if outcome else 0.0
    next_civ["savings"] = round(float(next_civ["savings"]) + budget["net_savings_delta"] + extra_sav, 1)
    next_civ["well_being"] = round(clamp(float(next_civ["well_being"]) + budget["well_being_delta"] + extra_wb, 0.0, 100.0), 1)
    if outcome is not None:
        next_civ["last_policy_headline"] = outcome["headline"]
        next_civ["last_outcome_narrative"] = outcome["narrative"]

    status = evaluate_game_status(
        role=role,
        game_mode=game_mode,
        completed_turn=current_turn,
        city_state=base_next,
        civilian_state=next_civ,
    )
    next_turn = current_turn if status != GameStatus.ACTIVE else current_turn + 1
    base_next["turn"] = next_turn

    badges = evaluate_badges(base_next, next_civ, next_world, existing_badges)

    return {
        "current_turn": next_turn,
        "status": status.value,
        "balance_score": base_next["balance_score"],
        "badges": badges,
        "city_state": base_next,
        "civilian_state": next_civ,
        "world": next_world,
        "civilian_budget": budget,
        "outcome": outcome,
    }
