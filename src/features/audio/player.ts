'use client';

// Plays one thing at a time: a clip file, or the device's Arabic voice. Starting anything
// stops whatever was playing, including a recording being played back.

import { arabicVoice } from '@/features/steps/speech';
import { playbackPlan, type PlanInput, type PlaybackPlan } from './playback';

export type Outcome = 'ended' | 'stopped' | 'failed';

let current: { stop: () => void } | null = null;

export function stopAll(): void {
  const c = current;
  current = null;
  c?.stop();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}

/** Plays an address (a clip, or a recording held by the page) to the end. */
export function playUrl(src: string, rate = 1): Promise<Outcome> {
  stopAll();
  return new Promise((resolve) => {
    const audio = new Audio(src);
    audio.playbackRate = rate;
    let done = false;
    const finish = (o: Outcome) => {
      if (done) return;
      done = true;
      if (current === handle) current = null;
      resolve(o);
    };
    const handle = {
      stop: () => {
        audio.pause();
        finish('stopped');
      },
    };
    current = handle;
    audio.onended = () => finish('ended');
    audio.onerror = () => finish('failed');
    audio.play().catch(() => finish('failed'));
  });
}

/** Speaks Arabic with the device's Arabic voice, or fails when there is none. */
export async function speakDevice(text: string, rate = 1): Promise<Outcome> {
  stopAll();
  const voice = await arabicVoice();
  if (!voice) return 'failed';
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 0.9 * rate;
    let done = false;
    const finish = (o: Outcome) => {
      if (done) return;
      done = true;
      if (current === handle) current = null;
      resolve(o);
    };
    const handle = { stop: () => finish('stopped') };
    current = handle;
    u.onend = () => finish('ended');
    u.onerror = (e) => finish(e.error === 'canceled' || e.error === 'interrupted' ? 'stopped' : 'failed');
    window.speechSynthesis.speak(u);
  });
}

/**
 * Carries out the chain for one text. When the clip's file fails it moves to the next link
 * (playbackPlan with fileFailed), which for Qur'anic text is silence. Reports the plan used,
 * so the label shown is always the source actually heard.
 */
export async function playText(input: PlanInput & { ar?: string }, rate = 1, onPlan?: (p: PlaybackPlan) => void): Promise<Outcome> {
  let plan = playbackPlan(input);
  if (plan.kind === 'file') {
    onPlan?.(plan);
    const o = await playUrl(plan.url, rate);
    if (o !== 'failed') return o;
    plan = playbackPlan({ ...input, fileFailed: true });
  }
  onPlan?.(plan);
  if (plan.kind === 'device' && input.text) return speakDevice(input.text.ar, rate);
  return 'failed';
}
