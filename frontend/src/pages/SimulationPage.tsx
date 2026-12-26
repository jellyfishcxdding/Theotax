import { Link } from 'react-router-dom';

export default function SimulationPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream px-6 text-ink">
      <div className="pixel-panel w-full max-w-lg">
        <div className="flex items-center justify-between border-b-2 border-ink bg-ink px-4 py-2 font-pixel text-xs uppercase tracking-wider text-cream">
          <span>Kota Kampus</span>
          <span className="font-mono">Bulan 1 / 6</span>
        </div>
        <div className="p-6">
          <h1 className="font-pixel text-3xl uppercase">Simulasi belum dibuka</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Peta kota, tombol ganti POV, dan gerbang persetujuan sedang dibangun. Balik lagi sebentar.
          </p>
          <Link to="/" className="pixel-btn pixel-btn-secondary mt-6 px-5 py-2.5 text-sm">
            ◀ Kembali
          </Link>
        </div>
      </div>
    </main>
  );
}
