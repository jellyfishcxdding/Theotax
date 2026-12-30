import { GraduationCap, Landmark } from 'lucide-react';
import type { RoleMode } from '../../game/types';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-modal-title"
    >
      <div className="pixel-panel w-full max-w-3xl">
        <div className="flex items-center justify-between border-b-2 border-ink bg-ink px-4 py-2.5 text-cream">
          <span
            id="role-modal-title"
            className="font-pixel text-sm uppercase tracking-wider"
          >
            Pilih Peran · Kota Kampus (6 Bulan Fiskal)
          </span>
          <StatusBadge tone="pending">Bulan 1</StatusBadge>
        </div>

        <div className="space-y-5 p-6">
          <p className="text-sm leading-relaxed text-ink-muted">
            Satu kota <span className="font-mono font-semibold text-ink">20×20</span> yang sama, dua sudut pandang berbeda. Pilih peranmu untuk memulai simulasi dari Bulan 1 sampai Bulan 6.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Government POV */}
            <div className="flex flex-col justify-between border-2 border-ink bg-paper p-5 shadow-pixel-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center border-2 border-ink bg-ink text-cream">
                    <Landmark className="h-5 w-5" />
                  </span>
                  <StatusBadge tone="ink">Wali Kota</StatusBadge>
                </div>

                <h2 className="mt-3 font-pixel text-lg font-bold uppercase text-ink">
                  POV Pemerintah
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                  “Kas daerah tipis, kosan mulai padat, dan kampus butuh infrastruktur. Bangun jalan, zona kosan &amp; UMKM, atur PPN serta subsidi, dan jaga kota tanpa memicu demo besar.”
                </p>

                <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink">
                  <li>• Toolbar bangun 20×20 (Jalan, R, C, P, Bulldoze)</li>
                  <li>• Atur PPN, Pajak Kos, dan Subsidi</li>
                  <li>• Kalah jika Kas ≤ 0 atau Demo ≥ 85%</li>
                </ul>
              </div>

              <button
                type="button"
                disabled={starting}
                onClick={() => onSelectRole('government')}
                className="pixel-btn mt-5 w-full bg-ink px-4 py-2.5 text-xs text-cream"
              >
                {starting ? 'Menyiapkan Kota…' : '▶ Main Jadi Wali Kota'}
              </button>
            </div>

            {/* Civilian POV */}
            <div className="flex flex-col justify-between border-2 border-ink bg-paper p-5 shadow-pixel-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center border-2 border-ink bg-terracotta text-cream">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <StatusBadge tone="danger">Mahasiswa</StatusBadge>
                </div>

                <h2 className="mt-3 font-pixel text-lg font-bold uppercase text-ink">
                  POV Civilians
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                  “Kamu mahasiswa perantau dengan uang saku tetap Rp3.000.000/bulan. Tiap bulan Balai Kota mengubah kebijakan pajak. Bertahanlah dengan mengatur makan, part-time, pindah kos, atau aksi warga.”
                </p>

                <ul className="mt-3 space-y-1 font-mono text-[11px] text-ink">
                  <li>• Dompet bulanan &amp; well-being mahasiswa</li>
                  <li>• Aksi cepat (Petisi/Demo/Komunitas) + ketik bebas</li>
                  <li>• Kalah jika Tabungan &lt; 0 atau Well-being ≤ 10</li>
                </ul>
              </div>

              <button
                type="button"
                disabled={starting}
                onClick={() => onSelectRole('civilian')}
                className="pixel-btn pixel-btn-primary mt-5 w-full px-4 py-2.5 text-xs"
              >
                {starting ? 'Menyiapkan Kosan…' : '▶ Main Jadi Mahasiswa'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
