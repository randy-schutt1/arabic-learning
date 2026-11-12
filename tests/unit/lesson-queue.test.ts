import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildIndex, gradeStep, type Response } from '@/domain';
import { toDomainBundle, type Bundle, type Step } from '@/content/types';
import { advance, progress, replayQueue, startQueue } from '@/features/lesson/queue';
import { PreviewSink, StoreSink } from '@/features/lesson/sink';
import { ProgressStore } from '@/services/progress';
import { AppDB } from '@/storage/db';

// The draft bundle written by `npm run content` (scripts/content/build.mjs).
const draft = JSON.parse(readFileSync('public/content/draft.json', 'utf8')) as Bundle;
const pilots = draft.lessons;

/** The response a learner who knows the answer would give. */
export function rightResponse(step: Step): Response | null {
  const a = step.answer;
  if (['explain', 'dialogue', 'learn'].includes(step.type)) return null;
  if (['read_aloud', 'shadow', 'speak_respond', 'flashcard', 'trace_letter'].includes(step.type)) return { selfRating: 'good' };
  if (step.payload?.options) return { choice: String(a) };
  if (step.type === 'match') return { pairs: a as Record<string, string> };
  if (step.type === 'sentence_build' || step.type === 'word_order') return { tiles: String((a as string[])[0]).split(' ') };
  return { text: String(a) };
}

describe('pilot content is playable', () => {
  it('every lesson (the three pilots and those written since) ends with its exit check', () => {
    expect(pilots.map((l) => l.id)).toEqual(expect.arrayContaining(['L1.F1.L01', 'L1.F2.L07', 'L1.U01.L05']));
    for (const l of pilots) {
      const roles = l.steps.map((s) => s.role === 'exit');
      expect(roles.slice(roles.indexOf(true)).every(Boolean), l.id).toBe(true);
    }
  });

  it('every graded step is answerable with the pieces it offers, and its own answer grades as correct', () => {
    for (const l of pilots) {
      for (const s of l.steps) {
        const r = rightResponse(s);
        if (!r) continue;
        if ('tiles' in r) for (const t of r.tiles) expect(s.payload?.tiles, `${s.id} tile ${t}`).toContain(t);
        if ('text' in r && s.payload?.bank) expect(s.payload.bank, s.id).toContain(r.text);
        if ('choice' in r) expect(s.payload?.options?.map((o) => o.id), s.id).toContain(r.choice);
        expect(gradeStep(s, r).correct, s.id).toBe(true);
      }
    }
  });
});

describe('lesson queue (FR-022)', () => {
  const lesson = pilots.find((l) => l.id === 'L1.F1.L01')!;
  const ids = lesson.steps.map((s) => s.id);
  const exitIds = lesson.steps.filter((s) => s.role === 'exit').map((s) => s.id);

  it('runs in content order with the exit check last', () => {
    expect(startQueue(lesson).pending).toEqual(ids);
  });

  it('a wrong answer comes back once, before the exit check; a second miss does not add it again', () => {
    let q = startQueue(lesson);
    const teaching = new Set(['explain', 'dialogue', 'learn']);
    while (teaching.has(lesson.steps.find((s) => s.id === q.pending[0])!.type)) q = advance(q, lesson, undefined);
    const missed = q.pending[0];
    q = advance(q, lesson, false);
    expect(q.pending.filter((id) => id === missed)).toHaveLength(1);
    expect(q.pending.indexOf(missed)).toBe(q.pending.indexOf(exitIds[0]) - 1);
    while (q.pending[0] !== missed) q = advance(q, lesson, true);
    q = advance(q, lesson, false);
    expect(q.pending).not.toContain(missed);
    expect(q.pending).toEqual(exitIds);
  });

  it('exit-check steps are never repeated, and progress reaches 1 at the end', () => {
    let q = startQueue(lesson, ids.length - exitIds.length);
    expect(q.pending).toEqual(exitIds);
    q = advance(q, lesson, false);
    expect(q.pending).toEqual(exitIds.slice(1));
    while (q.pending.length) q = advance(q, lesson, true);
    expect(progress(q)).toBe(1);
  });
});

describe('sinks', () => {
  const lesson = pilots.find((l) => l.id === 'L1.U01.L05')!;

  it('the preview sink grades and keeps nothing', async () => {
    const sink = new PreviewSink();
    expect(await sink.start()).toEqual({ history: [] });
    const step = lesson.steps.find((s) => s.type === 'multiple_choice')!;
    expect((await sink.answer(step, rightResponse(step)!)).correct).toBe(true);
  });

  it('the study sink saves through the store, and a reopened lesson resumes at the same step', async () => {
    const db = new AppDB(`sink-${Math.random()}`);
    const index = buildIndex(toDomainBundle(draft));
    const store = new ProgressStore({ db, index, contentVersion: 'test' });
    const p = await store.createProfile('Randy');
    const sink = new StoreSink(store, p.id, lesson.id);
    expect(await sink.start()).toEqual({ history: [], warmup: [] });
    // Two teaching steps (exposures), then the first graded step (an answer).
    const [first, second] = lesson.steps.filter((s) => ['explain', 'dialogue', 'learn'].includes(s.type));
    const graded = lesson.steps.find((s) => !['explain', 'dialogue', 'learn'].includes(s.type))!;
    await sink.expose(first);
    await sink.expose(second);
    await sink.answer(graded, rightResponse(graded)!, { latencyMs: 2000 });
    expect(await db.events.count()).toBe(3);
    const again = new StoreSink(new ProgressStore({ db, index, contentVersion: 'test' }), p.id, lesson.id);
    const { history = [] } = await again.start();
    expect(history.map((h) => h.stepId)).toEqual(expect.arrayContaining([first.id, second.id, graded.id]));
    expect(replayQueue(lesson, history).pending[0]).toBe(lesson.steps[lesson.steps.indexOf(graded) + 1].id);
  });
});
