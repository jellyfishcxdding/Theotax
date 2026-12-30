import {
  MAX_TURNS,
  type GameStatus,
  type MonthlyOutcome,
  type RoleMode,
} from '../../game/types';
import StatusBadge from '../ui/StatusBadge';

interface OutcomeModalProps {
  role: RoleMode;
  outcome: MonthlyOutcome;
  status: GameStatus;
  balanceScore: number;
  badges: string[];
  onContinue: () => void;
  onRestart: () => void;
  onSwitchRole: () => void;
}

function fmtDelta(val: number, unit: string): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(0)}${unit}`;
}

function getStatusMeta(
  status: GameStatus,
  turnCompleted: number,
): {
  title: string;
  tone: 'safe' | 'danger' | 'pending';
  subtitle: string;
} {
  switch (status) {
    case 'term_complete':
      return {
        title: `Selesai · Bulan ${MAX_TURNS} Tercapai!`,
        tone: 'safe',
        subtitle: `Selamat! Kamu berhasil menuntaskan ${MAX_TURNS} bulan fiskal di Kota Kampus.`,
      };
    case 'game_over_bankrupt':
      return {
        title: 'Game Over · Kota Bangkrut',
        tone: 'danger',
        subtitle: 'Kas Kota menyentuh Rp0 atau defisit.',
      };
    case 'game_over_riot':
      return {
        title: 'Game Over · Kerusuhan Massal',
        tone: 'danger',
        subtitle: 'Risiko demo menembus batas 85%. Mahasiswa turun ke Balai Kota.',
      };
    case 'game_over_broke':
      return {
        title: 'Game Over · Gagal Bayar Kos',
        tone: 'danger',
        subtitle: 'Tabunganmu habis (di bawah Rp0) untuk menutup kebutuhan bulan ini.',
      };
    case 'game_over_burnout':
      return {
        title: 'Game Over · Burnout',
        tone: 'danger',
        subtitle: 'Well-being turun ke ambang kritis (≤ 10/100).',
      };
    default:
      return {
        title: `Laporan Bulan ${turnCompleted}`,
        tone: 'pending',
        subtitle: '',
      };
  }
}

export default function OutcomeModal({
  role,
  outcome,
  status,
  balanceScore,
  badges,
  onContinue,
  onRestart,
  onSwitchRole,
}: OutcomeModalProps) {
  const isFinished = status !== 'active';
  const meta = getStatusMeta(status, outcome.turn_completed);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/65 p-3 sm:p-4 select-text"
      role="dialog"
      aria-modal="true"
    >
      <div className="pixel-panel flex max-h-[90dvh] w-full max-w-xl flex-col">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-ink bg-ink px-4 py-2.5 text-cream">
          <span className="font-pixel text-xs uppercase tracking-wider sm:text-sm">
            {isFinished
              ? meta.title
              : `AI World Director · Bulan ${outcome.turn_completed}`}
          </span>
          <div className="flex items-center gap-1.5">
            {outcome.mode && (
              <StatusBadge tone={outcome.mode === 'gemini' ? 'safe' : 'neutral'}>
                {outcome.mode === 'gemini' ? 'Gemini 2.5' : 'Fallback'}
              </StatusBadge>
            )}
            <StatusBadge tone={meta.tone}>
              {isFinished
                ? status === 'term_complete'
                  ? 'MENANG'
                  : 'KALAH'
                : `Bulan ${outcome.turn_completed}`}
            </StatusBadge>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div>
            <h3 className="font-pixel text-lg font-bold uppercase leading-snug text-ink">
              {outcome.headline}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {outcome.narrative}
            </p>
            {isFinished && meta.subtitle && (
              <p className="mt-2 border-2 border-ink bg-paper px-3 py-2 text-xs font-semibold text-ink">
                {meta.subtitle}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {role === 'government' ? (
              <>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Kas Kota</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.treasury_delta >= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.treasury_delta, ' jt')}
                  </p>
                </div>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Sewa Kos</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.kos_delta <= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.kos_delta, ' rb')}
                  </p>
                </div>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Mood</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.happiness_delta >= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.happiness_delta, '')}
                  </p>
                </div>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Demo</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.protest_risk_delta <= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.protest_risk_delta, '%')}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Tabungan</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.savings_delta >= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.savings_delta, ' rb')}
                  </p>
                </div>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Well-Being</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.well_being_delta >= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.well_being_delta, '')}
                  </p>
                </div>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Kos</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.kos_delta <= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.kos_delta, ' rb')}
                  </p>
                </div>
                <div className="border-2 border-ink bg-paper p-2.5 text-center">
                  <p className="font-pixel text-[10px] uppercase text-ink-muted">Makan</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-bold ${
                      outcome.food_delta <= 0 ? 'text-moss' : 'text-terracotta'
                    }`}
                  >
                    {fmtDelta(outcome.food_delta, ' rb')}
                  </p>
                </div>
              </>
            )}
          </div>

          {outcome.cluster_effects.length > 0 && (
            <div className="border-t-2 border-dashed border-ink pt-3">
              <p className="font-pixel text-[11px] uppercase tracking-wider text-ink-muted">
                Reaksi Klaster di Peta 20×20
              </p>
              <div className="mt-2 space-y-2">
                {outcome.cluster_effects.map((eff) => (
                  <div
                    key={eff.cluster_id}
                    className="flex items-start justify-between gap-2 border-2 border-ink bg-paper px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{eff.name}</p>
                      <p className="italic text-ink-muted">“{eff.resident_quote}”</p>
                    </div>
                    <StatusBadge
                      tone={eff.mood_delta >= 0 ? 'safe' : 'danger'}
                      className="shrink-0"
                    >
                      {eff.status_badge}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!isFinished && outcome.next_hitl_prompt && (
            <div className="border-2 border-ink bg-mustard/30 px-3 py-2 text-xs text-ink">
              <span className="font-pixel uppercase">Situasi Berikutnya: </span>
              {outcome.next_hitl_prompt}
            </div>
          )}

          {isFinished && (
            <div className="border-t-2 border-dashed border-ink pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-pixel text-xs uppercase text-ink-muted">
                  Skor Keseimbangan
                </span>
                <span className="font-mono text-lg font-bold text-ink">
                  {balanceScore.toFixed(1)} / 100
                </span>
              </div>
              {badges.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {badges.map((b) => (
                    <StatusBadge key={b} tone="pending">
                      ★ {b}
                    </StatusBadge>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t-2 border-ink bg-paper px-4 py-3">
          {isFinished ? (
            <>
              <button
                type="button"
                onClick={onSwitchRole}
                className="pixel-btn pixel-btn-secondary min-h-[44px] px-4 py-2 text-xs"
              >
                Ganti Peran
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="pixel-btn pixel-btn-primary min-h-[44px] px-4 py-2 text-xs"
              >
                Main Lagi
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onContinue}
              className="pixel-btn pixel-btn-primary min-h-[44px] px-5 py-2 text-xs"
            >
              Lanjut ke Bulan {outcome.turn_completed + 1}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
