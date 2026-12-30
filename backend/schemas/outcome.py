from __future__ import annotations

from typing import List

from pydantic import BaseModel, Field, model_validator

from engine.monthly_tick import clamp_simulation_outcome


class ClusterEffectSchema(BaseModel):
    cluster_id: str
    mood_delta: float = 0.0
    level_change: int = Field(default=0, ge=-1, le=1)
    status_badge: str = "TERDAMPAK"
    resident_quote: str = ""


class SimulationOutcomeSchema(BaseModel):
    """Structured output contract for `backend/agents/world_director.py` (GDD Section 2).

    Validates and automatically clamps all numeric deltas via `clamp_simulation_outcome`
    so neither Gemini nor fallback code can produce out-of-range jumps.
    """

    headline: str
    narrative: str = ""
    treasury_delta: float = 0.0
    student_kos_delta: float = 0.0
    student_food_delta: float = 0.0
    happiness_delta: float = 0.0
    protest_risk_delta: float = 0.0
    savings_delta: float = 0.0
    well_being_delta: float = 0.0
    cluster_effects: List[ClusterEffectSchema] = Field(default_factory=list)
    next_hitl_prompt: str = ""

    @model_validator(mode="before")
    @classmethod
    def _clamp_before_validate(cls, data: object) -> object:
        if isinstance(data, dict):
            return clamp_simulation_outcome(data)
        return data
