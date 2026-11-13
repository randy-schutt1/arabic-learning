'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from './cx';

// Dialog (docs/design-system.md § 2): a native <dialog>, opened modally, so focus is trapped and
// Escape closes it. The one raised layer besides the feedback sheet: a soft shadow and a hairline.
// `confirm` puts its two actions side by side (Stay / Leave); the safe choice comes first.

type Props = {
  open: boolean;
  onClose: () => void;
  /** The dialog's accessible name; also its heading unless `heading` is given. */
  label: string;
  heading?: string;
  children?: ReactNode;
  /** The buttons, usually a secondary "Stay" and a primary "Leave". */
  actions: ReactNode;
};

export function Dialog({ open, onClose, label, heading, children, actions }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      className={cx('m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-line bg-surface p-6 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.18)] backdrop:bg-black/40')}
    >
      <p className="text-heading font-semibold">{heading ?? label}</p>
      {children ? <div className="mt-2 text-small text-muted">{children}</div> : null}
      <div className="mt-5 grid grid-cols-2 gap-3">{actions}</div>
    </dialog>
  );
}
