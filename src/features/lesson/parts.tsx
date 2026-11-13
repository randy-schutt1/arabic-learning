// The pilot phone layout of a lesson (Course 1, Milestone 1): a lesson is shown as three parts,
// Learn → Practice → Check, so the learner always knows where they are in it.
//
//   Learn     teaching steps (learn, explain, dialogue): never graded
//   Practice  graded steps, a warm-up from earlier lessons first, and retries
//   Check     the exit check (curriculum 05 § 3, step 7)
//
// The lessons that use it are listed in PILOT_LESSONS; widening that set rolls it out.

import type { Lesson, Step } from '@/content/types';
import { exitSteps, isGraded } from '@/domain/content-index';
import { IconCheck } from '@/ui/icons';

/** The lessons that use the new layout for now: the first letters lesson, and the first reading-mechanics lesson. */
export const PILOT_LESSONS: ReadonlySet<string> = new Set(['L1.F1.L01', 'L1.F2.L01']);

export type Part = 'learn' | 'practice' | 'check';
const PARTS: { id: Part; label: string }[] = [
  { id: 'learn', label: 'Learn' },
  { id: 'practice', label: 'Practice' },
  { id: 'check', label: 'Check' },
];

export function partOf(lesson: Lesson, step: Step): Part {
  if (!isGraded(step)) return 'learn';
  return exitSteps(lesson).some((s) => s.id === step.id) ? 'check' : 'practice';
}

/**
 * The lesson with warm-up steps from earlier lessons placed where Practice begins (before its first
 * graded step), so the lesson recalls what it builds on before it is practised. Warm-ups are never
 * part of the exit check.
 */
export function withWarmup(lesson: Lesson, warmup: Step[]): Lesson {
  const own = new Set(lesson.steps.map((s) => s.id));
  const extra = warmup.filter((s) => !own.has(s.id)).map((s) => ({ ...s, role: undefined }));
  if (!extra.length) return lesson;
  const at = lesson.steps.findIndex((s) => isGraded(s));
  const i = at === -1 ? lesson.steps.length : at;
  return { ...lesson, steps: [...lesson.steps.slice(0, i), ...extra, ...lesson.steps.slice(i)] };
}

/** The strip under the progress bar: the three parts, the current one marked. Parts a lesson lacks are left out. */
export function PartStrip({ lesson, current }: { lesson: Lesson; current: Part }) {
  const has = new Set(lesson.steps.map((s) => partOf(lesson, s)));
  const shown = PARTS.filter((p) => has.has(p.id));
  const at = shown.findIndex((p) => p.id === current);
  return (
    <ol aria-label="Parts of this lesson" className="mx-auto flex w-full max-w-[640px] items-center gap-1 px-4 pb-2 text-small" data-part={current}>
      {shown.map((p, i) => {
        const state = i < at ? 'done' : i === at ? 'now' : 'later';
        return (
          <li key={p.id} aria-current={state === 'now' ? 'step' : undefined} className="flex min-w-0 flex-1 items-center gap-1">
            <span
              className={`flex min-h-8 flex-1 items-center justify-center gap-1 rounded-full border px-2 font-medium ${
                state === 'now' ? 'border-accent bg-accent text-accent-ink' : state === 'done' ? 'border-accent text-accent' : 'border-line text-muted'
              }`}
            >
              {state === 'done' ? <IconCheck size={14} /> : null}
              {p.label}
              {state === 'done' ? <span className="sr-only"> (done)</span> : null}
            </span>
            {i < shown.length - 1 ? (
              <span aria-hidden className="text-muted">
                →
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
