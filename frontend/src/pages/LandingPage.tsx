import {
    Building2,
    GraduationCap,
    Home,
    Landmark,
    Store,
    Wallet,
    ArrowLeftRight,
} from 'lucide-react';
import Button from '../components/ui/Button';
import DialogBox from '../components/ui/DialogBox';
import PanelCard from '../components/ui/PanelCard';
import StatusBadge from '../components/ui/StatusBadge';
import ThemeToggle from '../components/ui/ThemeToggle';
import type { DialogLine } from '../components/ui/types';
import { PixelSkyline, PixelSun } from '../components/landing/PixelScenery';

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

const NAV_LINKS = [
    { href: '#top', label: 'Home' },
    { href: '#pov', label: '2 POV' },
    { href: '#alur', label: 'Alur' },
    { href: '#agentic', label: 'Agentic AI' },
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
        text: 'Kas kota defisit 8%. Ada tiga opsi: naikkan PPN, naikkan pajak kos, atau potong subsidi.',
    },
    {
        speaker: 'Rara, anak kos',
        pov: 'student',
        text: 'Kalau PPN naik lagi, nasi warteg bisa tembus 18 ribu. Uang saku nggak sampai akhir bulan.',
    },
    {
        speaker: 'Dewan Penasihat AI',
        pov: 'government',
        text: 'Opsi paling aman sudah saya hitung. Tapi tidak akan saya terapkan sebelum Anda setuju.',
    },
];

// Turn-1 baseline from the dev plan (Section 2A)
const GOV_STATS = [
    { label: 'Kas Kota', value: 'Rp1.200 jt' },
    { label: 'PPN', value: '11%' },
    { label: 'Pajak Kos', value: '5%' },
    { label: 'Subsidi', value: 'Rp150 jt/bln' },
];

const WALLET = [
    { label: 'Uang kos', value: 'Rp1.200.000', pct: 40, color: 'bg-terracotta' },
    { label: 'Makan', value: 'Rp1.350.000', pct: 45, color: 'bg-mustard' },
    { label: 'Sisa', value: 'Rp450.000', pct: 15, color: 'bg-moss' },
];

const QUEST_STEPS = [
    {
        step: '01',
        tag: 'Target',
        title: 'Kasih instruksi',
        desc: 'Tulis tujuanmu sebagai pemerintah. Contoh: tambal defisit kas 10% tanpa bikin mahasiswa demo.',
    },
    {
        step: '02',
        tag: 'Tool call',
        title: 'AI menghitung',
        desc: 'Agen memecah tugas, memanggil mesin ekonomi, lalu menghitung efeknya ke uang kos dan harga makan.',
    },
    {
        step: '03',
        tag: 'Approval',
        title: 'Kamu memutuskan',
        desc: 'Kebijakan ditahan sampai kamu klik Approve atau Tolak. Tanpa persetujuan, kota tidak berubah.',
    },
    {
        step: '04',
        tag: 'Dampak',
        title: 'Kota bereaksi',
        desc: 'Bulan berganti. Kas bisa surplus, warung bisa ramai, atau mahasiswa turun ke jalan.',
    },
];

const ZONES = [
    {
        name: 'Balai Kota',
        coord: '(1,1)',
        pov: 'government' as const,
        icon: Landmark,
        desc: 'Tempat tarif PPN, pajak kos, dan subsidi diputuskan.',
        reaction: 'Disorot saat POV Pemerintah aktif.',
    },
    {
        name: 'Kampus Utama',
        coord: '(4,1)',
        pov: 'student' as const,
        icon: GraduationCap,
        desc: 'Kalau biaya hidup kelewat mahal, demo mulai dari sini.',
        reaction: 'Tanda demo berkedip saat risiko demo ≥ 60.',
    },
    {
        name: 'Kawasan Kosan',
        coord: '(1,4)',
        pov: 'student' as const,
        icon: Home,
        desc: 'Pajak properti naik, ibu kos ikut naikkan sewa.',
        reaction: 'Berubah merah saat kos > Rp1.400.000.',
    },
    {
        name: 'Warung & UMKM',
        coord: '(4,4)',
        pov: 'student' as const,
        icon: Store,
        desc: 'Paling sensitif sama PPN. Harga nasi dan es teh bergerak dari sini.',
        reaction: 'Tumbuh hijau saat kas ≥ Rp1.300 jt dan risiko demo < 40.',
    },
];

// Real output of calculate_next_state(vat=12, prop=6, subsidy=140) from the Turn-1 baseline
const AGENT_LOG = [
    { step: '01', type: 'DECOMPOSE', detail: 'target: tambal defisit tanpa memicu demo' },
    { step: '02', type: 'TOOL_CALL', detail: 'get_current_city_state()' },
    { step: '03', type: 'TOOL_CALL', detail: 'run_tax_scenario(vat=12, prop=6, sub=140)' },
    { step: '04', type: 'TOOL_RESULT', detail: 'kas 1212.0 · biaya hidup 101.6 · demo 28.8' },
    { step: '05', type: 'PROPOSAL', detail: 'risk=LOW · status=pending_approval' },
];

/* ------------------------------------------------------------------ */
/* Small local pieces                                                  */
/* ------------------------------------------------------------------ */

function SectionHeading({ label, title, children }: { label: string; title: string; children?: string }) {
    return (
        <div className="max-w-2xl">
            <p className="font-pixel text-sm uppercase tracking-widest text-terracotta">■ {label}</p>
            <h2 className="mt-3 font-pixel text-3xl font-bold uppercase leading-tight sm:text-4xl">{title}</h2>
            {children && <p className="mt-3 text-ink-muted">{children}</p>}
        </div>
    );
}

function StatCell({ label, value }: { label: string; value: string }) {
    return (
        <div className="border-2 border-ink bg-paper p-3">
            <p className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">{label}</p>
            <p className="mt-1 font-mono text-lg font-bold">{value}</p>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function LandingPage() {
    return (
        <div className="min-h-screen bg-cream text-ink selection:bg-terracotta selection:text-cream">
            {/* ---------- Top nav ---------- */}
            <header className="sticky top-0 z-50 border-b-2 border-ink bg-cream">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
                    <a href="#top" className="flex items-center gap-2 font-pixel text-xl font-bold tracking-wide">
                        <span className="flex h-8 w-8 items-center justify-center border-2 border-ink bg-terracotta text-cream shadow-pixel-sm">
                            <Building2 className="h-4 w-4" />
                        </span>
                        THEOTAX
                    </a>

                    <nav className="hidden items-center gap-7 font-pixel text-sm uppercase tracking-wider md:flex">
                        {NAV_LINKS.map((link) => (
                            <a key={link.href} href={link.href} className="hover:text-terracotta">
                                {link.label}
                            </a>
                        ))}
                    </nav>

                    <div className="flex items-center gap-3">
                        <ThemeToggle />
                        <Button to="/play" size="sm" className="sm:px-4 sm:py-2 sm:text-sm">
                            ▶ Mulai Simulasi
                        </Button>
                    </div>
                </div>
            </header>

            {/* ---------- Hero (sunset + cream card) ---------- */}
            <section id="top" className="sunset-backdrop relative overflow-hidden border-b-2 border-ink">
                <PixelSun className="pointer-events-none absolute left-1/2 top-10 w-[min(70vw,520px)] -translate-x-1/2" />

                <div className="relative z-10 mx-auto max-w-6xl px-6 pb-40 pt-16 sm:pt-24">
                    <div className="pixel-panel mx-auto max-w-3xl p-6 text-center sm:p-10">
                        <StatusBadge tone="neutral">Simulasi kota · 6 bulan · 2 sudut pandang</StatusBadge>

                        <h1 className="mt-6 font-pixel text-5xl font-bold uppercase leading-[1.05] sm:text-7xl">
                            Atur pajak kota.
                            <br />
                            <span className="text-terracotta">Rasakan dampaknya.</span>
                        </h1>

                        <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                            Di satu sisi kamu pemerintah yang harus jaga kas kota. Di sisi lain, kamu lihat sendiri
                            uang kos dan harga warteg anak rantau ikut naik.
                        </p>

                        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                            <Button to="/play" size="lg">
                                ▶ Mulai Simulasi
                            </Button>
                            <Button href="#pov" variant="secondary" size="lg">
                                Lihat 2 POV
                            </Button>
                        </div>
                    </div>
                </div>

                <PixelSkyline className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-full sm:h-40" />
            </section>

            {/* ---------- ALIF-style dialog strip ---------- */}
            <section className="border-b-2 border-ink bg-paper py-14">
                <div className="mx-auto max-w-4xl px-6">
                    <p className="mb-4 font-pixel text-sm uppercase tracking-widest text-terracotta">
                        ■ Obrolan di kota kampus
                    </p>
                    <DialogBox lines={DIALOG_LINES} />
                </div>
            </section>

            {/* ---------- Dual-POV showcase ---------- */}
            <section id="pov" className="border-b-2 border-ink py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <SectionHeading label="2 POV" title="Satu keputusan, dua sisi yang kena">
                        Ganti sudut pandang kapan saja. Angka di bawah ini adalah kondisi kota di bulan pertama.
                    </SectionHeading>

                    <div className="mt-10 grid items-stretch gap-6 lg:grid-cols-[1fr_auto_1fr]">
                        {/* Government */}
                        <PanelCard
                            title={
                                <span className="flex items-center gap-2">
                                    <Landmark className="h-4 w-4" /> POV Pemerintah · Balai Kota
                                </span>
                            }
                            bodyClassName="flex flex-1 flex-col justify-between p-6"
                        >
                            <div>
                                <div className="grid grid-cols-2 gap-3">
                                    {GOV_STATS.map((s) => (
                                        <StatCell key={s.label} label={s.label} value={s.value} />
                                    ))}
                                </div>
                                <ul className="mt-5 space-y-2 text-sm text-ink-muted">
                                    <li>— Kasih target ke Dewan Penasihat AI</li>
                                    <li>— Baca langkah dan hitungan agen</li>
                                    <li>— Approve atau Tolak usulan kebijakan</li>
                                </ul>
                            </div>

                            <div className="mt-6 flex items-center justify-between border-t-2 border-dashed border-ink pt-4">
                                <span className="font-pixel text-xs uppercase tracking-wider text-ink-muted">
                                    Risiko demo
                                </span>
                                <span className="flex items-center gap-2">
                                    <span className="font-mono font-bold">22/100</span>
                                    <StatusBadge tone="safe">Aman</StatusBadge>
                                </span>
                            </div>
                        </PanelCard>

                        <div className="flex items-center justify-center" aria-hidden="true">
                            <span className="flex h-12 w-12 items-center justify-center border-2 border-ink bg-mustard shadow-pixel-sm">
                                <ArrowLeftRight className="h-5 w-5 rotate-90 lg:rotate-0" />
                            </span>
                        </div>

                        {/* Student */}
                        <PanelCard
                            title={
                                <span className="flex items-center gap-2">
                                    <Wallet className="h-4 w-4" /> POV Mahasiswa · Dompet Bulanan
                                </span>
                            }
                            bodyClassName="flex flex-1 flex-col justify-between p-6"
                        >
                            <div>
                                <div className="flex items-baseline justify-between">
                                    <span className="font-pixel text-xs uppercase tracking-wider text-ink-muted">
                                        Uang saku
                                    </span>
                                    <span className="font-mono text-2xl font-bold">Rp3.000.000</span>
                                </div>

                                {/* Segmented wallet bar */}
                                <div className="mt-4 flex h-6 border-2 border-ink" role="img" aria-label="Pembagian uang saku bulanan">
                                    {WALLET.map((w, i) => (
                                        <div
                                            key={w.label}
                                            className={`${w.color} ${i < WALLET.length - 1 ? 'border-r-2 border-ink' : ''}`}
                                            style={{ width: `${w.pct}%` }}
                                        />
                                    ))}
                                </div>

                                <ul className="mt-4 space-y-2 border-b-2 border-ink/15 pb-4">
                                    {WALLET.map((w) => (
                                        <li key={w.label} className="flex items-center justify-between text-sm">
                                            <span className="flex items-center gap-2">
                                                <span className={`h-3 w-3 border-2 border-ink ${w.color}`} />
                                                {w.label}
                                            </span>
                                            <span className="font-mono font-semibold">{w.value}</span>
                                        </li>
                                    ))}
                                </ul>

                                <ul className="mt-4 space-y-2 text-sm text-ink-muted">
                                    <li>— Pajak properti naik, sewa kos ikut melonjak</li>
                                    <li>— PPN naik, jatah makan warteg makin mepet</li>
                                    <li>— Uang saku habis lebih cepat, kampus rawan demo</li>
                                </ul>
                            </div>

                            <div className="mt-6 flex items-center justify-between border-t-2 border-dashed border-ink pt-4">
                                <span className="font-pixel text-xs uppercase tracking-wider text-ink-muted">
                                    Kepuasan
                                </span>
                                <span className="font-mono font-bold">72/100</span>
                            </div>
                        </PanelCard>
                    </div>
                </div>
            </section>

            {/* ---------- Quest log ---------- */}
            <section id="alur" className="border-b-2 border-ink bg-paper py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <SectionHeading label="Quest log" title="Satu giliran, empat langkah" />

                    <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {QUEST_STEPS.map((item) => (
                            <li key={item.step} className="pixel-panel flex flex-col p-5">
                                <div className="flex items-center justify-between">
                                    <span className="font-mono text-2xl font-bold text-terracotta">{item.step}</span>
                                    <StatusBadge>{item.tag}</StatusBadge>
                                </div>
                                <h3 className="mt-4 font-pixel text-xl uppercase">{item.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{item.desc}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            {/* ---------- World map ---------- */}
            <section id="peta" className="border-b-2 border-ink py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <SectionHeading label="Peta kota" title="Empat zona yang ikut kena">
                        Grid 6×6. Tiap zona punya reaksi sendiri terhadap kebijakanmu.
                    </SectionHeading>

                    <div className="mt-10 grid gap-6 sm:grid-cols-2">
                        {ZONES.map((zone) => {
                            const Icon = zone.icon;
                            const isGov = zone.pov === 'government';
                            return (
                                <PanelCard key={zone.name} bodyClassName="flex gap-4 p-5">
                                    <div
                                        className={`flex h-14 w-14 shrink-0 items-center justify-center border-2 border-ink shadow-pixel-sm ${isGov ? 'bg-ink text-cream' : 'bg-terracotta text-cream'
                                            }`}
                                    >
                                        <Icon className="h-6 w-6" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="font-pixel text-xl uppercase">{zone.name}</h3>
                                            <span className="font-mono text-xs text-ink-muted">{zone.coord}</span>
                                        </div>
                                        <StatusBadge tone={isGov ? 'ink' : 'danger'} className="mt-2">
                                            {isGov ? 'POV Pemerintah' : 'POV Mahasiswa'}
                                        </StatusBadge>
                                        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{zone.desc}</p>
                                        <p className="mt-3 border-t-2 border-dashed border-ink pt-3 text-xs">
                                            {zone.reaction}
                                        </p>
                                    </div>
                                </PanelCard>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* ---------- Agentic AI ---------- */}
            <section id="agentic" className="border-b-2 border-ink bg-paper py-20">
                <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-2 lg:items-center">
                    <div>
                        <SectionHeading label="Agentic AI" title="AI menghitung. Kamu yang memutuskan." />
                        <ul className="mt-6 space-y-4 text-ink-muted">
                            <li>
                                <span className="font-pixel uppercase text-ink">Tool calling.</span> Angka datang dari
                                fungsi Python di backend, bukan dikarang model.
                            </li>
                            <li>
                                <span className="font-pixel uppercase text-ink">Langkah terlihat.</span> Tiap langkah
                                agen disimpan dan bisa kamu buka.
                            </li>
                            <li>
                                <span className="font-pixel uppercase text-ink">Approval wajib.</span> Usulan berstatus{' '}
                                <code className="font-mono text-sm text-ink">pending_approval</code>. Tanpa token yang
                                benar, backend menolak.
                            </li>
                        </ul>
                    </div>

                    <PanelCard title="agent_logs · usulan #1" meta={<StatusBadge tone="pending">Menunggu</StatusBadge>}>
                        <ol className="space-y-2 font-mono text-xs sm:text-sm">
                            {AGENT_LOG.map((log) => (
                                <li key={log.step} className="grid grid-cols-[2rem_7.5rem_1fr] gap-2">
                                    <span className="text-ink-muted">{log.step}</span>
                                    <span className="font-semibold text-terracotta">{log.type}</span>
                                    <span className="break-words">{log.detail}</span>
                                </li>
                            ))}
                        </ol>
                        <div className="mt-5 flex gap-3 border-t-2 border-dashed border-ink pt-4">
                            <Button to="/play" size="sm">Approve &amp; Terapkan</Button>
                            <Button to="/play" variant="secondary" size="sm">Tolak</Button>
                        </div>
                    </PanelCard>
                </div>
            </section>

            {/* ---------- Press start ---------- */}
            <section className="sunset-backdrop border-b-2 border-ink py-20">
                <div className="mx-auto max-w-2xl px-6">
                    <div className="pixel-panel p-8 text-center sm:p-10">
                        <p className="font-pixel text-sm uppercase tracking-widest text-terracotta">▶ Press start</p>
                        <h2 className="mt-3 font-pixel text-3xl font-bold uppercase leading-tight sm:text-4xl">
                            Kas kota menipis. Anak kos mulai ngeluh.
                        </h2>
                        <p className="mt-4 text-ink-muted">Enam bulan. Kamu yang pegang kebijakannya.</p>
                        <Button to="/play" size="lg" className="mt-8">
                            ▶ Mulai Simulasi
                        </Button>
                    </div>
                </div>
            </section>

            {/* ---------- Footer ---------- */}
            <footer className="bg-ink py-6 text-center font-mono text-xs text-cream">
                TheoTax · Agentic Era: Human-AI Collaboration in the Digital Economy
            </footer>
        </div>
    );
}
