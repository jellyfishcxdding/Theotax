import { useState } from 'react';
import { Building2, GraduationCap, Landmark } from 'lucide-react';
import PhaserGame from '../components/PhaserGame';
import Button from '../components/ui/Button';
import PanelCard from '../components/ui/PanelCard';
import StatusBadge from '../components/ui/StatusBadge';
import {
  INITIAL_CITY_STATE,
  INITIAL_POPULATION,
  type ActivePOV,
  type CityState,
} from '../game/types';

interface VisualPreset {
  id: string;
  label: string;
  note: string;
  state: CityState;
}

const VISUAL_PRESETS: readonly VisualPreset[] = [
  {
    id: 'baseline',
    label: 'Kondisi Awal',
    note: 'Bulan 1 stabil — kas Rp1.200 jt, kos Rp1,2 jt, risiko demo 22%',
    state: INITIAL_CITY_STATE,
  },
  {
    id: 'protest',
    label: 'Demo Kampus',
    note: 'PPN tinggi memicu risiko demo ≥ 60% di Kampus Utama',
    state: {
      ...INITIAL_CITY_STATE,
      turn: 2,
      vat_rate: 19,
      student_food_cost: 1580,
      student_living_cost: 112.5,
      student_happiness: 38,
      protest_risk: 68,
    },
  },
  {
    id: 'kos_spike',
    label: 'Sewa Kos Naik',
    note: 'Pajak properti tinggi mendongkrak kos > Rp1.400.000/bulan',
    state: {
      ...INITIAL_CITY_STATE,
      turn: 3,
      property_tax_rate: 16,
      student_kos_cost: 1540,
      student_living_cost: 113.3,
      student_happiness: 48,
      protest_risk: 54,
    },
  },
  {
    id: 'umkm_growth',
    label: 'UMKM Tumbuh',
    note: 'Kas ≥ Rp1.300 jt & risiko demo < 40% membuat Warung & UMKM ramai',
    state: {
      ...INITIAL_CITY_STATE,
      turn: 4,
      treasury: 1360,
      subsidy_allocation: 190,
      student_kos_cost: 1164,
      student_food_cost: 1330,
      student_living_cost: 97.8,
      student_happiness: 79,
      protest_risk: 21,
    },
  },
];

export default function SimulationPage() {
  const [activePov, setActivePov] = useState<ActivePOV>('government');
  const [activePresetId, setActivePresetId] = useState<string>('baseline');
  const [cityState, setCityState] = useState<CityState>(INITIAL_CITY_STATE);

  const handleSelectPreset = (preset: VisualPreset) => {
    setActivePresetId(preset.id);
    setCityState(preset.state);
  };

  const riskTone =
    cityState.protest_risk >= 60
      ? 'danger'
      : cityState.protest_risk >= 40
        ? 'pending'
        : 'safe';

  const activePreset =
    VISUAL_PRESETS.find((p) => p.id === activePresetId) ?? VISUAL_PRESETS[0];

  return (
    <div className="min-h-screen bg-cream text-ink">
      {/* Top HUD Bar */}
      <header className="border-b-2 border-ink bg-cream">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center border-2 border-ink bg-terracotta text-cream shadow-pixel-sm">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <p className="font-pixel text-lg font-bold uppercase leading-none">
                THEOTAX · KOTA KAMPUS
              </p>
              <p className="mt-0.5 font-mono text-xs text-ink-muted">
                Bulan {cityState.turn} / 12 · POP {INITIAL_POPULATION}
              </p>
            </div>
          </div>

          {/* Dual-POV Switcher */}
          <div className="flex items-center gap-2" role="group" aria-label="Pilih sudut pandang">
            <button
              type="button"
              onClick={() => setActivePov('government')}
              className={`pixel-btn px-3.5 py-1.5 text-xs ${
                activePov === 'government'
                  ? 'bg-ink text-cream'
                  : 'pixel-btn-secondary'
              }`}
            >
              <Landmark className="h-3.5 w-3.5" />
              POV Pemerintah
            </button>
            <button
              type="button"
              onClick={() => setActivePov('student')}
              className={`pixel-btn px-3.5 py-1.5 text-xs ${
                activePov === 'student'
                  ? 'pixel-btn-primary'
                  : 'pixel-btn-secondary'
              }`}
            >
              <GraduationCap className="h-3.5 w-3.5" />
              POV Mahasiswa
            </button>
          </div>

          <Button to="/" variant="secondary" size="sm">
            ◀ Beranda
          </Button>
        </div>
      </header>

      {/* Main Simulation Workspace */}
      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-6 lg:grid-cols-[1fr_320px]">
        {/* Isometric Phaser 3 Stage */}
        <PanelCard
          title="Peta Isometrik · Grid 20×20"
          meta={
            <StatusBadge tone={activePov === 'government' ? 'ink' : 'danger'}>
              {activePov === 'government' ? 'Fokus: Balai Kota' : 'Fokus: Kampus · Kosan · UMKM'}
            </StatusBadge>
          }
          bodyClassName="p-0"
        >
          <PhaserGame cityState={cityState} activePov={activePov} />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-ink bg-cream px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-4 font-mono">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-ink bg-ink" />
                Balai Kota (8,8)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-ink bg-terracotta" />
                Kampus (11,8)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-ink bg-mustard" />
                Kosan (6,8 · 6,10)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 border border-ink bg-moss" />
                UMKM (12,10 · 10,11)
              </span>
            </div>
            <span className="font-mono text-ink-muted">Drag / WASD geser · Scroll zoom</span>
          </div>
        </PanelCard>

        {/* Right Column: Live Metrics & Phase 3 Visual State Tester */}
        <div className="flex flex-col gap-6">
          <PanelCard title="Indikator Kota" bodyClassName="space-y-3 p-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="border-2 border-ink bg-paper p-3">
                <p className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">
                  Kas Kota
                </p>
                <p className="mt-1 font-mono text-base font-bold">
                  Rp{cityState.treasury.toFixed(0)} jt
                </p>
              </div>
              <div className="border-2 border-ink bg-paper p-3">
                <p className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">
                  Sewa Kos
                </p>
                <p className="mt-1 font-mono text-base font-bold">
                  Rp{(cityState.student_kos_cost / 1000).toFixed(2)} jt
                </p>
              </div>
              <div className="border-2 border-ink bg-paper p-3">
                <p className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">
                  Makan Bulanan
                </p>
                <p className="mt-1 font-mono text-base font-bold">
                  Rp{(cityState.student_food_cost / 1000).toFixed(2)} jt
                </p>
              </div>
              <div className="border-2 border-ink bg-paper p-3">
                <p className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">
                  Kepuasan
                </p>
                <p className="mt-1 font-mono text-base font-bold">
                  {cityState.student_happiness.toFixed(0)}/100
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t-2 border-dashed border-ink pt-3">
              <span className="font-pixel text-xs uppercase tracking-wider text-ink-muted">
                Risiko Demo
              </span>
              <span className="flex items-center gap-2">
                <span className="font-mono font-bold">
                  {cityState.protest_risk.toFixed(0)}/100
                </span>
                <StatusBadge tone={riskTone}>
                  {cityState.protest_risk >= 60
                    ? 'Tinggi'
                    : cityState.protest_risk >= 40
                      ? 'Waspada'
                      : 'Aman'}
                </StatusBadge>
              </span>
            </div>
          </PanelCard>

          <PanelCard title="Uji Reaksi Peta" bodyClassName="p-5">
            <p className="text-xs leading-relaxed text-ink-muted">
              Pilih kondisi di bawah untuk menguji animasi zona tanpa memuat ulang kanvas Phaser:
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {VISUAL_PRESETS.map((preset) => {
                const isSelected = preset.id === activePresetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`pixel-btn px-3 py-2 text-left text-xs ${
                      isSelected ? 'pixel-btn-primary' : 'pixel-btn-secondary'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <p className="mt-4 border-t-2 border-dashed border-ink pt-3 text-xs leading-relaxed text-ink-muted">
              {activePreset.note}
            </p>
          </PanelCard>
        </div>
      </main>
    </div>
  );
}
