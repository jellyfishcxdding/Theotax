import {
  ArrowLeftRight,
  Building2,
  GraduationCap,
  Home,
  Landmark,
  Store,
  Wallet,
} from 'lucide-react';
import Button from '../components/ui/Button';
import DialogBox from '../components/ui/DialogBox';
import PanelCard from '../components/ui/PanelCard';
import StatusBadge from '../components/ui/StatusBadge';
import ThemeToggle from '../components/ui/ThemeToggle';
import type { DialogLine } from '../components/ui/types';
import { PixelSkyline, PixelSun } from '../components/landing/PixelScenery';

const NAV_LINKS = [
  { href: '#pov', label: '2 Peran' },
  { href: '#peta', label: 'Peta 20×20' },
  { href: '#alur', label: 'Alur Main' },
];

const DIALOG_LINES: DialogLine[] = [
  {
    speaker: 'Rara, anak kos',
    pov: 'student',
    text: 'Bulan ini kos naik 150 ribu. Kata ibu kos, gara-gara pajak properti naik.',
  },
  {
    speaker: 'Dewan Penasihat AI',
    pov: 'government',
    text: 'Kas daerah bulan ini seret. Opsinya cuma naikkan PPN, naikkan pajak kos, atau kurangi subsidi.',
  },
  {
    speaker: 'Rara, anak kos',
    pov: 'student',
    text: 'Kalau PPN naik lagi, nasi warteg bisa tembus 18 ribu. Uang saku nggak nutup sampai akhir bulan.',
  },
  {
    speaker: 'Dewan Penasihat AI',
    pov: 'government',
    text: 'Saya hitung dulu risikonya. Kebijakan tetap saya tahan sampai kamu tekan setuju.',
  },
];

// Turn-1 baseline from THEOTAX_DEVELOPMENT_PLAN.md (Section 2A)
const GOV_STATS = [
  { label: 'Kas Kota', value: 'Rp1.200 jt' },
  { label: 'PPN', value: '11%' },
  { label: 'Pajak Kos', value: '5%' },
  { label: 'Subsidi', value: 'Rp150 jt' },
];

const WALLET = [
  { label: 'Sewa kos', value: 'Rp1.200.000', pct: 40, color: 'bg-terracotta' },
  { label: 'Makan', value: 'Rp1.350.000', pct: 45, color: 'bg-mustard' },
  { label: 'Sisa', value: 'Rp450.000', pct: 15, color: 'bg-moss' },
];

// Real 20x20 starting clusters from backend/engine/world_grid.py
const TOWN_ZONES = [
  {
    name: 'Balai Kota',
    coord: '(8,8)',
    pov: 'government' as const,
    icon: Landmark,
    note: 'Pusat keputusan PPN, pajak kos, dan subsidi bulanan.',
  },
  {
    name: 'Kampus Utama',
    coord: '(11,8)',
    pov: 'student' as const,
    icon: GraduationCap,
    note: 'Anak BEM mulai kumpul di sini begitu risiko demo lewat 60%.',
  },
  {
    name: 'Klaster Kosan Melati',
    coord: '(6,8)',
    pov: 'student' as const,
    icon: Home,
    note: 'Kosan awalmu kalau main jadi mahasiswa. Bisa pindah ke kos lain.',
  },
  {
    name: 'Sentra Warteg Kampus',
    coord: '(12,10)',
    pov: 'student' as const,
    icon: Store,
    note: 'Harga nasi telur dan omzet warung ikut goyang tiap PPN berubah.',
  },
];

const TURN_STEPS = [
  {
    step: '01',
    title: 'Atur kota atau isi dompet',
    desc: 'Sebagai Wali Kota, bangun jalan, kosan, atau UMKM di peta 20×20. Sebagai mahasiswa, pilih pola makan, part-time, atau pindah kos.',
  },
  {
    step: '02',
    title: 'Cek hitungan bulan ini',
    desc: 'Setiap geseran PPN, pajak kos, dan subsidi langsung memengaruhi kas kota, harga makan, dan sewa kos.',
  },
  {
    step: '03',
    title: 'Ambil keputusan',
    desc: 'Tidak ada kebijakan yang jalan sendiri. Kamu yang menyetujui langkah kota atau meresponsnya sebagai warga, termasuk mengetik aksi bebas.',
  },
  {
    step: '04',
    title: 'Lanjut ke bulan berikutnya',
    desc: 'Peta bereaksi sesuai pilihanmu. Jaga kas daerah atau tabunganmu sampai akhir Bulan 6.',
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-cream text-ink selection:bg-terracotta selection:text-cream">
      {/* ---------- Top nav ---------- */}
      <header className="sticky top-0 z-50 border-b-2 border-ink bg-cream">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a
            href="#top"
            className="flex shrink-0 items-center gap-2 font-pixel text-xl font-bold tracking-wide"
          >
            <span className="flex h-8 w-8 items-center justify-center border-2 border-ink bg-terracotta text-cream shadow-pixel-sm">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
            THEOTAX
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-6 font-pixel text-sm uppercase tracking-wider md:flex"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="transition-colors hover:text-terracotta"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <Button to="/play" size="sm" className="min-h-[40px] px-3 py-2 text-xs sm:px-4 sm:text-sm">
              Mulai Main
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* ---------- Hero (game title screen) ---------- */}
        <section
          id="top"
          className="sunset-backdrop relative overflow-hidden border-b-2 border-ink"
        >
          <PixelSun className="pointer-events-none absolute left-1/2 top-8 w-[min(68vw,460px)] -translate-x-1/2" />

          <div className="relative z-10 mx-auto max-w-6xl px-4 pb-36 pt-14 sm:px-6 sm:pb-44 sm:pt-20">
            <div className="pixel-panel mx-auto max-w-3xl p-6 text-center sm:p-10">
              <h1 className="font-pixel text-4xl font-bold uppercase leading-[1.06] sm:text-6xl lg:text-7xl">
                Pegang kas kota,
                <br />
                <span className="text-terracotta">atau bertahan di kosan.</span>
              </h1>

              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                Simulasi pajak di Kota Kampus selama enam bulan. Naikkan PPN satu
                persen saja, harga nasi warteg dan emosi anak kos langsung ikut naik.
              </p>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                <Button to="/play" size="lg" className="min-h-[48px]">
                  Mulai Simulasi
                </Button>
                <Button href="#pov" variant="secondary" size="lg" className="min-h-[48px]">
                  Lihat 2 Peran
                </Button>
              </div>
            </div>
          </div>

          <PixelSkyline className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full sm:h-40" />
        </section>

        {/* ---------- In-game dialog strip ---------- */}
        <section className="border-b-2 border-ink bg-paper py-12 sm:py-16">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <DialogBox lines={DIALOG_LINES} />
          </div>
        </section>

        {/* ---------- Dual-POV showcase ---------- */}
        <section id="pov" className="border-b-2 border-ink py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-pixel text-3xl font-bold uppercase leading-tight sm:text-4xl">
                Satu pajak, dua dompet berbeda
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-muted sm:text-base">
                Ini angka awal Kota Kampus saat kamu mulai di Bulan 1.
              </p>
            </div>

            <div className="mt-8 grid items-stretch gap-5 lg:grid-cols-[1fr_auto_1fr]">
              {/* Government */}
              <PanelCard
                title={
                  <span className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Wali Kota (Pemerintah)
                  </span>
                }
                bodyClassName="flex flex-1 flex-col justify-between p-5 sm:p-6"
              >
                <div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-b-2 border-dashed border-ink pb-4">
                    {GOV_STATS.map((s) => (
                      <div key={s.label} className="min-w-0">
                        <dt className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">
                          {s.label}
                        </dt>
                        <dd className="mt-0.5 truncate font-mono text-lg font-bold">
                          {s.value}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <ul className="mt-4 space-y-2 text-sm text-ink-muted">
                    <li>Bangun jalan, kosan, UMKM, dan taman di grid 20×20.</li>
                    <li>Geser tarif PPN, pajak kos, dan subsidi bulanan.</li>
                    <li>Permainan berhenti kalau kas Rp0 atau risiko demo tembus 85%.</li>
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink pt-4">
                  <span className="font-mono text-xs text-ink-muted">
                    Risiko demo awal: <strong className="text-ink">22/100</strong>
                  </span>
                  <StatusBadge tone="safe">Aman</StatusBadge>
                </div>
              </PanelCard>

              <div className="flex items-center justify-center" aria-hidden="true">
                <span className="flex h-11 w-11 items-center justify-center border-2 border-ink bg-mustard shadow-pixel-sm">
                  <ArrowLeftRight className="h-5 w-5 rotate-90 lg:rotate-0" />
                </span>
              </div>

              {/* Civilians / Student */}
              <PanelCard
                title={
                  <span className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Mahasiswa (Civilians)
                  </span>
                }
                bodyClassName="flex flex-1 flex-col justify-between p-5 sm:p-6"
              >
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-pixel text-xs uppercase tracking-wider text-ink-muted">
                      Uang saku per bulan
                    </span>
                    <span className="font-mono text-xl font-bold sm:text-2xl">
                      Rp3.000.000
                    </span>
                  </div>

                  {/* Segmented wallet bar */}
                  <div
                    className="mt-3 flex h-5 border-2 border-ink"
                    role="img"
                    aria-label="Pembagian uang saku: 40% sewa kos, 45% makan, 15% sisa"
                  >
                    {WALLET.map((w, i) => (
                      <div
                        key={w.label}
                        className={`${w.color} ${i < WALLET.length - 1 ? 'border-r-2 border-ink' : ''}`}
                        style={{ width: `${w.pct}%` }}
                      />
                    ))}
                  </div>

                  <dl className="mt-3 space-y-1.5 border-b-2 border-dashed border-ink pb-4 text-sm">
                    {WALLET.map((w) => (
                      <div key={w.label} className="flex items-center justify-between gap-2">
                        <dt className="flex items-center gap-2">
                          <span className={`h-3 w-3 shrink-0 border-2 border-ink ${w.color}`} />
                          {w.label}
                        </dt>
                        <dd className="font-mono font-semibold">{w.value}</dd>
                      </div>
                    ))}
                  </dl>

                  <ul className="mt-4 space-y-2 text-sm text-ink-muted">
                    <li>Atur pola makan, kerja part-time, atau pindah kos.</li>
                    <li>Pilih petisi, demo, komunitas, atau ketik aksimu sendiri.</li>
                    <li>Tabungan minus atau well-being jatuh ke 10 berarti kamu gugur.</li>
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t-2 border-ink pt-4">
                  <span className="font-mono text-xs text-ink-muted">
                    Well-being awal: <strong className="text-ink">75/100</strong>
                  </span>
                  <StatusBadge tone="pending">Tabungan Rp1,5 jt</StatusBadge>
                </div>
              </PanelCard>
            </div>
          </div>
        </section>

        {/* ---------- Asymmetric Map + Turn Loop ---------- */}
        <section id="peta" className="border-b-2 border-ink bg-paper py-14 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
            {/* Real 20x20 zones as tight bordered rows */}
            <div>
              <h2 className="font-pixel text-3xl font-bold uppercase leading-tight sm:text-4xl">
                Peta 20×20 Kota Kampus
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted sm:text-base">
                Empat titik utama yang aktif sejak Bulan 1. Geser dengan drag atau WASD, lalu zoom pakai scroll.
              </p>

              <div className="mt-6 divide-y-2 divide-ink border-2 border-ink bg-cream shadow-pixel">
                {TOWN_ZONES.map((zone) => {
                  const Icon = zone.icon;
                  const isGov = zone.pov === 'government';
                  return (
                    <div key={zone.name} className="flex items-start gap-4 p-4">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center border-2 border-ink ${
                          isGov ? 'bg-ink text-cream' : 'bg-terracotta text-cream'
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <h3 className="font-pixel text-lg uppercase leading-tight">
                            {zone.name}
                          </h3>
                          <span className="font-mono text-xs text-ink-muted">
                            {zone.coord}
                          </span>
                        </div>
                        <p className="mt-1 text-sm leading-snug text-ink-muted">
                          {zone.note}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Compact turn loop */}
            <div id="alur" className="scroll-mt-20">
              <h2 className="font-pixel text-3xl font-bold uppercase leading-tight sm:text-4xl">
                Alur tiap bulan
              </h2>
              <ol className="mt-6 space-y-5">
                {TURN_STEPS.map((item) => (
                  <li key={item.step} className="flex items-start gap-4">
                    <span className="font-mono text-xl font-bold leading-none text-terracotta">
                      {item.step}
                    </span>
                    <div className="min-w-0 border-b-2 border-dashed border-ink/40 pb-4">
                      <h3 className="font-pixel text-lg uppercase leading-tight">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ---------- Final CTA ---------- */}
        <section className="sunset-backdrop border-b-2 border-ink py-14 sm:py-20">
          <div className="mx-auto max-w-2xl px-4 sm:px-6">
            <div className="pixel-panel p-6 text-center sm:p-10">
              <h2 className="font-pixel text-3xl font-bold uppercase leading-tight sm:text-4xl">
                Bulan 1 sudah jalan. Mau pegang Balai Kota atau jadi anak kos?
              </h2>
              <p className="mt-3 text-sm text-ink-muted sm:text-base">
                Pilih peranmu dan coba bertahan sampai akhir Bulan 6.
              </p>
              <Button to="/play" size="lg" className="mt-7 min-h-[48px]">
                Mulai Simulasi
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="bg-ink py-6 text-cream">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 font-mono text-xs sm:px-6">
          <span>THEOTAX · Kota Kampus (20×20)</span>
          <a href="/play" className="underline underline-offset-4 hover:text-mustard">
            Buka simulasi
          </a>
        </div>
      </footer>
    </div>
  );
}
