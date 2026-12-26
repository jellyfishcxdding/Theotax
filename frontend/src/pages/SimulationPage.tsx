import { Link } from 'react-router-dom';

export default function SimulationPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-950 px-6 text-center text-white">
      <div className="max-w-lg border border-neutral-800 bg-neutral-900/90 p-8">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.15em] text-red-500">
          THEOTAX · PHASE 1 PLACEHOLDER
        </p>
        <h1 className="mt-3 font-display text-3xl uppercase tracking-tight text-white">
          SIMULASI KOTA KAMPUS
        </h1>
        <p className="mt-3 text-sm text-neutral-300">
          Kanvas isometrik Phaser 3, Dual-POV Switcher, dan Human-in-the-Loop
          Approval Gate akan dibangun pada fase berikutnya.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-[0.15em] text-neutral-950 transition hover:bg-neutral-200"
        >
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  );
}
