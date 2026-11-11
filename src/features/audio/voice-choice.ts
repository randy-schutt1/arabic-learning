'use client';

// The generated voice this learner chose (Settings → Voice). Kept on this device until profiles
// have a settings screen (M10), when it moves into the profile's settings. Until a learner
// chooses, the first voice offered plays. Storage can be missing (private windows): then the
// choice lasts until the page is closed.

import { useSyncExternalStore } from 'react';

const KEY = 'arabic-learning:voice';
const EVENT = 'arabic-learning:voice-changed';
let memory: string | null = null;

export function readVoiceChoice(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function setVoiceChoice(id: string): void {
  memory = id;
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    /* kept in memory only */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** The chosen voice id, or null before a choice (and while prerendering). */
export function useVoiceChoice(): string | null {
  return useSyncExternalStore(subscribe, readVoiceChoice, () => null);
}
