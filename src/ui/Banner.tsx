import type { ReactNode } from 'react';
import { cx } from './cx';
import { IconAlert, IconClose, IconInfo } from './icons';
import { IconButton } from './IconButton';

// Banner (design-system § 2): a message where the thing happened. There are no toasts, so nothing
// important disappears on a timer.
//   info:    something worth knowing ("3 saves waiting to go to your account").
//   warning: something to act on soon (offline, unsaved input).
//   error:   something failed. Say what, say whether the answer was saved, offer the way out.
// Errors are announced (role="alert"); the others are polite (role="status").

export type BannerTone = 'info' | 'warning' | 'error';

const TONE: Record<BannerTone, { box: string; icon: string; Icon: typeof IconInfo }> = {
  info: { box: 'border-line bg-surface', icon: 'text-accent', Icon: IconInfo },
  warning: { box: 'border-line bg-surface-sunk', icon: 'text-ink', Icon: IconAlert },
  error: { box: 'border-wrong bg-wrong-wash', icon: 'text-wrong', Icon: IconAlert },
};

type Props = {
  tone?: BannerTone;
  title?: string;
  children: ReactNode;
  /** Buttons for the way out (Retry, Save a backup). */
  actions?: ReactNode;
  onDismiss?: () => void;
  className?: string;
  'data-testid'?: string;
};

export function Banner({ tone = 'info', title, children, actions, onDismiss, className, ...rest }: Props) {
  const t = TONE[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} data-tone={tone} className={cx('flex gap-3 rounded-xl border p-4', t.box, className)} {...rest}>
      <t.Icon size={20} className={cx('mt-0.5 shrink-0', t.icon)} />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={cx(title && 'mt-1', 'text-ink')}>{children}</div>
        {actions ? <div className="mt-3 flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {onDismiss ? (
        <IconButton label="Dismiss" onClick={onDismiss} className="-mr-2 -mt-2">
          <IconClose size={18} />
        </IconButton>
      ) : null}
    </div>
  );
}
