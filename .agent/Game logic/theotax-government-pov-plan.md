# TheoTax — Government POV Plan (Wali Kota / City-Builder Mode)

> **Peran Pemain:** Wali Kota **Kota Kampus**\
> **Gaya Gameplay:** 90% *TheoTown* Isometric City-Builder + Pengaturan Pajak & Subsidi + **Agentic AI Advisor & Non-Hardcoded World Director (HITL)**\
> **Peta:** `20×20` Isometric Grid (`Phaser 3`) dengan *Pan & Zoom*, *Zoning*, *Building Level-Up*, dan *Dynamic AI Hover Unit Stats*\
> **Visual:** Warm Pixel-Art (`#FAF7F0` cream, `2px` `#1C1917` border, `#D94E34` terracotta, `Pixelify Sans` + `IBM Plex Mono`)

---

## 1. Plot & Objektif Government POV

* **Premis:** Kamu mewarisi kota pendidikan yang masih berkembang. Kas daerah tipis (`Rp1.200 jt`), jalan utama baru satu ruas, dan klaster kosan mulai padat.
* **Misi 12 Bulan Fiskal:** Kembangkan populasi, naikkan level klaster kota (`Lv.1 → Lv.3`), jaga **Kas Kota > 0**, dan tahan **Risiko Demo < 85** sambil menghadapi konsekuensi sosial-ekonomi yang hidup (tidak *hardcoded*) dari **AI World Director**.

---

## 2. Kendali Penuh Pemain (Player Controls)

### A. Build & Zoning Toolbar (Bawah Layar — Ala TheoTown)

Pemain bebas memilih tool dan klik langsung di grid `20×20`:

| Tool | Kode | Biaya | Efek Langsung di Peta & Ekonomi |
| :--- | :---: | :---: | :--- |
| **Inspect** | `INSPECT` | Gratis | Mode aman untuk *hover* statistik & kutipan warga tiap klaster. |
| **Jalan (Road)** | `ROAD` | `Rp5 jt` | Membuka akses transportasi. Klaster butuh akses jalan agar bisa naik level. |
| **Zona Hunian / Kosan (R)** | `ZONE_R` | `Rp25 jt` | Menambah kapasitas penghuni & basis **Pajak Properti**. |
| **Zona UMKM / Warung (C)** | `ZONE_C` | `Rp30 jt` | Menekan biaya makan harian warga & menambah basis **PPN**. |
| **Fasilitas Publik (P)** | `ZONE_P` | `Rp45 jt` | Taman / Halte / Ruang Kampus. Menaikkan `happiness` (+12) klaster dalam radius 3 tile. |
| **Bulldoze** | `BULLDOZE` | `Rp5 jt` | Menghapus tile/bangunan untuk tata ulang kota. |

### B. Panel Fiskal, Dewan Penasihat AI, & Gerbang HITL

Pemain bisa menggeser tarif pajak (`PPN`, `Pajak Properti`, `Subsidi`) secara manual **atau** memberi instruksi makro ke **Dewan Penasihat AI**:

1. **Instruksi & Tool Calling:** Pemain mengetik target (misal: *"Tambah kas untuk bangun 2 zona kos baru tanpa bikin demo"*) atau klik **Judge Mode Preset**. Backend menjalankan **Gemini Tool Calling** (`get_current_city_state`, `run_tax_scenario`, `evaluate_protest_risk`) dan menyimpan proses berpikirnya ke `agent_logs`.
2. **HITL Approval Gate (`pending_approval`):** Kebijakan **tidak pernah langsung diterapkan**. UI menampilkan perbandingan **Sebelum vs. Sesudah** dan 3 opsi kendali pemain:
   * **Approve & Terapkan** (kirim `approval_token`) → Memicu **AI World Director** untuk mengeksekusi konsekuensi bulanan.
   * **Revisi dengan Syarat** (ketik arahan tambahan, misal: *"Jangan naikkan pajak kos, ambil dari PPN saja"*) → Agen merancang ulang proposal.
   * **Tolak** → Usulan dibatalkan tanpa mengubah kondisi kota.

---

## 3. Konsekuensi Non-Hardcoded oleh AI World Director

Setelah pemain menekan **Approve**, backend mengirim snapshot peta `20×20` + kebijakan yang baru disahkan ke **AI World Director** (`world_director.py`):

* **Tidak Ada Event Statis:** AI secara organik menentukan efek domino berdasarkan tata kota pemain (misal: jika pemain membangun banyak kosan tapi lupa membangun UMKM, AI bisa memicu *headline* kelangkaan warung murah dan inflasi harga makan).
* **Update Per-Klaster (`cluster_effects`):** AI mengembalikan `mood_delta`, `level_change`, `status_badge`, dan `resident_quote` spesifik untuk klaster-klaster tertentu di peta, yang langsung memperbarui visual Phaser dan *hover tooltip*.
* **Guardrail Pydantic:** Semua delta angka dari AI di-*clamp* oleh backend agar tetap seimbang dan tidak merusak permainan.

---

## 4. Tata Letak HUD Government (`/play` saat POV = `government`)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ [BULAN 1/12] | POP: 68 | KAS: Rp1.200jt (+45jt) | R/C/P | MOOD: 72 | AI │  <-- Top Town Stats Bar
├───────────────────────────────────────────────────┬─────────────────────┤
│                                                   │ PANEL FISKAL / AI   │
│            PHASER 3 ISOMETRIC MAP                 │ - Slider Pajak      │
│               (20×20 Pan & Zoom)                  │ - Prompt Agen AI    │
│                                                   │ - Reasoning Logs    │
│    [Floating Pixel Tooltip + Quote Warga AI]      │ - HITL Approval     │
│                                                   │ - Judge Presets     │
├───────────────────────────────────────────────────┴─────────────────────┤
│  [INSPECT] [ROAD] [KOSAN R] [UMKM C] [PUBLIK P] [BULLDOZE] | [NEXT BLN] │  <-- Bottom TheoTown Bar
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Checklist Implementasi (Untuk Antigravity / Copilot)

* \[ \] `CityScene.ts`: Grid `20×20`, *pan & zoom*, placement preview, dan rendering dinamis untuk `cluster_effects` (level-up & badge protes dari AI).
* \[ \] `BuildToolbar.tsx` & `TownStatsBar.tsx`: 6 tool ala TheoTown + Top Bar (Populasi, Kas, R/C/P Demand, Mood, Risiko Demo).
* \[ \] `TaxAndAgentPanel.tsx` & `ApprovalGate.tsx`: Slider manual, prompt AI, log *tool-calling*, dan tombol **Approve / Revisi / Tolak**.
* \[ \] `backend/agent/world_director.py`: Menghasilkan `SimulationOutcome` (JSON terstruktur + Pydantic clamping) setelah kebijakan disetujui.
* \[ \] `UnitHoverTooltip.tsx`: Menampilkan statistik `ClusterUnit` beserta `statusBadge` dan `residentQuote` dinamis dari AI.