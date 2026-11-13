import type { ReactNode } from 'react';

// EmptyState (design-system § 2): what will fill this place, in one sentence, and at most one
// way forward. Honest: it says what earns the numbers, never shows fake ones.

type Props = {
  title: string;
  children: ReactNode;
  /** At most one Button or ButtonLink. */
  action?: ReactNode;
};

export function EmptyState({ title, children, action }: Props) {
  return (
    <div className="rounded-xl border border-dashed border-line px-5 py-8 text-center">
      <p className="font-serif text-title font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-muted">{children}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
