import type { ClusterUnit } from '../../game/types';
import StatusBadge from '../ui/StatusBadge';

interface UnitHoverTooltipProps {
  cluster: ClusterUnit;
  screenX: number;
  screenY: number;
  isHome: boolean;
  canRelocate: boolean;
}

export default function UnitHoverTooltip({
  cluster,
  screenX,
  screenY,
  isHome,
  canRelocate,
}: UnitHoverTooltipProps) {
  const moodTone =
    cluster.happiness >= 70
      ? 'safe'
      : cluster.happiness >= 45
        ? 'pending'
        : 'danger';

  const left = Math.max(12, Math.min(screenX + 16, 460));
  const top = Math.max(12, Math.min(screenY + 14, 340));

  return (
    <div
      className="pixel-panel pointer-events-none absolute z-30 w-64 p-3 text-xs"
      style={{ left, top }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-pixel text-sm font-bold uppercase leading-tight text-ink">
            {cluster.name}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-ink-muted">
            {cluster.type} · Lv.{cluster.level} · ({cluster.col},{cluster.row})
            {isHome ? ' · ★ RUMAHMU' : ''}
          </p>
        </div>
        <StatusBadge tone={moodTone}>{cluster.status_badge}</StatusBadge>
      </div>

      {cluster.type !== 'ROAD' && (
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 border-t-2 border-dashed border-ink pt-2 font-mono text-[11px]">
          <span>Mood: {cluster.happiness.toFixed(0)}/100</span>
          <span>Jalan: {cluster.has_road_access ? 'Ya' : 'Tidak'}</span>
          {cluster.capacity > 0 && (
            <span>
              Isi: {cluster.occupants}/{cluster.capacity}
            </span>
          )}
          {cluster.type === 'RESIDENTIAL' && (
            <span>Sewa: Rp{cluster.monthly_cost_or_revenue.toFixed(0)}rb</span>
          )}
          {cluster.type === 'COMMERCIAL' && (
            <span>Omzet: Rp{(cluster.monthly_cost_or_revenue / 1000).toFixed(1)}jt</span>
          )}
          {cluster.tax_contribution > 0 && (
            <span className="col-span-2 text-ink-muted">
              Pajak: Rp{cluster.tax_contribution.toFixed(1)} jt/bln
            </span>
          )}
        </div>
      )}

      {cluster.resident_quote && (
        <p className="mt-2 border-t-2 border-dashed border-ink pt-2 italic leading-snug text-ink-muted">
          “{cluster.resident_quote}”
        </p>
      )}

      {canRelocate && (
        <p className="mt-2 bg-mustard px-2 py-1 font-pixel text-[10px] font-bold uppercase text-ink">
          Klik untuk pindah kos (Rp250rb)
        </p>
      )}
    </div>
  );
}
