import { GraduationCap, Landmark } from 'lucide-react';
import { MAX_TURNS, type RoleMode } from '../../game/types';
import StatusBadge from '../ui/StatusBadge';

interface RoleStartModalProps {
  starting: boolean;
  onSelectRole: (role: RoleMode) => void;
}

export default function RoleStartModal({
  starting,
  onSelectRole,
}: RoleStartModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-3 sm:p-4 select-text"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-modal-title"
    >
      <div className="pixel-panel flex max-h-[90dvh] w-full max-w-3xl flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-ink px-4 py-2.5 text-cream">
          <span
            id="role-modal-title"
            className="font-pixel text-xs uppercase tracking-wider sm:text-sm"
          >
            Pilih Peran · Kota Kampus ({MAX_TURNS} Bulan Fiskal)
          </span>
          <StatusBadge tone="pending">Bulan 1</StatusBadge>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          <p className="text-sm leading-relaxed text-ink-muted">
            Satu kota <span className="font-mono font-semibold text-ink">20×20</span> yang sama, dua sudut pandang berbeda dengan gerbang keputusan manusia (HITL) dan AI World Director setiap bulan.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col justify-between border-2 border-ink bg-paper p-5 shadow-pixel-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-ink bg-ink text-cream">
                    <Landmark className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <StatusBadge tone="ink">Wali Kota</StatusBadge>
                </div>

                <h2 className="mt-3 font-pixel text-lg font-bold uppercase text-ink">
                  POV Pemerintah
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                  “Kas daerah tipis, kosan mulai padat, dan kampus butuh infrastruktur. Bangun jalan, zona kosan &amp; UMKM, minta analisis Dewan Penasihat AI, lalu putuskan di gerbang HITL sebelum warga turun ke jalan.”
                </p>

                <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink">
                  <li>• Toolbar 20×20 + 3 Preset Judge Mode</li>
                  <li>• Gerbang HITL (Approve / Revisi / Tolak)</li>
                  <li>• Gugur jika Kas ≤ 0 atau Demo ≥ 85%</li>
                </ul>
              </div>

              <button
                type="button"
                disabled={starting}
                onClick={() => onSelectRole('government')}
                className="pixel-btn mt-5 min-h-[44px] w-full bg-ink px-4 py-2.5 text-xs text-cream"
              >
                {starting ? 'Menyiapkan Kota...' : 'Main Jadi Wali Kota'}
              </button>
            </div>

            <div className="flex flex-col justify-between border-2 border-ink bg-paper p-5 shadow-pixel-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-ink bg-terracotta text-cream">
                    <GraduationCap className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <StatusBadge tone="danger">Mahasiswa</StatusBadge>
                </div>

                <h2 className="mt-3 font-pixel text-lg font-bold uppercase text-ink">
                  POV Civilians
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                  “Kamu mahasiswa perantau dengan uang saku tetap Rp3.000.000/bulan. Tiap bulan AI Pemerintah mengumumkan kebijakan baru. Respons lewat pilihan aksi cepat atau ketik strategi bebasmu sendiri.”
                </p>

                <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink">
                  <li>• Dompet bulanan &amp; pindah kos di peta 20×20</li>
                  <li>• HITL Respons Warga (Petisi/Demo/Ketik Bebas)</li>
                  <li>• Gugur jika Tabungan &lt; 0 atau Well-being ≤ 10</li>
                </ul>
              </div>

              <button
                type="button"
                disabled={starting}
                onClick={() => onSelectRole('civilian')}
                className="pixel-btn pixel-btn-primary mt-5 min-h-[44px] w-full px-4 py-2.5 text-xs"
              >
                {starting ? 'Menyiapkan Kosan...' : 'Main Jadi Mahasiswa'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
