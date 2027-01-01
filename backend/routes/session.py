from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy.orm import Session

from agents.world_director import generate_monthly_gov_announcement
from core.database import get_db
from core.supabase_store import (
    create_session_in_supabase,
    fetch_session_bundle_from_supabase,
    is_supabase_enabled,
    sync_clusters_and_session_in_supabase,
)
from engine.constants import (
    CAMPAIGN_MAX_TURNS,
    INITIAL_CITY_STATE,
    INITIAL_CIVILIAN_STATE,
    MOVE_KOS_FEE,
    GameMode,
    GameStatus,
    RoleMode,
)
from engine.economy_engine import compute_balance_score, compute_rcp_demand
from engine.world_grid import (
    BuildError,
    apply_build_action,
    create_initial_world,
    relocate_civilian_home,
    total_population,
)
from models.db_models import CityState, GameSession
from schemas.policy import (
    BuildActionResponse,
    CityStateSchema,
    SessionStartRequest,
    SessionStateResponse,
)
from schemas.world import (
    BuildActionRequest,
    CivilianLifestyleRequest,
    CivilianStateSchema,
    ClusterUnitSchema,
    RelocateHomeRequest,
    WorldMapSchema,
)

router = APIRouter(prefix="/api/session", tags=["session"])


def _city_row_to_dict(row: CityState) -> Dict[str, Any]:
    return {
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


def _load_session_or_404(db: Session, session_id: str) -> GameSession:
    session = db.query(GameSession).filter(GameSession.id == session_id).first()
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' tidak ditemukan.")
    return session


def _latest_city_row(db: Session, session_id: str) -> CityState:
    row = (
        db.query(CityState)
        .filter(CityState.session_id == session_id)
        .order_by(CityState.turn.desc(), CityState.id.desc())
        .first()
    )
    if row is None:
        raise HTTPException(status_code=500, detail="Snapshot city_state tidak ditemukan untuk sesi ini.")
    return row


def _ensure_world_dict(session: GameSession) -> Dict[str, Any]:
    try:
        parsed = json.loads(session.world_json or "{}")
    except json.JSONDecodeError:
        parsed = {}
    if not parsed or "clusters" not in parsed:
        parsed = create_initial_world()
    return parsed


def _ensure_civilian_dict(session: GameSession) -> Dict[str, Any]:
    try:
        parsed = json.loads(session.civilian_json or "{}")
    except json.JSONDecodeError:
        parsed = {}
    if not parsed or "home_cluster_id" not in parsed:
        parsed = dict(INITIAL_CIVILIAN_STATE)
    return parsed


def _build_world_schema(world_dict: Dict[str, Any], city_dict: Dict[str, Any]) -> WorldMapSchema:
    clusters = world_dict.get("clusters", [])
    return WorldMapSchema(
        grid_size=int(world_dict.get("grid_size", 20)),
        clusters=[ClusterUnitSchema(**c) for c in clusters],
        population=total_population(clusters),
        demand=compute_rcp_demand(city_dict, clusters),
    )


def _build_supabase_session_response(
    bundle: Dict[str, Any],
    *,
    include_history: bool = False,
) -> SessionStateResponse:
    s = bundle["session"]
    clusters = bundle["clusters"] or create_initial_world()["clusters"]
    city_dict = dict(s.get("city_state") or INITIAL_CITY_STATE)
    civ_dict = dict(INITIAL_CIVILIAN_STATE)
    civ_dict.update(s.get("student_wallet") or {})
    badges = list(s.get("badges") or [])
    game_mode = GameMode(s.get("game_mode") or GameMode.CAMPAIGN.value)
    max_turns = CAMPAIGN_MAX_TURNS if game_mode == GameMode.CAMPAIGN else None
    role_val = RoleMode(s.get("role") or RoleMode.GOVERNMENT.value)

    return SessionStateResponse(
        session_id=str(s["id"]),
        user_id=s.get("user_id"),
        guest_session_id=s.get("guest_session_id"),
        is_guest=not bool(s.get("user_id")),
        city_name=str(s.get("city_name") or "Kota Kampus"),
        role=role_val,
        game_mode=game_mode,
        status=GameStatus(s.get("status") or GameStatus.ACTIVE.value),
        hitl_phase=str(
            s.get("hitl_phase")
            or ("pending_decision" if role_val == RoleMode.CIVILIAN else "ready")
        ),
        current_turn=int(s.get("current_turn") or 1),
        max_turns=max_turns,
        balance_score=float(s.get("balance_score") or 75.0),
        badges=badges,
        city_state=CityStateSchema(**city_dict),
        civilian_state=CivilianStateSchema(**civ_dict),
        world=_build_world_schema({"grid_size": 20, "clusters": clusters}, city_dict),
        history=[CityStateSchema(**h) for h in bundle.get("history_states", [])]
        if include_history
        else [],
    )


def build_session_response(
    db: Session,
    session: GameSession,
    *,
    include_history: bool = False,
) -> SessionStateResponse:
    rows: List[CityState] = (
        db.query(CityState)
        .filter(CityState.session_id == session.id)
        .order_by(CityState.turn.asc(), CityState.id.asc())
        .all()
    )
    if not rows:
        raise HTTPException(status_code=500, detail="Snapshot city_state kosong.")

    latest_dict = _city_row_to_dict(rows[-1])
    world_dict = _ensure_world_dict(session)
    civ_dict = _ensure_civilian_dict(session)

    try:
        badges = json.loads(session.badges_json or "[]")
    except json.JSONDecodeError:
        badges = []

    game_mode = GameMode(session.game_mode or GameMode.CAMPAIGN.value)
    max_turns = CAMPAIGN_MAX_TURNS if game_mode == GameMode.CAMPAIGN else None

    return SessionStateResponse(
        session_id=session.id,
        user_id=session.user_id,
        guest_session_id=session.guest_session_id,
        is_guest=not bool(session.user_id),
        city_name=session.city_name,
        role=RoleMode(session.role or RoleMode.GOVERNMENT.value),
        game_mode=game_mode,
        status=GameStatus(session.status or GameStatus.ACTIVE.value),
        hitl_phase=session.hitl_phase or ("pending_decision" if session.role == RoleMode.CIVILIAN.value else "ready"),
        current_turn=session.current_turn,
        max_turns=max_turns,
        balance_score=session.balance_score,
        badges=badges,
        city_state=CityStateSchema(**latest_dict),
        civilian_state=CivilianStateSchema(**civ_dict),
        world=_build_world_schema(world_dict, latest_dict),
        history=[CityStateSchema(**_city_row_to_dict(r)) for r in rows] if include_history else [],
    )


@router.post("/start", response_model=SessionStateResponse)
def start_session(
    payload: Optional[SessionStartRequest] = Body(default=None),
    db: Session = Depends(get_db),
) -> SessionStateResponse:
    """Create a new 12-month Campaign (or Sandbox) session for either Government or Civilian POV,
    seed the 20x20 starting city and Turn-1 CityState snapshot, and persist to DB
    (supports both authenticated `user_id` and Guest/Judge Mode `user_id=None` + `guest_session_id`)."""
    req = payload or SessionStartRequest()
    initial_world = create_initial_world()
    initial_civ = dict(INITIAL_CIVILIAN_STATE)
    initial_score = compute_balance_score(
        INITIAL_CITY_STATE["treasury"],
        INITIAL_CITY_STATE["student_happiness"],
    )

    hitl_phase = "ready"
    if req.role == RoleMode.CIVILIAN:
        hitl_phase = "pending_decision"
        ann = generate_monthly_gov_announcement(
            INITIAL_CITY_STATE,
            initial_world["clusters"],
            next_turn=1,
        )
        initial_civ["pending_vat_rate"] = ann["vat_rate"]
        initial_civ["pending_property_tax_rate"] = ann["property_tax_rate"]
        initial_civ["pending_subsidy_allocation"] = ann["subsidy_allocation"]
        initial_civ["last_policy_headline"] = ann["headline"]

    clean_user_id = (req.user_id or "").strip() or None
    clean_guest_id = (req.guest_session_id or "").strip() or None

    if is_supabase_enabled():
        bundle = create_session_in_supabase(
            user_id=clean_user_id,
            guest_session_id=clean_guest_id,
            city_name=req.city_name,
            role=req.role.value,
            game_mode=req.game_mode.value,
            status=GameStatus.ACTIVE.value,
            hitl_phase=hitl_phase,
            balance_score=initial_score,
            city_state=dict(INITIAL_CITY_STATE),
            student_wallet=initial_civ,
            clusters=initial_world["clusters"],
        )
        return _build_supabase_session_response(bundle, include_history=True)

    session = GameSession(
        user_id=clean_user_id,
        guest_session_id=clean_guest_id,
        city_name=req.city_name,
        role=req.role.value,
        game_mode=req.game_mode.value,
        status=GameStatus.ACTIVE.value,
        hitl_phase=hitl_phase,
        current_turn=1,
        balance_score=initial_score,
        badges_json="[]",
        world_json=json.dumps(initial_world, ensure_ascii=False),
        civilian_json=json.dumps(initial_civ, ensure_ascii=False),
        narrative_history_json="[]",
    )
    db.add(session)
    db.flush()

    turn1 = CityState(
        session_id=session.id,
        turn=INITIAL_CITY_STATE["turn"],
        treasury=INITIAL_CITY_STATE["treasury"],
        vat_rate=INITIAL_CITY_STATE["vat_rate"],
        property_tax_rate=INITIAL_CITY_STATE["property_tax_rate"],
        subsidy_allocation=INITIAL_CITY_STATE["subsidy_allocation"],
        student_living_cost=INITIAL_CITY_STATE["student_living_cost"],
        student_kos_cost=INITIAL_CITY_STATE["student_kos_cost"],
        student_food_cost=INITIAL_CITY_STATE["student_food_cost"],
        student_happiness=INITIAL_CITY_STATE["student_happiness"],
        protest_risk=INITIAL_CITY_STATE["protest_risk"],
    )
    db.add(turn1)
    db.commit()
    db.refresh(session)

    return build_session_response(db, session, include_history=True)


@router.get("/{session_id}", response_model=SessionStateResponse)
def get_session(
    session_id: str,
    db: Session = Depends(get_db),
) -> SessionStateResponse:
    """Restore an active or completed session with its 20x20 world, civilian wallet, and turn history."""
    if is_supabase_enabled():
        bundle = fetch_session_bundle_from_supabase(session_id, include_history=True)
        if bundle is None:
            raise HTTPException(status_code=404, detail=f"Session '{session_id}' tidak ditemukan.")
        return _build_supabase_session_response(bundle, include_history=True)

    session = _load_session_or_404(db, session_id)
    return build_session_response(db, session, include_history=True)


@router.post("/{session_id}/build", response_model=BuildActionResponse)
def build_on_grid(
    session_id: str,
    payload: BuildActionRequest,
    db: Session = Depends(get_db),
) -> BuildActionResponse:
    """Execute a Government POV TheoTown build/zoning/bulldoze tool on the 20x20 map
    and persist the updated treasury and world clusters."""
    if is_supabase_enabled():
        bundle = fetch_session_bundle_from_supabase(session_id)
        if bundle is None:
            raise HTTPException(status_code=404, detail=f"Session '{session_id}' tidak ditemukan.")
        s_row = bundle["session"]
        if s_row.get("status") != GameStatus.ACTIVE.value:
            raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
        if s_row.get("role") != RoleMode.GOVERNMENT.value:
            raise HTTPException(status_code=403, detail="Pembangunan zona hanya tersedia di POV Pemerintah.")

        city_dict = dict(s_row.get("city_state") or INITIAL_CITY_STATE)
        prev_clusters = bundle["clusters"] or create_initial_world()["clusters"]
        world_dict = {"grid_size": 20, "clusters": prev_clusters}
        prev_ids = {str(c["id"]) for c in prev_clusters}

        try:
            next_world, next_city, affected = apply_build_action(
                world_dict,
                city_dict,
                tool=payload.tool,
                col=payload.col,
                row=payload.row,
                custom_name=payload.custom_name,
            )
        except BuildError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        next_ids = {str(c["id"]) for c in next_world["clusters"]}
        removed = next(iter(prev_ids - next_ids), None)
        new_score = compute_balance_score(next_city["treasury"], next_city["student_happiness"])

        sync_clusters_and_session_in_supabase(
            session_id,
            session_patch={"city_state": next_city, "balance_score": new_score},
            clusters=next_world["clusters"],
            deleted_cluster_id=removed,
        )
        return BuildActionResponse(
            session_id=session_id,
            treasury=next_city["treasury"],
            affected_cluster=ClusterUnitSchema(**affected) if affected else None,
            city_state=CityStateSchema(**next_city),
            world=_build_world_schema(next_world, next_city),
        )

    session = _load_session_or_404(db, session_id)
    if session.status != GameStatus.ACTIVE.value:
        raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
    if session.role != RoleMode.GOVERNMENT.value:
        raise HTTPException(status_code=403, detail="Pembangunan zona hanya tersedia di POV Pemerintah.")

    latest_row = _latest_city_row(db, session.id)
    city_dict = _city_row_to_dict(latest_row)
    world_dict = _ensure_world_dict(session)

    try:
        next_world, next_city, affected = apply_build_action(
            world_dict,
            city_dict,
            tool=payload.tool,
            col=payload.col,
            row=payload.row,
            custom_name=payload.custom_name,
        )
    except BuildError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    latest_row.treasury = next_city["treasury"]
    session.world_json = json.dumps(next_world, ensure_ascii=False)
    session.balance_score = compute_balance_score(next_city["treasury"], next_city["student_happiness"])
    db.commit()

    updated_city = _city_row_to_dict(latest_row)
    return BuildActionResponse(
        session_id=session.id,
        treasury=updated_city["treasury"],
        affected_cluster=ClusterUnitSchema(**affected) if affected else None,
        city_state=CityStateSchema(**updated_city),
        world=_build_world_schema(next_world, updated_city),
    )


@router.post("/{session_id}/relocate", response_model=SessionStateResponse)
def relocate_home(
    session_id: str,
    payload: RelocateHomeRequest,
    db: Session = Depends(get_db),
) -> SessionStateResponse:
    """Move the Civilian POV player to another Kosan cluster (Rp250.000 moving fee)."""
    if is_supabase_enabled():
        bundle = fetch_session_bundle_from_supabase(session_id, include_history=True)
        if bundle is None:
            raise HTTPException(status_code=404, detail=f"Session '{session_id}' tidak ditemukan.")
        s_row = bundle["session"]
        if s_row.get("status") != GameStatus.ACTIVE.value:
            raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
        if s_row.get("role") != RoleMode.CIVILIAN.value:
            raise HTTPException(status_code=403, detail="Pindah kos hanya tersedia di POV Mahasiswa.")

        world_dict = {"grid_size": 20, "clusters": bundle["clusters"] or create_initial_world()["clusters"]}
        civ_dict = dict(INITIAL_CIVILIAN_STATE)
        civ_dict.update(s_row.get("student_wallet") or {})

        try:
            next_world, next_civ = relocate_civilian_home(
                world_dict,
                civ_dict,
                target_cluster_id=payload.target_cluster_id,
                move_fee=MOVE_KOS_FEE,
            )
        except BuildError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        sync_clusters_and_session_in_supabase(
            session_id,
            session_patch={"student_wallet": next_civ},
            clusters=next_world["clusters"],
        )
        bundle["session"]["student_wallet"] = next_civ
        bundle["clusters"] = next_world["clusters"]
        return _build_supabase_session_response(bundle, include_history=True)

    session = _load_session_or_404(db, session_id)
    if session.status != GameStatus.ACTIVE.value:
        raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")
    if session.role != RoleMode.CIVILIAN.value:
        raise HTTPException(status_code=403, detail="Pindah kos hanya tersedia di POV Mahasiswa.")

    world_dict = _ensure_world_dict(session)
    civ_dict = _ensure_civilian_dict(session)

    try:
        next_world, next_civ = relocate_civilian_home(
            world_dict,
            civ_dict,
            target_cluster_id=payload.target_cluster_id,
            move_fee=MOVE_KOS_FEE,
        )
    except BuildError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    session.world_json = json.dumps(next_world, ensure_ascii=False)
    session.civilian_json = json.dumps(next_civ, ensure_ascii=False)
    db.commit()
    db.refresh(session)
    return build_session_response(db, session, include_history=True)


@router.patch("/{session_id}/civilian", response_model=SessionStateResponse)
def update_civilian_lifestyle(
    session_id: str,
    payload: CivilianLifestyleRequest,
    db: Session = Depends(get_db),
) -> SessionStateResponse:
    """Update Civilian POV monthly meal plan (`HEMAT`/`NORMAL`/`NYAMAN`) or work mode (`KULIAH`/`PART_TIME`)
    prior to submitting the monthly HITL response."""
    if is_supabase_enabled():
        bundle = fetch_session_bundle_from_supabase(session_id, include_history=True)
        if bundle is None:
            raise HTTPException(status_code=404, detail=f"Session '{session_id}' tidak ditemukan.")
        s_row = bundle["session"]
        if s_row.get("status") != GameStatus.ACTIVE.value:
            raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")

        civ_dict = dict(INITIAL_CIVILIAN_STATE)
        civ_dict.update(s_row.get("student_wallet") or {})
        if payload.meal_plan is not None:
            civ_dict["meal_plan"] = payload.meal_plan.value
        if payload.work_mode is not None:
            civ_dict["work_mode"] = payload.work_mode.value

        sync_clusters_and_session_in_supabase(
            session_id,
            session_patch={"student_wallet": civ_dict},
        )
        bundle["session"]["student_wallet"] = civ_dict
        return _build_supabase_session_response(bundle, include_history=True)

    session = _load_session_or_404(db, session_id)
    if session.status != GameStatus.ACTIVE.value:
        raise HTTPException(status_code=400, detail="Sesi permainan sudah berakhir.")

    civ_dict = _ensure_civilian_dict(session)
    if payload.meal_plan is not None:
        civ_dict["meal_plan"] = payload.meal_plan.value
    if payload.work_mode is not None:
        civ_dict["work_mode"] = payload.work_mode.value

    session.civilian_json = json.dumps(civ_dict, ensure_ascii=False)
    db.commit()
    db.refresh(session)
    return build_session_response(db, session, include_history=True)
