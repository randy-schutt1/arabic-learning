import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';
import { cx } from './cx';
import { IconSpinner } from './icons';

// Button (docs/design-system.md § 2). One filled `primary` per screen; `secondary` is outlined;
// `quiet` is text; `danger` confirms something that can't be undone. md is 48 px tall, lg 56 px
// (the lesson action bar). Disabled is one look everywhere: disabled-ink on surface-sunk.
// ButtonLink is the same look for navigation (Start lesson, Practise these).

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type ButtonSize = 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink active:opacity-90',
  secondary: 'border border-accent text-accent hover:bg-accent-wash active:bg-accent-wash',
  quiet: 'text-accent underline-offset-4 hover:underline',
  danger: 'bg-wrong text-wrong-ink active:opacity-90',
};

const DISABLED: Record<ButtonVariant, string> = {
  primary: 'disabled:bg-surface-sunk disabled:text-disabled-ink',
  secondary: 'disabled:border-line disabled:bg-transparent disabled:text-disabled-ink',
  quiet: 'disabled:text-disabled-ink disabled:no-underline',
  danger: 'disabled:bg-surface-sunk disabled:text-disabled-ink',
};

const SIZE: Record<ButtonSize, string> = {
  md: 'min-h-12 px-5',
  lg: 'min-h-14 px-6',
};

export function buttonClass({ variant = 'primary', size = 'md', block = false }: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean } = {}): string {
  return cx(
    'inline-flex select-none items-center justify-center gap-2 rounded-xl text-body font-medium disabled:cursor-not-allowed',
    variant === 'quiet' ? 'min-h-11 px-3' : SIZE[size],
    VARIANT[variant],
    DISABLED[variant],
    block && 'w-full',
  );
}

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Working: shows a spinner beside the label and refuses presses. */
  busy?: boolean;
  /** Spacing from neighbours only (mt-*, mx-auto); never colour, size or shape. */
  className?: string;
  children: ReactNode;
};

export function Button({ variant, size, block, busy = false, disabled, className, children, type = 'button', onClick, ...rest }: ButtonProps) {
  // Busy keeps its colour (it is working, not unavailable): it refuses presses through aria-disabled.
  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
      className={cx(buttonClass({ variant, size, block }), busy && 'cursor-progress', className)}
      {...rest}
    >
      {busy ? <IconSpinner size={18} /> : null}
      {children}
    </button>
  );
}

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, 'className'> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  className?: string;
};

export function ButtonLink({ variant, size, block, className, ...rest }: ButtonLinkProps) {
  return <Link className={cx(buttonClass({ variant, size, block }), className)} {...rest} />;
}
