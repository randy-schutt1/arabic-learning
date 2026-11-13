import { cx } from './cx';

// ArabicText (design-system § 1.2, § 2). Every Arabic run on a study screen: lang="ar", dir="rtl",
// the Arabic face, and a size from the Arabic scale. Hero, large and medium step up one notch
// from 640 px. This component sets its own line height (2 for words and sentences, so harakat
// never clip); it doesn't use the older `.ar` class, which pins line height for everything.
//
// Qur'anic text has its own component (DS5): it must come from Tanzil and carry its citation.

export type ArabicSize = 'letter' | 'hero' | 'large' | 'medium' | 'small' | 'inline';

const SIZE: Record<ArabicSize, string> = {
  letter: 'text-ar-letter leading-[1.6]',
  hero: 'text-ar-hero leading-[2] sm:text-ar-hero-wide',
  large: 'text-ar-large leading-[2] sm:text-ar-large-wide',
  medium: 'text-ar-medium leading-[2] sm:text-ar-medium-wide',
  small: 'text-ar-small leading-[2]',
  inline: 'ar-inline',
};

type Props = {
  children: string;
  size?: ArabicSize;
  /** The copybook baseline: a ruled line under the word (hero and letter only). */
  rule?: boolean;
  /** Transliteration under the Arabic, where the curriculum allows it. */
  translit?: string;
  className?: string;
};

export function ArabicText({ children, size = 'medium', rule = false, translit, className }: Props) {
  const ar = (
    <span lang="ar" dir="rtl" className={cx('font-arabic', SIZE[size], rule && (size === 'hero' || size === 'letter') && 'copybook', !translit && className)}>
      {children}
    </span>
  );
  if (!translit || size === 'inline') return ar;
  return (
    <span className={cx('inline-flex flex-col items-center', className)}>
      {ar}
      <span className="-mt-1 text-small italic text-muted">{translit}</span>
    </span>
  );
}
