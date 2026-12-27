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
2. **Alokasi Waktu:** `KULIAH` (`Rp0`, `well_being +5`) | `PART_TIME` (`+Rp450.000/bln` di UMKM, `well_being -6`).

### C. Aksi Sipil & Input Bebas (*Free-Text HITL Response*)

Saat kebijakan AI Pemerintah diumumkan, pemain bisa memilih salah satu **Aksi Cepat** ATAU **mengetik aksi sendiri**:

* **Aksi Cepat:** `Tanda Tangani Petisi` | `Ikut Demo di Kampus` | `Bantu Komunitas UMKM` | `Fokus Bertahan Hidup`.
* **Aksi Bebas (*Free-Text*):** Pemain bebas mengetik strategi apa pun (misal: *"Ajak 4 teman kos patungan masak bareng di dapur umum"* atau *"Bikin thread viral soal mahalnya pajak kos sambil mention Wali Kota"*).
* **Resolusi Non-Hardcoded oleh AI World Director:** Gemini mengevaluasi kelogisan dan kreativitas aksi pemain terhadap kondisi kota saat ini, lalu mengembalikan JSON konsekuensi nyata (apakah berhasil menekan biaya makan, menaikkan solidaritas klaster, membuat AI Pemerintah melunak bulan depan, atau justru memicu *burnout*).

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
│                                                   │ - Pola Makan / Kerja│
│                                                   │ - Aksi Cepat / Ketik│
├───────────────────────────────────────────────────┴─────────────────────┤
│  BERITA AI BALAI KOTA: "Pajak properti naik 2%..."   | [KIRIM RESPONS]  │  <-- Bottom Policy Feed
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Skema State Khusus Civilian (`CivilianState`)

```ts
export interface CivilianState {
  homeClusterId: string;        // ID klaster kosan tempat pemain tinggal
  monthlyAllowance: number;     // Default: 3000 (ribu Rp = Rp3.000.000)
  savings: number;              // Default: 1500 (ribu Rp = Rp1.500.000)
  wellBeing: number;            // 0 - 100 (Default: 75)
  mealPlan: 'HEMAT' | 'NORMAL' | 'NYAMAN';
  workMode: 'KULIAH' | 'PART_TIME';
  civicAction: 'NONE' | 'PETISI' | 'DEMO' | 'KOMUNITAS' | 'CUSTOM';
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

* \[ \] `RoleSelectionModal.tsx`: Layar pilih peran (`GOVERNMENT` vs `CIVILIANS`) saat masuk `/play`.
* \[ \] `CitizenTopBar.tsx` & `CitizenWalletPanel.tsx`: Top bar tabungan/well-being + panel dompet bulanan + form **HITL Respons Warga** (pilihan cepat + input *free-text*).
* \[ \] `POST /api/civilian/respond`: Endpoint FastAPI yang memanggil `world_director.py` untuk mengevaluasi aksi pemain secara dinamis (dengan Pydantic clamping & fallback).
* \[ \] `CityScene.ts` (Civilian Mode): Pin `RUMAHMU`, klik klaster kos lain untuk pindah, dan update *hover tooltip* dinamis dari hasil AI.
* \[ \] `PolicyNewsTicker.tsx`: Menampilkan `lastPolicyHeadline` dan `lastOutcomeNarrative` dari AI World Director.