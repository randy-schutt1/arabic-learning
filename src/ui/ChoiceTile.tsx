import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';
import { IconCheck, IconCross } from './icons';

// ChoiceTile (docs/design-system.md § 2): an answer the learner taps. One look for every step
// type (choice, match, word tiles, the fill-in word bank).
//
//   size   answer: a full answer (64 px tall, rounded-xl); word: a word tile (48 px, rounded-lg)
//   state  idle, selected (accent ring), and after Check: correct (the learner's right pick),
//          wrong (the learner's wrong pick), revealed (the right answer shown after a wrong pick)
//
// After Check a mark is drawn as well as the colour (✓ or ✕), so right and wrong never rest on
// colour alone. A tile is disabled once checked but keeps its look, so the answers stay readable.

export type TileState = 'idle' | 'selected' | 'correct' | 'wrong' | 'revealed';

const STATE: Record<TileState, string> = {
  idle: 'border-line bg-surface enabled:hover:border-accent',
  selected: 'border-accent bg-surface ring-1 ring-accent',
  correct: 'border-correct bg-correct-wash ring-1 ring-correct',
  wrong: 'border-wrong bg-wrong-wash ring-1 ring-wrong',
  revealed: 'border-correct bg-correct-wash',
};

const SIZE = {
  answer: 'min-h-16 rounded-xl px-4 py-2',
  word: 'min-h-12 min-w-14 rounded-lg px-3',
} as const;

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & {
  state?: TileState;
  size?: keyof typeof SIZE;
  /** start: English answers read from the left; center: Arabic and single letters. */
  align?: 'center' | 'start';
  /** A small mark in the top corner, e.g. the pair number on a match tile. */
  badge?: ReactNode;
  /** Spacing from neighbours only. */
  className?: string;
  children: ReactNode;
};

export function ChoiceTile({ state = 'idle', size = 'answer', align = 'center', badge, className, children, type = 'button', ...rest }: Props) {
  const markSize = size === 'answer' ? 16 : 12;
  const mark = state === 'correct' || state === 'revealed' ? <IconCheck size={markSize} className="text-correct" /> : state === 'wrong' ? <IconCross size={markSize} className="text-wrong" /> : null;
  return (
    <button
      type={type}
      data-tile-state={state}
      className={cx(
        'relative flex items-center border text-body transition-colors disabled:cursor-default',
        SIZE[size],
        align === 'center' ? 'justify-center text-center' : 'justify-start text-left',
        STATE[state],
        className,
      )}
      {...rest}
    >
      {children}
      {badge ? <span className="absolute left-2 top-1.5 text-caption font-semibold text-accent">{badge}</span> : null}
      {mark ? (
        // An answer tile has room for the mark inside its corner; a word tile is too small, so the
        // mark sits on its corner in a small disc and never covers the Arabic.
        <span
          aria-hidden
          className={cx(
            'absolute flex items-center justify-center',
            size === 'answer' ? 'right-1.5 top-1.5' : '-right-2 -top-2 h-5 w-5 rounded-full border bg-surface',
            size === 'word' && (state === 'wrong' ? 'border-wrong' : 'border-correct'),
          )}
        >
          {mark}
        </span>
      ) : null}
    </button>
  );
}

/** The empty place a word tile leaves when it is moved into the answer line. */
export function TileGap({ className }: { className?: string }) {
  return <span aria-hidden className={cx('min-h-12 min-w-16 rounded-lg border border-dashed border-line', className)} />;
}
