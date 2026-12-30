from __future__ import annotations

from enum import Enum
from typing import Dict


class RoleMode(str, Enum):
    GOVERNMENT = "government"
    CIVILIAN = "civilian"


class GameMode(str, Enum):
    CAMPAIGN = "campaign"  # 12 fiscal months
    SANDBOX = "sandbox"    # unlimited turns


class ZoneType(str, Enum):
    GOV = "GOV"
    CAMPUS = "CAMPUS"
    RESIDENTIAL = "RESIDENTIAL"
    COMMERCIAL = "COMMERCIAL"
    PUBLIC = "PUBLIC"
    ROAD = "ROAD"


class BuildTool(str, Enum):
    INSPECT = "INSPECT"
    ROAD = "ROAD"
    ZONE_R = "ZONE_R"
    ZONE_C = "ZONE_C"
    ZONE_P = "ZONE_P"
    BULLDOZE = "BULLDOZE"


class MealPlan(str, Enum):
    HEMAT = "HEMAT"
    NORMAL = "NORMAL"
    NYAMAN = "NYAMAN"


class WorkMode(str, Enum):
    KULIAH = "KULIAH"
    PART_TIME = "PART_TIME"


class CivicAction(str, Enum):
    NONE = "NONE"
    PETISI = "PETISI"
    DEMO = "DEMO"
    KOMUNITAS = "KOMUNITAS"
    CUSTOM = "CUSTOM"


class GameStatus(str, Enum):
    ACTIVE = "active"
    TERM_COMPLETE = "term_complete"
    GAME_OVER_BANKRUPT = "game_over_bankrupt"
    GAME_OVER_RIOT = "game_over_riot"
    GAME_OVER_BROKE = "game_over_broke"
    GAME_OVER_BURNOUT = "game_over_burnout"


# --- Grid & campaign bounds ---
GRID_SIZE = 20
CAMPAIGN_MAX_TURNS = 12

# --- Policy bounds ---
VAT_MIN, VAT_MAX = 5.0, 25.0
PROP_TAX_MIN, PROP_TAX_MAX = 1.0, 20.0
SUBSIDY_MIN, SUBSIDY_MAX = 0.0, 500.0

# --- Win / lose thresholds ---
BANKRUPTCY_TREASURY = 0.0
RIOT_PROTEST_RISK = 85.0
BURNOUT_WELL_BEING = 10.0

# --- Build & zoning costs (juta Rp, Gov POV Plan Section 2A) ---
TOOL_COSTS: Dict[BuildTool, float] = {
    BuildTool.INSPECT: 0.0,
    BuildTool.ROAD: 5.0,
    BuildTool.ZONE_R: 25.0,
    BuildTool.ZONE_C: 30.0,
    BuildTool.ZONE_P: 45.0,
    BuildTool.BULLDOZE: 5.0,
}

TOOL_TO_ZONE: Dict[BuildTool, ZoneType] = {
    BuildTool.ROAD: ZoneType.ROAD,
    BuildTool.ZONE_R: ZoneType.RESIDENTIAL,
    BuildTool.ZONE_C: ZoneType.COMMERCIAL,
    BuildTool.ZONE_P: ZoneType.PUBLIC,
}

# Landmarks that cannot be bulldozed
PROTECTED_ZONE_TYPES = frozenset({ZoneType.GOV, ZoneType.CAMPUS})

# Zone P immediate effect (Gov POV Plan Section 2A)
PUBLIC_FACILITY_RADIUS = 3
PUBLIC_FACILITY_HAPPINESS_BOOST = 12.0

# Capacities by zone type and level
CAPACITY_BY_LEVEL: Dict[ZoneType, Dict[int, int]] = {
    ZoneType.RESIDENTIAL: {1: 20, 2: 45, 3: 80},
    ZoneType.COMMERCIAL: {1: 20, 2: 35, 3: 60},
    ZoneType.PUBLIC: {1: 0, 2: 0, 3: 0},
    ZoneType.GOV: {1: 0, 2: 0, 3: 0},
    ZoneType.CAMPUS: {1: 0, 2: 0, 3: 0},
    ZoneType.ROAD: {1: 0, 2: 0, 3: 0},
}

LEVEL_UP_HAPPINESS_MIN = 72.0
LEVEL_DOWN_HAPPINESS_MAX = 25.0

# --- Civilian budget rules (ribu Rp, Civilian POV Plan Section 2) ---
DEFAULT_MONTHLY_ALLOWANCE = 3000.0  # Rp3.000.000
DEFAULT_INITIAL_SAVINGS = 1500.0    # Rp1.500.000
DEFAULT_INITIAL_WELL_BEING = 75.0
MOVE_KOS_FEE = 250.0                # Rp250.000

MEAL_COST_MULTIPLIER: Dict[MealPlan, float] = {
    MealPlan.HEMAT: 0.85,
    MealPlan.NORMAL: 1.0,
    MealPlan.NYAMAN: 1.25,
}
MEAL_WELL_BEING_DELTA: Dict[MealPlan, float] = {
    MealPlan.HEMAT: -4.0,
    MealPlan.NORMAL: 0.0,
    MealPlan.NYAMAN: 6.0,
}

WORK_EXTRA_INCOME: Dict[WorkMode, float] = {
    WorkMode.KULIAH: 0.0,
    WorkMode.PART_TIME: 450.0,
}
WORK_WELL_BEING_DELTA: Dict[WorkMode, float] = {
    WorkMode.KULIAH: 5.0,
    WorkMode.PART_TIME: -6.0,
}

# --- SimulationOutcome monthly delta clamps (GDD Section 2.3) ---
MAX_TREASURY_DELTA = 180.0
MAX_KOS_COST_DELTA = 250.0
MAX_FOOD_COST_DELTA = 200.0
MAX_HAPPINESS_DELTA = 25.0
MAX_PROTEST_RISK_DELTA = 30.0
MAX_SAVINGS_DELTA = 400.0
MAX_WELL_BEING_DELTA = 20.0
MAX_CLUSTER_MOOD_DELTA = 30.0

# --- Turn 1 baseline city state (Dev Plan Section 2A) ---
INITIAL_CITY_STATE = {
    "turn": 1,
    "treasury": 1200.0,           # juta Rp
    "vat_rate": 11.0,             # %
    "property_tax_rate": 5.0,     # %
    "subsidy_allocation": 150.0,  # juta Rp / month
    "student_kos_cost": 1200.0,   # ribu Rp / month (Rp1.200.000)
    "student_food_cost": 1350.0,  # ribu Rp / month (Rp1.350.000)
    "student_living_cost": 100.0,
    "student_happiness": 72.0,
    "protest_risk": 22.0,
}

DEFAULT_HOME_CLUSTER_ID = "tile_6_8"

INITIAL_CIVILIAN_STATE = {
    "home_cluster_id": DEFAULT_HOME_CLUSTER_ID,
    "monthly_allowance": DEFAULT_MONTHLY_ALLOWANCE,
    "savings": DEFAULT_INITIAL_SAVINGS,
    "well_being": DEFAULT_INITIAL_WELL_BEING,
    "meal_plan": MealPlan.NORMAL.value,
    "work_mode": WorkMode.KULIAH.value,
    "civic_action": CivicAction.NONE.value,
    "custom_action_text": None,
    "last_policy_headline": "Bulan pertama di Kota Kampus. PPN 11%, pajak kos 5%, subsidi Rp150 jt/bulan.",
    "last_outcome_narrative": "Kamu baru pindah ke Klaster Kosan Melati dengan uang saku Rp3.000.000/bulan.",
}
