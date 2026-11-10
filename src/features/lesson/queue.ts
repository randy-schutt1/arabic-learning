// The order a lesson's steps are shown in (pure; tested in tests/unit/lesson-queue.test.ts).
//
//  - Steps run in content order; the exit-check steps always come last (curriculum 05 § 3).
//  - A step answered wrongly comes back once more, later in the lesson but before the exit
//    check (FR-022). A second wrong answer does not add it again.
//  - Exit-check steps are never repeated: their first answer is the evidence.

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

/** Progress as a fraction: views done over views done plus views left. */
export function progress(q: Queue): number {
  const total = q.done + q.pending.length;
  return total ? q.done / total : 1;
}
