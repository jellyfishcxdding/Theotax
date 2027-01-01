# TheoTax — 3-Phase Development Guide & Replication Blueprint (For Antigravity & GitHub Copilot)

> **Project:** TheoTax (Isometric City & Tax Policy Simulation — Systemic Dual-POV: `PEMERINTAH` vs. `WARGA`)\
> **Competition Theme:** *Agentic Era: Human-AI Collaboration in the Digital Economy*\
> **Stack:** React (TypeScript) + Vite + Tailwind CSS + Phaser 3 (`frontend/`) | FastAPI + Python + Google Gemini 2.5 Flash Tool Calling (`backend/`) | **Supabase (PostgreSQL) via backend-only service role**\
> **Access Model:** **Frictionless Guest Mode — no login, no auth gate.** Sessions persist in Supabase keyed by a `localStorage` `session_id` with `sessions.user_id = NULL`.

---

## 0. Mandatory Guardrails for AI Assistants (Read Before Coding)

When generating or editing code in this repository, **Antigravity** and **GitHub Copilot** MUST obey these rules:

1. **Strict Separation of Concerns:**
   * **Phaser (`frontend/src/game/`)** ONLY renders the 2D isometric city, buildings, animations, and visual feedback. **Never** build sliders, forms, or approval modals inside Phaser.
   * **React (`frontend/src/components/` & `pages/`)** handles the Landing Page (`/`), HUD, Dual-POV Switcher, tax controls, agent reasoning logs, and the Human-in-the-Loop (HITL) Approval Gate (`/play`).
   * **FastAPI (`backend/`)** handles all deterministic economic math, database persistence, LLM orchestration, tool calling, and approval-token verification.
2. **Frictionless Guest Mode (No Login / No Auth Gate):**
   * There is **no login, signup, or auth gate anywhere**. The player goes straight from Landing (`/`) → `/play` → Role Selection / Month 1.
   * Sessions persist in **Supabase** keyed by a `localStorage` `session_id`, with `sessions.user_id = NULL` for all guest play.
   * **All Supabase access is backend-only** via `SUPABASE_SERVICE_ROLE_KEY`. **Zero Supabase keys or client SDK in `frontend/`** — the frontend only ever talks to FastAPI.
3. **4 Non-Negotiable Agentic AI Criteria (Beyond a Chatbot Wrapper):**
   * **Beyond Text Generation:** Every agent turn must trigger real backend computation, database writes, and state transitions.
   * **Tool Calling:** The LLM must invoke real Python functions in `backend/agents/tools.py` (never hallucinate economic numbers).
   * **Reasoning & Task Decomposition:** The agent must break a high-level user goal into visible, sequential sub-tasks saved in the database and returned to the UI.
   * **Hard Human-in-the-Loop (HITL):** Critical policy changes must be stored with `status = "pending_approval"` and a generated `approval_token`. The backend must **reject** applying a policy (`403 Forbidden`) unless the valid `approval_token` is submitted.
4. **Intent-Driven Input (Not a Chatbox):** Every free-text player input passes through an **Intent Classifier** (Section 7A) that routes it to one of three lanes — `EXECUTABLE_ACTION`, `GOAL_PLANNING`, or `SENTIMENT_MOOD` — so only real economic goals ever spend simulation tools.
5. **Token-Efficient Multi-Agent Output:** The AI World Director must emit concise per-building `reasoning_log` entries for key buildings **in the same single batched JSON turn call** — never one LLM call per building.
6. **Zero-Error Reliability Rule:**
   * Always validate inputs with Pydantic (`backend/schemas/`).
   * Always include a **deterministic fallback** in `backend/agents/orchestrator.py` if the LLM API key is missing, rate-limited, or times out, so the app never crashes during demos. The Phase 2 deterministic logic **is** this fallback.
   * **Write `backend/requirements.txt` explicitly** using the exact list in Section 6 (never run `pip freeze`).

---

## 1. Core Game Concept: Dual-POV Simulation (Government vs. Mahasiswa)

TheoTax is a **turn-based isometric city & fiscal policy simulation** (inspired by TheoTown + ALIF) where every tax decision creates an immediate, visible trade-off between **City Fiscal Health** and **Student Daily Survival**.

### The 2-POV Feedback Loop (Seamless Dual-POV Switcher)

A single **Dual-POV Switcher** (`WARGA` ⇄ `PEMERINTAH`) lets the player flip sides at any time — via a toggle in the top bar **or** by clicking the **Town Hall (Balai Kota)** on the map. The same city, two lived experiences.

1. **POV 1: `PEMERINTAH` (Balai Kota — Economic Policymaker)**
   * **Role:** Manages city fiscal health (*Kas Kota*), sets macro goals, and collaborates with the **Dewan Penasihat AI**.
   * **Controls:** Gives high-level policy instructions (e.g., *"Tambal defisit kas 10% tanpa memicu demo"*), inspects the AI's multi-step reasoning & tool outputs, and clicks **Approve** or **Reject** at the HITL Gate.
   * **Inbox:** Receives a `petitions_inbox` — structured policy briefs sent by `WARGA` via the `PETISI` workflow.
   * **Metrics Focused On:** `treasury` (Kas Kota), `vat_rate` (PPN), `property_tax_rate` (Pajak Kos/Properti), `subsidy_allocation`, and `protest_risk`.
2. **POV 2: `WARGA` / Mahasiswa (Kawasan Kos & Kampus — The Affected Citizen)**
   * **Role:** Experiences the direct microeconomic impact of the government's approved policy on daily campus life, and acts back on the city through civic workflows.
   * **What the Player Sees (POV Switcher in `/play`):**
     * **Dompet Bulanan Mahasiswa:** Breakdown of monthly student allowance (baseline Rp 3.000.000/bulan) vs. actual expenses (*Uang Kos*, *Makan Warteg/Kafe*, *Sisa Uang Saku*).
     * **Reaksi & Suara Warga (ALIF-style Dialog Feed):** Dynamic student reactions based on current `student_living_cost` and `student_happiness`.
     * **Visual City Focus:** Switching to POV `WARGA` highlights the **Kampus**, **Kawasan Kosan**, and **Warung/UMKM** zones on the Phaser isometric map.
   * **Actionable Civic Workflows (real effects, not flavor text):**
     * **`KOMUNITAS`** — negotiates shared **bulk grocery savings** with peer agents, lowering monthly food cost for the cluster.
     * **`PETISI`** — sends a **structured policy brief** into Government mode's `petitions_inbox`.
     * **`DEMO`** — **lowers business traffic**, spawns **mini-crowds near Town Hall** on the Phaser map, and **drops approval** for the government.
   * **Modern Financial Traps & Choices (2026 digital economy):**
     * **`Paylater / Pinjol` debt trap** — unlocks when `Sisa/bln < 0`; covers the gap now but compounds debt and can trigger a debt spiral.
     * **`AI Upskilling`** — a time-allocation option alongside `KULIAH` and `PART-TIME` that trades short-term income for future earning power.
     * **Unexpected micro-shocks** — small random events (broken laptop, sudden price jump) that test the budget.

### Core Turn-by-Turn Gameplay Loop (Bulan 1 to Bulan 6)

1. **Observe Current State:** Player views the isometric city and checks both POV `PEMERINTAH` (Kas Kota, Pajak) and POV `WARGA` (Uang Kos, Harga Makan, Risiko Demo).
2. **Free-Text Input → Intent Classifier:** Player types anything, or clicks a **Judge Mode Preset Scenario** (incl. `Skenario Stres 2027`). The **Intent Classifier** routes the text:
   * `EXECUTABLE_ACTION` → runs economic tools directly.
   * `GOAL_PLANNING` → triggers the **HITL Financial Co-Pilot**.
   * `SENTIMENT_MOOD` → shifts morale or spawns neighbor dialogue, **without** spending economic tools.
3. **Agentic Execution (HITL Financial Co-Pilot):** For `GOAL_PLANNING`, the co-pilot **decomposes the multi-month goal**, runs Python simulation math tools (`get_current_city_state`, `run_tax_scenario`, `evaluate_protest_risk`), logs every step, and saves a `pending_approval` proposal card.
4. **Human-in-the-Loop Gate (`Approve / Tweak / Reject`):** React displays the **Before vs. After** impact for both POVs + the AI's reasoning trace, gated by `approval_token` (backend returns `403 Forbidden` if missing/invalid).
   * **Approve & Terapkan:** Sends `approval_token` → updates DB → advances to next turn (`current_turn + 1`) → the AI World Director emits batched per-building `reasoning_log` entries → Phaser animates the city reaction (growth or protest).
   * **Tweak:** Player adds a constraint; the co-pilot re-plans.
   * **Tolak:** Marks proposal rejected → city stays unchanged → player can issue a new goal.
5. **Win / Lose / End-of-Term Evaluation (After Turn 12 or Early Crisis):**
   * **Game Over (Early Crisis):** Triggered if `treasury <= 0` (*Kota Bangkrut*) OR `protest_risk >= 85` (*Demo Besar-Besaran*) OR (Warga) `savings < 0` locked in a debt spiral.
   * **Term Complete (Turn 12 Reached) — Month 12 Reflection & Policy Audit:** Displays a summarized audit covering **net savings over the year**, **debt spiral moments** (when `Paylater/Pinjol` compounded), **AI co-pilot override impact** (turns where the player tweaked/rejected the AI's plan), and the **biggest single policy hit**, alongside the final **Skor Keseimbangan Kota (0–100)** and earned **Badges** (e.g., *Kas Surplus*, *Sahabat Mahasiswa*, *Anti-Inflasi*, *Bebas Pinjol*).

---

## 2. Exact Replication Blueprint (Code-Ready Specs)

Use these exact formulas, coordinates, and contracts so the game behaves deterministically and predictably.

### A. Initial Starting State (Turn 1 Baseline)

```python
INITIAL_CITY_STATE = {
    "turn": 1,
    "treasury": 1200.0,           # Juta Rupiah
    "vat_rate": 11.0,             # % (PPN)
    "property_tax_rate": 5.0,     # % (Pajak Kos/Properti)
    "subsidy_allocation": 150.0,  # Juta Rupiah / bulan
    "student_kos_cost": 1200.0,   # Ribu Rupiah / bulan (Rp 1.200.000)
    "student_food_cost": 1350.0,  # Ribu Rupiah / bulan (Rp 1.350.000)
    "student_living_cost": 100.0, # Index (100.0 = baseline)
    "student_happiness": 72.0,    # 0 - 100
    "protest_risk": 22.0,         # 0 - 100
}
```

### B. Deterministic Economy Formulas (`backend/engine/economy_engine.py`)

```python
def calculate_next_state(current: dict, vat_rate: float, property_tax_rate: float, subsidy: float) -> dict:
    # Clamp inputs to realistic bounds
    vat = max(5.0, min(25.0, vat_rate))
    prop_tax = max(1.0, min(20.0, property_tax_rate))
    sub = max(0.0, min(500.0, subsidy))

    # 1. Government POV: Treasury (Juta Rp)
    base_city_expense = 220.0
    tax_revenue = (vat * 22.0) + (prop_tax * 18.0)
    next_treasury = round(current["treasury"] + tax_revenue - sub - base_city_expense, 1)

    # 2. Student POV: Monthly Kos & Food Costs (Ribu Rp)
    # Higher property tax hits kos rent; higher VAT hits warteg/food; subsidy cushions both
    kos_cost = round(1100.0 + (prop_tax * 28.0) - (sub * 0.4), 1)
    food_cost = round(1150.0 + (vat * 25.0) - (sub * 0.5), 1)
    living_cost_index = round(((kos_cost + food_cost) / 2550.0) * 100.0, 1)

    # 3. Happiness & Protest Risk (0 - 100)
    cost_pressure = max(0.0, (living_cost_index - 100.0) * 1.4)
    subsidy_relief = (sub - 150.0) * 0.08
    next_happiness = round(max(0.0, min(100.0, 75.0 - cost_pressure + subsidy_relief)), 1)
    next_protest_risk = round(max(0.0, min(100.0, 100.0 - next_happiness + (cost_pressure * 0.35))), 1)

    # 4. Risk Tier & Balance Score
    risk_level = "HIGH" if next_protest_risk >= 65 else ("MEDIUM" if next_protest_risk >= 40 else "LOW")
    treasury_score = min(100.0, max(0.0, (next_treasury / 1500.0) * 100.0))
    balance_score = round((treasury_score * 0.45) + (next_happiness * 0.55), 1)

    return {
        "treasury": next_treasury,
        "vat_rate": vat,
        "property_tax_rate": prop_tax,
        "subsidy_allocation": sub,
        "student_kos_cost": kos_cost,
        "student_food_cost": food_cost,
        "student_living_cost": living_cost_index,
        "student_happiness": next_happiness,
        "protest_risk": next_protest_risk,
        "risk_level": risk_level,
        "balance_score": balance_score,
    }
```

### C. Phaser 3 Isometric Grid Blueprint (`frontend/src/game/scenes/CityScene.ts`)

* **Grid Size:** `6 x 6` diamond tiles (`tileWidth = 96`, `tileHeight = 48`).
* **Isometric Projection Formula:**

  ```ts
  const screenX = originX + (col - row) * (tileWidth / 2);
  const screenY = originY + (col + row) * (tileHeight / 2);
  ```
* **4 Fixed City Zones (Drawn with Crisp Isometric Blocks/Sprites + Labels):**
  * **Balai Kota (Gov Zone):** `(col: 1, row: 1)` — Highlighted in `government` POV.
  * **Kampus Utama (Academic Zone):** `(col: 4, row: 1)` — Highlighted in `student` POV; shows pulsing terracotta protest badge if `protest_risk >= 60`.
  * **Kawasan Kosan (Housing Zone):** `(col: 1, row: 4)` — Highlighted in `student` POV; turns amber/red if `student_kos_cost > 1400`.
  * **Warung & UMKM (Economy Zone):** `(col: 4, row: 4)` — Highlighted in `student` POV; shows moss-green growth pulse if `treasury >= 1300` and `protest_risk < 40`.

### D. Exact REST API Contract

All endpoints are **guest-mode** — the frontend sends the `localStorage` `session_id`; there is no auth header. The backend is the only party holding the Supabase `SUPABASE_SERVICE_ROLE_KEY`.

| Method & Endpoint | Request Body | Response Highlights |
| :--- | :--- | :--- |
| `GET /health` | — | `{"status": "ok"}` |
| `POST /api/session/start` | `{ session_id? }` | Creates/loads a Supabase `sessions` row with `user_id = NULL`; returns `{ session_id, current_turn, balance_score, badges, city_state }` |
| `GET /api/session/{session_id}` | — | `{ session_id, current_turn, balance_score, badges, city_state, history[] }` |
| `POST /api/agent/classify` | `{ session_id, text }` | `{ intent: "EXECUTABLE_ACTION"\|"GOAL_PLANNING"\|"SENTIMENT_MOOD", confidence, routed_to }` |
| `POST /api/agent/propose` | `{ session_id, user_goal }` | HITL Financial Co-Pilot output: `{ proposal_id, approval_token, status: "pending_approval", mode: "gemini"\|"fallback", proposed_state, risk_level, ai_summary, reasoning_steps[] }` |
| `POST /api/policy/approve` | `{ session_id, proposal_id, approval_token }` | `{ status: "approved", current_turn, balance_score, badges, city_state, cluster_reasoning_logs[] }` (returns `403` if token invalid) |
| `POST /api/policy/tweak` | `{ session_id, proposal_id, constraint }` | Re-plans; returns a fresh `pending_approval` proposal + new `approval_token` |
| `POST /api/policy/reject` | `{ session_id, proposal_id }` | `{ status: "rejected" }` |
| `POST /api/civic/action` | `{ session_id, action: "KOMUNITAS"\|"PETISI"\|"DEMO", payload }` | Applies the civic effect (bulk savings / brief to `petitions_inbox` / traffic+approval drop) and returns updated `city_state` |
| `GET /api/gov/petitions/{session_id}` | — | `{ petitions_inbox[] }` (structured briefs from `PETISI`) |
| `GET /api/cluster/{session_id}/{cluster_id}/reasoning` | — | `{ reasoning_log[] }` for the clicked building (Warung / Kos / Campus) |
| `GET /api/session/{session_id}/audit` | — | **Month 12 Reflection & Policy Audit:** `{ net_savings, debt_spiral_moments[], copilot_override_impact, biggest_policy_hit }` |

---

## 3. Visual Design System (Consistent Web Style — MANDATORY)

Both the **Landing Page (`/`)** and **Simulation Page (`/play`)** MUST follow a unified **warm, clean pixel-art** aesthetic (cream paper, ink outlines, hard pixel shadows), with ALIF-style game-native storytelling: RPG dialog boxes (`LANJUT ▶`), Quest Log step cards, World Map zone previews, and grounded Indonesian campus/kosan charm.

Tokens live in `frontend/src/index.css` (`@theme`) and are exposed as Tailwind utilities.

### Color Tokens (Tailwind CSS)

| Token | Hex | Utility | Use |
| :--- | :--- | :--- | :--- |
| Cream | `#FAF7F0` | `bg-cream` | Main surface, panels |
| Paper | `#F1EBDD` | `bg-paper` | Alternating sections, inset boxes |
| Ink | `#1C1917` | `border-ink` / `text-ink` | All borders, primary text, window title bars |
| Ink Muted | `#57534E` | `text-ink-muted` | Body copy, metadata |
| Terracotta | `#D94E34` | `bg-terracotta` / `text-terracotta` | Primary CTA, accent, high protest risk / deficit |
| Terracotta Dark | `#B83F28` | `bg-terracotta-dark` | Primary CTA hover |
| Moss | `#3F7D4E` | `text-moss` | Surplus / approved / safe |
| Mustard | `#E0A526` | `bg-mustard` | Pending HITL approval / inflation warning |
| Sunset Top | `#E07A5F` | `sunset-backdrop` | Hero & CTA backdrop gradient (top) |
| Sunset Bottom | `#F6C270` | `sunset-backdrop` | Hero & CTA backdrop gradient (bottom) |

* **Backdrop pattern:** Sunset gradient band (`.sunset-backdrop`) with a cream `.pixel-panel` card on top, plus a pixel sun and ink skyline (`components/landing/PixelScenery.tsx`).

### Geometry Rules

* **Borders:** Always `2px solid #1C1917` (`border-2 border-ink`).
* **Shadows:** Hard pixel offset only — `shadow-pixel` (`4px 4px 0px #1C1917`) or `shadow-pixel-sm` (`2px 2px 0px`). No blurred/soft shadows, no gradients, no glassmorphism.
* **Corners:** Square. **No `rounded-*` classes, no pill badges.**
* **Component classes (in `index.css`):** `.pixel-panel`, `.pixel-tag`, `.pixel-btn` + `.pixel-btn-primary` / `.pixel-btn-secondary` (lifts on hover, presses flat on click).

### Typography

* **Headings, nav, buttons, labels, tags:** `Pixelify Sans` (`font-pixel`), uppercase for headings/labels.
* **Numbers, stats, *Kas Kota*, tax %, agent logs, code:** `IBM Plex Mono` (`font-mono`).
* **Body paragraphs:** `Inter` (`font-sans`, default) for readability.

---

## 4. Copywriting Guidelines (Anti-AI-Slop Rule)

Landing page and in-game text MUST sound like it was written by Indonesian university students who actually experience rising food/kos prices—**NOT** like a generic AI pitch.

* **Avoid robotic buzzwords:** Do not overuse *"revolusioner"*, *"transformasi digital yang komprehensif"*, *"ekosistem terintegrasi"*, *"solusi inovatif berbasis AI mutakhir"*, or *"di era digital saat ini"*.
* **Use concrete, everyday Indonesian imagery:** Mention *uang kos*, *harga nasi warteg*, *subsidi transportasi*, *kas kota*, and *demo mahasiswa*.
* **Keep sentences punchy:** Max 15–20 words per sentence on the landing page. Show the 2-POV trade-off directly instead of lecturing.

---

## 5. Database Architecture & Schema (Supabase, Guest Mode)

**Single source of truth:** this is the only file that holds DB and schema detail. The three **Supabase (PostgreSQL)** tables below are applied in **Phase 1 via Supabase MCP**, with **Row Level Security (RLS) enabled** on each.

* **Guest Mode:** every row belongs to a guest. `sessions.user_id = NULL` for all play. There is no login.
* **Backend-only access:** only FastAPI talks to Supabase, using `SUPABASE_SERVICE_ROLE_KEY`. **Zero Supabase keys or client SDK in `frontend/`.** The service role bypasses RLS; the frontend scopes every call by the `localStorage` `session_id` it sends to FastAPI.
* **RLS posture:** RLS is enabled and default-deny on all three tables. No anon/public policy is added, so no browser client can read or write — the only reader is the backend service role.

### Table Definitions (3 Tables)

#### 1. `sessions`

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `uuid (PK)` | Session ID; the `localStorage` `session_id` sent by the frontend |
| `user_id` | `uuid (NULL)` | **Always `NULL` in Guest Mode** (reserved for a future login) |
| `city_name` | `text` | Default: `"Kota Kampus"` |
| `current_turn` | `int` | Starts at `1` (Bulan 1–12) |
| `balance_score` | `float` | Gamification score (0–100) |
| `badges` | `jsonb` | Earned milestone badges |
| `active_pov` | `text` | **NEW.** `"WARGA"` or `"PEMERINTAH"` — the live POV |
| `debt_balance` | `float` | **NEW.** Outstanding `Paylater/Pinjol` debt (ribu Rp) |
| `pinjol_interest_rate` | `float` | **NEW.** Monthly compounding rate on `debt_balance` |
| `upskill_level` | `int` | **NEW.** `AI Upskilling` progress level |
| `petitions_inbox` | `jsonb` | **NEW.** Structured policy briefs sent from `WARGA` `PETISI` |
| `city_state` | `jsonb` | Current economic snapshot (treasury, rates, costs, happiness, protest_risk) |
| `created_at` | `timestamptz` | Auto-timestamp |

#### 2. `clusters`

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `uuid (PK)` | Cluster/building row ID |
| `session_id` | `uuid (FK -> sessions.id)` | Links to the guest session |
| `cluster_key` | `text` | Map key, e.g. `"tile_4_8"` |
| `name` | `text` | e.g. `"Klaster Kosan Melati"` |
| `type` | `text` | `GOV` / `CAMPUS` / `RESIDENTIAL` / `COMMERCIAL` / `PUBLIC` / `ROAD` |
| `level` | `int` | `1`–`3` |
| `happiness` | `float` | `0`–`100` |
| `agent_role` | `text` | **NEW.** Building's agent role (e.g. `"Warung"`, `"Kos"`, `"Campus"`) |
| `reasoning_log` | `jsonb` | **NEW.** Concise per-building reasoning, emitted in the **same batched turn JSON**; shown when the player clicks the building |
| `price_delta` | `float` | **NEW.** This turn's price change for the building (drives price-jump icons) |
| `created_at` | `timestamptz` | Auto-timestamp |

#### 3. `turn_history`

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `uuid (PK)` | Turn/proposal row ID (`proposal_id`) |
| `session_id` | `uuid (FK -> sessions.id)` | Links to the guest session |
| `turn` | `int` | Month number (`1`–`12`) |
| `user_goal` | `text` | Free-text input for this turn |
| `intent_type` | `text` | **NEW.** Classifier output: `EXECUTABLE_ACTION` / `GOAL_PLANNING` / `SENTIMENT_MOOD` |
| `proposed_state` | `jsonb` | Deterministic projection from `economy_engine.py` |
| `risk_level` | `text` | `"LOW"` / `"MEDIUM"` / `"HIGH"` |
| `hitl_status` | `text` | **NEW.** `"pending_approval"` / `"approved"` / `"tweaked"` / `"rejected"` |
| `approval_token` | `text` | **NEW.** Secret token required by `POST /api/policy/approve` (`403` if missing/invalid) |
| `agent_logs` | `jsonb` | **NEW.** Ordered reasoning/tool-call steps (`DECOMPOSE` / `TOOL_CALL` / `TOOL_RESULT` / `PROPOSAL`) |
| `causal_deltas` | `jsonb` | **NEW.** `KABAR KOTA` delta pills: `{ sisa_per_bulan, harga_warung, sentimen }` |
| `copilot_overridden` | `boolean` | **NEW.** `true` when the player tweaked/rejected the co-pilot's plan (feeds Month 12 audit) |
| `ai_summary` | `text` | Concise Indonesian explanation of the trade-off |
| `mode` | `text` | `"gemini"` or `"fallback"` |
| `created_at` | `timestamptz` | Auto-timestamp |

---

## 6. Backend Dependencies (`backend/requirements.txt`) & `.env.example`

**Instruction for AI Assistants:** During **Phase 1**, you MUST generate `backend/requirements.txt` and `backend/.env.example` with the exact contents below.

### `backend/requirements.txt`

```txt
fastapi>=0.115.0
uvicorn[standard]>=0.32.0
supabase>=2.9.0
pydantic>=2.9.0
pydantic-settings>=2.6.0
python-dotenv>=1.0.1
google-genai>=1.0.0
httpx>=0.27.0
```

### `backend/.env.example` (Safe to Commit to GitHub)

All Supabase access is backend-only. **Never** put `SUPABASE_SERVICE_ROLE_KEY` (or any Supabase key) in `frontend/`.

```env
GEMINI_API_KEY=your_gemini_api_key_here
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
FRONTEND_ORIGIN=http://localhost:5173
```

---

## 7. AI Integration, Intent Routing & Zero-Error Fallback Contract

### A. Intent Classifier (Every Free-Text Input)

Before any tool runs, `POST /api/agent/classify` routes the player's free text into exactly one lane. This is what keeps TheoTax from being a chatbot wrapper and keeps token spend down.

| Intent | Meaning | Route |
| :--- | :--- | :--- |
| `EXECUTABLE_ACTION` | A concrete action with clear parameters | Runs the economic math tools directly |
| `GOAL_PLANNING` | A multi-step/multi-month goal | Triggers the **HITL Financial Co-Pilot** (decompose → simulate → `pending_approval` card) |
| `SENTIMENT_MOOD` | Venting, mood, or social chatter | Shifts morale or spawns neighbor dialogue — **never** spends economic tools |

### B. HITL Financial Co-Pilot (`GOAL_PLANNING`)

1. **Decompose** the multi-month goal into ordered sub-steps.
2. **Simulate** with the Python math tools below, logging each step to `turn_history.agent_logs`.
3. **Return a card** (`status = "pending_approval"`) with an `approval_token` and the three actions **`Approve / Tweak / Reject`**. The backend returns **`403 Forbidden`** if the token is missing or invalid. A `Tweak` or `Reject` sets `turn_history.copilot_overridden = true`.

### C. Tools Registered in `backend/agents/tools.py`

* `get_current_city_state(session_id: str)` → Reads the session's `city_state` from Supabase.
* `run_tax_scenario(vat_rate: float, property_tax_rate: float, subsidy: float)` → Calls `calculate_next_state()` in `economy_engine.py`.
* `evaluate_protest_risk(living_cost: float, happiness: float)` → Returns `"LOW" | "MEDIUM" | "HIGH"`.

### D. Token-Efficient Batched Multi-Agent Output

After approval, the **AI World Director** produces **one single batched JSON turn call** that contains the city-wide outcome **and** concise `reasoning_log` entries for the key buildings (Warung, Kos, Campus) together. It is **never** one LLM call per building. Each entry is saved to `clusters.reasoning_log` and shown when the player clicks that building in Phaser 3.

### E. Automatic Fallback Mode (Phase 2 logic IS the fallback)

If `GEMINI_API_KEY` is missing or the API throws a timeout/429 error, `orchestrator.py` automatically runs the **deterministic planner** (the same logic built and locked in Phase 2). It executes the same Python tools, writes the same `agent_logs`, produces the same batched cluster logs, and creates a `pending_approval` proposal — flagging `mode: "fallback"` so the UI stays 100% functional with zero crashes during judging.

---

## 8. Backend & Agentic AI Architecture (Locked Before Phase 2/3)

This section locks the backend AI pipeline so Phase 2 (mock) and Phase 3 (live Gemini) share one contract.

### A. AI Orchestration Pipeline (`backend/agents/`)

**Step 1 — Intent Classifier (Structured JSON).** Every free-text input first hits a lightweight classifier that returns:

```json
{ "intent_type": "EXECUTABLE_ACTION | GOAL_PLANNING | SENTIMENT_MOOD", "confidence": 0.0, "extracted_params": {} }
```

* `EXECUTABLE_ACTION` → run the economic math tools directly with `extracted_params`.
* `GOAL_PLANNING` → hand off to the HITL Financial Co-Pilot (Step 2).
* `SENTIMENT_MOOD` → **bypasses all economic math tools**; returns only a small **morale delta** + **ambient neighbor dialogue**.

**Step 2 — HITL Financial Co-Pilot (Tool Calling + Hard Gate).** Triggered on `GOAL_PLANNING`. Gemini 2.5 Flash **decomposes** the goal and calls deterministic Python tools:

* `simulate_cashflow_projection(...)`
* `evaluate_debt_risk(...)`
* `propose_monthly_plan(...)`

The backend saves the turn as `hitl_status = "pending_approval"` with a **cryptographic `approval_token`** and **pauses turn resolution** until the player calls `POST /api/turn/confirm` with `approve` / `tweak` / `reject`. A **missing or invalid `approval_token` MUST return `403 Forbidden`**. `tweak` / `reject` set `turn_history.copilot_overridden = true`.

**Step 3 — Batched Multi-Agent World Director (1× LLM Call per Turn).** To minimize tokens and latency, each resolved turn uses a **single structured JSON call** that generates, together:

* `kabar_kota` headline + `causal_deltas` (`sisa_bln`, `harga_warung_pct`, `sentimen_mahasiswa`),
* `building_reasoning_logs` array for key NPC agents (`warung`, `kos`, `campus`, `neighbor`) → persisted to `clusters.reasoning_log`,
* Civic workflow outcomes: `KOMUNITAS` (bulk-grocery negotiation), `PETISI` (policy brief pushed to `sessions.petitions_inbox`), `DEMO` (traffic + approval impact).

### B. Strict Separation — Python Does the Math, AI Does the Reasoning

All financial arithmetic runs **deterministically inside `backend/engine/`**: the `PPN 13% / Pajak Kos 6%` stress-test, `Paylater/Pinjol` compounding interest, savings, APBD, and inflation. **Gemini only** interprets intent, invokes tools, and synthesizes multi-agent reasoning/narratives — it never computes the numbers itself.

### C. Locked FastAPI Contract (Phase 2 Mock → Phase 3 Live Gemini)

The JSON response schemas are **identical** across Phase 2 (deterministic mock) and Phase 3 (live Gemini 2.5 Flash) for:

* `POST /api/session/start`
* `POST /api/turn/action`
* `POST /api/turn/confirm`
* `POST /api/pov/switch`
* `GET /api/session/{id}/audit` (Month 12 Reflection & Policy Audit)

Swapping mock → live must require **no frontend change**.

### D. Competition-Safe Automatic Fallback

Every Gemini 2.5 Flash call is wrapped in a **timeout + error handler** (≈ 8–10s timeout, plus rate-limit/error catch) that **seamlessly falls back to the Phase 2 deterministic engine**, so live judging demos never crash. The fallback emits the same schema with `mode: "fallback"`.

---

## 9. Locked 3-Phase Token-Saving Roadmap

This order exists to **burn zero Gemini tokens until the whole game is proven deterministic**. Phases 1 and 2 spend no LLM tokens; only Phase 3 does.

### Phase 1 (Current) — Supabase DB Setup & Deterministic Backend

* **Tasks:**
  1. Apply the full schema (`sessions`, `clusters`, `turn_history` — Section 5) **via Supabase MCP**, with **RLS enabled** (default-deny) and **all new columns** present.
  2. Wire FastAPI to Supabase using `SUPABASE_SERVICE_ROLE_KEY` (backend-only; zero keys in `frontend/`).
  3. Implement every endpoint in Section 2D in **deterministic/mock mode** — the intent classifier, co-pilot, World Director, and batched cluster logs all run from hand-written deterministic logic. **0 Gemini tokens burned.**
  4. Guest Mode wiring: `POST /api/session/start` creates/loads a `sessions` row with `user_id = NULL` keyed by the `localStorage` `session_id`.
* **Definition of Done:** The three tables exist in Supabase with RLS and all new columns; `uvicorn main:app --reload` serves a full deterministic turn loop (classify → propose → approve/tweak/reject → batched cluster logs → audit) with zero Gemini calls and zero errors.

### Phase 2 — UI & Gameplay Loop Lock (against the deterministic backend)

* **Tasks:**
  1. Build the **Dual-POV Switcher** (`WARGA` ⇄ `PEMERINTAH`) — top-bar toggle and Town-Hall click.
  2. Build the **Intent Classifier & HITL Financial Co-Pilot UI** (`Approve / Tweak / Reject` card with cash-flow forecast).
  3. Build **inspectable building logs** (click Warung/Kos/Campus → `reasoning_log`).
  4. Build the **civic workflows** (`KOMUNITAS`, `PETISI`, `DEMO`) and their map feedback.
  5. Build **`Paylater / Pinjol`**, **`AI Upskilling`**, micro-shocks, and the **Month 12 Reflection & Policy Audit** screen.
  6. **HUD polish:** causal delta pills in `KABAR KOTA`; fix the bottom-left control-hint overlap with the Rara HUD panel; label the aggressive preset `Skenario Stres 2027`.
  7. **Top-bar cleanup — remove the `API` status badge:** Delete the green **`API`** status badge/button (the one next to the **`MAHASISWA`** role badge and the recenter icon on the top-right HUD bar) from the player-facing UI. After this, the top bar shows **only** clean gameplay controls: **`MAHASISWA`** (role badge), the **recenter icon**, **`GANTI PERAN`**, and **`BERANDA`**. Any API/backend connection health check stays **internal only** (console / dev logs) and is **never** rendered as a HUD badge.
* **Definition of Done:** A judge can play all 12 months end-to-end — both POVs, every workflow, the audit — entirely on the deterministic backend, with zero console errors and zero Gemini tokens.

### Phase 3 — Gemini 2.5 Flash Integration

* **Tasks:**
  1. In `backend/agents/`, swap the deterministic mocks for **live Gemini 2.5 Flash tool calling** plus the **single batched multi-agent JSON output**.
  2. Keep the Phase 2 deterministic logic wired as the **automatic competition fallback** (`mode: "fallback"`) — it runs whenever the key is missing or the API times out / rate-limits.
* **Definition of Done:** With a key, turns run on live Gemini; with the key removed or the API failing, the exact same loop runs deterministically with no crash and no visible break.

---

## 10. How to Prompt Antigravity / GitHub Copilot Per Phase

Copy and paste this template whenever starting a new phase:

```text
Read THEOTAX_DEVELOPMENT_PLAN.md.
We are currently on Phase [1 | 2 | 3].
Follow all Guardrails (Section 0, incl. Guest Mode & backend-only Supabase), Core Game Concept (Section 1), Replication Blueprint (Section 2), Visual Design System (Section 3), Anti-AI-Slop Copywriting (Section 4), Supabase schema (Section 5), and Intent/AI contracts (Section 7).
Implement ONLY the tasks listed in Phase [X] and verify the Definition of Done before moving on.
Phases 1 and 2 must burn ZERO Gemini tokens.
```