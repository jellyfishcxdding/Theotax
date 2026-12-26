import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Building2,
    GraduationCap,
    Home,
    Store,
    Scale,
    ShieldCheck,
    X,
    Check,
} from 'lucide-react';

const DIALOGS = [
    {
        speaker: 'ANAK KOS',
        text: 'PPN naik 2% kedengarannya kecil. Tapi nasi warteg, kopi, sama uang kos ikut naik semua.',
    },
    {
        speaker: 'DEWAN PENASIHAT AI',
        text: 'Saya sudah hitung tiga skenario pajak. Kebijakan tidak berlaku sebelum Anda setujui.',
    },
];

const QUEST_STEPS = [
    {
        step: '01',
        tag: 'Target',
        title: 'Kasih instruksi',
        desc: 'Tulis tujuanmu sebagai pemerintah. Misalnya: tambal defisit kas 10% tanpa bikin mahasiswa demo.',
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
        desc: 'Backend menahan kebijakan sampai kamu klik Approve atau Tolak. Tanpa persetujuan, tidak ada yang berubah.',
    },
    {
        step: '04',
        tag: 'Dampak',
        title: 'Kota bereaksi',
        desc: 'Kas kota bisa surplus, warung bisa ramai, atau mahasiswa turun ke jalan. Lihat langsung di peta.',
    },
];

const LOCATIONS = [
    {
        name: 'Balai Kota',
        role: 'PPN · pajak kos · subsidi',
        desc: 'Tempat pemerintah mengatur tarif pajak dan membagi subsidi dari kas kota.',
        icon: Building2,
        badge: 'Zona Pemerintah',
    },
    {
        name: 'Kampus Utama',
        role: 'Kepuasan mahasiswa',
        desc: 'Kalau biaya hidup kelewat mahal, demo dimulai dari sini.',
        icon: GraduationCap,
        badge: 'Zona Akademik',
    },
    {
        name: 'Kawasan Kosan',
        role: 'Uang kos bulanan',
        desc: 'Pajak properti naik, pemilik kos ikut naikkan sewa. Anak rantau yang paling kena.',
        icon: Home,
        badge: 'Zona Hunian',
    },
    {
        name: 'Warung & UMKM',
        role: 'Harga makan harian',
        desc: 'Paling sensitif sama PPN. Harga nasi, gorengan, dan es teh bergerak dari sini.',
        icon: Store,
        badge: 'Zona Ekonomi',
    },
];

const PREVIEW_STATS = [
    { label: 'Kas Kota', value: 'Rp1,2 M', tone: 'text-moss' },
    { label: 'Biaya Hidup', value: '+8,5%', tone: 'text-mustard' },
    { label: 'Risiko Demo', value: '41/100', tone: 'text-terracotta' },
];

function SectionLabel({ children }: { children: string }) {
    return (
        <p className="font-pixel text-sm uppercase tracking-widest text-terracotta">
            ■ {children}
        </p>
    );
}

export default function LandingPage() {
    const [dialogIndex, setDialogIndex] = useState(0);

    const handleNextDialog = () => {
        setDialogIndex((prev) => (prev + 1) % DIALOGS.length);
    };

    return (
        <div className="min-h-screen bg-cream text-ink selection:bg-terracotta selection:text-cream">
            {/* Navbar */}
            <header className="sticky top-0 z-50 border-b-2 border-ink bg-cream">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
                    <a href="#top" className="flex items-center gap-2 font-pixel text-xl font-bold tracking-wide">
                        <span className="flex h-8 w-8 items-center justify-center border-2 border-ink bg-terracotta text-cream shadow-pixel-sm">
                            <Building2 className="h-4 w-4" />
                        </span>
                        THEOTAX
                    </a>

                    <nav className="hidden items-center gap-7 font-pixel text-sm uppercase tracking-wider md:flex">
                        <a href="#tentang" className="hover:text-terracotta">Tentang</a>
                        <a href="#alur" className="hover:text-terracotta">Cara Main</a>
                        <a href="#peta" className="hover:text-terracotta">Peta Kota</a>
                        <a href="#agentic" className="hover:text-terracotta">Agentic AI</a>
                    </nav>

                    <Link to="/play" className="pixel-btn pixel-btn-primary px-4 py-2 text-sm">
                        ▶ Main
                    </Link>
                </div>
            </header>

            {/* Hero */}
            <section id="top" className="border-b-2 border-ink">
                <div className="mx-auto grid max-w-6xl gap-12 px-6 py-20 lg:grid-cols-2 lg:items-center">
                    <div>
                        <span className="pixel-tag bg-paper">City sim · Pajak · Mahasiswa</span>

                        <h1 className="mt-5 font-pixel text-5xl font-bold uppercase leading-[1.05] sm:text-6xl">
                            Atur pajak kota.
                            <br />
                            <span className="text-terracotta">Rasakan dampaknya.</span>
                        </h1>

                        <p className="mt-6 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                            Kamu jadi pemerintah kota kampus. Dewan Penasihat AI menghitung skenario pajak,
                            kamu yang memutuskan. Hasilnya langsung terasa di uang kos dan harga warteg.
                        </p>

                        <div className="mt-8 flex flex-wrap items-center gap-4">
                            <Link to="/play" className="pixel-btn pixel-btn-primary px-6 py-3 text-base">
                                ▶ Mulai Simulasi
                            </Link>
                            <a href="#alur" className="pixel-btn pixel-btn-secondary px-6 py-3 text-base">
                                Cara Main
                            </a>
                        </div>

                        <p className="mt-6 font-mono text-xs text-ink-muted">
                            React · Phaser 3 · FastAPI — paling enak dimainkan di laptop
                        </p>
                    </div>

                    {/* Preview window */}
                    <div className="pixel-panel">
                        <div className="flex items-center justify-between border-b-2 border-ink bg-ink px-4 py-2 font-pixel text-xs uppercase tracking-wider text-cream">
                            <span>Kota Kampus · Bulan 3</span>
                            <span className="border-2 border-cream bg-mustard px-2 text-ink">Menunggu approval</span>
                        </div>

                        <div className="p-5">
                            <div className="grid grid-cols-3 gap-3 text-center">
                                {PREVIEW_STATS.map((stat) => (
                                    <div key={stat.label} className="border-2 border-ink bg-paper p-3">
                                        <p className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">
                                            {stat.label}
                                        </p>
                                        <p className={`mt-1 font-mono text-lg font-bold ${stat.tone}`}>{stat.value}</p>
                                    </div>
                                ))}
                            </div>

                            {/* RPG dialog box */}
                            <div className="relative mt-6 border-2 border-ink bg-cream p-5 pt-6 shadow-pixel-sm">
                                <span className="absolute -top-3 left-4 border-2 border-ink bg-terracotta px-2 font-pixel text-xs uppercase tracking-wider text-cream">
                                    {DIALOGS[dialogIndex].speaker}
                                </span>
                                <p className="min-h-[56px] text-sm leading-relaxed">
                                    “{DIALOGS[dialogIndex].text}”
                                </p>
                                <div className="mt-4 flex items-center justify-between">
                                    <span className="font-mono text-xs text-ink-muted">
                                        {dialogIndex + 1}/{DIALOGS.length}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleNextDialog}
                                        className="pixel-btn pixel-btn-secondary px-3 py-1 text-xs"
                                    >
                                        Lanjut ▶
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Kenapa TheoTax */}
            <section id="tentang" className="border-b-2 border-ink bg-paper py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <SectionLabel>Kenapa TheoTax</SectionLabel>
                    <h2 className="mt-3 max-w-2xl font-pixel text-3xl font-bold uppercase sm:text-4xl">
                        Pajak itu tidak berhenti di slide presentasi.
                    </h2>

                    <div className="mt-10 grid gap-6 md:grid-cols-2">
                        <div className="pixel-panel p-6">
                            <div className="mb-4 flex items-center gap-2">
                                <span className="flex h-7 w-7 items-center justify-center border-2 border-ink bg-cream">
                                    <X className="h-4 w-4" />
                                </span>
                                <h3 className="font-pixel text-lg uppercase">Biasanya</h3>
                            </div>
                            <ul className="space-y-2.5 text-sm text-ink-muted">
                                <li>— Hafalan tarif pajak dan teori makro</li>
                                <li>— Baca artikel kebijakan tanpa lihat efeknya ke dompet</li>
                                <li>— Simulasi satu arah, tidak ada yang protes</li>
                            </ul>
                        </div>

                        <div className="pixel-panel p-6">
                            <div className="mb-4 flex items-center gap-2">
                                <span className="flex h-7 w-7 items-center justify-center border-2 border-ink bg-terracotta text-cream">
                                    <Check className="h-4 w-4" />
                                </span>
                                <h3 className="font-pixel text-lg uppercase">Di TheoTax</h3>
                            </div>
                            <ul className="space-y-2.5 text-sm">
                                <li>— Tiap persen pajak mengubah uang kos, harga makan, dan mood warga</li>
                                <li>— AI menghitung trade-off-nya pakai rumus ekonomi, bukan tebakan</li>
                                <li>— Tidak ada kebijakan yang jalan tanpa persetujuanmu</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            {/* Quest Log */}
            <section id="alur" className="border-b-2 border-ink py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <SectionLabel>Quest Log</SectionLabel>
                    <h2 className="mt-3 font-pixel text-3xl font-bold uppercase sm:text-4xl">
                        Satu giliran, empat langkah
                    </h2>

                    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {QUEST_STEPS.map((item) => (
                            <div key={item.step} className="pixel-panel flex flex-col p-5">
                                <div className="flex items-center justify-between">
                                    <span className="font-mono text-2xl font-bold text-terracotta">{item.step}</span>
                                    <span className="pixel-tag bg-paper">{item.tag}</span>
                                </div>
                                <h3 className="mt-4 font-pixel text-xl uppercase">{item.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* World Map */}
            <section id="peta" className="border-b-2 border-ink bg-paper py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <SectionLabel>Peta Kota</SectionLabel>
                    <h2 className="mt-3 font-pixel text-3xl font-bold uppercase sm:text-4xl">
                        Empat zona yang ikut kena
                    </h2>

                    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {LOCATIONS.map((loc) => {
                            const Icon = loc.icon;
                            return (
                                <div key={loc.name} className="pixel-panel flex flex-col justify-between p-5">
                                    <div>
                                        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center border-2 border-ink bg-terracotta text-cream shadow-pixel-sm">
                                            <Icon className="h-5 w-5" />
                                        </div>
                                        <span className="block font-pixel text-xs uppercase tracking-wider text-ink-muted">
                                            {loc.badge}
                                        </span>
                                        <h3 className="mt-1 font-pixel text-xl uppercase">{loc.name}</h3>
                                        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{loc.desc}</p>
                                    </div>
                                    <p className="mt-5 border-t-2 border-dashed border-ink pt-3 font-mono text-xs">
                                        {loc.role}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Agentic AI + HITL */}
            <section id="agentic" className="border-b-2 border-ink py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <div className="pixel-panel grid gap-8 p-8 sm:p-10 lg:grid-cols-2 lg:items-center">
                        <div>
                            <SectionLabel>Di balik layar</SectionLabel>
                            <h2 className="mt-3 font-pixel text-3xl font-bold uppercase sm:text-4xl">
                                AI menghitung. Kamu yang memutuskan.
                            </h2>
                            <p className="mt-4 text-sm leading-relaxed text-ink-muted sm:text-base">
                                Agen memanggil fungsi Python sungguhan untuk menghitung kas kota, biaya hidup, dan
                                risiko demo. Hasilnya ditahan backend sampai kamu kasih persetujuan.
                            </p>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="border-2 border-ink bg-paper p-5">
                                <Scale className="h-5 w-5 text-terracotta" />
                                <h3 className="mt-3 font-pixel text-lg uppercase">Tool calling</h3>
                                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                    Angka datang dari mesin ekonomi di FastAPI, bukan dikarang model.
                                </p>
                            </div>
                            <div className="border-2 border-ink bg-paper p-5">
                                <ShieldCheck className="h-5 w-5 text-terracotta" />
                                <h3 className="mt-3 font-pixel text-lg uppercase">Approval gate</h3>
                                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                    Status <code className="font-mono text-ink">pending_approval</code> sampai kamu
                                    klik Approve. Token salah, ditolak.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Press Start */}
            <section className="py-20 text-center">
                <div className="mx-auto max-w-2xl px-6">
                    <p className="font-pixel text-sm uppercase tracking-widest text-terracotta">▶ Press start</p>
                    <h2 className="mt-3 font-pixel text-3xl font-bold uppercase sm:text-4xl">
                        Kas kota menipis. Anak kos mulai ngeluh.
                    </h2>
                    <p className="mt-4 text-ink-muted">Coba enam bulan jadi pemerintah kota kampus.</p>
                    <Link to="/play" className="pixel-btn pixel-btn-primary mt-8 px-8 py-4 text-lg">
                        ▶ Mulai Simulasi
                    </Link>
                </div>
            </section>

            {/* Footer */}
            <footer className="border-t-2 border-ink bg-ink py-6 text-center font-mono text-xs text-cream">
                TheoTax · Agentic Era: Human-AI Collaboration in the Digital Economy
            </footer>
        </div>
    );
}
