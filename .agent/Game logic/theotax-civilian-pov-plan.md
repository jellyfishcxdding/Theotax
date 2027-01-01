# TheoTax — Civilian / Mahasiswa POV Plan (Citizen Survival Mode)

> **Peran Pemain:** Mahasiswa Perantau / Warga **Kota Kampus**\
> **Gaya Gameplay:** Microeconomic Survival, Manajemen Dompet Bulanan, & Aksi Sosial Dinamis di peta `20×20` yang sama\
> **Lawan / Dunia Dinamis:** **AI Pemerintah & World Director** (non-hardcoded) yang merespons kondisi kota dan aksi kreatif pemain dengan **Human-in-the-Loop (HITL) Decision Gate**\
> **Visual:** Warm Pixel-Art (`#FAF7F0` cream, `2px` `#1C1917` border, `#D94E34` terracotta, `Pixelify Sans` + `IBM Plex Mono`)

---

## 1. Plot & Objektif Civilian POV

* **Premis:** Kamu tinggal di salah satu klaster kosan (`Klaster Kosan Melati`) dengan uang saku tetap `Rp3.000.000/bulan` dan tabungan awal `Rp1.500.000`. Setiap bulan, **AI Pemerintah** di Balai Kota mengeluarkan kebijakan pajak atau pembangunan baru yang langsung menghantam harga sewa kos dan makan warteg.
* **Misi 12 Bulan:** Bertahan hidup sampai Bulan 12 tanpa bangkrut (`Tabungan < 0`), jaga **Well-Being > 10**, dan gunakan aksi strategis atau kreatifmu untuk memengaruhi kebijakan kota.

---

## 2. Kendali Penuh Pemain (Player Controls) & HITL Decision Gate

Di POV ini, game **selalu berhenti di fase `pending_decision` (HITL Gate)** setiap kali AI Pemerintah mengeluarkan kebijakan bulanan. Tidak ada hasil yang berjalan otomatis tanpa keputusan pemain:

### A. Eksplorasi Peta & Pindah Klaster (Interaksi Peta `20×20`)

* Kamera *pan & zoom* tetap aktif. Klaster tempat tinggal pemain ditandai dengan pin `RUMAHMU`.
* Pemain bisa *hover* klaster kosan lain untuk membaca sewa, mood, dan **kutipan warga dinamis dari AI**.
* **Aksi Pindah Kos:** Klik klaster kosan lain yang masih kosong untuk pindah (biaya pindahan `Rp250.000`, bisa menghemat sewa bulanan).

### B. Manajemen Gaya Hidup (Monthly Budget Controls)

Pemain mengatur alokasi bulanan sebelum merespons kebijakan:

1. **Pola Makan:** `HEMAT` (`0.85×` biaya, `well_being -4`) | `NORMAL` (`1.0×` biaya) | `NYAMAN` (`1.25×` biaya, `well_being +6`).
2. **Alokasi Waktu (3 pilihan):**
   * `KULIAH` (`Rp0`, `well_being +5`) — fokus akademik.
   * `PART_TIME` (`+Rp450.000/bln` di UMKM, `well_being -6`) — pemasukan cepat.
   * `AI_UPSKILLING` (**NEW**) — tukar waktu & sedikit biaya kursus sekarang untuk menaikkan `upskill_level`; tiap level menambah daya penghasilan `PART_TIME` di bulan berikutnya (investasi jangka menengah).

### B.1. Jebakan Finansial Modern (2026 Digital Economy)

* **`PAYLATER / PINJOL` (Jebakan Utang — NEW):** Tombol ini **hanya muncul saat `Sisa/bln < 0`**. Sekali ambil, ia menutup kekurangan bulan ini tetapi menambah `debt_balance` yang **berbunga berbunga (snowball)** tiap bulan (`pinjol_interest_rate`). Jika dibiarkan, memicu **debt spiral** yang dicatat untuk Audit Bulan 12 dan bisa berujung *Game Over*.
* **Micro-Shocks Tak Terduga (NEW):** Kejadian kecil acak yang menguji anggaran, misalnya **laptop rusak**, **tagihan medis mendadak**, atau **kiriman keluarga telat/berkurang**. Muncul sebagai kejutan di awal bulan sebelum pemain memutuskan.

### C. Aksi Sipil & Input Bebas (*Free-Text HITL Response*)

Saat kebijakan AI Pemerintah diumumkan, pemain bisa memilih salah satu **Aksi Sipil Sistemik** ATAU **mengetik aksi sendiri**. Ketiga aksi cepat ini punya efek nyata di sistem, bukan sekadar teks:

* **`KOMUNITAS`** — **negosiasi patungan belanja grosir** dengan agen warga tetangga; berhasil → **biaya makan bulanan klaster turun**.
* **`PETISI`** — mengumpulkan keluhan sedistrik menjadi **brief kebijakan terstruktur** dan mengirimnya ke **`petitions_inbox` milik mode Pemerintah** untuk ditanggapi.
* **`DEMO`** — **menurunkan trafik bisnis**, **memunculkan mini-crowd di dekat Balai Kota** di peta Phaser, dan **menjatuhkan approval** pemerintah.

* **Aksi Bebas (*Free-Text*) → Intent Classifier:** Teks bebas pemain (misal: *"Ajak 4 teman kos patungan masak bareng di dapur umum"*) diklasifikasikan lebih dulu (`EXECUTABLE_ACTION` / `GOAL_PLANNING` / `SENTIMENT_MOOD`) sebelum dieksekusi AI World Director. Hanya `EXECUTABLE_ACTION` dan `GOAL_PLANNING` yang menyentuh ekonomi.

### C.1. HITL Financial Co-Pilot (UX — untuk input `GOAL_PLANNING`)

Saat pemain mengetik tujuan banyak-langkah (misal: *"Aku mau tetap bisa nabung Rp500rb/bln sampai Bulan 12 walau pajak naik"*), intent `GOAL_PLANNING` memicu **HITL Financial Co-Pilot**. Co-Pilot:

1. Memecah tujuan jadi langkah bulanan dan menjalankan **forecast arus kas (cash-flow)**.
2. Menampilkan **kartu aksi `Approve / Tweak / Reject`** berisi ringkasan rencana + proyeksi `Sisa/bln` tiap bulan.
3. **`Approve`** menerapkan rencana (butuh `approval_token`); **`Tweak`** membuka input syarat tambahan lalu Co-Pilot menyusun ulang; **`Reject`** membatalkan. `Tweak`/`Reject` menandai giliran sebagai *co-pilot overridden* untuk Audit Bulan 12.

---

## 3. Tata Letak HUD Civilian (`/play` saat POV = `civilian`)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ [BULAN 1/12] | TABUNGAN: Rp1,5jt | WELL-BEING: 75/100 | PAJAK: PPN 11%  │  <-- Top Citizen Bar
├───────────────────────────────────────────────────┬─────────────────────┤
│                                                   │ DOMPET BULANAN      │
│            PHASER 3 ISOMETRIC MAP                 │ Pemasukan: Rp3,0jt  │
│         (Fokus ke Klaster "RUMAHMU")              │ - Kos    : Rp1,2jt  │
│                                                   │ - Makan  : Rp1,35jt │
│    [Floating Pixel Tooltip + Quote Warga AI]      │ Sisa     : +Rp450rb │
│                                                   ├─────────────────────┤
│                                                   │ HITL RESPONS WARGA  │
│                                                   │ - Pola Makan / Waktu│
│                                                   │   (Kuliah/Part/Upsk)│
│                                                   │ - Komunitas/Petisi/ │
│                                                   │   Demo / Ketik      │
│                                                   │ - [Pinjol] (jika <0)│
├───────────────────────────────────────────────────┴─────────────────────┤
│  KABAR KOTA: "Pajak properti naik 2%"  [Sisa/bln ▼][Harga Warung ▲][Sentimen ▼] │  <-- Delta Pills
└─────────────────────────────────────────────────────────────────────────┘
```

> **HUD Overlap Fix (NEW):** Reposisi *control hint* kiri-bawah (`WASD geser · Scroll zoom · Klik klaster`) agar **tidak pernah menimpa panel HUD Rara** (dompet/well-being). Tempatkan hint sebagai strip tipis di dasar kanvas peta atau geser ke atas panel bawah, bukan menumpuk di pojok kiri-bawah panel Rara.

---

## 4. Skema State Khusus Civilian (`CivilianState`)

```ts
export interface CivilianState {
  homeClusterId: string;        // ID klaster kosan tempat pemain tinggal
  monthlyAllowance: number;     // Default: 3000 (ribu Rp = Rp3.000.000)
  savings: number;              // Default: 1500 (ribu Rp = Rp1.500.000)
  wellBeing: number;            // 0 - 100 (Default: 75)
  mealPlan: 'HEMAT' | 'NORMAL' | 'NYAMAN';
  workMode: 'KULIAH' | 'PART_TIME' | 'AI_UPSKILLING';
  civicAction: 'NONE' | 'PETISI' | 'DEMO' | 'KOMUNITAS' | 'CUSTOM';
  usedPaylater?: boolean;       // true jika ambil Paylater/Pinjol bulan ini (muncul saat Sisa/bln < 0)
  customActionText?: string;    // Input free-text pemain untuk dievaluasi AI World Director
  lastPolicyHeadline: string;   // Pengumuman kebijakan dinamis dari AI Pemerintah
  lastOutcomeNarrative: string; // Konsekuensi dinamis dari aksi pemain bulan lalu
}
```

---

## 5. Alur 1 Bulan Fiskal (Monthly Tick — Civilian + AI World Director)

1. **Kebijakan AI Pemerintah:** Di awal bulan, AI Pemerintah membaca kondisi kas & kepuasan kota, lalu mengumumkan kebijakan baru (tidak *hardcoded*) di *Policy News Feed*. Status menjadi `pending_decision`.
2. **Keputusan Pemain (HITL):** Pemain melihat estimasi dampak ke Dompet Bulanan, mengatur `mealPlan` / `workMode` / pindah kos, lalu memilih aksi sipil atau mengetik `customActionText`.
3. **Eksekusi AI World Director (`POST /api/civilian/respond`):**
   * Backend mengirim `world_state` + `civilian_state` + `customActionText` ke Gemini.
   * Gemini mengembalikan `SimulationOutcome` tervalidasi Pydantic (delta tabungan, delta `wellBeing`, `cluster_effects` di peta, dan respons balik AI Pemerintah).
4. **Update Peta & Cek Menang/Kalah:**
   * Peta `20×20` dan *hover tooltip* langsung diperbarui sesuai hasil AI.
   * **Game Over:** `savings < 0` (*Gagal Bayar Kos*) atau `wellBeing <= 10` (*Burnout*).
   * **Tamat (Bulan 12):** Menampilkan **Rapor Bertahan Hidup** yang dirangkum oleh AI berdasarkan seluruh keputusan pemain.

---

## 6. Checklist Implementasi (Untuk Antigravity / Copilot)

* \[ \] `RoleSelectionModal.tsx`: Layar pilih peran (`WARGA` vs `PEMERINTAH`) saat masuk `/play` (Guest Mode, tanpa login).
* \[ \] `CitizenTopBar.tsx` & `CitizenWalletPanel.tsx`: Top bar tabungan/well-being + panel dompet bulanan + form **HITL Respons Warga** (Pola Makan, Waktu `KULIAH`/`PART_TIME`/`AI_UPSKILLING`, aksi `KOMUNITAS`/`PETISI`/`DEMO`, input *free-text*).
* \[ \] **Tombol `PAYLATER/PINJOL`**: hanya render saat `Sisa/bln < 0`; terapkan bunga *snowball* dan catat momen debt spiral.
* \[ \] **`FinancialCoPilotCard.tsx`**: kartu `Approve / Tweak / Reject` dengan forecast arus kas untuk input `GOAL_PLANNING`.
* \[ \] **Micro-shocks**: injeksi event acak (laptop rusak / tagihan medis / kiriman telat) di awal bulan.
* \[ \] **Delta Pills `KABAR KOTA`**: tampilkan `Sisa/bln`, `Harga Warung`, `Sentimen`.
* \[ \] **HUD overlap fix**: reposisi control hint kiri-bawah agar tidak menimpa panel HUD Rara.
* \[ \] `CityScene.ts` (Civilian Mode): Pin `RUMAHMU`, klik klaster kos lain untuk pindah, update *hover tooltip* dinamis, dan **klik Balai Kota untuk pindah ke POV `PEMERINTAH`**.