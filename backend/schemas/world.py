from __future__ import annotations

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from engine.constants import BuildTool, CivicAction, GRID_SIZE, MealPlan, WorkMode, ZoneType


class ClusterUnitSchema(BaseModel):
    """Matches `ClusterUnit` in GDD Section 4 (snake_case on wire, camelCase aliases accepted)."""

    model_config = ConfigDict(populate_by_name=True)

    id: str
    col: int = Field(ge=0, lt=GRID_SIZE)
    row: int = Field(ge=0, lt=GRID_SIZE)
    name: str
    type: ZoneType
    level: Literal[1, 2, 3] = 1
    occupants: int = Field(ge=0)
    capacity: int = Field(ge=0)
    monthly_cost_or_revenue: float = Field(ge=0.0)
    tax_contribution: float = Field(ge=0.0)
    happiness: float = Field(ge=0.0, le=100.0)
    has_road_access: bool = True
    status_badge: str = "STABIL"
    resident_quote: str = ""


class WorldMapSchema(BaseModel):
    grid_size: int = GRID_SIZE
    clusters: List[ClusterUnitSchema]
    population: int = 0
    demand: Dict[str, int] = Field(default_factory=lambda: {"R": 50, "C": 50, "P": 50})


class CivilianStateSchema(BaseModel):
    """Matches `CivilianState` in Civilian POV Plan Section 4."""

    home_cluster_id: str
    monthly_allowance: float = 3000.0
    savings: float = 1500.0
    well_being: float = Field(default=75.0, ge=0.0, le=100.0)
    meal_plan: MealPlan = MealPlan.NORMAL
    work_mode: WorkMode = WorkMode.KULIAH
    civic_action: CivicAction = CivicAction.NONE
    custom_action_text: Optional[str] = None
    last_policy_headline: str = ""
    last_outcome_narrative: str = ""
    pending_vat_rate: Optional[float] = None
    pending_property_tax_rate: Optional[float] = None
    pending_subsidy_allocation: Optional[float] = None


class BuildActionRequest(BaseModel):
    tool: BuildTool
    col: int = Field(ge=0, lt=GRID_SIZE)
    row: int = Field(ge=0, lt=GRID_SIZE)
    custom_name: Optional[str] = Field(default=None, max_length=60)


class RelocateHomeRequest(BaseModel):
    target_cluster_id: str = Field(min_length=3, max_length=32)


class CivilianLifestyleRequest(BaseModel):
    meal_plan: Optional[MealPlan] = None
    work_mode: Optional[WorkMode] = None
