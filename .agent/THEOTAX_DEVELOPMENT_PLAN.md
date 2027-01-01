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

## 5. Database Architecture & Schema (Zero-Error Setup)

Use **SQLAlchemy ORM** with **SQLite (`theotax.db`)** by default so the project runs locally with **zero external database setup**. Switching to **Supabase (PostgreSQL)** later only requires changing `DATABASE_URL` in `.env`.

### Database File Location

* `backend/core/database.py` (engine, `SessionLocal`, `Base`, and `init_db()` called automatically on FastAPI startup).
* `backend/models/db_models.py` (all 4 tables below).

### Table Definitions

#### 1. `game_sessions`

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `String (UUID, PK)` | Unique session ID (stored in browser `localStorage`) |
| `city_name` | `String` | Default: `"Kota Kampus"` |
| `current_turn` | `Integer` | Starts at `1` (Bulan 1–6) |
| `balance_score` | `Float` | Gamification score (0–100) |
| `badges_json` | `Text (JSON)` | Earned milestone badges |
| `created_at` | `DateTime` | Auto-timestamp |

#### 2. `city_states`

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `Integer (PK, Auto)` | Snapshot ID |
| `session_id` | `String (FK -> game_sessions.id)` | Links to active game |
| `turn` | `Integer` | Turn number |
| `treasury` | `Float` | **Gov POV:** Kas Kota (juta Rp) |
| `vat_rate` | `Float` | **Gov POV:** PPN (%) |
| `property_tax_rate` | `Float` | **Gov POV:** Pajak Kos/Properti (%) |
| `subsidy_allocation` | `Float` | **Gov POV:** Subsidi (juta Rp) |
| `student_living_cost` | `Float` | **Student POV:** Living cost index |
| `student_kos_cost` | `Float` | **Student POV:** Monthly kos rent (ribu Rp) |
| `student_food_cost` | `Float` | **Student POV:** Monthly food cost (ribu Rp) |
| `student_happiness` | `Float` | **Student POV:** `0.0` to `100.0` |
| `protest_risk` | `Float` | **Shared:** `0.0` to `100.0` |
| `created_at` | `DateTime` | Auto-timestamp |

#### 3. `policy_proposals`

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `String (UUID, PK)` | Unique `proposal_id` |
| `session_id` | `String (FK -> game_sessions.id)` | Links to active game |
| `user_goal` | `Text` | High-level instruction from Government POV |
| `proposed_vat_rate` | `Float` | Agent's proposed PPN |
| `proposed_property_tax_rate` | `Float` | Agent's proposed property tax |
| `proposed_subsidy` | `Float` | Agent's proposed subsidy |
| `projected_treasury` | `Float` | Deterministic output from `economy_engine.py` |
| `projected_living_cost` | `Float` | Deterministic output from `economy_engine.py` |
| `projected_protest_risk` | `Float` | Deterministic output from `economy_engine.py` |
| `risk_level` | `String` | `"LOW"`, `"MEDIUM"`, or `"HIGH"` |
| `status` | `String` | `"pending_approval"`, `"approved"`, or `"rejected"` |
| `approval_token` | `String` | Secret token required by `POST /api/policy/approve` |
| `ai_summary` | `Text` | Concise Indonesian explanation of Gov vs. Student trade-offs |
| `created_at` | `DateTime` | Auto-timestamp |

#### 4. `agent_logs`

| Column | Type | Description |
| :--- | :--- | :--- |
| `id` | `Integer (PK, Auto)` | Log ID |
| `proposal_id` | `String (FK -> policy_proposals.id)` | Links to specific proposal |
| `step_number` | `Integer` | Sequential step (`1`, `2`, `3`, ...) |
| `step_type` | `String` | `"DECOMPOSE"`, `"TOOL_CALL"`, `"TOOL_RESULT"`, or `"PROPOSAL"` |
| `tool_name` | `String (Nullable)` | e.g., `"run_tax_scenario"` |
| `detail_json` | `Text (JSON)` | Arguments, outputs, or reasoning text |
| `created_at` | `DateTime` | Auto-timestamp |

---

## 6. Backend Dependencies (`backend/requirements.txt`) & `.env.example`

**Instruction for AI Assistants:** During **Phase 1**, you MUST generate `backend/requirements.txt` and `backend/.env.example` with the exact contents below.

### `backend/requirements.txt`

```txt
fastapi>=0.115.0
uvicorn[standard]>=0.32.0
sqlalchemy>=2.0.35
pydantic>=2.9.0
pydantic-settings>=2.6.0
python-dotenv>=1.0.1
google-genai>=1.0.0
httpx>=0.27.0
```

### `backend/.env.example` (Safe to Commit to GitHub)

```env
GEMINI_API_KEY=your_gemini_api_key_here
DATABASE_URL=sqlite:///./theotax.db
FRONTEND_ORIGIN=http://localhost:5173
```

---

## 7. AI Integration & Zero-Error Fallback Contract

1. **SDK:** Use the official `google-genai` Python SDK (`gemini-2.5-flash` model) with **Function Calling / Tool Calling**.
2. **Tools Registered in `backend/agents/tools.py`:**
   * `get_current_city_state(session_id: str)` → Queries `city_states` in SQLite.
   * `run_tax_scenario(vat_rate: float, property_tax_rate: float, subsidy: float)` → Calls `calculate_next_state()` in `economy_engine.py`.
   * `evaluate_protest_risk(living_cost: float, happiness: float)` → Returns `"LOW" | "MEDIUM" | "HIGH"`.
3. **Structured Output & Logging:** Every tool call is logged into `agent_logs` before returning the final `PolicyProposal` to the frontend.
4. **Automatic Fallback Mode:** If `GEMINI_API_KEY` is missing or the API throws a timeout/429 error, `orchestrator.py` automatically runs a **Deterministic Policy Planner** that still executes the exact same Python tools, writes to `agent_logs`, and creates a `pending_approval` proposal—flagging `mode: "fallback"` in the response so the UI stays 100% functional with zero crashes.

---

## 8. The 8-Phase Execution Roadmap

### Phase 1: Repository Foundation, `requirements.txt`, Database Init & Routing

* **Tasks:**
  1. Verify `.gitignore` excludes `node_modules/`, `dist/`, `venv/`, `__pycache__/`, `.env`, and `*.db`.
  2. Configure Tailwind CSS in `frontend/` and install `react-router-dom`, `lucide-react`, and `phaser`.
  3. Load `Pixelify Sans`, `IBM Plex Mono`, and `Inter` in `frontend/index.html`.
  4. Set up `frontend/src/App.tsx` with routes `/` (`LandingPage`) and `/play` (`SimulationPage` placeholder).
  5. Generate `backend/requirements.txt` and `backend/.env.example` (Section 6), then create `backend/core/database.py` and `backend/models/db_models.py` (Section 5).
  6. Set up `backend/main.py` with CORS, automatic `init_db()` on startup, and `GET /health`.
* **Definition of Done:** `pip install -r requirements.txt`, `npm run dev`, and `uvicorn main:app --reload` all succeed with zero errors; `theotax.db` is auto-created with all 4 tables.

### Phase 2: Design System & Hybrid Dual-POV Landing Page (`/`)

* **Tasks:**
  1. Build reusable sharp-edged UI primitives (`Button`, `StatusBadge`, `PanelCard`, `DialogBox`) following Section 3 tokens.
  2. Implement `frontend/src/pages/LandingPage.tsx`:
     * **Top Nav:** Pixel `THEOTAX` wordmark, uppercase `font-pixel` links, terracotta pixel CTA.
     * **Hero:** Sunset backdrop with a cream pixel card, large `font-pixel` uppercase headline, terracotta `▶ MULAI SIMULASI` pixel button, pixel sun and skyline.
     * **ALIF-Style Dialog Strip:** Interactive RPG dialog box (`LANJUT ▶`) contrasting **POV Mahasiswa Kos** and **POV Pemerintah / Dewan Penasihat AI**.
     * **Dual-POV Showcase:** Side-by-side cards showing **POV Pemerintah** vs. **POV Mahasiswa**.
     * **Quest Log (4 Langkah Agentic AI)**, **World Map (4 Zona Kota)**, and **Press Start Footer CTA**.
  3. Audit all Indonesian copy against Section 4 (Anti-AI-Slop Rule).
* **Definition of Done:** Responsive on desktop/laptop, zero console errors, consistent cream/ink pixel-art aesthetic (Section 3).

### Phase 3: Phaser 3 Isometric Grid Engine (`CityScene.ts`)

* **Tasks:**
  1. Create `frontend/src/game/types.ts` matching `CityState` and `ActivePOV` (`"government" | "student"`).
  2. Build `frontend/src/game/scenes/CityScene.ts` using the exact 6x6 isometric projection and 4 zones in Section 2C.
  3. Implement `updateCityVisuals(state: CityState, activePov: ActivePOV)` for protest/growth animations and POV zone highlighting.
  4. Build `frontend/src/components/PhaserGame.tsx` as the React ↔ Phaser bridge.
* **Definition of Done:** `/play` renders the isometric city smoothly; state updates and POV toggles update the canvas without recreating the Phaser instance.

### Phase 4: Deterministic Economy Engine & Session API

* **Tasks:**
  1. Create `backend/schemas/policy.py` (Pydantic models matching Section 2D).
  2. Implement `backend/engine/economy_engine.py` using the exact formulas in Section 2B and `INITIAL_CITY_STATE` in Section 2A.
  3. Implement `POST /api/session/start` and `GET /api/session/{session_id}`.
* **Definition of Done:** Starting a session writes Turn 1 to `theotax.db`, and refreshing `/play` restores the exact saved state.

### Phase 5: Agentic AI Orchestrator (Gemini Tool Calling + Fallback)

* **Tasks:**
  1. Create `backend/agents/tools.py` (`get_current_city_state`, `run_tax_scenario`, `evaluate_protest_risk`).
  2. Create `backend/agents/orchestrator.py` (Gemini tool-calling loop + automatic deterministic fallback).
  3. Implement `POST /api/agent/propose` writing to `agent_logs` and `policy_proposals` (`status = "pending_approval"`).
* **Definition of Done:** Calling `/api/agent/propose` populates `agent_logs` and `policy_proposals` with zero unhandled exceptions (with or without an API key).

### Phase 6: Hard Human-in-the-Loop (HITL) Approval Gate

* **Tasks:**
  1. Implement `POST /api/policy/approve` (validates `approval_token`, returns `403` if invalid, increments `current_turn`, inserts new `city_states` row, evaluates win/lose & badges).
  2. Implement `POST /api/policy/reject`.
  3. Build `frontend/src/components/ApprovalGate.tsx` showing **Before vs. After** impact for both POVs, expandable `agent_logs`, and sharp **Approve & Terapkan** / **Tolak** buttons.
* **Definition of Done:** Approving updates `theotax.db` and animates Phaser; rejecting leaves the city unchanged.

### Phase 7: Full Dual-POV Integration, Gamification & "Judge Mode"

* **Tasks:**
  1. Create `frontend/src/services/api.ts` connecting all endpoints in Section 2D.
  2. Build the **POV Switcher** (`POV PEMERINTAH` | `POV MAHASISWA`) in `SimulationPage.tsx` with `TaxControlPanel.tsx`, `ApprovalGate.tsx`, `StudentStats.tsx` (*Dompet Bulanan*), and ALIF-style **Suara Mahasiswa** dialog box.
  3. Display **Skor Keseimbangan Kota**, **Turn Counter (Bulan 1–6)**, **Badges**, and **Game Over / Term Complete** modal.
  4. Add the 3-button **"Judge Mode" Preset Scenarios** bar (Safe, High-Risk, Pro-Mahasiswa).
* **Definition of Done:** A judge can open `/play`, click 1 preset scenario, watch reasoning + tool calls, Approve/Reject, toggle POVs, and see the city react in under 3 minutes.

### Phase 8: Polish, Error Handling & Demo Readiness

* **Tasks:**
  1. Verify loading states, error handling, `npm run build`, and `uvicorn main:app` with zero warnings/errors.
  2. Verify visual consistency between `/` and `/play`.
  3. Verify `.env` and `theotax.db` are ignored by Git.
  4. Write a crisp `README.md` with setup steps and mapping to the 4 Agentic AI criteria.
* **Definition of Done:** Full 3-minute demo runs end-to-end with zero errors.

---

## 9. How to Prompt Antigravity / GitHub Copilot Per Phase

Copy and paste this template whenever starting a new phase:

```text
Read THEOTAX_DEVELOPMENT_PLAN.md.
We are currently on Phase [X].
Follow all Guardrails (Section 0), Core Game Concept & Replication Blueprint (Sections 1–2), Visual Design System (Section 3), Anti-AI-Slop Copywriting (Section 4), and Database/AI contracts (Sections 5–7).
Implement ONLY the tasks listed in Phase [X] and verify the Definition of Done before moving on.
```