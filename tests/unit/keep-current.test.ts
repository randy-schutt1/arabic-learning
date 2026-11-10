import { describe, expect, it } from 'vitest';
import { PAGE_LOOKS_BEFORE_LOADING_ANYWAY, shouldReloadNow, type ReloadState } from '@/lib/keep-current';
import { holdUpdates, updatesHeld } from '@/lib/update-hold';

const base: ReloadState = { stale: true, held: false, unsaved: false, served: true, looks: 1 };

describe('shouldReloadNow', () => {
  it('reloads when a newer build is published, served, and nothing is in the way', () => {
    expect(shouldReloadNow(base)).toBe(true);
  });

  it('never reloads when no newer build is published', () => {
    expect(shouldReloadNow({ ...base, stale: false })).toBe(false);
    expect(shouldReloadNow({ ...base, stale: false, looks: 99 })).toBe(false);
  });

  it('never reloads while a lesson, test or review session is held', () => {
    expect(shouldReloadNow({ ...base, held: true })).toBe(false);
    expect(shouldReloadNow({ ...base, held: true, looks: 99 })).toBe(false);
  });

  it('never reloads while typed text or a dialog is on screen', () => {
    expect(shouldReloadNow({ ...base, unsaved: true })).toBe(false);
  });

  it('waits for the new page to be served, but only for a few looks', () => {
    expect(shouldReloadNow({ ...base, served: false, looks: 1 })).toBe(false);
    expect(shouldReloadNow({ ...base, served: false, looks: PAGE_LOOKS_BEFORE_LOADING_ANYWAY - 1 })).toBe(false);
    expect(shouldReloadNow({ ...base, served: false, looks: PAGE_LOOKS_BEFORE_LOADING_ANYWAY })).toBe(true);
  });
});

describe('update holds', () => {
  it('holds while any hold is taken and releases cleanly, even when released twice', () => {
    expect(updatesHeld()).toBe(false);
    const releaseA = holdUpdates();
    const releaseB = holdUpdates();
    expect(updatesHeld()).toBe(true);
    releaseA();
    releaseA();
    expect(updatesHeld()).toBe(true);
    releaseB();
    expect(updatesHeld()).toBe(false);
  });
});
