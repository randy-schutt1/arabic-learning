'use client';

import { useEffect, useState } from 'react';
import type { ArabicText, Clip } from '@/content/types';
import { noAudioMessage, playbackPlan, shortLabel } from '@/features/audio/playback';
import { playText, stopAll } from '@/features/audio/player';
import { useVoiceChoice } from '@/features/audio/voice-choice';
import { arabicVoice } from './speech';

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

/**
 * Plays Arabic by the chain in features/audio/playback.ts: the clip file, else the device's Arabic
 * voice, else it says there is none. The label under the button names the source actually used.
 */
export function AudioButton({ text, quranic = false, recitation, label = 'Play', big = false, compact = false }: { text?: ArabicText | null; quranic?: boolean; recitation?: Clip; label?: string; big?: boolean; compact?: boolean }) {
  const voice = useArabicVoice();
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const chosenVoice = useVoiceChoice();
  const plan = playbackPlan({ text, voice: chosenVoice, quranic, recitation, deviceVoice: !!voice, fileFailed: failed });
  useEffect(() => () => stopAll(), []);
  // Still finding out whether the device has an Arabic voice, and nothing else can play.
  if (plan.kind !== 'file' && voice === undefined && !quranic) return <span className={`inline-block ${big ? 'h-14 w-40' : 'h-11 w-24'}`} aria-hidden />;
  if (plan.kind === 'none') {
    const message = noAudioMessage(plan.reason);
    return message ? <span className="text-sm text-muted" data-audio-source="none">{message}</span> : null;
  }
  const play = async () => {
    setPlaying(true);
    await playText({ text, voice: chosenVoice, quranic, recitation, deviceVoice: !!voice, fileFailed: failed }, 1, (used) => {
      if (plan.kind === 'file' && used.kind !== 'file') setFailed(true);
    });
    setPlaying(false);
  };
  if (compact) {
    return (
      <span className="inline-flex shrink-0 flex-col items-center">
        <button
          type="button"
          onClick={() => void play()}
          aria-pressed={playing}
          aria-label={`${label}${text?.en ? `: ${text.en}` : ''}`}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-accent text-accent hover:bg-accent hover:text-accent-ink"
        >
          <svg width={14} height={14} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <path d="M8 5v14l11-7z" />
          </svg>
        </button>
        <span className="mt-0.5 max-w-24 text-center text-[11px] leading-tight text-muted" data-audio-source={plan.kind === 'file' ? plan.source : 'device'}>
          {shortLabel(plan)}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => void play()}
        aria-pressed={playing}
        className={`inline-flex items-center gap-2 rounded-full border border-accent text-accent hover:bg-accent hover:text-accent-ink ${big ? 'min-h-14 px-7 text-lg font-medium' : 'min-h-11 px-4 text-sm'}`}
      >
        <svg width={big ? 22 : 16} height={big ? 22 : 16} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M8 5v14l11-7z" />
        </svg>
        {label}
      </button>
      <span className="text-[12px] text-muted" data-audio-source={plan.kind === 'file' ? plan.source : 'device'}>
        {plan.label}
      </span>
    </span>
  );
}
