from __future__ import annotations

import json
from typing import Any, Dict, Iterable, List, Mapping, Optional, Tuple

from sqlalchemy.orm import Session

from agents.tools import evaluate_protest_risk, get_current_city_state, run_tax_scenario
from core.config import settings
from engine.constants import PROP_TAX_MAX, PROP_TAX_MIN, SUBSIDY_MAX, SUBSIDY_MIN, VAT_MAX, VAT_MIN
from engine.economy_engine import clamp
from schemas.outcome import SimulationOutcomeSchema


def _has_real_gemini_key() -> bool:
    key = (settings.GEMINI_API_KEY or "").strip()
    return bool(key) and key != "your_gemini_api_key_here" and len(key) > 15


def generate_monthly_gov_announcement(
    city_state: Mapping[str, Any],
    clusters: Iterable[Mapping[str, Any]],
    next_turn: int,
    recent_history: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Generate the monthly AI Government fiscal policy announcement for Civilian POV
    so every Civilian turn starts in `pending_decision` with an organic policy shift.
    """
    cur_vat = float(city_state["vat_rate"])
    cur_prop = float(city_state["property_tax_rate"])
    cur_sub = float(city_state["subsidy_allocation"])
    treasury = float(city_state["treasury"])
    protest = float(city_state["protest_risk"])

    # Organic macro-fiscal pressure computed from live city indicators
    if protest >= 58.0:
        next_vat = clamp(cur_vat - 1.0, VAT_MIN, VAT_MAX)
        next_prop = clamp(cur_prop - 1.0, PROP_TAX_MIN, PROP_TAX_MAX)
        next_sub = clamp(cur_sub + 40.0, SUBSIDY_MIN, SUBSIDY_MAX)
        headline = (
            f"Bulan {next_turn}: Balai Kota Melunak Usai Tekanan Kampus, "
            f"Subsidi Naik ke Rp{next_sub:.0f} Jt & Pajak Kos {next_prop:.0f}%"
        )
    elif treasury < 950.0:
        next_vat = clamp(cur_vat + 2.0, VAT_MIN, VAT_MAX)
        next_prop = clamp(cur_prop + 1.5, PROP_TAX_MIN, PROP_TAX_MAX)
        next_sub = clamp(cur_sub - 25.0, SUBSIDY_MIN, SUBSIDY_MAX)
        headline = (
            f"Bulan {next_turn}: Kas Daerah Menipis, Pemerintah AI Naikkan PPN Jadi "
            f"{next_vat:.0f}% dan Pajak Kos {next_prop:.0f}%"
        )
    elif next_turn % 2 == 0:
        next_vat = clamp(cur_vat + 1.0, VAT_MIN, VAT_MAX)
        next_prop = clamp(cur_prop + 1.0, PROP_TAX_MIN, PROP_TAX_MAX)
        next_sub = cur_sub
        headline = (
            f"Bulan {next_turn}: Balai Kota Sesuaikan PPN ke {next_vat:.0f}% & "
            f"Pajak Properti Kos {next_prop:.0f}% demi Infrastruktur Kampus"
        )
    else:
        next_vat = cur_vat
        next_prop = clamp(cur_prop + 0.5, PROP_TAX_MIN, PROP_TAX_MAX)
        next_sub = clamp(cur_sub + 10.0, SUBSIDY_MIN, SUBSIDY_MAX)
        headline = (
            f"Bulan {next_turn}: PPN Bertahan {next_vat:.0f}%, Pajak Kos {next_prop:.1f}%, "
            f"Subsidi Transport & Pangan Rp{next_sub:.0f} Jt"
        )

    if _has_real_gemini_key():
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
            non_road_count = sum(1 for c in clusters if c.get("type") != "ROAD")
            prompt = (
                f"Kondisi Kota Kampus masuk Bulan {next_turn}: Kas Rp{treasury:.0f} jt, "
                f"PPN lama {cur_vat}%, Pajak Kos lama {cur_prop}%, Subsidi lama Rp{cur_sub} jt, "
                f"Risiko Demo {protest}%, jumlah bangunan aktif {non_road_count}. "
                f"Riwayat terbaru: {json.dumps((recent_history or [])[-2:], ensure_ascii=False)}.\n"
                "Sebagai AI Pemerintah Balai Kota, tentukan kebijakan pajak bulan ini dalam JSON: "
                '{"vat_rate": number, "property_tax_rate": number, "subsidy_allocation": number, "headline": string}. '
                "Headline maksimal 130 karakter, bahasa Indonesia natural tanpa karakter em-dash."
            )
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.55,
                    http_options=types.HttpOptions(timeout=12000),
                ),
            )
            parsed = json.loads(resp.text or "{}")
            if "vat_rate" in parsed and "headline" in parsed:
                return {
                    "vat_rate": round(clamp(float(parsed["vat_rate"]), VAT_MIN, VAT_MAX), 1),
                    "property_tax_rate": round(clamp(float(parsed.get("property_tax_rate", next_prop)), PROP_TAX_MIN, PROP_TAX_MAX), 1),
                    "subsidy_allocation": round(clamp(float(parsed.get("subsidy_allocation", next_sub)), SUBSIDY_MIN, SUBSIDY_MAX), 1),
                    "headline": str(parsed["headline"]).replace("—", ", ").strip()[:150] or headline,
                }
        except Exception:
            pass

    return {
        "vat_rate": round(next_vat, 1),
        "property_tax_rate": round(next_prop, 1),
        "subsidy_allocation": round(next_sub, 1),
        "headline": headline,
    }


def _synthesize_reactive_fallback_outcome(
    *,
    role: str,
    turn: int,
    prev_city: Mapping[str, Any],
    projected_city: Mapping[str, Any],
    clusters: List[Dict[str, Any]],
    civilian_state: Mapping[str, Any],
    player_action_label: str,
    custom_action_text: Optional[str],
) -> SimulationOutcomeSchema:
    """Context-reactive fallback World Director grounded on real `tools.py` math and
    actual 20x20 cluster layout (zero hardcoded static script).
    """
    non_road = [c for c in clusters if c.get("type") != "ROAD"]
    r_clusters = [c for c in non_road if c.get("type") == "RESIDENTIAL"]
    c_clusters = [c for c in non_road if c.get("type") == "COMMERCIAL"]
    disconnected = [c for c in non_road if not c.get("has_road_access", True)]

    vat_shift = float(projected_city["vat_rate"]) - float(prev_city["vat_rate"])
    prop_shift = float(projected_city["property_tax_rate"]) - float(prev_city["property_tax_rate"])
    sub_shift = float(projected_city["subsidy_allocation"]) - float(prev_city["subsidy_allocation"])

    treasury_delta = 0.0
    kos_delta = 0.0
    food_delta = 0.0
    hap_delta = 0.0
    protest_delta = 0.0
    sav_delta = 0.0
    wb_delta = 0.0

    # Domino effects from actual city spatial balance (GDD Section 3)
    imbalance_note = ""
    if len(r_clusters) >= len(c_clusters) + 2:
        food_delta += 30.0
        hap_delta -= 3.0
        imbalance_note = "Jumlah kosan tumbuh lebih cepat daripada warung UMKM sehingga antrean makan siang memanjang."
    elif len(c_clusters) >= len(r_clusters) + 2:
        treasury_delta += 15.0
        food_delta -= 20.0
        imbalance_note = "Persaingan deretan warung UMKM baru membuat harga paket makan mahasiswa lebih bersaing."

    if disconnected:
        hap_delta -= 2.0 * len(disconnected)
        imbalance_note = (
            f"Ada {len(disconnected)} bangunan belum tersambung jalan poros sehingga logistik warga terhambat."
        )

    # Civilian action evaluation (including free-text custom strategy)
    custom_clean = (custom_action_text or "").strip().replace("—", ", ")
    action_narrative = ""
    if role == "civilian":
        low = custom_clean.lower()
        if custom_clean:
            if any(k in low for k in ("patungan", "masak", "dapur", "hemat", "bekal", "katering")):
                sav_delta += 165.0
                food_delta -= 25.0
                wb_delta += 3.0
                hap_delta += 2.0
                action_narrative = (
                    f"Inisiatifmu ({custom_clean[:85]}) menular di lorong kos dan memangkas pengeluaran makan bulanan."
                )
            elif any(k in low for k in ("viral", "thread", "petisi", "audiensi", "bem", "demo", "wali kota", "media")):
                protest_delta += 7.0
                hap_delta += 4.0
                wb_delta += 2.0
                sav_delta += 45.0
                action_narrative = (
                    f"Suara warga lewat aksimu ({custom_clean[:85]}) ramai dibahas di kampus dan menekan Balai Kota."
                )
            elif any(k in low for k in ("freelance", "joki", "les", "ngajar", "desain", "jualan", "kopi", "part")):
                sav_delta += 210.0
                wb_delta -= 3.0
                action_narrative = (
                    f"Usaha tambahanmu ({custom_clean[:85]}) menambah pemasukan dompet meski jam istirahat berkurang."
                )
            else:
                sav_delta += 75.0
                wb_delta += 2.0
                action_narrative = (
                    f"Langkah kreatifmu ({custom_clean[:85]}) membantu adaptasi hidup di Kota Kampus bulan ini."
                )
        elif player_action_label == "PETISI":
            protest_delta += 4.0
            hap_delta += 3.0
            wb_delta += 2.0
            sav_delta += 30.0
            action_narrative = "Petisi bersama anak kos masuk ke meja Dewan Kota dan memperkuat solidaritas klaster."
        elif player_action_label == "DEMO":
            protest_delta += 11.0
            hap_delta -= 3.0
            wb_delta -= 5.0
            action_narrative = "Aksi turun ke jalan di depan Kampus Utama menyedot perhatian kota, tetapi menguras energimu."
        elif player_action_label == "KOMUNITAS":
            sav_delta += 115.0
            wb_delta += 5.0
            hap_delta += 4.0
            protest_delta -= 5.0
            action_narrative = "Gotong royong bareng komunitas UMKM membuka akses voucher makan murah bagi penghuni kos."
        else:
            wb_delta += 2.0
            action_narrative = "Kamu memilih menjaga ritme kuliah sambil menata ulang pengeluaran harian."

    # Build dynamic headline & narrative grounded on the exact shifts
    if prop_shift >= 2.0 or float(projected_city["student_kos_cost"]) > 1400:
        headline = f"Bulan {turn}: Pemilik Kos Sesuaikan Tarif Imbas Pajak Properti {projected_city['property_tax_rate']:.0f}%"
    elif vat_shift >= 2.0 or float(projected_city["protest_risk"]) >= 60:
        headline = f"Bulan {turn}: Harga Warteg Naik pada PPN {projected_city['vat_rate']:.0f}%, BEM Kampus Konsolidasi"
    elif sub_shift >= 30.0:
        headline = f"Bulan {turn}: Guyuran Subsidi Rp{projected_city['subsidy_allocation']:.0f} Jt Redam Beban Kos & Kantin"
    else:
        headline = (
            f"Bulan {turn}: PPN {projected_city['vat_rate']:.0f}% & Pajak Kos "
            f"{projected_city['property_tax_rate']:.0f}% Jaga Arus Kas Kota Kampus"
        )

    parts = [
        f"Proyeksi kas bergerak ke Rp{projected_city['treasury'] + treasury_delta:.0f} jt dengan sewa kos sekitar Rp{projected_city['student_kos_cost'] + kos_delta:.0f} rb/bulan."
    ]
    if imbalance_note:
        parts.append(imbalance_note)
    if action_narrative:
        parts.append(action_narrative)
    narrative = " ".join(parts)

    # Dynamic per-cluster effects so hover tooltips react visibly on the 20x20 map
    cluster_effects: List[Dict[str, Any]] = []
    home_id = str(civilian_state.get("home_cluster_id", "tile_6_8"))

    for c in non_road:
        cid = str(c["id"])
        ctype = str(c["type"])
        if not c.get("has_road_access", True):
            cluster_effects.append(
                {
                    "cluster_id": cid,
                    "mood_delta": -8.0,
                    "level_change": 0,
                    "status_badge": "BUTUH JALAN",
                    "resident_quote": f"Akses jalan ke {c['name']} belum nyambung, ojek susah masuk.",
                }
            )
            continue

        if ctype == "RESIDENTIAL":
            m_delta = round(-prop_shift * 2.5 + (sub_shift * 0.04) + (3.0 if cid == home_id and sav_delta > 80 else 0.0), 1)
            if float(projected_city["student_kos_cost"]) + kos_delta > 1400 or prop_shift >= 2.0:
                badge = "SEWA NAIK"
                quote = f"Ibu kos {c['name']} mulai menaikkan iuran bulanan gara-gara pajak {projected_city['property_tax_rate']:.0f}%."
            elif sub_shift >= 25.0:
                badge = "SUBSIDI MASUK"
                quote = "Tagihan listrik & air kos bulan ini agak ringan berkat subsidi kota."
            else:
                badge = "KOS KONDUSIF"
                quote = (
                    custom_clean[:120]
                    if (cid == home_id and custom_clean)
                    else f"Kamar di {c['name']} terisi {c.get('occupants', 0)}/{c.get('capacity', 20)} anak rantau."
                )
            cluster_effects.append(
                {
                    "cluster_id": cid,
                    "mood_delta": m_delta,
                    "level_change": 0,
                    "status_badge": badge,
                    "resident_quote": quote,
                }
            )
        elif ctype == "COMMERCIAL":
            m_delta = round(-vat_shift * 2.2 + (sub_shift * 0.03), 1)
            if vat_shift >= 2.0:
                badge = "HARGA NAIK"
                quote = f"Pedagang di {c['name']} terpaksa menaikkan harga porsi makan Rp1.000-Rp2.000."
            elif float(projected_city["treasury"]) >= 1250 and float(projected_city["protest_risk"]) < 45:
                badge = "RAMAI PEMBELI"
                quote = f"Meja {c['name']} penuh terus tiap jam makan siang mahasiswa."
            else:
                badge = "OMZET STABIL"
                quote = f"Langganan mahasiswa di {c['name']} masih ramai meski hemat lauk."
            cluster_effects.append(
                {
                    "cluster_id": cid,
                    "mood_delta": m_delta,
                    "level_change": 0,
                    "status_badge": badge,
                    "resident_quote": quote,
                }
            )
        elif ctype == "CAMPUS":
            if float(projected_city["protest_risk"]) + protest_delta >= 58:
                cluster_effects.append(
                    {
                        "cluster_id": cid,
                        "mood_delta": -9.0,
                        "level_change": 0,
                        "status_badge": "KONSOLIDASI BEM",
                        "resident_quote": "Spanduk tuntutan biaya hidup mulai dipasang di gerbang Kampus Utama.",
                    }
                )

    next_prompt = (
        "Perwakilan mahasiswa dan pelaku UMKM menunggu langkah fiskal berikutnya. Prioritaskan kas daerah atau redam biaya hidup?"
        if role == "government"
        else "Kebijakan bulan baru segera diumumkan Balai Kota. Sesuaikan pola makan, part-time, atau siapkan aksi warga."
    )

    return SimulationOutcomeSchema(
        headline=headline,
        narrative=narrative,
        treasury_delta=treasury_delta,
        student_kos_delta=kos_delta,
        student_food_delta=food_delta,
        happiness_delta=hap_delta,
        protest_risk_delta=protest_delta,
        savings_delta=sav_delta,
        well_being_delta=wb_delta,
        cluster_effects=cluster_effects[:6],
        next_hitl_prompt=next_prompt,
    )


def generate_world_outcome(
    db: Session,
    *,
    session_id: str,
    role: str,
    vat_rate: float,
    property_tax_rate: float,
    subsidy_allocation: float,
    civilian_state: Mapping[str, Any],
    player_action_label: str = "",
    custom_action_text: Optional[str] = None,
    recent_history: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[SimulationOutcomeSchema, str]:
    """Run the Non-Hardcoded AI World Director (`gemini-2.5-flash` grounded on
    `tools.py` computations + Structured JSON Output `SimulationOutcomeSchema`).

    Returns `(validated_clamped_outcome, mode)` where `mode` is `'gemini'` or `'fallback'`.
    Never crashes even if `GEMINI_API_KEY` is missing, rate-limited, or times out.
    """
    # Always ground on the real Python tools first so economic reality anchors the director
    city_snap = get_current_city_state(db, session_id)
    projected = run_tax_scenario(
        db,
        session_id,
        vat_rate=vat_rate,
        property_tax_rate=property_tax_rate,
        subsidy=subsidy_allocation,
    )
    risk_check = evaluate_protest_risk(
        living_cost=projected["student_living_cost"],
        happiness=projected["student_happiness"],
    )

    if _has_real_gemini_key():
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())

            world_snapshot = {
                "role": role,
                "turn": city_snap["current_turn"],
                "population": city_snap["population"],
                "current_city_state": city_snap["city_state"],
                "policy_applied": {
                    "vat_rate": vat_rate,
                    "property_tax_rate": property_tax_rate,
                    "subsidy_allocation": subsidy_allocation,
                },
                "deterministic_tool_projection": projected,
                "protest_evaluation": risk_check,
                "active_clusters": city_snap["active_clusters"],
                "civilian_state": dict(civilian_state),
                "player_action": player_action_label,
                "custom_action_text": custom_action_text,
                "recent_history": (recent_history or [])[-3:],
            }

            director_instruction = (
                "Kamu adalah AI World Director untuk TheoTax (simulasi Kota Kampus 20x20 di Indonesia). "
                "Berdasarkan snapshot kota, hasil fungsi ekonomi Python (`deterministic_tool_projection`), "
                "tata letak klaster aktif, dan keputusan pemain bulan ini, hasilkan konsekuensi mikro-sosial yang organik.\n"
                "ATURAN:\n"
                "- Gunakan bahasa Indonesia natural khas kehidupan mahasiswa kos & warteg (TANPA karakter em-dash).\n"
                "- `treasury_delta`, `student_kos_delta`, `student_food_delta`, `happiness_delta`, `protest_risk_delta`, "
                "`savings_delta`, dan `well_being_delta` adalah delta TAMBAHAN kecil/menengah di atas proyeksi deterministik "
                "(misal efek domino kelangkaan warung, aksi kreatif mahasiswa, atau ketimpangan zonasi).\n"
                "- Isi `cluster_effects` (2 sampai 5 klaster nyata dari `active_clusters` menggunakan `id` yang persis sama, "
                "misal `tile_6_8`, `tile_12_10`, `tile_11_8`) lengkap dengan `status_badge` singkat (maks 20 karakter, HURUF BESAR) "
                "dan `resident_quote` kutipan warga yang hidup."
            )

            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=json.dumps(world_snapshot, ensure_ascii=False),
                config=types.GenerateContentConfig(
                    system_instruction=director_instruction,
                    response_mime_type="application/json",
                    response_schema=SimulationOutcomeSchema,
                    temperature=0.65,
                    http_options=types.HttpOptions(timeout=18000),
                ),
            )

            raw_json = json.loads(resp.text or "{}")
            # Sanitize em-dashes and filter cluster_effects to valid cluster IDs
            valid_ids = {str(c["id"]) for c in city_snap["active_clusters"]}
            if isinstance(raw_json.get("headline"), str):
                raw_json["headline"] = raw_json["headline"].replace("—", ", ")
            if isinstance(raw_json.get("narrative"), str):
                raw_json["narrative"] = raw_json["narrative"].replace("—", ", ")
            if isinstance(raw_json.get("cluster_effects"), list):
                cleaned_effects = []
                for eff in raw_json["cluster_effects"]:
                    if isinstance(eff, dict) and str(eff.get("cluster_id")) in valid_ids:
                        if isinstance(eff.get("resident_quote"), str):
                            eff["resident_quote"] = eff["resident_quote"].replace("—", ", ")
                        cleaned_effects.append(eff)
                raw_json["cluster_effects"] = cleaned_effects

            validated = SimulationOutcomeSchema.model_validate(raw_json)
            return validated, "gemini"
        except Exception:
            pass

    fallback_outcome = _synthesize_reactive_fallback_outcome(
        role=role,
        turn=int(city_snap["current_turn"]),
        prev_city=city_snap["city_state"],
        projected_city=projected,
        clusters=city_snap["active_clusters"],
        civilian_state=civilian_state,
        player_action_label=player_action_label,
        custom_action_text=custom_action_text,
    )
    return fallback_outcome, "fallback"
