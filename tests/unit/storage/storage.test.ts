import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { rng } from '@/lib/random';
import { AppDB, StorageError, toStorageError } from '@/storage/db';
import { ProgressError, ProgressStore } from '@/services/progress';
import { BackupError, exportBackup, importBackup, inspectBackup } from '@/services/backup';
import { replayMemory, type ItemMemory, type Response } from '@/domain';
import { D, H, index, T0 } from '../domain/fixtures';

// Each test gets its own database. The clock and ids are fake, so runs are reproducible.

let dbCount = 0;
function setup(start = T0) {
  const db = new AppDB(`test-${++dbCount}-${Math.random()}`);
  const clock = { t: start, now() { return this.t; } };
  let n = 0;
  const store = new ProgressStore({ db, index, contentVersion: 'test-build', clock, newId: () => `id-${dbCount}-${++n}` });
  return { db, clock, store };
}

const RIGHT: Record<string, Response> = {
  c1: { choice: 'o1' }, c2: { choice: 'o1' }, c3: { text: 'باب' }, mp: { choice: 'p1' }, sh: { selfRating: 'good' },
  x1: { choice: 'o1' }, x2: { choice: 'p1' }, m1: { pairs: { l1: 'r2', l2: 'r1' } }, sb: { tiles: ['هٰذَا', 'بَيْتٌ'] },
  g1: { choice: 'a' }, g2: { text: 'بَيْتٌ' }, r1: { choice: 'a' },
};
const WRONG: Record<string, Response> = {
  c1: { choice: 'o2' }, c2: { choice: 'o2' }, c3: { text: 'بيت' }, mp: { choice: 'p2' }, sh: { selfRating: 'again' },
  x1: { choice: 'o2' }, x2: { choice: 'p2' }, m1: { pairs: { l1: 'r1', l2: 'r2' } }, sb: { tiles: ['هٰذِهِ', 'بَيْتٌ'] },
  g1: { choice: 'b' }, g2: { text: 'بَابٌ' }, r1: { choice: 'b' },
};
const L1_STEPS = ['c1', 'c2', 'c3', 'mp', 'sh', 'x1', 'x2'];
const L2_STEPS = ['m1', 'sb', 'g1', 'g2'];

const snapshot = (m: Map<string, ItemMemory>) => JSON.stringify([...m].sort(([a], [b]) => a.localeCompare(b)));

/** Every row of every table, with keys sorted, so two databases holding the same data compare equal. */
const canonical = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])])) : v;
async function dump(db: AppDB) {
  const all = await Promise.all([db.profiles, db.settings, db.events, db.sessions, db.attempts, db.packs].map((t) => (t as typeof db.events).toArray()));
  return JSON.stringify(all.map((rows) => rows.map((r) => JSON.stringify(canonical(r))).sort()));
}

describe('profiles and settings (FR-001, FR-002)', () => {
  it('creates a profile with default settings, and keeps profiles apart', async () => {
    const { store } = setup();
    const a = await store.createProfile('  Randy ');
    const b = await store.createProfile('Amina', 10);
    expect(a.name).toBe('Randy');
    expect((await store.listProfiles()).map((p) => p.name)).toEqual(['Randy', 'Amina']);
    expect(await store.getSettings(a.id)).toMatchObject({ dailyGoalMinutes: 15, translitOverride: 'curriculum', draftPreview: false });
    expect((await store.getSettings(b.id)).dailyGoalMinutes).toBe(10);
    await expect(store.createProfile('   ')).rejects.toThrow(/needs a name/);
  });

  it('a settings change is saved with a newer time (for last-writer-wins sync)', async () => {
    const { store, clock } = setup();
    const p = await store.createProfile('Randy');
    clock.t += H;
    const s = await store.updateSettings(p.id, { audioRate: 0.75 });
    expect(s.audioRate).toBe(0.75);
    expect(s.updatedAt).toBe(new Date(T0 + H).toISOString());
  });
});

describe('answers (FR-023)', () => {
  it('grades with the engine, saves at once, and moves the resume point past the step', async () => {
    const { store, db } = setup();
    const p = await store.createProfile('Randy');
    const run = await store.startRun({ profileId: p.id, kind: 'lesson', lessonId: 'L1' });
    const out = await store.submitAnswer({ profileId: p.id, runId: run.id, eventId: 'ev-1', stepId: 'c1', response: { choice: 'o2' }, latencyMs: 2500 });
    expect(out.grade).toEqual({ graded: true, correct: false, errorTag: 'confuse_ab' });
    expect(out.event).toMatchObject({ kind: 'answer', context: 'lesson', lessonId: 'L1', facet: 'listen', targets: ['v.a'], errorTag: 'confuse_ab' });
    expect(await db.events.count()).toBe(1);
    expect((await store.openRun(p.id, 'lesson', 'L1'))?.stepIndex).toBe(2); // c1 is step 2 of L1 (after e1)
  });

  it('the same event id submitted twice is saved once', async () => {
    const { store, db } = setup();
    const p = await store.createProfile('Randy');
    const run = await store.startRun({ profileId: p.id, kind: 'lesson', lessonId: 'L1' });
    const input = { profileId: p.id, runId: run.id, eventId: 'ev-1', stepId: 'c1', response: RIGHT.c1, latencyMs: 2000 };
    expect((await store.submitAnswer(input)).duplicate).toBe(false);
    expect((await store.submitAnswer(input)).duplicate).toBe(true);
    expect(await db.events.count()).toBe(1);
  });

  it('refuses answers to a finished run, to another profile’s run, and to an ungraded step, writing nothing', async () => {
    const { store, db } = setup();
    const p = await store.createProfile('Randy');
    const q = await store.createProfile('Amina');
    const run = await store.startRun({ profileId: p.id, kind: 'lesson', lessonId: 'L1' });
    await expect(store.submitAnswer({ profileId: q.id, runId: run.id, eventId: 'x', stepId: 'c1', response: RIGHT.c1, latencyMs: 1 })).rejects.toThrow(/does not belong/);
    await expect(store.submitAnswer({ profileId: p.id, runId: run.id, eventId: 'y', stepId: 'e1', response: { choice: 'o1' }, latencyMs: 1 })).rejects.toThrow(/not graded/);
    await store.endRun(run.id);
    await expect(store.submitAnswer({ profileId: p.id, runId: run.id, eventId: 'z', stepId: 'c1', response: RIGHT.c1, latencyMs: 1 })).rejects.toThrow(/already done/);
    expect(await db.events.count()).toBe(0);
    await expect(store.submitAnswer({ profileId: p.id, runId: run.id, eventId: 'w', stepId: 'nope', response: RIGHT.c1, latencyMs: 1 })).rejects.toBeInstanceOf(ProgressError);
  });

  it('resumes where the learner left off, after the app is closed and reopened', async () => {
    const { store, db } = setup();
    const p = await store.createProfile('Randy');
    const run = await store.startRun({ profileId: p.id, kind: 'lesson', lessonId: 'L1' });
    await store.recordExposure({ profileId: p.id, runId: run.id, eventId: 'x0', targets: ['v.a'], stepId: 'e1' });
    for (const [i, s] of ['c1', 'c2', 'c3'].entries()) await store.submitAnswer({ profileId: p.id, runId: run.id, eventId: `a${i}`, stepId: s, response: RIGHT[s], latencyMs: 3000 });
    const reopened = new ProgressStore({ db, index, contentVersion: 'test-build' });
    const resume = await reopened.openRun(p.id, 'lesson', 'L1');
    expect(resume?.id).toBe(run.id);
    expect(resume?.stepIndex).toBe(4); // e1, c1, c2, c3 done → next is step index 4 (mp)
  });
});

describe('rebuild from events equals the live projection (M4 "done when")', () => {
  it('after hundreds of answers over weeks, live = full rebuild = a reopened app', async () => {
    const { store, db, clock } = setup();
    const p = await store.createProfile('Randy');
    await store.memory(p.id); // load the live projection before answering, so it is kept in step incrementally
    const coin = rng('history-1');
    let ev = 0;
    for (let day = 0; day < 40; day++) {
      clock.t = T0 + day * D;
      const lesson = day % 3 === 2 ? 'L2' : 'L1';
      const kind = day < 2 ? 'lesson' : 'review';
      const run = await store.startRun({ profileId: p.id, kind, lessonId: lesson });
      for (const s of lesson === 'L1' ? L1_STEPS : L2_STEPS) {
        clock.t += 30_000;
        const right = coin() < 0.8;
        await store.submitAnswer({ profileId: p.id, runId: run.id, eventId: `e${++ev}`, stepId: s, response: right ? RIGHT[s] : WRONG[s], latencyMs: Math.floor(coin() * 8000), hinted: coin() < 0.1 });
      }
      await store.endRun(run.id);
      if (day % 10 === 9) expect(snapshot(await store.memory(p.id))).toBe(snapshot(await store.rebuild(p.id)));
    }
    expect(ev).toBeGreaterThan(200);
    const live = snapshot(await store.memory(p.id));
    expect(live).toBe(snapshot(await store.rebuild(p.id)));
    const reopened = new ProgressStore({ db, index, contentVersion: 'test-build' });
    expect(snapshot(await reopened.memory(p.id))).toBe(live);
  });

  it('replaying 20,000 events stays fast enough to rebuild on every app open', () => {
    const events = Array.from({ length: 20_000 }, (_, i) => ({
      kind: 'answer' as const, id: `p${i}`, at: new Date(T0 + i * 60_000).toISOString(), context: 'review' as const, runId: 'r',
      stepId: i % 2 ? 'c1' : 'c2', targets: ['v.a'], facet: (i % 2 ? 'listen' : 'recognize') as 'listen' | 'recognize',
      correct: i % 5 !== 0, hinted: false, latencyMs: 5000,
    }));
    const t = performance.now();
    replayMemory(events, index);
    expect(performance.now() - t).toBeLessThan(3000);
  });
});

describe('a failed save changes nothing (NFR-007)', () => {
  it('if the transaction fails, no event is stored, the live projection is unchanged, and a StorageError is raised', async () => {
    const { store, db } = setup();
    const p = await store.createProfile('Randy');
    const run = await store.startRun({ profileId: p.id, kind: 'lesson', lessonId: 'L1' });
    await store.submitAnswer({ profileId: p.id, runId: run.id, eventId: 'ok', stepId: 'c1', response: RIGHT.c1, latencyMs: 3000 });
    const before = snapshot(await store.memory(p.id));
    const original = db.sessions.update.bind(db.sessions);
    db.sessions.update = (() => Promise.reject(new Error('disk said no'))) as unknown as typeof db.sessions.update;
    const failed = store.submitAnswer({ profileId: p.id, runId: run.id, eventId: 'lost', stepId: 'c2', response: RIGHT.c2, latencyMs: 3000 });
    await expect(failed).rejects.toBeInstanceOf(StorageError);
    db.sessions.update = original;
    expect(await db.events.get('lost')).toBeUndefined();
    expect(await db.events.count()).toBe(1);
    expect(snapshot(await store.memory(p.id))).toBe(before);
    // Retrying the same answer afterwards works and is saved once.
    expect((await store.submitAnswer({ profileId: p.id, runId: run.id, eventId: 'lost', stepId: 'c2', response: RIGHT.c2, latencyMs: 3000 })).duplicate).toBe(false);
    expect(await db.events.count()).toBe(2);
  });

  it('storage failures are named for the learner', () => {
    expect(toStorageError({ name: 'QuotaExceededError' }).kind).toBe('quota');
    expect(toStorageError({ name: 'MissingAPIError' }).kind).toBe('unavailable');
    expect(toStorageError({ name: 'AbortError', inner: { name: 'QuotaExceededError' } }).kind).toBe('quota');
    expect(toStorageError(new Error('x')).kind).toBe('failed');
  });
});

describe('backup export and import (FR-081)', () => {
  async function studied() {
    const s = setup();
    const p = await s.store.createProfile('Randy Test');
    const run = await s.store.startRun({ profileId: p.id, kind: 'lesson', lessonId: 'L1' });
    for (const [i, step] of L1_STEPS.entries()) {
      s.clock.t += 60_000;
      await s.store.submitAnswer({ profileId: p.id, runId: run.id, eventId: `b${i}`, stepId: step, response: i === 2 ? WRONG[step] : RIGHT[step], latencyMs: 4000 });
    }
    await s.store.endRun(run.id);
    await s.store.savePack({ id: 'pack:x', profileId: p.id, tag: 'confuse_ab', createdAt: s.clock.t, itemStepIds: ['c2'], exitStepId: 'c1' });
    return { ...s, profile: p };
  }

  it('export, then import into a fresh device, gives identical progress', async () => {
    const a = await studied();
    const { text, fileName } = await exportBackup(a.db, a.profile.id, a.clock.t, { version: '0.0.1', build: 'b' });
    expect(fileName).toMatch(/^arabic-learning-Randy-Test-\d{4}-\d{2}-\d{2}\.json$/);
    const b = setup();
    const result = await importBackup(b.db, text);
    expect(result).toMatchObject({ profileId: a.profile.id, createdProfile: true, eventsAdded: 7, eventsAlreadyPresent: 0 });
    expect(await dump(b.db)).toBe(await dump(a.db));
    expect(snapshot(await b.store.rebuild(a.profile.id))).toBe(snapshot(await a.store.rebuild(a.profile.id)));
  });

  it('importing the same file twice changes nothing the second time', async () => {
    const a = await studied();
    const { text } = await exportBackup(a.db, a.profile.id, a.clock.t, { version: '0.0.1', build: 'b' });
    const b = setup();
    await importBackup(b.db, text);
    const once = await dump(b.db);
    expect(await importBackup(b.db, text)).toMatchObject({ createdProfile: false, eventsAdded: 0, eventsAlreadyPresent: 7 });
    expect(await dump(b.db)).toBe(once);
  });

  it('a bad file is refused and nothing on the device changes', async () => {
    const a = await studied();
    const { text, backup } = await exportBackup(a.db, a.profile.id, a.clock.t, { version: '0.0.1', build: 'b' });
    const target = await studied(); // a device that already has its own progress
    const before = await dump(target.db);

    const corruptMiddle = structuredClone(backup) as unknown as { events: Record<string, unknown>[] };
    corruptMiddle.events[3].correct = 'yes';
    const otherProfile = structuredClone(backup) as unknown as { events: { profileId: string }[] };
    otherProfile.events[1].profileId = 'someone-else';
    const bad = [
      text.slice(0, text.length / 2), // cut short
      JSON.stringify({ format: 'something-else' }),
      JSON.stringify({ ...backup, version: 2 }),
      JSON.stringify(corruptMiddle),
      JSON.stringify(otherProfile),
    ];
    for (const file of bad) {
      await expect(importBackup(target.db, file)).rejects.toBeInstanceOf(BackupError);
      expect(await dump(target.db)).toBe(before);
    }
    expect(() => inspectBackup(JSON.stringify({ ...backup, version: 2 }))).toThrow(/newer app/);
  });

  it('an event id already used by another profile here aborts the whole import, inside the transaction', async () => {
    const a = await studied();
    const { text } = await exportBackup(a.db, a.profile.id, a.clock.t, { version: '0.0.1', build: 'b' });
    const target = setup();
    const other = await target.store.createProfile('Other');
    const run = await target.store.startRun({ profileId: other.id, kind: 'lesson', lessonId: 'L1' });
    await target.store.submitAnswer({ profileId: other.id, runId: run.id, eventId: 'b4', stepId: 'mp', response: RIGHT.mp, latencyMs: 3000 });
    const before = await dump(target.db);
    await expect(importBackup(target.db, text)).rejects.toBeInstanceOf(BackupError);
    expect(await dump(target.db)).toBe(before);
    expect(await target.db.profiles.get(a.profile.id)).toBeUndefined();
  });

  it('settings take whichever copy was changed last', async () => {
    const a = await studied();
    a.clock.t += D;
    await a.store.updateSettings(a.profile.id, { dailyGoalMinutes: 20 });
    const { text } = await exportBackup(a.db, a.profile.id, a.clock.t, { version: '0.0.1', build: 'b' });
    const b = setup(T0);
    await importBackup(b.db, text);
    expect((await b.store.getSettings(a.profile.id)).dailyGoalMinutes).toBe(20);
    b.clock.t = T0 + 5 * D;
    await b.store.updateSettings(a.profile.id, { dailyGoalMinutes: 5 });
    await importBackup(b.db, text);
    expect((await b.store.getSettings(a.profile.id)).dailyGoalMinutes).toBe(5);
  });
});
