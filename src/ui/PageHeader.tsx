import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconChevronLeft } from './icons';

// PageHeader (design-system § 2): the screen's one h1, an optional lead line, and an optional
// way back for screens below a tab (a note's detail, a unit).

type Props = {
  children: ReactNode;
  lead?: ReactNode;
  back?: { href: string; label: string };
};

export function PageHeader({ children, lead, back }: Props) {
  return (
    <header className="mb-6">
      {back ? (
        <Link href={back.href} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-small font-medium text-accent hover:underline">
          <IconChevronLeft size={18} />
          {back.label}
        </Link>
      ) : null}
      <h1 className="font-serif text-display font-semibold tracking-tight">{children}</h1>
      {lead ? <p className="mt-2 text-muted">{lead}</p> : null}
    </header>
  );
}
