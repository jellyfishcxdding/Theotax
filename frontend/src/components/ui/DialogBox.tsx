import { useState } from 'react';
import { GraduationCap, Landmark } from 'lucide-react';
import type { DialogLine } from './types';

const POV_STYLE = {
  student: {
    label: 'POV Mahasiswa',
    tag: 'bg-terracotta text-cream',
    portrait: 'bg-terracotta text-cream',
    Icon: GraduationCap,
  },
  government: {
    label: 'POV Pemerintah',
    tag: 'bg-ink text-cream',
    portrait: 'bg-ink text-cream',
    Icon: Landmark,
  },
} as const;

interface DialogBoxProps {
  lines: DialogLine[];
  className?: string;
}

/** ALIF-style RPG dialog box with a LANJUT ▶ button. */
export default function DialogBox({ lines, className = '' }: DialogBoxProps) {
  const [index, setIndex] = useState(0);

  if (lines.length === 0) return null;

  const line = lines[index];
  const style = POV_STYLE[line.pov];
  const { Icon } = style;
  const isLast = index === lines.length - 1;

  const handleNext = () => setIndex((prev) => (prev + 1) % lines.length);

  return (
    <div className={`pixel-panel flex flex-col gap-4 p-4 sm:flex-row sm:p-5 ${className}`.trim()}>
      <div
        className={`flex h-16 w-16 shrink-0 items-center justify-center border-2 border-ink shadow-pixel-sm ${style.portrait}`}
        aria-hidden="true"
      >
        <Icon className="h-8 w-8" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`pixel-tag ${style.tag}`}>{line.speaker}</span>
          <span className="font-pixel text-xs uppercase tracking-wider text-ink-muted">{style.label}</span>
        </div>

        <p className="mt-3 min-h-[3.5rem] text-base leading-relaxed" aria-live="polite">
          {line.text}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex gap-1.5" aria-label={`Dialog ${index + 1} dari ${lines.length}`}>
            {lines.map((_, i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 border-2 border-ink ${i === index ? 'bg-ink' : 'bg-cream'}`}
              />
            ))}
          </div>
          <button type="button" onClick={handleNext} className="pixel-btn pixel-btn-secondary px-3 py-1 text-xs">
            {isLast ? 'Ulangi ↺' : 'Lanjut ▶'}
          </button>
        </div>
      </div>
    </div>
  );
}
