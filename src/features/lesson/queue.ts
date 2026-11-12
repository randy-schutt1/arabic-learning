// The order a lesson's steps are shown in (pure; tested in tests/unit/lesson-queue.test.ts).
//
//  - Steps run in content order; the exit-check steps always come last (curriculum 05 § 3).
//  - A step answered wrongly comes back once more, later in the lesson but before the exit
//    check (FR-022). A second wrong answer does not add it again.
//  - Exit-check steps are never repeated: their first answer is the evidence.
//  - A reopened lesson rebuilds its queue by replaying the run's saved events through the same
//    rules (`replayQueue`), so a retry still waiting survives a reload or leaving the lesson,
//    and the recap is counted from the whole run (`firstTryScore`).

import { exitSteps, isGraded } from '@/domain/content-index';
import type { ContentLesson } from '@/domain/types';

export interface Queue {
  /** Step ids still to show, in order. The head is the current step. */
  pending: string[];
  /** Step ids already brought back once. */
  repeated: string[];
  /** How many step views have been completed (for the progress bar). */
  done: number;
}

/** One saved event of a lesson run, oldest first: an answer (`correct` set) or an exposure (teaching step). */
export interface RunEntry {
  /** Undefined for an exposure saved before exposures recorded their step (before 2026-11-12). */
  stepId?: string;
  correct?: boolean;
}

export function startQueue(lesson: ContentLesson, resumeAt = 0): Queue {
  const exit = new Set(exitSteps(lesson).map((s) => s.id));
  const main = lesson.steps.filter((s) => !exit.has(s.id)).map((s) => s.id);
  const order = [...main, ...lesson.steps.filter((s) => exit.has(s.id)).map((s) => s.id)];
  return { pending: order.slice(resumeAt), repeated: [], done: Math.min(resumeAt, order.length) };
}

/** Advance after the current step. `correct` is undefined for ungraded steps. */
export function advance(q: Queue, lesson: ContentLesson, correct: boolean | undefined): Queue {
  const [current, ...rest] = q.pending;
  if (current === undefined) return q;
  const exit = new Set(exitSteps(lesson).map((s) => s.id));
  const step = lesson.steps.find((s) => s.id === current);
  const again = correct === false && step && isGraded(step) && !exit.has(current) && !q.repeated.includes(current);
  if (!again) return { pending: rest, repeated: q.repeated, done: q.done + 1 };
  const firstExit = rest.findIndex((id) => exit.has(id));
  const at = firstExit === -1 ? rest.length : firstExit;
  return { pending: [...rest.slice(0, at), current, ...rest.slice(at)], repeated: [...q.repeated, current], done: q.done + 1 };
}

/**
 * The queue a run reached, rebuilt from its saved events with the same rules as `advance`. It equals
 * the queue of an uninterrupted sitting that saved the same events, retries included.
 *
 * Steps the run moved past without an event of their own are dropped from the head: teaching steps
 * whose exposure was saved without its step id (runs saved before 2026-11-12), and a retry that the
 * player before that date lost on resume, when the learner went on to the exit check without it.
 * An event for a step not in the queue (content changed since) is ignored.
 */
export function replayQueue(lesson: ContentLesson, history: readonly RunEntry[]): Queue {
  let q = startQueue(lesson);
  for (const h of history) {
    if (!h.stepId) continue;
    const at = q.pending.indexOf(h.stepId);
    if (at === -1) continue;
    for (let i = 0; i < at; i++) q = advance(q, lesson, undefined);
    q = advance(q, lesson, h.correct);
  }
  return q;
}

/** The recap: first answers right out of graded steps answered, over the whole run (a retry counts once, by its first try). */
export function firstTryScore(history: readonly RunEntry[]): { right: number; total: number } {
  const seen = new Set<string>();
  let right = 0;
  for (const h of history) {
    if (!h.stepId || h.correct === undefined || seen.has(h.stepId)) continue;
    seen.add(h.stepId);
    if (h.correct) right += 1;
  }
  return { right, total: seen.size };
}

/** Progress as a fraction: views done over views done plus views left. */
export function progress(q: Queue): number {
  const total = q.done + q.pending.length;
  return total ? q.done / total : 1;
}
