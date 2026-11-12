'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useLatestBuild } from './use-latest-build';
import { useTeacherCode } from '@/features/review/teacher-code';

type Tab = { href: string; label: string; icon: ReactNode };

const iconProps = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

const TABS: Tab[] = [
  { href: '/', label: 'Today', icon: <svg {...iconProps}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg> },
  { href: '/path/', label: 'Course', icon: <svg {...iconProps}><path d="M6 3v18M6 7h9l3 3-3 3H6" /></svg> },
  { href: '/notes/', label: 'Notes', icon: <svg {...iconProps}><path d="M4 4h11l5 5v11H4z" /><path d="M15 4v5h5M8 13h8M8 17h6" /></svg> },
  { href: '/progress/', label: 'Progress', icon: <svg {...iconProps}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg> },
  { href: '/settings/', label: 'Settings', icon: <svg {...iconProps}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg> },
];

/** The fifth destination, shown only on a device that holds a teacher code (FR-011, FR-070). */
const REVIEW_TAB: Tab = { href: '/review/', label: 'Review', icon: <svg {...iconProps}><path d="M9 11l3 3 8-8" /><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" /></svg> };

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname === href.replace(/\/$/, '');
}

/** Bottom tab bar on phones, left rail from 1024px (docs/design-brief.md § 4). */
export function AppShell({ children }: { children: ReactNode }) {
  useLatestBuild();
  const pathname = usePathname() ?? '/';
  const teacher = useTeacherCode();
  // Lessons, practice and tests run in focus mode: no tab bar (design brief § 4).
  if (pathname.startsWith('/lesson') || pathname.startsWith('/practice') || pathname.startsWith('/checkpoint')) return <>{children}</>;

  const tabs = [...TABS, ...(teacher || pathname.startsWith('/review') ? [REVIEW_TAB] : [])].map((tab) => {
    const active = isActive(pathname, tab.href);
    return (
      <Link
        key={tab.href}
        href={tab.href}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs font-medium lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:py-2.5 lg:text-sm ${
          active ? 'text-accent lg:bg-surface' : 'text-muted hover:text-ink'
        }`}
      >
        {tab.icon}
        <span>{tab.label}</span>
      </Link>
    );
  });

  return (
    <div className="min-h-dvh lg:flex">
      <nav aria-label="Main" className="hidden w-56 shrink-0 flex-col gap-1 border-r border-line p-4 lg:flex">
        <p className="mb-4 px-3 font-serif text-lg font-semibold">Arabic Learning</p>
        {tabs}
      </nav>
      <main className="mx-auto w-full max-w-[640px] px-4 pb-28 pt-6 lg:pb-10 lg:pt-10">{children}</main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 flex gap-1 border-t border-line bg-paper/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-1.5 backdrop-blur lg:hidden"
      >
        {tabs}
      </nav>
    </div>
  );
}
