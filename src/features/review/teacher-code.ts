'use client';

// The teacher's code on this device (M7). It arrives in the review link after "#teacher=", which
// browsers never send to a server, and is kept on this device so the teacher opens the app
// straight into Review. Removing it ("Sign out of Review") forgets it here only.

import { useSyncExternalStore } from 'react';

const KEY = 'arabic-learning:teacher-code';
const EVENT = 'arabic-learning:teacher-code-changed';
const SHAPE = /^[A-Za-z0-9_-]{40,128}$/;
let memory: string | null = null;

export const looksLikeCode = (code: string) => SHAPE.test(code.trim());

export function readTeacherCode(): string | null {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function setTeacherCode(code: string | null): void {
  memory = code;
  try {
    if (code) window.localStorage.setItem(KEY, code);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* kept in memory only */
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Takes a code from the address (#teacher=…), keeps it, and removes it from the address bar and history. */
export function takeCodeFromAddress(): void {
  const m = /(?:^#|&)teacher=([A-Za-z0-9_-]+)/.exec(window.location.hash);
  if (!m) return;
  if (looksLikeCode(m[1])) setTeacherCode(m[1]);
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

export function useTeacherCode(): string | null {
  return useSyncExternalStore(subscribe, readTeacherCode, () => null);
}
