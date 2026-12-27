# TheoTax — Full Game Design Document & Gameplay Flow (GDD)

> **Genre:** 2D Isometric City-Builder & Living Fiscal Simulation (TheoTown-inspired)\
> **Peta:** `20×20` Isometric Grid (Free Pan & Zoom, Dynamic Zoning & Building Level-Up)\
> **Durasi 1 Sesi:** 12 Bulan Fiskal (Turn 1 – Turn 12) atau Mode Bebas (*Sandbox*)\
> **Konsep Inti:** Dual-POV Plot (**Government** vs. **Civilians / Mahasiswa**) + **Non-Hardcoded AI World Director** dengan **Human-in-the-Loop (HITL) Gate** di kedua POV

---

## 1. Premis & Pemilihan POV (Entry Screen `/play`)

Begitu pemain masuk ke `/play`, muncul layar **Pilih Peran (Role Selection)** dengan dua sudut pandang dan alur cerita berbeda di kota yang sama (**Kota Kampus**):

### A. POV 1: GOVERNMENT (Wali Kota — 90% Ala TheoTown + Kendali Pajak)

* **Plot Pembuka:**\
  *"Kamu baru dilantik sebagai Wali Kota di kota pendidikan yang sedang tumbuh. Kas daerah tipis, kosan mulai padat, dan kampus butuh infrastruktur. Bangun kota ini, atur pajak dengan bijak, dan putuskan rekomendasi Dewan Penasihat AI sebelum warga turun ke jalan."*
* **Gameplay Utama:**
  * Membangun jalan, melakukan *zoning* **Hunian/Kosan (R)**, **UMKM/Warung (C)**, dan **Fasilitas Publik/Kampus/Taman (P)**.
  * Mengatur **Tarif Pajak (PPN, Pajak Properti/Kos)** dan **Subsidi** atau memberi target makro ke **Dewan Penasihat AI**.
  * Melewati **HITL Approval Gate** (*Approve*, *Revisi*, atau *Tolak*) sebelum **AI World Director** menghitung konsekuensi organik ke seluruh kota.
* **Tujuan:** Mengembangkan populasi dan level kota selama 12 bulan tanpa bangkrut (`Kas <= 0`) atau memicu kerusuhan (`Risiko Demo >= 85`).

### B. POV 2: CIVILIANS / MAHASISWA (Warga Kota — Survival & Reaksi Kebijakan)

* **Plot Pembuka:**\
  *"Kamu adalah mahasiswa perantau yang tinggal di salah satu klaster kosan dengan uang saku tetap Rp3.000.000/bulan. Setiap bulan, Pemerintah AI mengeluarkan kebijakan pajak dan pembangunan baru. Bertahanlah sampai akhir tahun—atau ambil aksi kreatif dan galang suara warga jika pajak mulai mencekik."*
* **Gameplay Utama:**
  * Memantau peta kota `20×20` dan melihat langsung dampak kebijakan Pemerintah AI ke klaster tempat tinggalmu (`RUMAHMU`).
  * Mengelola **Dompet Bulanan** (Sewa Kos, Makan Warteg, Tabungan) dan **Well-Being**.
  * Melewati **HITL Decision Gate (Respons Warga):** Memilih aksi strategis (kerja part-time, pindah kos, petisi/demo) **atau mengetik aksi bebas (*free-text*)** yang dievaluasi langsung secara dinamis oleh **AI World Director**.
* **Tujuan:** Bertahan 12 bulan tanpa kehabisan uang (`Tabungan < 0`) dan menjaga *Well-being* tetap di atas ambang kritis.

---

## 2. Arsitektur Non-Hardcoded: AI World Director + Guardrails

**Aturan Utama:** Tidak ada skrip konsekuensi `if/else` yang di-*hardcode* (seperti teks berita tetap atau reaksi klaster statis). Semua konsekuensi ekonomi, sosial, dan narasi kota dihasilkan secara dinamis oleh **Gemini Structured Output (`SimulationOutcome`)** dan divalidasi ketat oleh **Pydantic**.

### Alur Kerja AI World Director (`backend/agent/world_director.py`)

1. **Input (World Snapshot JSON):** Setiap bulan atau setelah pemain melewati HITL Gate, backend mengirim kondisi kota saat ini ke Gemini:
   * `treasury`, tarif pajak & subsidi aktif, daftar klaster aktif di peta `20×20` (beserta `happiness` & `level`), `civilian_state`, aksi/keputusan pemain bulan ini, dan ringkasan 2–3 bulan terakhir.
2. **Output Terstruktur (`SimulationOutcome`):** Gemini wajib mengembalikan JSON tervalidasi berisi **delta (perubahan)** dan reaksi unik tiap klaster:

   ```json
   {
     "headline": "Pemilik Kos Blok Barat Naikkan Tarif Listrik Imbas Pajak Properti",
     "narrative": "Beberapa pemilik kos membebankan biaya air dan Wi-Fi terpisah. Mahasiswa dekat kampus mulai membentuk grup koordinasi.",
     "treasury_delta": 85.0,
     "student_kos_delta": 140.0,
     "student_food_delta": 25.0,
     "happiness_delta": -14.0,
     "protest_risk_delta": 18.0,
     "cluster_effects": [
       {
         "cluster_id": "tile_4_8",
         "mood_delta": -20,
         "level_change": 0,
         "status_badge": "SEWA MENCEKIK",
         "resident_quote": "Baru juga awal bulan, udah disuruh nambah uang listrik."
       }
     ],
     "next_hitl_prompt": "Perwakilan mahasiswa minta audiensi. Mau kasih subsidi listrik kos atau pertahankan tarif?"
   }
   ```
3. **Pydantic Clamping & Zero-Crash Fallback:**
   * Backend melakukan *clamping* agar angka dari AI selalu masuk akal (`happiness` & `protest_risk` dalam `0–100`, delta kas/biaya dalam batas realistis per bulan).
   * Jika API Gemini *timeout* atau *rate-limited*, sistem otomatis beralih ke *deterministic fallback* tanpa membuat game crash.

---

## 3. Arsitektur Peta Luas (`20×20` Isometric Grid — Phaser 3)

Peta berupa **kota penuh 400 tile (`20×20`)** yang bereaksi langsung terhadap `cluster_effects` dari AI World Director:

* **Kontrol Kamera:** Klik-tahan + geser (*drag*) atau `W A S D` untuk *pan*; *mouse wheel* untuk *zoom* (`0.6x – 1.8x`).
* **Starting Layout (Bulan 1):** 1 jalan poros utama, **Balai Kota**, **Kampus Utama**, 2 klaster **Kosan Lv.1**, dan 2 klaster **UMKM/Warteg Lv.1**.
* **Progres & Level-Up (`Lv.1 → Lv.3`):** Klaster yang terhubung jalan dan memiliki `mood` baik otomatis naik level (*Kosan Sederhana → Kos Bertingkat → Apartemen Mahasiswa*; *Warung Tenda → Sentra Warteg → Ruko Digital*). Klaster yang terdampak negatif oleh AI memunculkan badge peringatan dan kutipan warga dinamis.

---

## 4. Skema Data Hover Tooltip per Klaster (`ClusterUnit`)

Saat kursor *hover* di atas klaster mana pun di peta `20×20`, Phaser mengirim data ini ke komponen React **Floating Pixel Tooltip** (termasuk `statusBadge` dan `residentQuote` yang dihasilkan dinamis oleh AI):

```ts
export type ZoneType = 'GOV' | 'CAMPUS' | 'RESIDENTIAL' | 'COMMERCIAL' | 'PUBLIC' | 'ROAD';

export interface ClusterUnit {
  id: string;                 // misal: "tile_8_12"
  col: number;
  row: number;
  name: string;               // misal: "Klaster Kosan Melati"
  type: ZoneType;
  level: 1 | 2 | 3;
  occupants: number;
  capacity: number;
  monthlyCostOrRevenue: number; // Sewa kos/bln (R) atau omzet bulanan (C) dalam ribu Rp
  taxContribution: number;    // Setoran pajak unit ini ke Kas Kota (juta Rp/bln)
  happiness: number;          // 0 - 100
  hasRoadAccess: boolean;
  statusBadge: string;        // Dinamis dari AI, misal: "SEWA MENCEKIK" / "RAMAI PEMBELI"
  residentQuote: string;      // Kutipan warga dinamis dari AI World Director
}
```

---

## 5. Alur 1 Bulan Fiskal & Dual-POV HITL Loop

```text
[1. AKSI PETA / DOMPET] ──► [2. AI PROPOSAL / KEBIJAKAN] ──► [3. HITL GATE (APPROVE / REVISI / AKSI BEBAS)]
          ▲                                                                      │
          │                                                                      ▼
[6. NEXT MONTH (+1)] ◄── [5. UPDATE MAP & TOOLTIP AI] ◄── [4. AI WORLD DIRECTOR (KONSEKUENSI DINAMIS)]
```

---

## 6. Kondisi Menang, Kalah, & Badges

### Early Game Over

* **POV Government:** `Kas Kota <= 0` (*Kota Bangkrut*) **atau** `Risiko Demo >= 85` (*Kerusuhan Massal*).
* **POV Civilians:** `Tabungan < 0` (*Gagal Bayar Kos*) **atau** `Well-being <= 10` (*Burnout*).

### Tamat (Bulan 12 Selesai)

Menampilkan **Laporan Akhir Tahun Kota Kampus** (ringkasan naratif yang juga dirangkum oleh AI berdasarkan sejarah 12 bulan), **Skor Keseimbangan (0–100)**, dan **Badges** (*Arsitek Kota*, *Kas Surplus*, *Sahabat Mahasiswa*, *Negosiator Andal*).