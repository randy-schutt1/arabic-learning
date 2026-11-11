import { describe, expect, it } from 'vitest';
import { loadContentDir, loadQuran } from '../../scripts/content/load.mjs';
import { bundleContent } from '../../scripts/content/bundle.mjs';
import { buildIndex, replayMemory, type LearnerEvent } from '../../src/domain';
import { toDomainBundle, type Bundle } from '../../src/content/types';
import { learnerView, practiceSession, streakOf, type ViewInput } from '../../src/features/learner/view';

// What Today, Path and Progress show (M8 "start studying"), from the content and a learner's events.
// The fixture course: T1.L01 and T1.L02 approved, T2.L01 awaiting review.

type Any = any;
const quran = loadQuran('content/quran');
const bundle = bundleContent(loadContentDir('tests/fixtures/content-good').files, quran).approved as Bundle;
const index = buildIndex(toDomainBundle(bundle));
const T0 = Date.parse('2026-11-12T09:00:00Z');
const DAY = 86_400_000;

let n = 0;
function answer(stepId: string, at: number, correct = true): LearnerEvent {
  const s = index.step.get(stepId)!;
  n += 1;
  return { kind: 'answer', id: `e${n}`, at: new Date(at).toISOString(), context: 'lesson', runId: 'run-1', lessonId: s.lessonId, stepId, targets: s.step.targets ?? [], facet: s.step.facet, correct, hinted: false, latencyMs: 2000 } as LearnerEvent;
}
function input(events: LearnerEvent[], now: number): ViewInput {
  return { bundle, index, events, memory: replayMemory(events, index), now };
}
const lesson = (v: ReturnType<typeof learnerView>, id: string) => v.units.flatMap((u) => u.lessons).find((l) => l.id === id)!;

describe('the learner view', () => {
  it('a new learner starts with the first lesson; the next waits for it, with the reason; unapproved lessons wait for the teacher', () => {
    const v = learnerView(input([], T0));
    expect(v.next).toEqual({ kind: 'lesson', lessonId: 'L1.T1.L01' });
    expect(lesson(v, 'L1.T1.L01').status).toBe('available');
    expect(lesson(v, 'L1.T1.L02')).toMatchObject({ status: 'locked', reason: { kind: 'previous_lesson', needs: 'L1.T1.L01' } });
    expect(lesson(v, 'L1.T2.L01').status).toBe('awaiting_review');
    expect(v).toMatchObject({ dueItems: 0, studyDays: 0, streak: 0, lessonsFamiliar: 0 });
  });

  it('after answering, the lesson is in progress and its items count as learning', () => {
    const v = learnerView(input([answer('ex.L1.T1.L01.01', T0)], T0 + 60_000));
    expect(lesson(v, 'L1.T1.L01').status).toBe('in_progress');
    expect(v.next).toEqual({ kind: 'lesson', lessonId: 'L1.T1.L01' });
    expect(v.byLevel[2]).toBeGreaterThan(0);
    expect(v).toMatchObject({ studyDays: 1, streak: 1 });
  });

  it('days later, reviews come first; practice plays a graded step from a lesson already seen', () => {
    const events = [answer('ex.L1.T1.L01.01', T0)];
    const later = input(events, T0 + 10 * DAY);
    const v = learnerView(later);
    expect(v.dueItems).toBeGreaterThan(0);
    expect(v.next).toEqual({ kind: 'review', count: v.dueItems });
    const session = practiceSession(later, 15, 'seed')!;
    expect(session.steps.length).toBeGreaterThan(0);
    for (const s of session.steps) {
      expect(['learn', 'explain', 'dialogue']).not.toContain(s.type);
      expect(index.step.get(s.id)!.lessonId).toBe('L1.T1.L01');
    }
    expect(practiceSession(input(events, T0 + 60_000), 15, 'seed')).toBeUndefined();
  });

  it('counts the run of study days up to today, or yesterday', () => {
    expect(streakOf(new Set(['2026-11-10', '2026-11-11', '2026-11-12']), '2026-11-12')).toBe(3);
    expect(streakOf(new Set(['2026-11-10', '2026-11-11']), '2026-11-12')).toBe(2);
    expect(streakOf(new Set(['2026-11-09', '2026-11-11']), '2026-11-12')).toBe(1);
    expect(streakOf(new Set(['2026-11-01']), '2026-11-12')).toBe(0);
  });

  it('uses the learner’s own day boundaries for study days', () => {
    // 23:30 and 00:30 in New York: two days for the learner, one day in UTC (04:30 and 05:30 on the 13th).
    const before = Date.parse('2026-11-12T23:30:00-05:00');
    const after = Date.parse('2026-11-13T00:30:00-05:00');
    const newYork = (t: number) => new Date(t - 5 * 3600_000).toISOString().slice(0, 10);
    const v = learnerView({ ...input([answer('ex.L1.T1.L01.01', before), answer('ex.L1.T1.L01.01', after)], after + 60_000), dayOf: newYork });
    expect(v.studyDays).toBe(2);
    expect(v.streak).toBe(2);
  });
});
