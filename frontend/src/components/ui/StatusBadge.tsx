import type { ReactNode } from 'react';

type BadgeTone = 'safe' | 'pending' | 'danger' | 'neutral' | 'ink';

const TONE_CLASS: Record<BadgeTone, string> = {
  safe: 'bg-moss text-cream',
  pending: 'bg-mustard text-ink',
  danger: 'bg-terracotta text-cream',
  neutral: 'bg-paper text-ink',
  ink: 'bg-ink text-cream',
};

interface StatusBadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

/** Square status tag. Never a rounded pill. */
export default function StatusBadge({ children, tone = 'neutral', className = '' }: StatusBadgeProps) {
  return <span className={`pixel-tag ${TONE_CLASS[tone]} ${className}`.trim()}>{children}</span>;
}
