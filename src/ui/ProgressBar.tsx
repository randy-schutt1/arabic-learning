import { cx } from './cx';

// ProgressBar (design-system § 2). `lesson` is the thin bar at the top of the player; `meter`
// sits in a row (a unit's lessons familiar). The fill is accent, or the gold once complete
// and mastered. It doesn't animate.

type Props = {
  value: number;
  max?: number;
  /** What it measures, for screen readers: "Lesson progress", "Greetings: lessons familiar". */
  label: string;
  variant?: 'lesson' | 'meter';
  tone?: 'accent' | 'mastery';
  className?: string;
};

export function ProgressBar({ value, max = 100, label, variant = 'meter', tone = 'accent', className }: Props) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cx('overflow-hidden rounded-full bg-surface-sunk', variant === 'lesson' ? 'h-1.5 flex-1' : 'h-1.5 w-full', className)}
    >
      <div className={cx('h-full rounded-full', tone === 'mastery' ? 'bg-mastery' : 'bg-accent', variant === 'lesson' && 'transition-[width] duration-200')} style={{ width: `${share * 100}%` }} />
    </div>
  );
}
