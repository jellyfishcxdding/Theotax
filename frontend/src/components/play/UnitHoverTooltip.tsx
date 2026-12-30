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

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const tooltipW = 264;
  const tooltipH = 180;

  const left = Math.max(12, Math.min(screenX + 18, vw - tooltipW - 16));
  const top = Math.max(72, Math.min(screenY + 14, vh - tooltipH - 120));

  return (
    <div
      className="pointer-events-none fixed z-30 w-64 border-2 border-[#2C221E] bg-[#FAF7F0] p-3 text-xs text-[#2C221E] shadow-[4px_4px_0px_#2C221E]"
      style={{ left, top }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-pixel text-sm font-bold uppercase leading-tight">
            {cluster.name}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-[#57534E]">
            {cluster.type} · Lv.{cluster.level} · ({cluster.col},{cluster.row})
            {isHome ? ' · ★ RUMAHMU' : ''}
          </p>
        </div>
        <StatusBadge tone={moodTone} className="shrink-0">
          {cluster.status_badge}
        </StatusBadge>
      </div>

      {cluster.type !== 'ROAD' && (
        <div className="mt-2 grid grid-cols-2 gap-1 border-t-2 border-dashed border-[#2C221E]/40 pt-2 font-mono text-[11px]">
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
            <span className="col-span-2 text-[#57534E]">
              Pajak: Rp{cluster.tax_contribution.toFixed(1)} jt/bln
            </span>
          )}
        </div>
      )}

      {cluster.resident_quote && (
        <p className="mt-2 border-t-2 border-dashed border-[#2C221E]/40 pt-2 italic leading-snug text-[#57534E]">
          “{cluster.resident_quote}”
        </p>
      )}

      {canRelocate && (
        <p className="mt-2 border border-[#2C221E] bg-[#E0A526] px-2 py-1 font-pixel text-[10px] font-bold uppercase text-[#2C221E]">
          Klik untuk pindah kos (Rp250rb)
        </p>
      )}
    </div>
  );
}
