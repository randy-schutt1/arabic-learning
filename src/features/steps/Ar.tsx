'use client';

import { useEffect, useState } from 'react';
import type { ArabicText } from '@/content/types';
import { arabicVoice, speakArabic } from './speech';

const SIZES = {
  hero: 'text-[64px] sm:text-[72px]',
  large: 'text-[40px] sm:text-[44px]',
  medium: 'text-[28px] sm:text-[30px]',
  small: 'text-[22px]',
} as const;

/** Arabic, right to left, with harakat room; optionally on the copybook baseline, with transliteration under it. */
export function Ar({ text, size = 'medium', rule = false, translit = false, className = '' }: { text: ArabicText | string; size?: keyof typeof SIZES; rule?: boolean; translit?: boolean; className?: string }) {
  const t = typeof text === 'string' ? { ar: text, en: '' } : text;
  return (
    <span className={`inline-flex flex-col items-center ${className}`}>
      <span lang="ar" dir="rtl" className={`ar ${SIZES[size]} ${rule ? 'copybook' : ''}`}>
        {t.ar}
      </span>
      {translit && t.translit ? <span className="-mt-1 text-[15px] italic text-muted">{t.translit}</span> : null}
    </span>
  );
}

/** The device's Arabic voice: undefined while looking, null when there is none. */
export function useArabicVoice(): SpeechSynthesisVoice | null | undefined {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void arabicVoice().then((v) => live && setVoice(v));
    return () => {
      live = false;
    };
  }, []);
  return voice;
}

/** Plays Arabic with the device's Arabic voice. Says so plainly when there is none, and never uses another language's voice. */
export function AudioButton({ text, label = 'Play', big = false }: { text: string; label?: string; big?: boolean }) {
  const voice = useArabicVoice();
  if (voice === undefined) return <span className={`inline-block ${big ? 'h-14 w-40' : 'h-11 w-24'}`} aria-hidden />;
  if (voice === null) {
    return <span className="text-sm text-muted">No Arabic voice on this device</span>;
  }
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => speakArabic(text, voice)}
        className={`inline-flex items-center gap-2 rounded-full border border-accent text-accent hover:bg-accent hover:text-accent-ink ${big ? 'min-h-14 px-7 text-lg font-medium' : 'min-h-11 px-4 text-sm'}`}
      >
        <svg width={big ? 22 : 16} height={big ? 22 : 16} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M8 5v14l11-7z" />
        </svg>
        {label}
      </button>
      <span className="text-[12px] text-muted">Device voice</span>
    </span>
  );
}
