import type { ReactNode } from 'react';

interface PanelCardProps {
  children: ReactNode;
  /** Optional window-style title bar (ink background). */
  title?: ReactNode;
  /** Optional right-aligned content inside the title bar. */
  meta?: ReactNode;
  className?: string;
  bodyClassName?: string;
}

/** Cream panel with 2px ink border and hard 4px pixel shadow. */
export default function PanelCard({ children, title, meta, className = '', bodyClassName = 'p-5' }: PanelCardProps) {
  return (
    <div className={`pixel-panel flex flex-col ${className}`.trim()}>
      {title !== undefined && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-ink bg-ink px-4 py-2 font-pixel text-xs uppercase tracking-wider text-cream">
          <span>{title}</span>
          {meta}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </div>
  );
}
