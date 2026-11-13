// The app's one icon set (docs/design-system.md § 1.7): drawn on a 24-unit grid, coloured by
// currentColor, always aria-hidden beside a text label (or inside a control that has an aria-label).
// The Google mark on the sign-in button is a brand mark, not part of this set (features/account).
//
// Stroke widths are kept as each icon had them before DS1 so this move changes nothing on screen;
// they are evened out to 1.8 when the screens move onto src/ui components (DS3, DS4).

import type { SVGProps } from 'react';

type IconProps = { size?: number; className?: string };

function stroke(width: number, size: number, className?: string, roundJoins = true): SVGProps<SVGSVGElement> {
  return { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: width, strokeLinecap: 'round', ...(roundJoins ? { strokeLinejoin: 'round' as const } : {}), 'aria-hidden': true, className };
}

function solid(size: number, className?: string): SVGProps<SVGSVGElement> {
  return { width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true, className };
}

// Navigation (tab bar and rail)

export function IconToday({ size = 22, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

export function IconCourse({ size = 22, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <path d="M6 3v18M6 7h9l3 3-3 3H6" />
    </svg>
  );
}

export function IconNotes({ size = 22, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <path d="M4 4h11l5 5v11H4z" />
      <path d="M15 4v5h5M8 13h8M8 17h6" />
    </svg>
  );
}

export function IconProgress({ size = 22, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}

export function IconSettings({ size = 22, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

export function IconReview({ size = 22, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <path d="M9 11l3 3 8-8" />
      <path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" />
    </svg>
  );
}

// Actions and status

export function IconPlay({ size = 16, className }: IconProps) {
  return (
    <svg {...solid(size, className)}>
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

export function IconClose({ size = 22, className }: IconProps) {
  return (
    <svg {...stroke(2, size, className, false)}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function IconClock({ size = 16, className }: IconProps) {
  return (
    <svg {...stroke(2, size, className, false)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconLock({ size = 14, className }: IconProps) {
  return (
    <svg {...stroke(2.2, size, className, false)}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function IconChevronDown({ size = 18, className }: IconProps) {
  return (
    <svg {...stroke(2, size, className, false)}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

// Added in DS2 for the components (target stroke 1.8)

export function IconStop({ size = 16, className }: IconProps) {
  return (
    <svg {...solid(size, className)}>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </svg>
  );
}

export function IconCheck({ size = 16, className }: IconProps) {
  return (
    <svg {...stroke(2.4, size, className)}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function IconCross({ size = 16, className }: IconProps) {
  return (
    <svg {...stroke(2.4, size, className)}>
      <path d="M7 7l10 10M17 7L7 17" />
    </svg>
  );
}

export function IconInfo({ size = 20, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.01" />
    </svg>
  );
}

export function IconAlert({ size = 20, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <path d="M12 3.5l9.5 16.5h-19z" />
      <path d="M12 10v4.5M12 17.5v.01" />
    </svg>
  );
}

export function IconChevronLeft({ size = 20, className }: IconProps) {
  return (
    <svg {...stroke(1.8, size, className)}>
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

/** The busy mark in Button and AudioButton. It turns (the one motion besides those in § 1.8), and stands still under reduced motion. */
export function IconSpinner({ size = 16, className = '' }: IconProps) {
  return (
    <svg {...stroke(2.2, size, `animate-spin ${className}`)}>
      <path d="M12 3a9 9 0 1 1-9 9" />
    </svg>
  );
}
