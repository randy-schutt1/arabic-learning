import { cx } from './cx';

// StatusPill (design-system § 2): a lesson's, test's or item's state in one word, as a hairline
// pill. The colour repeats what the word says; it is never the only signal.
// Mastered is the one place the gold appears, on its tint (mastery is never text colour: it is
// only 3.7:1 on surface).

export type Status = 'open' | 'in_progress' | 'due' | 'familiar' | 'passed' | 'mastered' | 'locked' | 'not_yet' | 'draft';

const STYLE: Record<Status, { text: string; tone: string }> = {
  open: { text: 'Open', tone: 'border-accent text-accent' },
  in_progress: { text: 'In progress', tone: 'border-accent text-accent' },
  due: { text: 'Due', tone: 'border-accent text-accent' },
  familiar: { text: 'Familiar', tone: 'border-correct text-correct' },
  passed: { text: 'Passed', tone: 'border-correct text-correct' },
  mastered: { text: 'Mastered', tone: 'border-mastery bg-mastery-wash text-ink' },
  locked: { text: 'Locked', tone: 'border-line text-muted' },
  not_yet: { text: 'Not yet', tone: 'border-line text-muted' },
  draft: { text: 'Draft', tone: 'border-draft text-draft' },
};

/** `label` replaces the word, for a detail such as "Passed · 85%". */
export function StatusPill({ status, label }: { status: Status; label?: string }) {
  const s = STYLE[status];
  return (
    <span data-status={status} className={cx('inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-caption', s.tone)}>
      {label ?? s.text}
    </span>
  );
}
