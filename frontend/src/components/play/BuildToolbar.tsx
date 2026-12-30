import {
  Building2,
  Hammer,
  MousePointer2,
  Route,
  SlidersHorizontal,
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
  taxOpen: boolean;
  onSelectTool: (tool: BuildTool) => void;
  onToggleTax: () => void;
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
  const cls = 'h-4 w-4 shrink-0';
  switch (tool) {
    case 'INSPECT':
      return <MousePointer2 className={cls} aria-hidden="true" />;
    case 'ROAD':
      return <Route className={cls} aria-hidden="true" />;
    case 'ZONE_R':
      return <Building2 className={cls} aria-hidden="true" />;
    case 'ZONE_C':
      return <Store className={cls} aria-hidden="true" />;
    case 'ZONE_P':
      return <Trees className={cls} aria-hidden="true" />;
    case 'BULLDOZE':
      return <Hammer className={cls} aria-hidden="true" />;
  }
}

export default function BuildToolbar({
  selectedTool,
  treasury,
  disabled,
  taxOpen,
  onSelectTool,
  onToggleTax,
  onEndTurn,
}: BuildToolbarProps) {
  return (
    <div
      className="flex max-w-full flex-wrap items-center justify-center gap-1.5 border-2 border-[#2C221E] bg-[#FAF7F0] p-2 shadow-[4px_4px_0px_#2C221E]"
      role="toolbar"
      aria-label="Toolbar bangun kota"
    >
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
            title={
              cost > 0
                ? `${TOOL_LABELS[tool]} (Rp${cost} jt)`
                : 'Mode inspeksi & hover tooltip'
            }
            className={`flex min-h-[42px] cursor-pointer items-center gap-1.5 border-2 border-[#2C221E] px-2.5 py-1.5 font-pixel text-xs uppercase transition-transform active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-50 ${
              isSelected
                ? 'bg-[#2C221E] text-[#FAF7F0] shadow-[2px_2px_0px_#D94E34]'
                : unaffordable
                  ? 'bg-[#E8D8B9]/60 text-[#2C221E]/50'
                  : 'bg-[#E8D8B9] text-[#2C221E] hover:bg-[#FAF7F0] shadow-[2px_2px_0px_#2C221E]'
            }`}
          >
            <ToolIcon tool={tool} />
            <span className="hidden sm:inline">{TOOL_LABELS[tool]}</span>
            <span className="font-mono text-[10px] opacity-80">
              {cost > 0 ? `${cost}jt` : ''}
            </span>
          </button>
        );
      })}

      <div className="mx-0.5 hidden h-8 w-[2px] bg-[#2C221E]/30 sm:block" aria-hidden="true" />

      <button
        type="button"
        disabled={disabled}
        onClick={onToggleTax}
        aria-expanded={taxOpen}
        className={`flex min-h-[42px] cursor-pointer items-center gap-1.5 border-2 border-[#2C221E] px-3 py-1.5 font-pixel text-xs uppercase shadow-[2px_2px_0px_#2C221E] transition-transform active:translate-y-[2px] ${
          taxOpen
            ? 'bg-[#E0A526] text-[#2C221E]'
            : 'bg-[#FAF7F0] text-[#2C221E] hover:bg-[#E8D8B9]'
        }`}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        <span>Pajak</span>
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={onEndTurn}
        className="flex min-h-[42px] cursor-pointer items-center gap-1.5 border-2 border-[#2C221E] bg-[#D94E34] px-4 py-1.5 font-pixel text-xs font-bold uppercase text-[#FAF7F0] shadow-[2px_2px_0px_#2C221E] transition-transform hover:bg-[#B83F28] active:translate-y-[2px] disabled:cursor-not-allowed disabled:opacity-50"
      >
        Lanjut Bulan ▶
      </button>
    </div>
  );
}
