from __future__ import annotations

import json
import secrets
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from agents.orchestrator import create_policy_proposal
from agents.world_director import generate_monthly_gov_announcement, generate_world_outcome
from core.database import get_db
from core.supabase_store import (
    fetch_proposal_from_supabase,
    fetch_session_bundle_from_supabase,
    is_supabase_enabled,
    persist_advanced_month_in_supabase,
    update_proposal_status_in_supabase,
)
from engine.constants import INITIAL_CITY_STATE, INITIAL_CIVILIAN_STATE, GameMode, GameStatus, RoleMode
from engine.monthly_tick import advance_month
from engine.world_grid import create_initial_world
from models.db_models import CityState, GameSession, PolicyProposal
from routes.session import (
    _build_world_schema,
    _city_row_to_dict,
    _ensure_civilian_dict,
    _ensure_world_dict,
    _latest_city_row,
    _load_session_or_404,
)
from schemas.policy import (
    AgentProposeRequest,
    AgentProposeResponse,
    CityStateSchema,
    CivilianRespondRequest,
    CivilianRespondResponse,
    PolicyApproveRequest,
    PolicyApproveResponse,
    PolicyRejectRequest,
    PolicyRejectResponse,
    PolicyReviseRequest,
)
from schemas.world import CivilianStateSchema

router = APIRouter(prefix="/api", tags=["agent-hitl"])


def _load_json_list(raw: str | None) -> List[Any]:
    try:
        parsed = json.loads(raw or "[]")
        return parsed if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        return []


def _persist_advanced_month(
    db: Session,
    session: GameSession,
    tick: Dict[str, Any],
    *,
    next_hitl_phase: str,
) -> CityStateSchema:
    next_city = tick["city_state"]
    outcome_dict = tick["outcome"]

    new_row = CityState(
        session_id=session.id,
        turn=int(next_city["turn"]),
        treasury=float(next_city["treasury"]),
        vat_rate=float(next_city["vat_rate"]),
        property_tax_rate=float(next_city["property_tax_rate"]),
        subsidy_allocation=float(next_city["subsidy_allocation"]),
        student_living_cost=float(next_city["student_living_cost"]),
        student_kos_cost=float(next_city["student_kos_cost"]),
        student_food_cost=float(next_city["student_food_cost"]),
        student_happiness=float(next_city["student_happiness"]),
        protest_risk=float(next_city["protest_risk"]),
        outcome_json=json.dumps(outcome_dict, ensure_ascii=False) if outcome_dict else None,
    )
    db.add(new_row)

    history = _load_json_list(session.narrative_history_json)
    if outcome_dict:
        history.append(
            {
                "turn": session.current_turn,
                "headline": outcome_dict.get("headline", ""),
                "narrative": outcome_dict.get("narrative", ""),
            }
        )

    session.current_turn = int(tick["current_turn"])
    session.status = str(tick["status"])
    session.hitl_phase = next_hitl_phase
    session.balance_score = float(tick["balance_score"])
    session.badges_json = json.dumps(tick["badges"], ensure_ascii=False)
    session.world_json = json.dumps(tick["world"], ensure_ascii=False)
    session.civilian_json = json.dumps(tick["civilian_state"], ensure_ascii=False)
    session.narrative_history_json = json.dumps(history[-8:], ensure_ascii=False)

    db.commit()
    db.refresh(session)
    db.refresh(new_row)

    return CityStateSchema(**_city_row_to_dict(new_row))


@router.post("/agent/propose", response_model=AgentProposeResponse)
def propose_policy(
    payload: AgentProposeRequest,
    db: Session = Depends(get_db),
) -> AgentProposeResponse:
    """Run Dewan Penasihat AI tool-calling loop, log steps to `turn_history`/`agent_logs`, and create
    a `pending_approval` proposal gated by a cryptographic `approval_token`."""
    if is_supabase_enabled():
        bundle = fetch_session_bundle_from_supabase(payload.session_id)
        if bundle is None:
            raise HTTPException(status_code=404, detail=f"Session '{payload.session_id}' tidak ditemukan.")
        s_row = bundle["session"]
        if s_row.get("status") != GameStatus.ACTIVE.value:
            raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
        if s_row.get("role") != RoleMode.GOVERNMENT.value:
            raise HTTPException(status_code=403, detail="Usulan kebijakan Dewan AI hanya untuk POV Pemerintah.")

        result = create_policy_proposal(
            db,
            session_id=payload.session_id,
            user_goal=payload.user_goal,
            parent_proposal_id=payload.revision_of_proposal_id,
        )
        return AgentProposeResponse(**result)

    session = _load_session_or_404(db, payload.session_id)
    if session.status != GameStatus.ACTIVE.value:
        raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
    if session.role != RoleMode.GOVERNMENT.value:
        raise HTTPException(status_code=403, detail="Usulan kebijakan Dewan AI hanya untuk POV Pemerintah.")

    result = create_policy_proposal(
        db,
        session_id=session.id,
        user_goal=payload.user_goal,
        parent_proposal_id=payload.revision_of_proposal_id,
    )
    session.hitl_phase = "pending_approval"
    db.commit()

    return AgentProposeResponse(**result)


@router.post("/policy/approve", response_model=PolicyApproveResponse)
def approve_policy(
    payload: PolicyApproveRequest,
    db: Session = Depends(get_db),
) -> PolicyApproveResponse:
    """Hard HITL Approval Gate: rejects with 403 Forbidden unless the exact
    `approval_token` generated for `proposal_id` is submitted, then runs the
    AI World Director and advances the fiscal month."""
    if is_supabase_enabled():
        prop_row = fetch_proposal_from_supabase(payload.proposal_id)
        if prop_row is None:
            raise HTTPException(status_code=404, detail="Usulan kebijakan tidak ditemukan.")

        submitted_token = (payload.approval_token or "").strip()
        stored_token = str(prop_row.get("approval_token") or "")
        if not submitted_token or not stored_token or not secrets.compare_digest(stored_token, submitted_token):
            raise HTTPException(
                status_code=403,
                detail="Approval token tidak valid. Kebijakan ditolak oleh Hard HITL Gate.",
            )

        if prop_row.get("status") != "pending_approval":
            raise HTTPException(
                status_code=400,
                detail=f"Usulan ini sudah berstatus '{prop_row.get('status')}' dan tidak bisa disetujui ulang.",
            )

        session_id = str(prop_row["session_id"])
        bundle = fetch_session_bundle_from_supabase(session_id)
        if bundle is None:
            raise HTTPException(status_code=404, detail=f"Session '{session_id}' tidak ditemukan.")
        s_row = bundle["session"]
        if s_row.get("status") != GameStatus.ACTIVE.value:
            raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")

        city_dict = dict(s_row.get("city_state") or INITIAL_CITY_STATE)
        world_dict = {"grid_size": 20, "clusters": bundle["clusters"] or create_initial_world()["clusters"]}
        civ_dict = dict(INITIAL_CIVILIAN_STATE)
        civ_dict.update(s_row.get("student_wallet") or {})
        pol = prop_row.get("proposed_policy") or {}
        p_vat = float(pol.get("vat_rate", city_dict["vat_rate"]))
        p_prop = float(pol.get("property_tax_rate", city_dict["property_tax_rate"]))
        p_sub = float(pol.get("subsidy_allocation", city_dict["subsidy_allocation"]))
        cur_turn = int(s_row.get("current_turn") or 1)

        outcome_schema, director_mode = generate_world_outcome(
            db,
            session_id=session_id,
            role=RoleMode.GOVERNMENT.value,
            vat_rate=p_vat,
            property_tax_rate=p_prop,
            subsidy_allocation=p_sub,
            civilian_state=civ_dict,
            player_action_label=f"APPROVE: {prop_row.get('user_goal', '')}",
            recent_history=bundle.get("narrative_history", []),
        )

        tick = advance_month(
            role=RoleMode.GOVERNMENT,
            game_mode=GameMode(s_row.get("game_mode") or GameMode.CAMPAIGN.value),
            current_turn=cur_turn,
            city_state=city_dict,
            civilian_state=civ_dict,
            world=world_dict,
            vat_rate=p_vat,
            property_tax_rate=p_prop,
            subsidy_allocation=p_sub,
            raw_outcome=outcome_schema.model_dump(),
            existing_badges=list(s_row.get("badges") or []),
        )

        persist_advanced_month_in_supabase(
            session_id=session_id,
            completed_turn=cur_turn,
            tick=tick,
            next_hitl_phase="ready",
            approved_proposal_id=payload.proposal_id,
            prev_clusters=world_dict["clusters"],
            intent_text=str(prop_row.get("user_goal") or ""),
            copilot_overridden=bool(prop_row.get("copilot_overridden", False)),
        )
        saved_city = CityStateSchema(**{k: tick["city_state"][k] for k in CityStateSchema.model_fields})

        return PolicyApproveResponse(
            status="approved",
            mode=director_mode,  # type: ignore[arg-type]
            game_status=GameStatus(tick["status"]),
            hitl_phase="ready",
            current_turn=int(tick["current_turn"]),
            balance_score=float(tick["balance_score"]),
            badges=tick["badges"],
            city_state=saved_city,
            civilian_state=CivilianStateSchema(**tick["civilian_state"]),
            world=_build_world_schema(tick["world"], saved_city.model_dump()),
            outcome=outcome_schema,
        )

    proposal = (
        db.query(PolicyProposal)
        .filter(PolicyProposal.id == payload.proposal_id)
        .first()
    )
    if proposal is None:
        raise HTTPException(status_code=404, detail="Usulan kebijakan tidak ditemukan.")

    submitted_token = (payload.approval_token or "").strip()
    if not submitted_token or not secrets.compare_digest(proposal.approval_token, submitted_token):
        raise HTTPException(
            status_code=403,
            detail="Approval token tidak valid. Kebijakan ditolak oleh Hard HITL Gate.",
        )

    if proposal.status != "pending_approval":
        raise HTTPException(
            status_code=400,
            detail=f"Usulan ini sudah berstatus '{proposal.status}' dan tidak bisa disetujui ulang.",
        )

    session = _load_session_or_404(db, proposal.session_id)
    if session.status != GameStatus.ACTIVE.value:
        raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")

    latest_row = _latest_city_row(db, session.id)
    city_dict = _city_row_to_dict(latest_row)
    world_dict = _ensure_world_dict(session)
    civ_dict = _ensure_civilian_dict(session)
    existing_badges = _load_json_list(session.badges_json)
    recent_history = _load_json_list(session.narrative_history_json)

    outcome_schema, director_mode = generate_world_outcome(
        db,
        session_id=session.id,
        role=RoleMode.GOVERNMENT.value,
        vat_rate=proposal.proposed_vat_rate,
        property_tax_rate=proposal.proposed_property_tax_rate,
        subsidy_allocation=proposal.proposed_subsidy,
        civilian_state=civ_dict,
        player_action_label=f"APPROVE: {proposal.user_goal}",
        recent_history=recent_history,
    )

    tick = advance_month(
        role=RoleMode.GOVERNMENT,
        game_mode=GameMode(session.game_mode or GameMode.CAMPAIGN.value),
        current_turn=session.current_turn,
        city_state=city_dict,
        civilian_state=civ_dict,
        world=world_dict,
        vat_rate=proposal.proposed_vat_rate,
        property_tax_rate=proposal.proposed_property_tax_rate,
        subsidy_allocation=proposal.proposed_subsidy,
        raw_outcome=outcome_schema.model_dump(),
        existing_badges=existing_badges,
    )

    proposal.status = "approved"
    saved_city_schema = _persist_advanced_month(
        db,
        session,
        tick,
        next_hitl_phase="ready",
    )

    return PolicyApproveResponse(
        status="approved",
        mode=director_mode,  # type: ignore[arg-type]
        game_status=GameStatus(tick["status"]),
        hitl_phase="ready",
        current_turn=int(tick["current_turn"]),
        balance_score=float(tick["balance_score"]),
        badges=tick["badges"],
        city_state=saved_city_schema,
        civilian_state=CivilianStateSchema(**tick["civilian_state"]),
        world=_build_world_schema(tick["world"], saved_city_schema.model_dump()),
        outcome=outcome_schema,
    )


@router.post("/policy/revise", response_model=AgentProposeResponse)
def revise_policy(
    payload: PolicyReviseRequest,
    db: Session = Depends(get_db),
) -> AgentProposeResponse:
    """Mark the pending proposal as `revised` and immediately generate a conditioned
    re-proposal honoring the Mayor's `revision_notes`."""
    if is_supabase_enabled():
        prop_row = fetch_proposal_from_supabase(payload.proposal_id)
        if prop_row is None:
            raise HTTPException(status_code=404, detail="Usulan kebijakan tidak ditemukan.")
        if prop_row.get("status") != "pending_approval":
            raise HTTPException(
                status_code=400,
                detail=f"Hanya usulan 'pending_approval' yang bisa direvisi (status saat ini: {prop_row.get('status')}).",
            )
        session_id = str(prop_row["session_id"])
        update_proposal_status_in_supabase(
            payload.proposal_id,
            status="revised",
            revision_notes=payload.revision_notes,
        )
        result = create_policy_proposal(
            db,
            session_id=session_id,
            user_goal=str(prop_row.get("user_goal") or "Revisi kebijakan fiskal"),
            revision_notes=payload.revision_notes,
            parent_proposal_id=payload.proposal_id,
        )
        return AgentProposeResponse(**result)

    proposal = (
        db.query(PolicyProposal)
        .filter(PolicyProposal.id == payload.proposal_id)
        .first()
    )
    if proposal is None:
        raise HTTPException(status_code=404, detail="Usulan kebijakan tidak ditemukan.")
    if proposal.status != "pending_approval":
        raise HTTPException(
            status_code=400,
            detail=f"Hanya usulan 'pending_approval' yang bisa direvisi (status saat ini: {proposal.status}).",
        )

    session = _load_session_or_404(db, proposal.session_id)
    proposal.status = "revised"
    proposal.revision_notes = payload.revision_notes
    db.flush()

    result = create_policy_proposal(
        db,
        session_id=session.id,
        user_goal=proposal.user_goal,
        revision_notes=payload.revision_notes,
        parent_proposal_id=proposal.id,
    )
    session.hitl_phase = "pending_approval"
    db.commit()

    return AgentProposeResponse(**result)


@router.post("/policy/reject", response_model=PolicyRejectResponse)
def reject_policy(
    payload: PolicyRejectRequest,
    db: Session = Depends(get_db),
) -> PolicyRejectResponse:
    """Reject a pending policy proposal without changing city state or advancing the month."""
    if is_supabase_enabled():
        prop_row = fetch_proposal_from_supabase(payload.proposal_id)
        if prop_row is None:
            raise HTTPException(status_code=404, detail="Usulan kebijakan tidak ditemukan.")
        if prop_row.get("status") != "pending_approval":
            raise HTTPException(
                status_code=400,
                detail=f"Usulan sudah berstatus '{prop_row.get('status')}'.",
            )
        update_proposal_status_in_supabase(
            payload.proposal_id,
            status="rejected",
            session_id=str(prop_row["session_id"]),
            session_hitl_phase="ready",
        )
        return PolicyRejectResponse(status="rejected")

    proposal = (
        db.query(PolicyProposal)
        .filter(PolicyProposal.id == payload.proposal_id)
        .first()
    )
    if proposal is None:
        raise HTTPException(status_code=404, detail="Usulan kebijakan tidak ditemukan.")
    if proposal.status != "pending_approval":
        raise HTTPException(
            status_code=400,
            detail=f"Usulan sudah berstatus '{proposal.status}'.",
        )

    session = _load_session_or_404(db, proposal.session_id)
    proposal.status = "rejected"
    session.hitl_phase = "ready"
    db.commit()

    return PolicyRejectResponse(status="rejected")


@router.post("/civilian/respond", response_model=CivilianRespondResponse)
def civilian_respond(
    payload: CivilianRespondRequest,
    db: Session = Depends(get_db),
) -> CivilianRespondResponse:
    """Civilian POV Hard HITL Decision Gate: applies the player's monthly lifestyle,
    quick civic action, or free-text `custom_action_text`, executes the AI World Director,
    updates wallet & 20x20 clusters, and prepares next month's `pending_decision` policy."""
    if is_supabase_enabled():
        bundle = fetch_session_bundle_from_supabase(payload.session_id)
        if bundle is None:
            raise HTTPException(status_code=404, detail=f"Session '{payload.session_id}' tidak ditemukan.")
        s_row = bundle["session"]
        if s_row.get("status") != GameStatus.ACTIVE.value:
            raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
        if s_row.get("role") != RoleMode.CIVILIAN.value:
            raise HTTPException(status_code=403, detail="Respons warga hanya tersedia di POV Mahasiswa.")

        city_dict = dict(s_row.get("city_state") or INITIAL_CITY_STATE)
        world_dict = {"grid_size": 20, "clusters": bundle["clusters"] or create_initial_world()["clusters"]}
        civ_dict = dict(INITIAL_CIVILIAN_STATE)
        civ_dict.update(s_row.get("student_wallet") or {})
        recent_history = bundle.get("narrative_history", [])
        cur_turn = int(s_row.get("current_turn") or 1)

        civ_dict["meal_plan"] = payload.meal_plan.value
        civ_dict["work_mode"] = payload.work_mode.value
        civ_dict["civic_action"] = payload.civic_action.value
        civ_dict["custom_action_text"] = (payload.custom_action_text or "").strip() or None

        gov_vat = float(civ_dict.get("pending_vat_rate") or city_dict["vat_rate"])
        gov_prop = float(civ_dict.get("pending_property_tax_rate") or city_dict["property_tax_rate"])
        gov_sub = float(civ_dict.get("pending_subsidy_allocation") or city_dict["subsidy_allocation"])

        outcome_schema, director_mode = generate_world_outcome(
            db,
            session_id=payload.session_id,
            role=RoleMode.CIVILIAN.value,
            vat_rate=gov_vat,
            property_tax_rate=gov_prop,
            subsidy_allocation=gov_sub,
            civilian_state=civ_dict,
            player_action_label=payload.civic_action.value,
            custom_action_text=civ_dict["custom_action_text"],
            recent_history=recent_history,
        )

        tick = advance_month(
            role=RoleMode.CIVILIAN,
            game_mode=GameMode(s_row.get("game_mode") or GameMode.CAMPAIGN.value),
            current_turn=cur_turn,
            city_state=city_dict,
            civilian_state=civ_dict,
            world=world_dict,
            vat_rate=gov_vat,
            property_tax_rate=gov_prop,
            subsidy_allocation=gov_sub,
            raw_outcome=outcome_schema.model_dump(),
            existing_badges=list(s_row.get("badges") or []),
        )

        next_phase = "ready"
        if tick["status"] == GameStatus.ACTIVE.value:
            next_phase = "pending_decision"
            next_ann = generate_monthly_gov_announcement(
                tick["city_state"],
                tick["world"]["clusters"],
                next_turn=int(tick["current_turn"]),
                recent_history=recent_history + [{"headline": outcome_schema.headline}],
            )
            tick["civilian_state"]["pending_vat_rate"] = next_ann["vat_rate"]
            tick["civilian_state"]["pending_property_tax_rate"] = next_ann["property_tax_rate"]
            tick["civilian_state"]["pending_subsidy_allocation"] = next_ann["subsidy_allocation"]
            tick["civilian_state"]["last_policy_headline"] = next_ann["headline"]

        persist_advanced_month_in_supabase(
            session_id=payload.session_id,
            completed_turn=cur_turn,
            tick=tick,
            next_hitl_phase=next_phase,
            prev_clusters=world_dict["clusters"],
            intent_text=civ_dict["custom_action_text"] or payload.civic_action.value,
            copilot_overridden=bool(civ_dict["custom_action_text"]),
        )
        saved_city = CityStateSchema(**{k: tick["city_state"][k] for k in CityStateSchema.model_fields})

        return CivilianRespondResponse(
            mode=director_mode,  # type: ignore[arg-type]
            game_status=GameStatus(tick["status"]),
            hitl_phase=next_phase,
            current_turn=int(tick["current_turn"]),
            balance_score=float(tick["balance_score"]),
            badges=tick["badges"],
            city_state=saved_city,
            civilian_state=CivilianStateSchema(**tick["civilian_state"]),
            world=_build_world_schema(tick["world"], saved_city.model_dump()),
            outcome=outcome_schema,
        )

    session = _load_session_or_404(db, payload.session_id)
    if session.status != GameStatus.ACTIVE.value:
        raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
    if session.role != RoleMode.CIVILIAN.value:
        raise HTTPException(status_code=403, detail="Respons warga hanya tersedia di POV Mahasiswa.")

    latest_row = _latest_city_row(db, session.id)
    city_dict = _city_row_to_dict(latest_row)
    world_dict = _ensure_world_dict(session)
    civ_dict = _ensure_civilian_dict(session)
    existing_badges = _load_json_list(session.badges_json)
    recent_history = _load_json_list(session.narrative_history_json)

    civ_dict["meal_plan"] = payload.meal_plan.value
    civ_dict["work_mode"] = payload.work_mode.value
    civ_dict["civic_action"] = payload.civic_action.value
    civ_dict["custom_action_text"] = (payload.custom_action_text or "").strip() or None

    # Use the AI Government's announced pending policy for this month
    gov_vat = float(civ_dict.get("pending_vat_rate") or city_dict["vat_rate"])
    gov_prop = float(civ_dict.get("pending_property_tax_rate") or city_dict["property_tax_rate"])
    gov_sub = float(civ_dict.get("pending_subsidy_allocation") or city_dict["subsidy_allocation"])

    outcome_schema, director_mode = generate_world_outcome(
        db,
        session_id=session.id,
        role=RoleMode.CIVILIAN.value,
        vat_rate=gov_vat,
        property_tax_rate=gov_prop,
        subsidy_allocation=gov_sub,
        civilian_state=civ_dict,
        player_action_label=payload.civic_action.value,
        custom_action_text=civ_dict["custom_action_text"],
        recent_history=recent_history,
    )

    tick = advance_month(
        role=RoleMode.CIVILIAN,
        game_mode=GameMode(session.game_mode or GameMode.CAMPAIGN.value),
        current_turn=session.current_turn,
        city_state=city_dict,
        civilian_state=civ_dict,
        world=world_dict,
        vat_rate=gov_vat,
        property_tax_rate=gov_prop,
        subsidy_allocation=gov_sub,
        raw_outcome=outcome_schema.model_dump(),
        existing_badges=existing_badges,
    )

    # If session continues to a new month, queue next month's `pending_decision` AI Government policy
    next_phase = "ready"
    if tick["status"] == GameStatus.ACTIVE.value:
        next_phase = "pending_decision"
        next_ann = generate_monthly_gov_announcement(
            tick["city_state"],
            tick["world"]["clusters"],
            next_turn=int(tick["current_turn"]),
            recent_history=recent_history + [{"headline": outcome_schema.headline}],
        )
        tick["civilian_state"]["pending_vat_rate"] = next_ann["vat_rate"]
        tick["civilian_state"]["pending_property_tax_rate"] = next_ann["property_tax_rate"]
        tick["civilian_state"]["pending_subsidy_allocation"] = next_ann["subsidy_allocation"]
        tick["civilian_state"]["last_policy_headline"] = next_ann["headline"]

    saved_city_schema = _persist_advanced_month(
        db,
        session,
        tick,
        next_hitl_phase=next_phase,
    )

    return CivilianRespondResponse(
        mode=director_mode,  # type: ignore[arg-type]
        game_status=GameStatus(tick["status"]),
        hitl_phase=next_phase,
        current_turn=int(tick["current_turn"]),
        balance_score=float(tick["balance_score"]),
        badges=tick["badges"],
        city_state=saved_city_schema,
        civilian_state=CivilianStateSchema(**tick["civilian_state"]),
        world=_build_world_schema(tick["world"], saved_city_schema.model_dump()),
        outcome=outcome_schema,
    )
