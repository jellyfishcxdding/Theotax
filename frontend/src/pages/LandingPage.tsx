import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Play,
    ShieldCheck,
    Building2,
    GraduationCap,
    Home,
    Store,
    Bot,
    ChevronRight,
    Sparkles,
    Scale,
    AlertTriangle,
    CheckCircle2,
} from 'lucide-react';

const DIALOGS = [
    {
        speaker: 'MAHASISWA KOS',
        text: 'Pajak naik 2% kelihatannya kecil di atas kertas—tapi harga makan, kopi, dan uang kos langsung ikut melonjak.',
    },
    {
        speaker: 'DEWAN PENASIHAT AI',
        text: 'Saya sudah mensimulasikan 3 skenario pajak. Keputusan akhir tetap di tangan Anda sebelum kebijakan disahkan.',
    },
];

const QUEST_STEPS = [
    {
        step: '01',
        tag: 'TARGET',
        title: 'Beri Instruksi Kebijakan',
        desc: 'Tentukan tujuan pemerintah tingkat tinggi, misalnya menaikkan kas kota 10% tanpa memicu demo mahasiswa.',
    },
    {
        step: '02',
        tag: 'REASONING & TOOLS',
        title: 'Agen AI Simulasikan Dampak',
        desc: 'Agen memecah tugas, memanggil mesin ekonomi deterministik, dan menghitung efek domino ke harga kos & makan.',
    },
    {
        step: '03',
        tag: 'HUMAN-IN-THE-LOOP',
        title: 'Review & Gerbang Persetujuan',
        desc: 'Backend menahan kebijakan berisiko. Anda wajib klik Approve, Revisi, atau Tolak sebelum perubahan berlaku.',
    },
    {
        step: '04',
        tag: 'EXPERIENCE',
        title: 'Lihat Reaksi Kota',
        desc: 'Grid isometrik kota langsung bereaksi—apakah kas kota surplus, UMKM tumbuh, atau mahasiswa turun ke jalan?',
    },
];

const LOCATIONS = [
    {
        name: 'Balai Kota',
        role: 'Pusat Kebijakan & Kas',
        desc: 'Tempat pemerintah mengatur PPN, pajak properti, dan alokasi subsidi publik.',
        icon: Building2,
        badge: 'Zona Pemerintah',
    },
    {
        name: 'Kampus Utama',
        role: 'Barometer Kepuasan',
        desc: 'Indikator kesejahteraan mahasiswa. Jika biaya hidup mencekik, titik aksi protes dimulai dari sini.',
        icon: GraduationCap,
        badge: 'Zona Akademik',
    },
    {
        name: 'Kawasan Kosan',
        role: 'Beban Biaya Tetap',
        desc: 'Pajak properti yang terlalu tinggi langsung memukul tarif sewa bulanan mahasiswa perantau.',
        icon: Home,
        badge: 'Zona Hunian',
    },
    {
        name: 'Warung & UMKM',
        role: 'Denyut Ekonomi Digital',
        desc: 'Menentukan harga makanan harian dan daya beli. Sensitif terhadap perubahan pajak konsumsi.',
        icon: Store,
        badge: 'Zona Ekonomi',
    },
];

export default function LandingPage() {
    const [dialogIndex, setDialogIndex] = useState(0);

    const handleNextDialog = () => {
        setDialogIndex((prev) => (prev + 1) % DIALOGS.length);
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 selection:bg-emerald-400 selection:text-slate-950">
            {/* Navbar */}
            <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
                    <a href="#top" className="flex items-center gap-2 font-mono text-lg font-bold tracking-tight text-emerald-400">
                        <Building2 className="h-5 w-5" />
                        <span>THEOTAX</span>
                    </a>

                    <nav className="hidden items-center gap-7 text-sm text-slate-300 md:flex">
                        <a href="#tentang" className="transition hover:text-emerald-400">Tentang</a>
                        <a href="#alur" className="transition hover:text-emerald-400">Cara Main</a>
                        <a href="#peta" className="transition hover:text-emerald-400">Peta Kota</a>
                        <a href="#agentic" className="transition hover:text-emerald-400">Agentic AI</a>
                    </nav>

                    <Link
                        to="/play"
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-300"
                    >
                        <Play className="h-4 w-4 fill-current" />
                        Mulai Simulasi
                    </Link>
                </div>
            </header>

            {/* Hero Section */}
            <section id="top" className="relative overflow-hidden border-b border-slate-800/80">
                <div className="mx-auto grid max-w-6xl gap-12 px-6 py-20 lg:grid-cols-2 lg:items-center">
                    <div>
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 font-mono text-xs uppercase tracking-wider text-emerald-300">
                            <Sparkles className="h-3.5 w-3.5" />
                            City Sim 2D / Pajak &amp; Mahasiswa / Agentic AI
                        </div>

                        <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
                            Atur Pajak Kota. <br />
                            <span className="text-emerald-400">Rasakan Dampaknya.</span>
                        </h1>

                        <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                            <strong>TheoTax</strong> adalah game simulasi kota isometrik tempat Anda berperan sebagai
                            pemerintah yang berkolaborasi dengan <strong>Agen AI</strong>—menyeimbangkan kas negara
                            tanpa membuat mahasiswa dan UMKM lokal tumbang.
                        </p>

                        <div className="mt-8 flex flex-wrap items-center gap-4">
                            <Link
                                to="/play"
                                className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-6 py-3.5 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-300"
                            >
                                <Play className="h-5 w-5 fill-current" />
                                Mulai Simulasi (Web)
                            </Link>
                            <a
                                href="#alur"
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-6 py-3.5 text-base font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
                            >
                                Lihat Cara Kerja AI
                                <ChevronRight className="h-4 w-4" />
                            </a>
                        </div>

                        <p className="mt-4 font-mono text-xs text-slate-400">
                            Build Web · React + Phaser 3 + FastAPI · Terbaik dimainkan di laptop
                        </p>
                    </div>

                    {/* Game-Native Dialog Preview Card (Adaptasi ALIF) */}
                    <div className="rounded-2xl border-2 border-slate-700 bg-slate-900/90 p-6 shadow-2xl">
                        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3 font-mono text-xs text-slate-400">
                            <span>PREVIEW SIMULASI · KOTA KAMPUS</span>
                            <span className="rounded bg-amber-400/15 px-2 py-0.5 text-amber-300">
                                STATUS: MENUNGGU APPROVAL
                            </span>
                        </div>

                        {/* Mini Mock Stats */}
                        <div className="mb-6 grid grid-cols-3 gap-3 text-center">
                            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                                <p className="font-mono text-[11px] text-slate-400">KAS KOTA</p>
                                <p className="mt-1 font-mono text-lg font-bold text-emerald-400">Rp 1,2M</p>
                            </div>
                            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                                <p className="font-mono text-[11px] text-slate-400">BIAYA HIDUP</p>
                                <p className="mt-1 font-mono text-lg font-bold text-amber-400">+8.5%</p>
                            </div>
                            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                                <p className="font-mono text-[11px] text-slate-400">RISIKO DEMO</p>
                                <p className="mt-1 font-mono text-lg font-bold text-rose-400">SEDANG</p>
                            </div>
                        </div>

                        {/* Interactive RPG Dialog Box */}
                        <div className="rounded-xl border-2 border-emerald-400/40 bg-slate-950 p-5">
                            <p className="font-mono text-xs font-bold tracking-wider text-emerald-400">
                                {DIALOGS[dialogIndex].speaker}
                            </p>
                            <p className="mt-2 min-h-[56px] text-sm leading-relaxed text-slate-200">
                                “{DIALOGS[dialogIndex].text}”
                            </p>
                            <div className="mt-4 flex items-center justify-between">
                                <span className="font-mono text-[11px] text-slate-500">
                                    {dialogIndex + 1} / {DIALOGS.length}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleNextDialog}
                                    className="inline-flex items-center gap-1 rounded-md bg-emerald-400/15 px-3 py-1.5 font-mono text-xs font-bold text-emerald-300 transition hover:bg-emerald-400/25"
                                >
                                    LANJUT ▶
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Mengapa TheoTax Ada */}
            <section id="tentang" className="border-b border-slate-800/80 py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <div className="max-w-2xl">
                        <p className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-400">
                            MENGAPA THEOTAX ADA
                        </p>
                        <h2 className="mt-2 text-3xl font-bold text-white">
                            Kebijakan pajak tidak pernah hidup di slide presentasi.
                        </h2>
                    </div>

                    <div className="mt-10 grid gap-6 md:grid-cols-2">
                        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
                            <div className="mb-3 flex items-center gap-2 text-rose-400">
                                <AlertTriangle className="h-5 w-5" />
                                <h3 className="font-bold">Biasanya dipelajari lewat</h3>
                            </div>
                            <ul className="space-y-2.5 text-sm text-slate-400">
                                <li>• Teori makroekonomi statis dan hafalan tarif pajak</li>
                                <li>• Artikel kebijakan tanpa melihat efek langsung ke kantong mahasiswa</li>
                                <li>• Simulasi satu arah tanpa konsekuensi sosial yang nyata</li>
                            </ul>
                        </div>

                        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/20 p-6">
                            <div className="mb-3 flex items-center gap-2 text-emerald-400">
                                <CheckCircle2 className="h-5 w-5" />
                                <h3 className="font-bold text-white">Di dalam TheoTax</h3>
                            </div>
                            <ul className="space-y-2.5 text-sm text-slate-200">
                                <li>• Setiap persen pajak langsung mengubah biaya kos, makan, dan kepuasan warga</li>
                                <li>• Agen AI menghitung skenario trade-off secara otomatis di balik layar</li>
                                <li>• Keputusan tetap dikendalikan manusia lewat gerbang persetujuan (HITL)</li>
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            {/* Quest Log: 4 Langkah Agentic AI */}
            <section id="alur" className="border-b border-slate-800/80 py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <p className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-400">
                        QUEST LOG · CARA BERMAIN
                    </p>
                    <h2 className="mt-2 text-3xl font-bold text-white">
                        Kolaborasi Manusia &amp; Agen AI di Setiap Giliran
                    </h2>

                    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {QUEST_STEPS.map((item) => (
                            <div
                                key={item.step}
                                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-emerald-400/40"
                            >
                                <div className="flex items-center justify-between font-mono text-xs">
                                    <span className="text-lg font-bold text-emerald-400">{item.step}</span>
                                    <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                                        {item.tag}
                                    </span>
                                </div>
                                <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
                                <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* World Map: Preview Lokasi */}
            <section id="peta" className="border-b border-slate-800/80 py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <p className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-400">
                        WORLD MAP · JELAJAHI KOTA
                    </p>
                    <h2 className="mt-2 text-3xl font-bold text-white">
                        Empat Zona yang Bereaksi Terhadap Kebijakanmu
                    </h2>

                    <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {LOCATIONS.map((loc) => {
                            const Icon = loc.icon;
                            return (
                                <div
                                    key={loc.name}
                                    className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
                                >
                                    <div>
                                        <div className="mb-4 inline-flex rounded-xl bg-emerald-400/10 p-3 text-emerald-400">
                                            <Icon className="h-6 w-6" />
                                        </div>
                                        <span className="block font-mono text-[11px] uppercase tracking-wider text-slate-400">
                                            {loc.badge}
                                        </span>
                                        <h3 className="mt-1 text-lg font-bold text-white">{loc.name}</h3>
                                        <p className="mt-2 text-sm text-slate-400">{loc.desc}</p>
                                    </div>
                                    <p className="mt-5 border-t border-slate-800 pt-3 font-mono text-xs text-emerald-300">
                                        {loc.role}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Agentic AI & Human-in-the-Loop Highlight */}
            <section id="agentic" className="border-b border-slate-800/80 py-20">
                <div className="mx-auto max-w-6xl px-6">
                    <div className="rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-slate-900 to-emerald-950/30 p-8 sm:p-12">
                        <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
                            <div>
                                <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-emerald-400">
                                    <Bot className="h-4 w-4" />
                                    BUKAN SEKADAR CHATBOT
                                </div>
                                <h2 className="mt-3 text-3xl font-bold text-white">
                                    AI Menyusun Skenario, Manusia Memegang Kendali.
                                </h2>
                                <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
                                    Di balik layar, Agen AI memanggil fungsi komputasi ekonomi nyata untuk menghitung
                                    inflasi, defisit kas, dan risiko demo. Namun backend akan selalu menahan perubahan
                                    kebijakan kritis hingga Anda memberikan persetujuan eksplisit.
                                </p>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-5">
                                    <Scale className="h-5 w-5 text-emerald-400" />
                                    <h3 className="mt-3 font-bold text-white">Tool Calling Nyata</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                                        Agen menjalankan rumus ekonomi deterministik di FastAPI, bukan sekadar menebak angka.
                                    </p>
                                </div>
                                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-5">
                                    <ShieldCheck className="h-5 w-5 text-emerald-400" />
                                    <h3 className="mt-3 font-bold text-white">Hard Approval Gate</h3>
                                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                                        Kebijakan berisiko berstatus <code className="text-amber-300">pending_approval</code> sampai disetujui pemain.
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Press Start CTA */}
            <section className="py-20 text-center">
                <div className="mx-auto max-w-2xl px-6">
                    <p className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-400">
                        ▶ PRESS START
                    </p>
                    <h2 className="mt-3 text-3xl font-extrabold text-white sm:text-4xl">
                        Siap Menjaga Ekonomi Kota Tetap Seimbang?
                    </h2>
                    <p className="mt-4 text-slate-400">
                        Uji keputusan pajakmu sekarang dan lihat bagaimana kota kampus bereaksi secara langsung.
                    </p>
                    <Link
                        to="/play"
                        className="mt-8 inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-8 py-4 text-base font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-300"
                    >
                        <Play className="h-5 w-5 fill-current" />
                        Mulai Simulasi Sekarang
                    </Link>
                </div>
            </section>

            {/* Footer */}
            <footer className="border-t border-slate-800/80 py-8 text-center font-mono text-xs text-slate-500">
                TheoTax · Agentic Era: Human-AI Collaboration in the Digital Economy
            </footer>
        </div>
    );
}
