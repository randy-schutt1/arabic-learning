'use client';

import { useEffect, useState } from 'react';
import type { ArabicText, Clip } from '@/content/types';
import { noAudioMessage, playbackPlan } from '@/features/audio/playback';
import { playText, stopAll } from '@/features/audio/player';
import { useVoiceChoice } from '@/features/audio/voice-choice';
import { AudioButton as AudioLook, SourceLabel, type AudioState } from '@/ui/AudioButton';
import { cx } from '@/ui/cx';
import { arabicVoice } from './speech';

const SIZES = {
  hero: 'text-ar-hero sm:text-ar-hero-wide',
  large: 'text-ar-large sm:text-ar-large-wide',
  medium: 'text-ar-medium sm:text-ar-medium-wide',
  small: 'text-ar-small',
} as const;

/** Arabic, right to left, with harakat room (.ar); optionally on the copybook baseline, with transliteration under it. */
export function Ar({ text, size = 'medium', rule = false, translit = false, className = '' }: { text: ArabicText | string; size?: keyof typeof SIZES; rule?: boolean; translit?: boolean; className?: string }) {
  const t = typeof text === 'string' ? { ar: text, en: '' } : text;
  return (
    <span className={cx('inline-flex flex-col items-center', className)}>
      <span lang="ar" dir="rtl" className={cx('ar', SIZES[size], rule && 'copybook')}>
        {t.ar}
      </span>
      {translit && t.translit ? <span className="-mt-1 text-small italic text-muted">{t.translit}</span> : null}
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

type AudioInput = { text?: ArabicText | null; quranic?: boolean; recitation?: Clip };

/** What src/ui's AudioButton needs for one text: 'pending' while the device voice is still being looked for, null when there is nothing to say. */
type Audio = 'pending' | null | { state: AudioState; source?: string; sourceKind?: string; unavailableText?: string; onPress?: () => void };

/**
 * Plays Arabic by the chain in features/audio/playback.ts: the clip file, else the device's Arabic
 * voice, else it says there is none. The source label names the source actually used. While a
 * clip plays the button says Stop, and pressing it stops.
 */
export function useAudio({ text, quranic = false, recitation }: AudioInput): Audio {
  const voice = useArabicVoice();
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const chosenVoice = useVoiceChoice();
  const plan = playbackPlan({ text, voice: chosenVoice, quranic, recitation, deviceVoice: !!voice, fileFailed: failed });
  useEffect(() => () => stopAll(), []);
  // Still finding out whether the device has an Arabic voice, and nothing else can play.
  if (plan.kind !== 'file' && voice === undefined && !quranic) return 'pending';
  if (plan.kind === 'none') {
    const message = noAudioMessage(plan.reason);
    return message ? { state: 'unavailable', unavailableText: message } : null;
  }
  const onPress = async () => {
    if (playing) {
      stopAll();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    await playText({ text, voice: chosenVoice, quranic, recitation, deviceVoice: !!voice, fileFailed: failed }, 1, (used) => {
      if (plan.kind === 'file' && used.kind !== 'file') setFailed(true);
    });
    setPlaying(false);
  };
  return { state: playing ? 'playing' : 'idle', source: plan.label, sourceKind: plan.kind === 'file' ? plan.source : 'device', onPress: () => void onPress() };
}

/**
 * The one Play family (design-system § 2): `lg` (labelled, under the word a step is about) or `sm`
 * (44 px round, beside Arabic in a row). Both carry the source label in the same wording.
 */
export function AudioButton({ text, quranic, recitation, label = 'Play', size = 'lg' }: AudioInput & { label?: string; size?: 'lg' | 'sm' }) {
  const a = useAudio({ text, quranic, recitation });
  if (a === 'pending') return <span className={cx('inline-block', size === 'lg' ? 'h-20 w-32' : 'h-11 w-11')} aria-hidden />;
  if (!a) return null;
  return <AudioLook size={size} label={label} meaning={text?.en || undefined} {...a} />;
}

/** The source label on its own, for a layout that places it apart from its button (dialogue lines). */
export function AudioSource({ audio }: { audio: Audio }) {
  if (!audio || audio === 'pending' || !audio.source) return null;
  return <SourceLabel source={audio.sourceKind}>{audio.source}</SourceLabel>;
}

/** A small Play with no label under it; its label is placed by the caller with AudioSource. */
export function BareAudioButton({ audio, meaning }: { audio: Audio; meaning?: string }) {
  if (audio === 'pending') return <span className="inline-block h-11 w-11" aria-hidden />;
  if (!audio) return null;
  return <AudioLook size="sm" meaning={meaning} {...audio} source={undefined} />;
}
