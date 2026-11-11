// What plays when the learner presses Play (requirements FR-050–FR-052, architecture § 7).
//
// The chain, decided here and nowhere else:
//   1. the clip from the audio manifest, when this text has one and its file plays: a recording
//      if there is one, otherwise the generated clip in the learner's chosen voice (or the first
//      voice offered, until they choose);
//   2. otherwise the device's Arabic voice (never a voice of another language);
//   3. otherwise nothing, and the app says so.
// Qur'anic text is the exception: it plays only from a verified recitation. Never from a
// generated clip, never from the device's voice. With no recitation it has no audio.
//
// Pure: no browser, no clock. The player (player.ts) carries out the plan.

import { isSpeakable } from '@/lib/arabic.mjs';
import type { ArabicText, Clip, Clips } from '@/content/types';

export type NoAudio = 'quran_no_recitation' | 'no_arabic_voice' | 'not_speakable';

export type PlaybackPlan =
  | { kind: 'file'; url: string; label: string; source: Clip['source'] }
  | { kind: 'device'; label: string }
  | { kind: 'none'; reason: NoAudio };

export const DEVICE_LABEL = 'Device voice';

/** The source label every clip carries (FR-050). */
export function clipLabel(clip: Clip): string {
  switch (clip.source) {
    case 'recitation':
      return clip.reciter ? `Recitation · ${clip.reciter}` : 'Recitation';
    case 'recorded':
      return clip.verified ? 'Recorded · reviewed' : 'Recorded · not yet reviewed';
    default:
      return clip.verified ? 'Generated voice · reviewed' : 'Generated voice · not yet reviewed';
  }
}

/** The same label, shorter, for the small buttons in lists (explain examples, feedback). */
export function shortLabel(plan: PlaybackPlan): string {
  if (plan.kind !== 'file') return plan.kind === 'device' ? DEVICE_LABEL : '';
  return plan.label.replace('Generated voice', 'Generated').replace('not yet reviewed', 'not reviewed');
}

/** Which clip of a text plays: its recording, else the chosen voice's, else the first voice offered. */
export function chooseClip(clips: Clips | undefined, voice?: string | null): Clip | undefined {
  if (!clips) return undefined;
  if (clips.recorded) return clips.recorded;
  return clips.tts.find((c) => c.voice === voice) ?? clips.tts[0];
}

export interface PlanInput {
  /** The Arabic to play. For Qur'anic text, pass `quranic` and the step's recitation. */
  text?: Pick<ArabicText, 'ar' | 'diacritics' | 'clips'> | null;
  /** The generated voice the learner chose (VoiceOption id), if any. */
  voice?: string | null;
  quranic?: boolean;
  recitation?: Clip;
  /** Whether the device has an Arabic voice. */
  deviceVoice: boolean;
  /** The clip's file failed to play (offline, missing): fall back to the next link. */
  fileFailed?: boolean;
}

const url = (file: string) => `/${file.replace(/^\/+/, '')}`;

export function playbackPlan({ text, voice, quranic = false, recitation, deviceVoice, fileFailed = false }: PlanInput): PlaybackPlan {
  if (quranic) {
    if (recitation && recitation.source === 'recitation' && recitation.verified && !fileFailed) {
      return { kind: 'file', url: url(recitation.file), label: clipLabel(recitation), source: 'recitation' };
    }
    return { kind: 'none', reason: 'quran_no_recitation' };
  }
  if (!text || !isSpeakable(text)) return { kind: 'none', reason: 'not_speakable' };
  const clip = chooseClip(text.clips, voice);
  if (clip && clip.source !== 'recitation' && !fileFailed) return { kind: 'file', url: url(clip.file), label: clipLabel(clip), source: clip.source };
  if (deviceVoice) return { kind: 'device', label: DEVICE_LABEL };
  return { kind: 'none', reason: 'no_arabic_voice' };
}

export function noAudioMessage(reason: NoAudio): string {
  switch (reason) {
    case 'quran_no_recitation':
      return 'No recitation audio yet';
    case 'no_arabic_voice':
      return 'No Arabic voice on this device';
    default:
      return '';
  }
}
