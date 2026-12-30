import {
  Building2,
  Hammer,
  MousePointer2,
  Route,
  Store,
  Trees,
} from 'lucide-react';
import {
  TOOL_COSTS,
  TOOL_LABELS,
  type BuildTool,
} from '../../game/types';

interface BuildToolbarProps {
  selectedTool: BuildTool;
  treasury: number;
  disabled: boolean;
  onSelectTool: (tool: BuildTool) => void;
  onEndTurn: () => void;
}

const TOOL_ORDER: BuildTool[] = [
  'INSPECT',
  'ROAD',
  'ZONE_R',
  'ZONE_C',
  'ZONE_P',
  'BULLDOZE',
];

function ToolIcon({ tool }: { tool: BuildTool }) {
  const cls = 'h-3.5 w-3.5';
  switch (tool) {
    case 'INSPECT':
      return <MousePointer2 className={cls} />;
    case 'ROAD':
      return <Route className={cls} />;
    case 'ZONE_R':
      return <Building2 className={cls} />;
    case 'ZONE_C':
      return <Store className={cls} />;
    case 'ZONE_P':
      return <Trees className={cls} />;
    case 'BULLDOZE':
      return <Hammer className={cls} />;
  }
}

export default function BuildToolbar({
  selectedTool,
  treasury,
  disabled,
  onSelectTool,
  onEndTurn,
}: BuildToolbarProps) {
  return (
    <div className="pixel-panel flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Toolbar bangun kota">
        {TOOL_ORDER.map((tool) => {
          const cost = TOOL_COSTS[tool];
          const isSelected = selectedTool === tool;
          const unaffordable = cost > 0 && treasury < cost;

          return (
            <button
              key={tool}
              type="button"
              disabled={disabled}
              onClick={() => onSelectTool(tool)}
              className={`pixel-btn px-3 py-1.5 text-xs ${
                isSelected
                  ? 'bg-ink text-cream'
                  : unaffordable
                    ? 'pixel-btn-secondary opacity-50'
                    : 'pixel-btn-secondary'
              }`}
              title={
                cost > 0
                  ? `${TOOL_LABELS[tool]} — Rp${cost} jt`
                  : 'Mode inspeksi & hover tooltip'
              }
            >
              <ToolIcon tool={tool} />
              <span>{TOOL_LABELS[tool]}</span>
              <span className="font-mono text-[10px] opacity-80">
                {cost > 0 ? `${cost}jt` : 'FREE'}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={onEndTurn}
        className="pixel-btn pixel-btn-primary px-4 py-2 text-xs"
      >
        Lanjut Bulan ▶
      </button>
    </div>
  );
}
