import type { ReactNode } from 'react';
import { cx } from './cx';

// Skeleton (design-system § 2): the shape of what is loading, so a screen is never blank
// (Workspace Principle 7). It is still: no shimmer (motion is reserved, § 1.8). Screen readers
// hear "Loading" once, from the wrapper.

export function SkeletonLine({ className }: { className?: string }) {
  return <span aria-hidden className={cx('block h-4 rounded-lg bg-surface-sunk', className ?? 'w-full')} />;
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <span aria-hidden className={cx('block rounded-xl bg-surface-sunk', className ?? 'h-24 w-full')} />;
}

/** A loading region: the skeleton pieces inside, and one "Loading" for screen readers. */
export function Skeleton({ label = 'Loading', children, className }: { label?: string; children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** The lesson step canvas while a lesson loads: eyebrow, the word, the Play button, three answers, the action bar. */
export function SkeletonStep() {
  return (
    <Skeleton label="Loading the lesson" className="flex flex-col items-center gap-6">
      <SkeletonLine className="w-24 self-start" />
      <SkeletonBlock className="h-24 w-48" />
      <SkeletonBlock className="h-14 w-36 rounded-full" />
      <div className="flex w-full flex-col gap-3">
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
      </div>
      <SkeletonBlock className="mt-4 h-14 w-full" />
    </Skeleton>
  );
}
