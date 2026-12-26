import Button from '../components/ui/Button';
import PanelCard from '../components/ui/PanelCard';
import StatusBadge from '../components/ui/StatusBadge';

export default function SimulationPage() {
  return (
    <main className="sunset-backdrop flex min-h-screen items-center justify-center px-6 text-ink">
      <PanelCard
        title="Kota Kampus"
        meta={<span className="font-mono">Bulan 1/6</span>}
        className="w-full max-w-lg"
        bodyClassName="p-6"
      >
        <StatusBadge tone="pending">Sedang dibangun</StatusBadge>
        <h1 className="mt-4 font-pixel text-3xl font-bold uppercase">Simulasi belum dibuka</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          Peta kota, tombol ganti POV, dan gerbang persetujuan masih dikerjakan. Balik lagi sebentar.
        </p>
        <Button to="/" variant="secondary" className="mt-6">
          ◀ Kembali
        </Button>
      </PanelCard>
    </main>
  );
}
