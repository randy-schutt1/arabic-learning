import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIndex, gradeStep, lessonStatus, replayMemory, type Response } from '@/domain';
import { toDomainBundle, type Bundle, type Lesson, type Step } from '@/content/types';
import { advance, firstTryScore, replayQueue, startQueue, type Queue, type RunEntry } from '@/features/lesson/queue';
import { StoreSink } from '@/features/lesson/sink';
import { gateContext, learnerView, readinessOf, targetedPractice, warmupSteps, type ViewInput } from '@/features/learner/view';
import { withWarmup } from '@/features/lesson/parts';
import { exportBackup, importBackup } from '@/services/backup';
import { ProgressStore } from '@/services/progress';
import { AppDB } from '@/storage/db';
import { exitSteps, isGraded } from '@/domain/content-index';

// Course 1, Milestone 1: a lesson left or reloaded part way resumes with the same retries and the
// same recap as an uninterrupted sitting; a missed exit check has a route forward.
//
// The audit's sequence (build mwdw0qz3): in the first lesson, miss one practice question, continue,
// and reload before it comes back. Uninterrupted, the question came back and the recap said 9 of 10
// right the first time; after the reload the retry was gone and the recap said 9 of 9.

const draft = JSON.parse(readFileSync('public/content/draft.json', 'utf8')) as Bundle;
const index = buildIndex(toDomainBundle(draft));
const F1L01 = draft.lessons.find((l) => l.id === 'L1.F1.L01')!;
const MISSED = 'ex.L1.F1.L01.06'; // "Which letter has two dots above?", a practice question.
const T0 = Date.parse('2026-11-12T09:00:00Z');

function rightResponse(step: Step): Response {
  const a = step.answer;
  if (['read_aloud', 'shadow', 'speak_respond', 'flashcard', 'trace_letter'].includes(step.type)) return { selfRating: 'good' };
  if (step.payload?.options) return { choice: String(a) };
  if (step.type === 'match') return { pairs: a as Record<string, string> };
  if (step.type === 'sentence_build' || step.type === 'word_order') return { tiles: String((a as string[])[0]).split(' ') };
  return { text: String(a) };
}
function wrongResponse(step: Step): Response {
  if (['read_aloud', 'shadow', 'speak_respond', 'flashcard', 'trace_letter'].includes(step.type)) return { selfRating: 'again' };
  return { choice: step.payload!.options!.find((o) => o.id !== String(step.answer))!.id };
}

/** An uninterrupted sitting: every step in queue order, `wrong` answered wrongly the first time. Returns what it saved and each queue it passed through. */
function uninterrupted(lesson: Lesson, wrong: ReadonlySet<string>) {
  let q = startQueue(lesson);
  const entries: RunEntry[] = [];
  const queues: Queue[] = [q];
  const shown: string[] = [];
  while (q.pending.length) {
    const step = lesson.steps.find((s) => s.id === q.pending[0])!;
    shown.push(step.id);
    if (!isGraded(step)) {
      entries.push({ stepId: step.id });
      q = advance(q, lesson, undefined);
    } else {
      const correct = !(wrong.has(step.id) && !entries.some((e) => e.stepId === step.id));
      entries.push({ stepId: step.id, correct });
      q = advance(q, lesson, correct);
    }
    queues.push(q);
  }
  return { entries, queues, shown };
}

describe('resuming a lesson (replayQueue)', () => {
  const run = uninterrupted(F1L01, new Set([MISSED]));

  it('uninterrupted, the missed question comes back before the check and the recap is 9 of 10', () => {
    expect(run.shown.filter((id) => id === MISSED)).toHaveLength(2);
    const exitAt = run.shown.indexOf(exitSteps(F1L01)[0].id);
    expect(run.shown.lastIndexOf(MISSED)).toBeLessThan(exitAt);
    expect(firstTryScore(run.entries)).toEqual({ right: 9, total: 10 });
  });

  it('reloading after any saved step gives exactly the queue the uninterrupted sitting had there', () => {
    for (let k = 0; k <= run.entries.length; k++) {
      expect(replayQueue(F1L01, run.entries.slice(0, k)), `after ${k} saved steps`).toEqual(run.queues[k]);
    }
  });

  it('the audit sequence: miss, continue, reload before the retry; the retry is still due and the recap is still 9 of 10', () => {
    const missedAt = run.entries.findIndex((e) => e.stepId === MISSED);
    const reloadAt = missedAt + 2; // one more step answered after the miss, then the page reloads
    const resumed = replayQueue(F1L01, run.entries.slice(0, reloadAt));
    expect(resumed.pending).toContain(MISSED);
    expect(resumed.repeated).toEqual([MISSED]);
    // Carry on from the resumed queue, answering right: the same steps follow, and the recap matches.
    let q = resumed;
    const rest: RunEntry[] = [];
    while (q.pending.length) {
      const step = F1L01.steps.find((s) => s.id === q.pending[0])!;
      rest.push(isGraded(step) ? { stepId: step.id, correct: true } : { stepId: step.id });
      q = advance(q, F1L01, isGraded(step) ? true : undefined);
    }
    expect([...run.entries.slice(0, reloadAt), ...rest]).toEqual(run.entries);
    expect(firstTryScore([...run.entries.slice(0, reloadAt), ...rest])).toEqual({ right: 9, total: 10 });
  });

  it('a run saved by the old player (exposures without a step, the retry dropped on resume) replays to where it really was', () => {
    // Old exposures carry no step id; the store fills them in from stepIndex (runHistory).
    const legacy = run.entries.filter((e) => e.correct !== undefined);
    // The old player lost the retry after a reload, so the learner went straight on to the check.
    const exitIds = exitSteps(F1L01).map((s) => s.id);
    const lostRetry = legacy.filter((e, i) => !(e.stepId === MISSED && legacy.findIndex((x) => x.stepId === MISSED) !== i));
    const firstExit = lostRetry.findIndex((e) => exitIds.includes(e.stepId!));
    const q = replayQueue(F1L01, lostRetry.slice(0, firstExit + 1));
    expect(q.pending).toEqual(exitIds.slice(1));
  });

  it('a warm-up step from an earlier lesson is practice, never part of the check, and replays like any other step', () => {
    const F2L01 = draft.lessons.find((l) => l.id === 'L1.F2.L01')!;
    const warm = draft.lessons.find((l) => l.id === 'L1.F1.L02')!.steps.find((s) => s.id === 'ex.L1.F1.L02.06')!;
    const play = withWarmup(F2L01, [warm]);
    const firstGraded = play.steps.findIndex((s) => isGraded(s));
    expect(play.steps[firstGraded].id).toBe(warm.id);
    expect(exitSteps(play).map((s) => s.id)).toEqual(exitSteps(F2L01).map((s) => s.id));
    const sitting = uninterrupted(play, new Set([warm.id]));
    expect(sitting.shown.filter((id) => id === warm.id)).toHaveLength(2);
    expect(replayQueue(play, sitting.entries.slice(0, 5))).toEqual(sitting.queues[5]);
  });
});

describe('resuming through the store (StoreSink, IndexedDB)', () => {
  let n = 0;
  function setup() {
    const db = new AppDB(`resume-${++n}-${Math.random()}`);
    const clock = { t: T0, now() { return (this.t += 5_000); } };
    const make = () => new ProgressStore({ db, index, contentVersion: 'test', clock });
    return { db, make };
  }

  /** Plays a lesson through a sink as the player does, stopping after `stopAfter` saved steps. */
  async function sit(sink: StoreSink, lesson: Lesson, wrong: ReadonlySet<string>, stopAfter = Infinity) {
    const { history = [] } = await sink.start();
    let q = replayQueue(lesson, history);
    const entries = [...history];
    let saved = 0;
    while (q.pending.length && saved < stopAfter) {
      const step = lesson.steps.find((s) => s.id === q.pending[0])!;
      if (!isGraded(step)) {
        await sink.expose(step);
        entries.push({ stepId: step.id });
        q = advance(q, lesson, undefined);
      } else {
        const first = !entries.some((e) => e.stepId === step.id);
        const g = await sink.answer(step, wrong.has(step.id) && first ? wrongResponse(step) : rightResponse(step), { latencyMs: 2000 });
        entries.push({ stepId: step.id, correct: g.correct });
        q = advance(q, lesson, g.correct);
      }
      saved += 1;
    }
    if (!q.pending.length) await sink.finish('done');
    return { q, entries };
  }

  it('reloading after the miss keeps the retry, and the recap of the whole run is 9 of 10, as uninterrupted', async () => {
    const wrong = new Set([MISSED]);
    const a = setup();
    const pa = await a.make().createProfile('Uninterrupted');
    const whole = await sit(new StoreSink(a.make(), pa.id, F1L01.id), F1L01, wrong);
    expect(firstTryScore(whole.entries)).toEqual({ right: 9, total: 10 });

    const b = setup();
    const pb = await b.make().createProfile('Reloaded');
    const stopAt = uninterrupted(F1L01, wrong).entries.findIndex((e) => e.stepId === MISSED) + 2;
    await sit(new StoreSink(b.make(), pb.id, F1L01.id), F1L01, wrong, stopAt);
    // The page reloads: a new store over the same database, a new sink.
    const sink = new StoreSink(b.make(), pb.id, F1L01.id);
    const { history = [] } = await sink.start();
    const resumed = replayQueue(F1L01, history);
    expect(resumed.pending).toContain(MISSED);
    const rest = await sit(sink, F1L01, wrong);
    expect(rest.entries.map((e) => e.stepId)).toEqual(whole.entries.map((e) => e.stepId));
    expect(firstTryScore(rest.entries)).toEqual({ right: 9, total: 10 });
    // And the store keeps the same evidence as the uninterrupted run.
    const strip = (rows: { stepId?: string; correct?: boolean }[]) => rows.map((r) => `${r.stepId}:${r.correct}`);
    expect(strip(await b.make().runHistory((await b.db.sessions.toArray())[0].id))).toEqual(strip(await a.make().runHistory((await a.db.sessions.toArray())[0].id)));
  });

  it('a run saved before exposures carried their step id resumes at the same step as before, with its retry', async () => {
    const { db, make } = setup();
    const store = make();
    const p = await store.createProfile('Legacy');
    const run = await store.startRun({ profileId: p.id, kind: 'lesson', lessonId: F1L01.id });
    const plan = uninterrupted(F1L01, new Set([MISSED])).entries;
    const stopAt = plan.findIndex((e) => e.stepId === MISSED) + 2;
    for (const [i, e] of plan.slice(0, stopAt).entries()) {
      const step = F1L01.steps.find((s) => s.id === e.stepId)!;
      if (e.correct === undefined) await store.recordExposure({ profileId: p.id, runId: run.id, eventId: `x${i}`, targets: step.targets ?? [] }); // no stepId: the old way
      else await store.submitAnswer({ profileId: p.id, runId: run.id, eventId: `x${i}`, stepId: step.id, response: e.correct ? rightResponse(step) : wrongResponse(step), latencyMs: 2000 });
    }
    // The old way also moved stepIndex past each exposure.
    await db.sessions.update(run.id, { stepIndex: F1L01.steps.findIndex((s) => s.id === plan[stopAt - 1].stepId) + 1 });
    const { history = [] } = await new StoreSink(make(), p.id, F1L01.id).start();
    expect(replayQueue(F1L01, history)).toEqual(uninterrupted(F1L01, new Set([MISSED])).queues[stopAt]);
  });

  it('backups keep the new fields, and a backup made before them still restores', async () => {
    const a = setup();
    const store = a.make();
    const p = await store.createProfile('Randy');
    await sit(new StoreSink(store, p.id, F1L01.id, { warmup: [] }), F1L01, new Set([MISSED]), 6);
    await sit(new StoreSink(store, p.id, F1L01.id, { part: 'recheck' }), { ...F1L01, steps: exitSteps(F1L01) as Step[] }, new Set(), 1);
    const { text, backup } = await exportBackup(a.db, p.id, T0 + 3_600_000, { version: '0.0.1', build: 'b' });
    expect(backup.events.some((e) => e.kind === 'exposure' && e.stepId)).toBe(true);
    expect(backup.sessions.some((s) => s.part === 'recheck')).toBe(true);
    const b = setup();
    await importBackup(b.db, text);
    const { history = [] } = await new StoreSink(b.make(), p.id, F1L01.id).start();
    expect(history.length).toBe(6);
    // An older backup: no step id on exposures, no part on sessions.
    const old = JSON.parse(text);
    for (const e of old.events) if (e.kind === 'exposure') delete e.stepId;
    for (const s of old.sessions) delete s.part;
    const c = setup();
    await expect(importBackup(c.db, JSON.stringify(old))).resolves.toBeTruthy();
  });
});

describe('a missed exit check gives a route forward', () => {
  const F1L02 = 'L1.F1.L02';
  const exit = exitSteps(F1L01);
  let at = T0;
  let id = 0;
  const events: ViewInput['events'][number][] = [];
  const answerEv = (step: Step, correct: boolean, runId: string, context: 'lesson' | 'review' = 'lesson') => {
    at += 20_000;
    events.push({ kind: 'answer', id: `e${++id}`, at: new Date(at).toISOString(), context, runId, ...(context === 'lesson' ? { lessonId: F1L01.id } : {}), stepId: step.id, targets: step.targets ?? [], facet: step.facet, correct, hinted: false, latencyMs: 2500 } as never);
  };
  const view = (): ViewInput => {
    return { bundle: draft, index, events: [...events], memory: replayMemory(events, index), now: at + 1_000 };
  };
  const status = (i: ViewInput, lessonId: string) => lessonStatus(lessonId, gateContext(i, 0)).status;

  it('the lesson with one exit question missed is not ready: the next lesson stays shut, and the skill is named', () => {
    const sitting = uninterrupted(F1L01, new Set([exit[0].id]));
    for (const e of sitting.entries) {
      const step = F1L01.steps.find((s) => s.id === e.stepId)!;
      if (e.correct !== undefined) answerEv(step, e.correct, 'run-1');
      else {
        at += 10_000;
        events.push({ kind: 'exposure', id: `e${++id}`, at: new Date(at).toISOString(), context: 'lesson', runId: 'run-1', lessonId: F1L01.id, targets: step.targets ?? [], stepId: step.id } as never);
      }
    }
    const i = view();
    const r = readinessOf(i, F1L01.id);
    expect(r).toMatchObject({ ready: false, exitPassed: false, exitTried: true, missedExit: [exit[0].id] });
    expect(r.focusObjectives[0]).toBe(exit[0].objective);
    expect(status(i, F1L02)).toBe('locked');
    expect(learnerView(i).next).toEqual({ kind: 'lesson', lessonId: F1L01.id });
  });

  it('targeted practice covers what is short, without the exit questions, and practising it then passing the check opens the next lesson', () => {
    const i = view();
    const practice = targetedPractice(i, F1L01.id, 'seed')!;
    expect(practice.steps.length).toBeGreaterThan(0);
    const exitIds = new Set(exit.map((s) => s.id));
    expect(practice.steps.some((s) => exitIds.has(s.id))).toBe(false);
    for (let k = 1; k < practice.steps.length; k++) expect(practice.steps[k].id, `step ${k}`).not.toBe(practice.steps[k - 1].id);
    const focus = new Set([...readinessOf(i, F1L01.id).weakItems, ...exit[0].targets!]);
    expect(practice.steps.every((s) => (s.targets ?? []).some((t) => focus.has(t)))).toBe(true);

    for (const s of practice.steps) answerEv(s, true, 'practice-1', 'review');
    // Practice alone does not pass the check: the evidence rule needs the exit check in a lesson run.
    expect(status(view(), F1L02)).toBe('locked');
    for (const s of exit) answerEv(s, gradeStep(s, rightResponse(s)).correct, 'recheck-1');
    const after = view();
    expect(readinessOf(after, F1L01.id)).toMatchObject({ ready: true, exitPassed: true, missedExit: [], weakItems: [] });
    expect(status(after, F1L02)).toBe('available');
  });

  it('a warm-up is drawn only from what the learner has met: none for a new learner, earlier steps once they have studied', () => {
    expect(warmupSteps({ bundle: draft, index, events: [], memory: new Map(), now: T0 }, 'L1.F2.L01', 's')).toEqual([]);
    const w = warmupSteps(view(), 'L1.F1.L02', 's');
    expect(w.length).toBeGreaterThan(0);
    for (const sid of w) expect(index.step.get(sid)!.lessonId).toBe(F1L01.id);
  });
});

describe('a missed practice question (exit check passed) is made good by targeted practice alone', () => {
  it('the item is named, practice sized by the Familiar rule makes it reliable, and the next lesson opens with no recheck', () => {
    const events: ViewInput['events'][number][] = [];
    let at = T0;
    let id = 0;
    const sitting = uninterrupted(F1L01, new Set([MISSED]));
    for (const e of sitting.entries) {
      const step = F1L01.steps.find((s) => s.id === e.stepId)!;
      at += 20_000;
      const base = { id: `p${++id}`, at: new Date(at).toISOString(), runId: 'run-1', lessonId: F1L01.id, targets: step.targets ?? [] };
      events.push((e.correct === undefined ? { ...base, kind: 'exposure', context: 'lesson', stepId: step.id } : { ...base, kind: 'answer', context: 'lesson', stepId: step.id, facet: step.facet, correct: e.correct, hinted: false, latencyMs: 2500 }) as never);
    }
    const input = (): ViewInput => ({ bundle: draft, index, events: [...events], memory: replayMemory(events, index), now: at + 1_000 });
    const r = readinessOf(input(), F1L01.id);
    expect(r).toMatchObject({ ready: false, exitPassed: true, missedExit: [] });
    expect(r.weakItems).toEqual(['s.ta']);
    expect(lessonStatus('L1.F1.L02', gateContext(input(), 0)).status).toBe('locked');
    const practice = targetedPractice(input(), F1L01.id, 'seed')!;
    for (const s of practice.steps) {
      at += 20_000;
      events.push({ kind: 'answer', id: `p${++id}`, at: new Date(at).toISOString(), context: 'review', runId: 'practice-1', stepId: s.id, targets: s.targets ?? [], facet: s.facet, correct: true, hinted: false, latencyMs: 2500 } as never);
    }
    expect(readinessOf(input(), F1L01.id).ready).toBe(true);
    expect(lessonStatus('L1.F1.L02', gateContext(input(), 0)).status).toBe('available');
  });
});
