import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { AppDB } from '@/storage/db';
import { ProgressError, ProgressStore } from '@/services/progress';
import { finishAttempt, prepareAttempt } from '@/services/assessment';
import { assessmentOpen, assessmentState, passedAssessmentIds, type GateContext, type Response } from '@/domain';
import type { Step } from '@/content/types';
import { bundle, H, index, T0 } from '../domain/fixtures';

// Taking a unit test (curriculum 05 § 5) on the fixture course: unit U1 (L1, L2) and its test A1.

let dbCount = 0;
function setup() {
  const db = new AppDB(`test-assess-${++dbCount}-${Math.random()}`);
  const clock = { t: T0, now() { return this.t; } };
  let n = 0;
  const newId = () => `id-${dbCount}-${++n}`;
  const store = new ProgressStore({ db, index, contentVersion: 'test-build', clock, newId });
  return { store, clock, newId };
}

const RIGHT: Record<string, Response> = {
  c1: { choice: 'o1' }, c2: { choice: 'o1' }, c3: { text: 'باب' }, mp: { choice: 'p1' }, sh: { selfRating: 'good' },
  x1: { choice: 'o1' }, x2: { choice: 'p1' }, m1: { pairs: { l1: 'r2', l2: 'r1' } }, sb: { tiles: ['هٰذَا', 'بَيْتٌ'] },
  g1: { choice: 'a' }, g2: { text: 'بَيْتٌ' },
};
const WRONG: Record<string, Response> = {
  c1: { choice: 'o2' }, c2: { choice: 'o2' }, c3: { text: 'بيت' }, mp: { choice: 'p2' }, sh: { selfRating: 'again' },
  x1: { choice: 'o2' }, x2: { choice: 'p2' }, m1: { pairs: { l1: 'r1', l2: 'r2' } }, sb: { tiles: ['هٰذِهِ', 'بَيْتٌ'] },
  g1: { choice: 'b' }, g2: { text: 'بَابٌ' },
};
const STEPS = new Map(bundle.lessons.flatMap((l) => l.steps.map((s) => [s.id, s as unknown as Step] as const)));
const a1 = index.assessment.get('A1')!;

async function study(store: ProgressStore, clock: { t: number }, profileId: string, lessonId: string, steps: string[]) {
  const run = await store.startRun({ profileId, kind: 'lesson', lessonId });
  for (const id of steps) {
    clock.t += 60_000;
    await store.submitAnswer({ profileId, runId: run.id, eventId: `${run.id}-${id}`, stepId: id, response: RIGHT[id], latencyMs: 2000 });
  }
  await store.endRun(run.id);
}

async function ctxOf(store: ProgressStore, profileId: string, now: number): Promise<GateContext> {
  return { index, memory: await store.memory(profileId), events: await store.events(profileId), now, passedAssessments: passedAssessmentIds(await store.listAttempts(profileId)), overdueItems: 0 };
}

async function answerAll(store: ProgressStore, clock: { t: number }, profileId: string, attemptId: string, stepIds: string[], wrong: string[] = []) {
  for (const id of stepIds) {
    clock.t += 30_000;
    await store.submitAnswer({ profileId, runId: attemptId, eventId: `${attemptId}-${id}`, stepId: id, response: wrong.includes(id) ? WRONG[id] : RIGHT[id], latencyMs: 2000 });
  }
}

describe('taking a unit test (§ 5)', () => {
  it('is refused until every lesson of the unit is familiar', async () => {
    const { store, clock, newId } = setup();
    const p = await store.createProfile('Randy');
    await study(store, clock, p.id, 'L1', ['c1', 'c2', 'c3', 'mp', 'sh', 'x1', 'x2']);
    await expect(prepareAttempt(store, await ctxOf(store, p.id, clock.t), a1, p.id, STEPS, { now: clock.t, newId })).rejects.toThrow(ProgressError);
    expect(await store.listAttempts(p.id)).toEqual([]);
  });

  it('draws and saves an attempt with its run; leaving keeps it, and it resumes at the next question', async () => {
    const { store, clock, newId } = setup();
    const p = await store.createProfile('Randy');
    await study(store, clock, p.id, 'L1', ['c1', 'c2', 'c3', 'mp', 'sh', 'x1', 'x2']);
    await study(store, clock, p.id, 'L2', ['m1', 'sb', 'g1', 'g2']);
    const first = await prepareAttempt(store, await ctxOf(store, p.id, clock.t), a1, p.id, STEPS, { now: clock.t, newId });
    expect(first.resumeAt).toBe(0);
    expect(first.attempt.items).toHaveLength(6);
    expect(first.lesson.steps.map((s) => s.id)).toEqual(first.attempt.items.map((i) => i.stepId));
    expect(first.lesson.steps.every((s) => s.role === undefined)).toBe(true);
    expect((await store.run(first.attempt.id))?.kind).toBe('assessment');

    const ids = first.attempt.items.map((i) => i.stepId);
    await answerAll(store, clock, p.id, first.attempt.id, ids.slice(0, 2));
    const again = await prepareAttempt(store, await ctxOf(store, p.id, clock.t), a1, p.id, STEPS, { now: clock.t, newId });
    expect(again.attempt.id).toBe(first.attempt.id);
    expect(again.resumeAt).toBe(2);
    const events = (await store.events(p.id)).filter((e) => e.runId === first.attempt.id);
    expect(events.every((e) => e.context === 'assessment' && e.assessmentId === 'A1')).toBe(true);
  });

  it('a fail is scored and saved once, waits 24 hours, and the retake draws differently; a pass is final', async () => {
    const { store, clock, newId } = setup();
    const p = await store.createProfile('Randy');
    await study(store, clock, p.id, 'L1', ['c1', 'c2', 'c3', 'mp', 'sh', 'x1', 'x2']);
    await study(store, clock, p.id, 'L2', ['m1', 'sb', 'g1', 'g2']);
    const t1 = await prepareAttempt(store, await ctxOf(store, p.id, clock.t), a1, p.id, STEPS, { now: clock.t, newId });
    const ids = t1.attempt.items.map((i) => i.stepId);
    await answerAll(store, clock, p.id, t1.attempt.id, ids, [ids[0], ids[1], ids[2]]);
    const fail = await finishAttempt(store, a1, t1.attempt, clock.t);
    expect(fail.passed).toBe(false);
    const saved = (await store.listAttempts(p.id)).find((x) => x.id === t1.attempt.id)!;
    expect(saved).toMatchObject({ passed: false, overall: 0.5 });
    expect((await store.run(t1.attempt.id))?.status).toBe('done');
    // Finishing again changes nothing.
    clock.t += H;
    await finishAttempt(store, a1, t1.attempt, clock.t);
    expect((await store.listAttempts(p.id)).find((x) => x.id === t1.attempt.id)).toEqual(saved);

    expect(assessmentState(a1, true, await store.listAttempts(p.id), clock.t).status).toBe('wait');
    await expect(prepareAttempt(store, await ctxOf(store, p.id, clock.t), a1, p.id, STEPS, { now: clock.t, newId })).rejects.toThrow(/retake/);

    clock.t = Date.parse(saved.finishedAt!) + 24 * H;
    // The fail's wrong answers left the unit below familiar: after the wait it is locked until re-studied.
    expect(assessmentState(a1, false, await store.listAttempts(p.id), clock.t).status).toBe('locked');
    // "Familiar" looks at the last six answers per item, so it takes a few rounds of right answers.
    let rounds = 0;
    while (!assessmentOpen('A1', await ctxOf(store, p.id, clock.t)) && rounds < 3) {
      rounds += 1;
      await study(store, clock, p.id, 'L1', ['c1', 'c2', 'c3', 'mp', 'sh', 'x1', 'x2']);
      await study(store, clock, p.id, 'L2', ['m1', 'sb', 'g1', 'g2']);
    }
    expect(rounds).toBeGreaterThan(0);
    const t2 = await prepareAttempt(store, await ctxOf(store, p.id, clock.t), a1, p.id, STEPS, { now: clock.t, newId });
    expect(t2.attempt.id).not.toBe(t1.attempt.id);
    expect(t2.attempt.items.map((i) => i.stepId)).not.toEqual(ids);
    await answerAll(store, clock, p.id, t2.attempt.id, t2.attempt.items.map((i) => i.stepId));
    expect((await finishAttempt(store, a1, t2.attempt, clock.t)).passed).toBe(true);
    expect([...passedAssessmentIds(await store.listAttempts(p.id))]).toEqual(['A1']);
    await expect(prepareAttempt(store, await ctxOf(store, p.id, clock.t), a1, p.id, STEPS, { now: clock.t, newId })).rejects.toThrow(/passed/);
  });
});
