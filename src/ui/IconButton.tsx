import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

// IconButton (design-system § 2): a 44 px round button holding one icon. It must have a label,
// because the icon alone says nothing to a screen reader.

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'aria-label'> & {
  label: string;
  variant?: 'ghost' | 'outlined';
  className?: string;
  children: ReactNode;
};

const VARIANT = {
  ghost: 'text-muted hover:bg-surface-sunk hover:text-ink',
  outlined: 'border border-accent text-accent hover:bg-accent-wash',
};

export function IconButton({ label, variant = 'ghost', className, children, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cx('inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:cursor-not-allowed disabled:border-line disabled:text-disabled-ink', VARIANT[variant], className)}
      {...rest}
    >
      {children}
    </button>
  );
}
