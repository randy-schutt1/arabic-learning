import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from './cx';

// Card (design-system § 2). `plain` is the app's card: a hairline on surface, no shadow.
// `inset` sits sunk into the page (wells, quiet asides). `interactive` is a whole card that
// goes somewhere: pass `href`.

export type CardVariant = 'plain' | 'inset' | 'interactive';

const VARIANT: Record<CardVariant, string> = {
  plain: 'rounded-xl border border-line bg-surface p-5',
  inset: 'rounded-xl bg-surface-sunk p-5',
  interactive: 'block rounded-xl border border-line bg-surface p-5 hover:border-accent active:bg-surface-sunk',
};

type Props = {
  children: ReactNode;
  variant?: CardVariant;
  /** For `interactive`: where the card goes. */
  href?: string;
  /** Spacing and layout inside the page (mt-*, space-y-*); never colour or shape. */
  className?: string;
};

export function Card({ children, variant = 'plain', href, className = '' }: Props) {
  if (variant === 'interactive' && href) {
    return (
      <Link href={href} className={cx(VARIANT.interactive, className)}>
        {children}
      </Link>
    );
  }
  return <section className={cx(VARIANT[variant], className)}>{children}</section>;
}
