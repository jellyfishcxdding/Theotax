from __future__ import annotations

import json
import re
import secrets
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from types import SimpleNamespace

from agents.tools import evaluate_protest_risk, get_current_city_state, run_tax_scenario
from core.config import settings
from core.supabase_store import (
    create_proposal_in_supabase,
    fetch_proposal_from_supabase,
    is_supabase_enabled,
)
from engine.constants import PROP_TAX_MAX, PROP_TAX_MIN, SUBSIDY_MAX, SUBSIDY_MIN, VAT_MAX, VAT_MIN
from engine.economy_engine import clamp
from models.db_models import AgentLog, PolicyProposal


def _has_real_gemini_key() -> bool:
    return settings.has_gemini_key


def _extract_explicit_numbers(text: str) -> Dict[str, float]:
    """Extract optional explicit numbers from a goal or revision prompt (e.g. 'PPN 14%', 'subsidi 220')."""
    out: Dict[str, float] = {}
    low = text.lower()
    vat_m = re.search(r"ppn\s*(?:jadi|=|ke|:)?\s*(\d+(?:\.\d+)?)", low)
    if vat_m:
        out["vat"] = clamp(float(vat_m.group(1)), VAT_MIN, VAT_MAX)
    prop_m = re.search(r"pajak\s*(?:kos|properti)\s*(?:jadi|=|ke|:)?\s*(\d+(?:\.\d+)?)", low)
    if prop_m:
        out["prop"] = clamp(float(prop_m.group(1)), PROP_TAX_MIN, PROP_TAX_MAX)
    sub_m = re.search(r"subsidi\s*(?:jadi|=|ke|:)?\s*(?:rp\s*)?(\d+(?:\.\d+)?)", low)
    if sub_m:
        out["sub"] = clamp(float(sub_m.group(1)), SUBSIDY_MIN, SUBSIDY_MAX)
    return out


def _plan_candidate_rates(
    current_city: Dict[str, Any],
    goal: str,
    revision_notes: Optional[str] = None,
    prior_proposal: Optional[PolicyProposal] = None,
) -> Tuple[float, float, float, str]:
    """Goal- & revision-aware deterministic policy planner used by fallback mode
    (and as a sanity bound if LLM stops without calling tools)."""
    combined = f"{goal} {revision_notes or ''}".lower()
    cur_vat = float(current_city["vat_rate"])
    cur_prop = float(current_city["property_tax_rate"])
    cur_sub = float(current_city["subsidy_allocation"])

    if prior_proposal is not None and revision_notes:
        base_vat = float(prior_proposal.proposed_vat_rate)
        base_prop = float(prior_proposal.proposed_property_tax_rate)
        base_sub = float(prior_proposal.proposed_subsidy)
    else:
        base_vat, base_prop, base_sub = cur_vat, cur_prop, cur_sub

    strategy = "balanced"
    if any(k in combined for k in ("agresif", "high-risk", "high risk", "maksimal", "pajak tinggi", "genjot kas", "naikkan semua")):
        vat = clamp(cur_vat + 6.0, VAT_MIN, VAT_MAX)
        prop = clamp(cur_prop + 6.0, PROP_TAX_MIN, PROP_TAX_MAX)
        sub = clamp(cur_sub - 60.0, SUBSIDY_MIN, SUBSIDY_MAX)
        strategy = "high_revenue"
    elif any(k in combined for k in ("pro-mahasiswa", "pro mahasiswa", "ringankan", "murah", "welfare", "subsidi tinggi", "redam demo", "turunkan pajak")):
        vat = clamp(cur_vat - 2.0, VAT_MIN, VAT_MAX)
        prop = clamp(cur_prop - 1.5, PROP_TAX_MIN, PROP_TAX_MAX)
        sub = clamp(cur_sub + 80.0, SUBSIDY_MIN, SUBSIDY_MAX)
        strategy = "pro_student"
    else:
        # Balanced / Safe fiscal surplus without triggering high protest
        vat = clamp(cur_vat + 1.0, VAT_MIN, VAT_MAX)
        prop = clamp(cur_prop + 1.0, PROP_TAX_MIN, PROP_TAX_MAX)
        sub = clamp(cur_sub - 10.0 if float(current_city["protest_risk"]) < 38 else cur_sub + 20.0, SUBSIDY_MIN, SUBSIDY_MAX)
        strategy = "safe_balanced"

    # Apply revision constraints naturally
    if revision_notes:
        rev_low = revision_notes.lower()
        vat, prop, sub = base_vat, base_prop, base_sub
        if "jangan naikkan pajak kos" in rev_low or "pajak kos tetap" in rev_low or "turunkan pajak kos" in rev_low:
            prop = min(cur_prop, base_prop - 1.0 if "turunkan" in rev_low else cur_prop)
            if "ppn" in rev_low:
                vat = clamp(base_vat + 1.5, VAT_MIN, VAT_MAX)
        if "jangan naikkan ppn" in rev_low or "ppn tetap" in rev_low or "turunkan ppn" in rev_low:
            vat = min(cur_vat, base_vat - 1.5 if "turunkan" in rev_low else cur_vat)
        if "tambah subsidi" in rev_low or "naikkan subsidi" in rev_low:
            sub = clamp(base_sub + 50.0, SUBSIDY_MIN, SUBSIDY_MAX)
        if "potong subsidi" in rev_low or "kurangi subsidi" in rev_low:
            sub = clamp(base_sub - 40.0, SUBSIDY_MIN, SUBSIDY_MAX)
        if "lebih aman" in rev_low or "turunkan risiko" in rev_low:
            vat = clamp(base_vat - 2.0, VAT_MIN, VAT_MAX)
            prop = clamp(base_prop - 2.0, PROP_TAX_MIN, PROP_TAX_MAX)
            sub = clamp(base_sub + 40.0, SUBSIDY_MIN, SUBSIDY_MAX)

    explicit = _extract_explicit_numbers(revision_notes if revision_notes else goal)
    if "vat" in explicit:
        vat = explicit["vat"]
    if "prop" in explicit:
        prop = explicit["prop"]
    if "sub" in explicit:
        sub = explicit["sub"]

    return round(vat, 1), round(prop, 1), round(sub, 1), strategy


def _run_gemini_advisor(
    db: Session,
    session_id: str,
    user_goal: str,
    revision_notes: Optional[str],
    prior_proposal: Optional[PolicyProposal],
) -> Tuple[Dict[str, Any], str, List[Dict[str, Any]]]:
    """Execute Gemini 2.5 Flash function-calling loop over `tools.py`."""
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())

    fn_declarations = [
        types.FunctionDeclaration(
            name="get_current_city_state",
            description="Ambil kondisi terkini Kota Kampus (kas, tarif pajak aktif, biaya hidup mahasiswa, risiko demo, dan ringkasan klaster peta 20x20).",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={},
            ),
        ),
        types.FunctionDeclaration(
            name="run_tax_scenario",
            description="Simulasikan dampak deterministik tarif PPN (5-25%), Pajak Kos/Properti (1-20%), dan Subsidi (0-500 juta Rp) untuk bulan depan.",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "vat_rate": types.Schema(type=types.Type.NUMBER, description="Tarif PPN dalam persen (5.0 - 25.0)"),
                    "property_tax_rate": types.Schema(type=types.Type.NUMBER, description="Tarif Pajak Kos/Properti dalam persen (1.0 - 20.0)"),
                    "subsidy": types.Schema(type=types.Type.NUMBER, description="Alokasi subsidi bulanan dalam juta Rupiah (0.0 - 500.0)"),
                },
                required=["vat_rate", "property_tax_rate", "subsidy"],
            ),
        ),
        types.FunctionDeclaration(
            name="evaluate_protest_risk",
            description="Evaluasi tingkat risiko demo mahasiswa (LOW/MEDIUM/HIGH) dari indeks biaya hidup dan tingkat kepuasan.",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "living_cost": types.Schema(type=types.Type.NUMBER, description="Projected student_living_cost index"),
                    "happiness": types.Schema(type=types.Type.NUMBER, description="Projected student_happiness (0-100)"),
                },
                required=["living_cost", "happiness"],
            ),
        ),
    ]

    prior_context = ""
    if prior_proposal is not None and revision_notes:
        prior_context = (
            f"\nUsulan sebelumnya: PPN={prior_proposal.proposed_vat_rate}%, "
            f"Pajak Kos={prior_proposal.proposed_property_tax_rate}%, "
            f"Subsidi=Rp{prior_proposal.proposed_subsidy} jt. "
            f"Catatan revisi Wali Kota yang WAJIB dipatuhi: {revision_notes}"
        )

    system_instruction = (
        "Kamu adalah Dewan Penasihat AI Kota Kampus (TheoTax). "
        "Tugasmu membantu Wali Kota menyusun rekomendasi PPN, Pajak Kos/Properti, dan Subsidi.\n"
        "ATURAN WAJIB:\n"
        "1. Panggil `get_current_city_state` terlebih dahulu.\n"
        "2. Panggil `run_tax_scenario` (boleh lebih dari 1 skenario) untuk menguji angka riil, jangan mengarang angka.\n"
        "3. Panggil `evaluate_protest_risk` pada skenario terbaik pilihanmu.\n"
        "4. Akhiri dengan ringkasan bahasa Indonesia yang lugas (2-3 kalimat, gaya natural mahasiswa/kota kampus, TANPA karakter em-dash) menjelaskan trade-off Kas Kota vs uang kos & harga makan warteg."
    )

    steps: List[Dict[str, Any]] = [
        {
            "step_type": "DECOMPOSE",
            "tool_name": None,
            "detail": {
                "goal": user_goal,
                "revision_notes": revision_notes,
                "subtasks": [
                    "Periksa kondisi kas kota & klaster 20x20 saat ini",
                    "Uji skenario tarif PPN, pajak kos, dan subsidi di mesin ekonomi",
                    "Evaluasi risiko demo mahasiswa sebelum mengajukan ke HITL Gate",
                ],
            },
        }
    ]

    contents: List[types.Content] = [
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=f"Target Wali Kota: {user_goal}{prior_context}")],
        )
    ]

    last_scenario: Optional[Dict[str, Any]] = None
    final_summary = ""

    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        tools=[types.Tool(function_declarations=fn_declarations)],
        temperature=0.35,
        http_options=types.HttpOptions(timeout=18000),
    )

    for _ in range(5):
        resp = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=contents,
            config=config,
        )
        candidate = resp.candidates[0] if resp.candidates else None
        if candidate is None or candidate.content is None:
            break

        contents.append(candidate.content)
        fn_calls = [p.function_call for p in (candidate.content.parts or []) if p.function_call]

        if not fn_calls:
            text_parts = [p.text for p in (candidate.content.parts or []) if p.text]
            final_summary = " ".join(t.strip() for t in text_parts if t).replace("—", ", ")
            break

        response_parts: List[types.Part] = []
        for fc in fn_calls:
            fname = fc.name
            fargs = dict(fc.args or {})
            steps.append(
                {
                    "step_type": "TOOL_CALL",
                    "tool_name": fname,
                    "detail": {"arguments": fargs},
                }
            )

            if fname == "get_current_city_state":
                result = get_current_city_state(db, session_id)
            elif fname == "run_tax_scenario":
                result = run_tax_scenario(
                    db,
                    session_id,
                    vat_rate=float(fargs.get("vat_rate", 11.0)),
                    property_tax_rate=float(fargs.get("property_tax_rate", 5.0)),
                    subsidy=float(fargs.get("subsidy", 150.0)),
                )
                last_scenario = result
            elif fname == "evaluate_protest_risk":
                result = evaluate_protest_risk(
                    living_cost=float(fargs.get("living_cost", 100.0)),
                    happiness=float(fargs.get("happiness", 72.0)),
                )
            else:
                result = {"error": f"Unknown tool {fname}"}

            steps.append(
                {
                    "step_type": "TOOL_RESULT",
                    "tool_name": fname,
                    "detail": result,
                }
            )
            response_parts.append(
                types.Part.from_function_response(name=fname, response={"result": result})
            )

        contents.append(types.Content(role="user", parts=response_parts))

    if last_scenario is None:
        raise RuntimeError("Gemini completed without invoking run_tax_scenario.")

    if not final_summary:
        final_summary = (
            f"Usulan PPN {last_scenario['vat_rate']:.0f}%, pajak kos {last_scenario['property_tax_rate']:.0f}%, "
            f"dan subsidi Rp{last_scenario['subsidy_allocation']:.0f} jt membawa proyeksi kas ke "
            f"Rp{last_scenario['treasury']:.0f} jt dengan risiko demo {last_scenario['protest_risk']:.0f}% ({last_scenario['risk_level']})."
        )

    return last_scenario, final_summary, steps


def _run_deterministic_advisor(
    db: Session,
    session_id: str,
    user_goal: str,
    revision_notes: Optional[str],
    prior_proposal: Optional[PolicyProposal],
) -> Tuple[Dict[str, Any], str, List[Dict[str, Any]]]:
    """Zero-crash deterministic fallback that still invokes the real Python tools in `tools.py`."""
    steps: List[Dict[str, Any]] = [
        {
            "step_type": "DECOMPOSE",
            "tool_name": None,
            "detail": {
                "goal": user_goal,
                "revision_notes": revision_notes,
                "subtasks": [
                    "Ambil snapshot kas kota & klaster aktif 20x20 dari database",
                    "Hitung proyeksi skenario pajak & subsidi di economy_engine",
                    "Uji ambang risiko demo mahasiswa & kunci di gerbang HITL",
                ],
            },
        }
    ]

    steps.append({"step_type": "TOOL_CALL", "tool_name": "get_current_city_state", "detail": {"arguments": {"session_id": session_id}}})
    state_snap = get_current_city_state(db, session_id)
    steps.append(
        {
            "step_type": "TOOL_RESULT",
            "tool_name": "get_current_city_state",
            "detail": {
                "turn": state_snap["current_turn"],
                "population": state_snap["population"],
                "city_state": state_snap["city_state"],
                "zone_counts": state_snap["zone_counts"],
            },
        }
    )

    cand_vat, cand_prop, cand_sub, strategy = _plan_candidate_rates(
        state_snap["city_state"],
        user_goal,
        revision_notes=revision_notes,
        prior_proposal=prior_proposal,
    )

    scen_args = {"vat_rate": cand_vat, "property_tax_rate": cand_prop, "subsidy": cand_sub}
    steps.append({"step_type": "TOOL_CALL", "tool_name": "run_tax_scenario", "detail": {"arguments": scen_args}})
    projected = run_tax_scenario(db, session_id, **scen_args)
    steps.append({"step_type": "TOOL_RESULT", "tool_name": "run_tax_scenario", "detail": projected})

    risk_args = {
        "living_cost": projected["student_living_cost"],
        "happiness": projected["student_happiness"],
    }
    steps.append({"step_type": "TOOL_CALL", "tool_name": "evaluate_protest_risk", "detail": {"arguments": risk_args}})
    risk_eval = evaluate_protest_risk(**risk_args)
    steps.append({"step_type": "TOOL_RESULT", "tool_name": "evaluate_protest_risk", "detail": risk_eval})

    delta_kas = projected["treasury_delta"]
    sign = "+" if delta_kas >= 0 else ""
    rev_prefix = "Revisi diterapkan: " if revision_notes else ""
    summary = (
        f"{rev_prefix}PPN {projected['vat_rate']:.0f}%, pajak kos {projected['property_tax_rate']:.0f}%, dan subsidi "
        f"Rp{projected['subsidy_allocation']:.0f} jt menghasilkan proyeksi kas Rp{projected['treasury']:.0f} jt "
        f"({sign}{delta_kas:.0f} jt). Sewa kos berada di Rp{projected['student_kos_cost']:.0f} rb/bln dan makan "
        f"Rp{projected['student_food_cost']:.0f} rb/bln dengan risiko demo {projected['protest_risk']:.0f}% ({strategy})."
    )
    return projected, summary, steps


def create_policy_proposal(
    db: Session,
    *,
    session_id: str,
    user_goal: str,
    revision_notes: Optional[str] = None,
    parent_proposal_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Orchestrate Dewan Penasihat AI (Gemini 2.5 Flash + deterministic fallback),
    persist `PolicyProposal` (`status='pending_approval'`) + `AgentLog` rows,
    and return the HITL payload ready for human review.
    """
    prior_proposal: Any = None
    if parent_proposal_id:
        if is_supabase_enabled():
            p_row = fetch_proposal_from_supabase(parent_proposal_id)
            if p_row and str(p_row.get("session_id")) == session_id:
                pol = p_row.get("proposed_policy") or {}
                prior_proposal = SimpleNamespace(
                    proposed_vat_rate=float(pol.get("vat_rate", 11.0)),
                    proposed_property_tax_rate=float(pol.get("property_tax_rate", 5.0)),
                    proposed_subsidy=float(pol.get("subsidy_allocation", 150.0)),
                )
        else:
            prior_proposal = (
                db.query(PolicyProposal)
                .filter(PolicyProposal.id == parent_proposal_id, PolicyProposal.session_id == session_id)
                .first()
            )

    current_snap = get_current_city_state(db, session_id)
    mode = "fallback"

    if _has_real_gemini_key():
        try:
            projected, ai_summary, raw_steps = _run_gemini_advisor(
                db,
                session_id=session_id,
                user_goal=user_goal,
                revision_notes=revision_notes,
                prior_proposal=prior_proposal,
            )
            mode = "gemini"
        except Exception:
            projected, ai_summary, raw_steps = _run_deterministic_advisor(
                db,
                session_id=session_id,
                user_goal=user_goal,
                revision_notes=revision_notes,
                prior_proposal=prior_proposal,
            )
            mode = "fallback"
    else:
        projected, ai_summary, raw_steps = _run_deterministic_advisor(
            db,
            session_id=session_id,
            user_goal=user_goal,
            revision_notes=revision_notes,
            prior_proposal=prior_proposal,
        )

    approval_token = secrets.token_urlsafe(24)
    raw_steps.append(
        {
            "step_type": "PROPOSAL",
            "tool_name": None,
            "detail": {
                "status": "pending_approval",
                "mode": mode,
                "risk_level": projected["risk_level"],
                "proposed_state": projected,
            },
        }
    )

    formatted_steps: List[Dict[str, Any]] = [
        {
            "step_number": idx,
            "step_type": step["step_type"],
            "tool_name": step["tool_name"],
            "detail": step["detail"],
        }
        for idx, step in enumerate(raw_steps, start=1)
    ]

    if is_supabase_enabled():
        proposal_id = create_proposal_in_supabase(
            session_id=session_id,
            turn=int(current_snap["current_turn"]),
            user_goal=user_goal,
            revision_notes=revision_notes,
            parent_proposal_id=parent_proposal_id,
            proposed_policy={
                "vat_rate": float(projected["vat_rate"]),
                "property_tax_rate": float(projected["property_tax_rate"]),
                "subsidy_allocation": float(projected["subsidy_allocation"]),
            },
            projected_state=projected,
            risk_level=str(projected["risk_level"]),
            approval_token=approval_token,
            ai_summary=ai_summary,
            reasoning_steps=formatted_steps,
        )
    else:
        proposal = PolicyProposal(
            session_id=session_id,
            user_goal=user_goal,
            revision_notes=revision_notes,
            parent_proposal_id=parent_proposal_id,
            proposed_vat_rate=float(projected["vat_rate"]),
            proposed_property_tax_rate=float(projected["property_tax_rate"]),
            proposed_subsidy=float(projected["subsidy_allocation"]),
            projected_treasury=float(projected["treasury"]),
            projected_living_cost=float(projected["student_living_cost"]),
            projected_protest_risk=float(projected["protest_risk"]),
            risk_level=str(projected["risk_level"]),
            status="pending_approval",
            approval_token=approval_token,
            ai_summary=ai_summary,
        )
        db.add(proposal)
        db.flush()

        for item in formatted_steps:
            db.add(
                AgentLog(
                    proposal_id=proposal.id,
                    step_number=item["step_number"],
                    step_type=item["step_type"],
                    tool_name=item["tool_name"],
                    detail_json=json.dumps(item["detail"], ensure_ascii=False),
                )
            )

        db.commit()
        db.refresh(proposal)
        proposal_id = proposal.id

    return {
        "proposal_id": proposal_id,
        "approval_token": approval_token,
        "status": "pending_approval",
        "mode": mode,
        "user_goal": user_goal,
        "current_state": current_snap["city_state"],
        "proposed_state": projected,
        "risk_level": projected["risk_level"],
        "ai_summary": ai_summary,
        "reasoning_steps": formatted_steps,
    }
