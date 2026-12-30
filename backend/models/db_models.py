from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from core.database import Base


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class GameSession(Base):
    __tablename__ = "game_sessions"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, nullable=True, index=True)               # Supabase Auth user UUID (NULL in Guest/Judge Mode)
    guest_session_id = Column(String, nullable=True, index=True)      # Browser guest_session_id for Guest Mode
    city_name = Column(String, nullable=False, default="Kota Kampus")
    role = Column(String, nullable=False, default="government")       # government | civilian
    game_mode = Column(String, nullable=False, default="campaign")    # campaign (12 bln) | sandbox
    status = Column(String, nullable=False, default="active")         # active | term_complete | game_over_*
    hitl_phase = Column(String, nullable=False, default="ready")      # ready | pending_approval | pending_decision
    current_turn = Column(Integer, nullable=False, default=1)
    balance_score = Column(Float, nullable=False, default=75.0)
    badges_json = Column(Text, nullable=False, default="[]")
    world_json = Column(Text, nullable=False, default="{}")           # 20x20 ClusterUnit grid JSON
    civilian_json = Column(Text, nullable=False, default="{}")        # CivilianState JSON
    narrative_history_json = Column(Text, nullable=False, default="[]")  # Recent SimulationOutcome summaries
    created_at = Column(DateTime, nullable=False, default=_utc_now)

    city_states = relationship(
        "CityState", back_populates="session", cascade="all, delete-orphan"
    )
    proposals = relationship(
        "PolicyProposal", back_populates="session", cascade="all, delete-orphan"
    )


class CityState(Base):
    __tablename__ = "city_states"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(
        String, ForeignKey("game_sessions.id"), nullable=False, index=True
    )
    turn = Column(Integer, nullable=False)
    treasury = Column(Float, nullable=False)
    vat_rate = Column(Float, nullable=False)
    property_tax_rate = Column(Float, nullable=False)
    subsidy_allocation = Column(Float, nullable=False)
    student_living_cost = Column(Float, nullable=False)
    student_kos_cost = Column(Float, nullable=False)
    student_food_cost = Column(Float, nullable=False)
    student_happiness = Column(Float, nullable=False)
    protest_risk = Column(Float, nullable=False)
    outcome_json = Column(Text, nullable=True)  # Optional SimulationOutcome snapshot for this month
    created_at = Column(DateTime, nullable=False, default=_utc_now)

    session = relationship("GameSession", back_populates="city_states")


class PolicyProposal(Base):
    __tablename__ = "policy_proposals"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    session_id = Column(
        String, ForeignKey("game_sessions.id"), nullable=False, index=True
    )
    user_goal = Column(Text, nullable=False)
    revision_notes = Column(Text, nullable=True)
    parent_proposal_id = Column(String, nullable=True)
    proposed_vat_rate = Column(Float, nullable=False)
    proposed_property_tax_rate = Column(Float, nullable=False)
    proposed_subsidy = Column(Float, nullable=False)
    projected_treasury = Column(Float, nullable=False)
    projected_living_cost = Column(Float, nullable=False)
    projected_protest_risk = Column(Float, nullable=False)
    risk_level = Column(String, nullable=False)
    status = Column(String, nullable=False, default="pending_approval")
    approval_token = Column(String, nullable=False)
    ai_summary = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, default=_utc_now)

    session = relationship("GameSession", back_populates="proposals")
    agent_logs = relationship(
        "AgentLog", back_populates="proposal", cascade="all, delete-orphan"
    )


class AgentLog(Base):
    __tablename__ = "agent_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    proposal_id = Column(
        String, ForeignKey("policy_proposals.id"), nullable=False, index=True
    )
    step_number = Column(Integer, nullable=False)
    step_type = Column(String, nullable=False)
    tool_name = Column(String, nullable=True)
    detail_json = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, default=_utc_now)

    proposal = relationship("PolicyProposal", back_populates="agent_logs")
