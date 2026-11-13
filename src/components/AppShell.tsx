'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useTeacherCode } from '@/features/review/teacher-code';
import { IconCourse, IconNotes, IconProgress, IconReview, IconSettings, IconToday } from '@/ui/icons';

type Tab = { href: string; label: string; icon: ReactNode };

const TABS: Tab[] = [
  { href: '/', label: 'Today', icon: <IconToday /> },
  { href: '/path/', label: 'Course', icon: <IconCourse /> },
  { href: '/notes/', label: 'Notes', icon: <IconNotes /> },
  { href: '/progress/', label: 'Progress', icon: <IconProgress /> },
  { href: '/settings/', label: 'Settings', icon: <IconSettings /> },
];

/** The fifth destination, shown only on a device that holds a teacher code (FR-011, FR-070). */
const REVIEW_TAB: Tab = { href: '/review/', label: 'Review', icon: <IconReview /> };

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname === href.replace(/\/$/, '');
}

/** Bottom tab bar on phones, left rail from 1024px (docs/design-brief.md § 4). */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  const teacher = useTeacherCode();
  // Lessons, practice and tests run in focus mode: no tab bar (design brief § 4). The design gallery has none either.
  if (pathname.startsWith('/lesson') || pathname.startsWith('/practice') || pathname.startsWith('/checkpoint') || pathname.startsWith('/design')) return <>{children}</>;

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
