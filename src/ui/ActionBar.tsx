import type { ReactNode } from 'react';
import { cx } from './cx';
import { IconCheck, IconCross } from './icons';

// ActionBar and FeedbackSheet (docs/design-system.md § 2). The lesson's bottom bar: one Button
// (Check, Next, Continue), fixed above the safe area. After Check it becomes the one raised
// layer: it takes the feedback tone, slides up, and carries the FeedbackSheet above its Button.
//
//   idle      the paper colour, a hairline on top
//   correct   correct-wash; wrong: wrong-wash; info (a self-rated step, "Noted."): surface
//
// The FeedbackSheet is the only role="status" on a lesson screen, so a screen reader hears it once.

export type FeedbackTone = 'correct' | 'wrong' | 'info';

const BAR: Record<'idle' | FeedbackTone, string> = {
  idle: 'bg-paper',
  correct: 'bg-correct-wash',
  wrong: 'bg-wrong-wash',
  info: 'bg-surface',
};

/** `docked={false}` draws the bar in place instead of fixed to the bottom (the /design/ gallery only). */
export function ActionBar({ tone = 'idle', docked = true, children }: { tone?: 'idle' | FeedbackTone; docked?: boolean; children: ReactNode }) {
  return (
    <footer
      data-bar={tone}
      className={cx(
        'border-t border-line',
        docked ? 'fixed inset-x-0 bottom-0 pb-[max(env(safe-area-inset-bottom),1rem)]' : 'rounded-b-xl pb-4',
        BAR[tone],
        tone !== 'idle' && docked && 'sheet-up',
        tone !== 'idle' && 'shadow-[0_-6px_24px_rgb(0_0_0/0.08)]',
      )}
    >
      <div className="mx-auto max-w-[640px] px-4 pt-4">{children}</div>
    </footer>
  );
}

const BADGE: Record<FeedbackTone, string> = {
  correct: 'bg-correct text-correct-ink',
  wrong: 'bg-wrong text-wrong-ink',
  info: 'bg-accent text-accent-ink',
};

/** What Check found: a mark, one line in bold, and (when wrong) the right answer under it. */
export function FeedbackSheet({ tone, title, children }: { tone: FeedbackTone; title: string; children?: ReactNode }) {
  return (
    <div role="status" className="mb-3 flex items-start gap-3">
      <span aria-hidden className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', BADGE[tone])}>
        {tone === 'wrong' ? <IconCross size={16} /> : <IconCheck size={16} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}
