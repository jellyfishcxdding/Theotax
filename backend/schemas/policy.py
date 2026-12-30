from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from engine.constants import CAMPAIGN_MAX_TURNS, CivicAction, GameMode, GameStatus, MealPlan, RoleMode, WorkMode
from schemas.outcome import SimulationOutcomeSchema
from schemas.world import CivilianStateSchema, ClusterUnitSchema, WorldMapSchema


class CityStateSchema(BaseModel):
    turn: int = Field(ge=1)
    treasury: float
    vat_rate: float
    property_tax_rate: float
    subsidy_allocation: float
    student_kos_cost: float
    student_food_cost: float
    student_living_cost: float
    student_happiness: float = Field(ge=0.0, le=100.0)
    protest_risk: float = Field(ge=0.0, le=100.0)


class SessionStartRequest(BaseModel):
    role: RoleMode = RoleMode.GOVERNMENT
    game_mode: GameMode = GameMode.CAMPAIGN
    city_name: str = Field(default="Kota Kampus", min_length=1, max_length=60)
    user_id: Optional[str] = Field(default=None, max_length=128)
    guest_session_id: Optional[str] = Field(default=None, max_length=128)


class SessionStateResponse(BaseModel):
    session_id: str
    user_id: Optional[str] = None
    guest_session_id: Optional[str] = None
    is_guest: bool = True
    city_name: str
    role: RoleMode
    game_mode: GameMode
    status: GameStatus
    hitl_phase: str = "ready"
    current_turn: int
    max_turns: Optional[int] = CAMPAIGN_MAX_TURNS
    balance_score: float
    badges: List[str]
    city_state: CityStateSchema
    civilian_state: CivilianStateSchema
    world: WorldMapSchema
    history: List[CityStateSchema] = Field(default_factory=list)


class BuildActionResponse(BaseModel):
    session_id: str
    treasury: float
    affected_cluster: Optional[ClusterUnitSchema] = None
    city_state: CityStateSchema
    world: WorldMapSchema


# --- Phase 5 & Phase 6 request/response contracts (defined up front per Plan Phase 4 Task 1) ---


class ReasoningStepSchema(BaseModel):
    step_number: int
    step_type: Literal["DECOMPOSE", "TOOL_CALL", "TOOL_RESULT", "PROPOSAL"]
    tool_name: Optional[str] = None
    detail: Dict[str, Any] = Field(default_factory=dict)


class AgentProposeRequest(BaseModel):
    session_id: str
    user_goal: str = Field(min_length=3, max_length=500)
    revision_of_proposal_id: Optional[str] = None


class AgentProposeResponse(BaseModel):
    proposal_id: str
    approval_token: str
    status: Literal["pending_approval"] = "pending_approval"
    mode: Literal["gemini", "fallback"]
    user_goal: str = ""
    current_state: Dict[str, Any] = Field(default_factory=dict)
    proposed_state: Dict[str, Any]
    risk_level: Literal["LOW", "MEDIUM", "HIGH"]
    ai_summary: str
    reasoning_steps: List[ReasoningStepSchema]


class PolicyApproveRequest(BaseModel):
    proposal_id: str
    approval_token: str


class PolicyApproveResponse(BaseModel):
    status: Literal["approved"] = "approved"
    mode: Literal["gemini", "fallback"] = "fallback"
    game_status: GameStatus
    hitl_phase: str = "ready"
    current_turn: int
    balance_score: float
    badges: List[str]
    city_state: CityStateSchema
    civilian_state: CivilianStateSchema
    world: WorldMapSchema
    outcome: Optional[SimulationOutcomeSchema] = None


class PolicyReviseRequest(BaseModel):
    proposal_id: str
    revision_notes: str = Field(min_length=3, max_length=400)


class PolicyRejectRequest(BaseModel):
    proposal_id: str


class PolicyRejectResponse(BaseModel):
    status: Literal["rejected"] = "rejected"


class CivilianRespondRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    session_id: str
    meal_plan: MealPlan = MealPlan.NORMAL
    work_mode: WorkMode = WorkMode.KULIAH
    civic_action: CivicAction = CivicAction.NONE
    custom_action_text: Optional[str] = Field(
        default=None,
        max_length=400,
        validation_alias=AliasChoices("custom_action_text", "customActionText"),
    )


class CivilianRespondResponse(BaseModel):
    mode: Literal["gemini", "fallback"] = "fallback"
    game_status: GameStatus
    hitl_phase: str = "pending_decision"
    current_turn: int
    balance_score: float
    badges: List[str]
    city_state: CityStateSchema
    civilian_state: CivilianStateSchema
    world: WorldMapSchema
    outcome: SimulationOutcomeSchema
