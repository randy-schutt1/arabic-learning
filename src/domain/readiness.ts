// Is a lesson done enough to move on, and if not, what is short? (curriculum 05 § 4.2–4.3)
//
// This reads the existing rules; it adds none. "Ready" is exactly the gate the next lesson uses:
// the lesson is Familiar, i.e. its exit check was passed in one lesson run and every item it
// introduces is Familiar (≥ 85% over the last 6 attempts, ≥ 2 facets). What is short is named
// so the learner gets a route forward: the exit questions missed, and the items not yet reliable.
// Pure: `now` comes in with the context.

import { exitSteps, introducedItems, isGraded } from './content-index';
import { isFamiliar, itemMastery, lessonMastery, type MasteryContext } from './mastery';
import { evidence, type Attempt } from './memory';
import { FAMILIAR_WINDOW } from './params';
import type { Facet } from './types';

export interface LessonReadiness {
  /** The lesson is Familiar: the next lesson's gate is met. */
  ready: boolean;
  exitPassed: boolean;
  /** A lesson run has answered the whole exit check. */
  exitTried: boolean;
  /** Exit steps missed in the latest run that answered the whole check (empty once the check is passed). */
  missedExit: string[];
  /** Items the lesson introduces that are not yet Familiar, in the lesson's order. */
  weakItems: string[];
  /** Objectives to practise: those of the missed exit steps first, then those whose steps practise a weak item. */
  focusObjectives: string[];
}

export function lessonReadiness(lessonId: string, ctx: MasteryContext): LessonReadiness {
  const lesson = ctx.index.lesson.get(lessonId);
  if (!lesson) return { ready: false, exitPassed: false, exitTried: false, missedExit: [], weakItems: [], focusObjectives: [] };
  const m = lessonMastery(lessonId, ctx);
  const exit = exitSteps(lesson);
  const exitIds = exit.map((s) => s.id);

  // First answer to each exit step, per lesson run, oldest run first.
  const runs = new Map<string, Map<string, { correct: boolean; at: number }>>();
  for (const e of evidence(ctx.events)) {
    if (e.lessonId !== lessonId || e.context !== 'lesson' || !exitIds.includes(e.stepId) || Date.parse(e.at) > ctx.now) continue;
    if (!runs.has(e.runId)) runs.set(e.runId, new Map());
    const run = runs.get(e.runId)!;
    if (!run.has(e.stepId)) run.set(e.stepId, { correct: e.correct, at: Date.parse(e.at) });
  }
  const complete = [...runs.values()].filter((r) => exitIds.every((id) => r.has(id)));
  const latest = complete.sort((a, b) => Math.max(...[...a.values()].map((x) => x.at)) - Math.max(...[...b.values()].map((x) => x.at))).at(-1);
  const missedExit = m.exitPassed || !latest ? [] : exitIds.filter((id) => !latest.get(id)!.correct);

  const weakItems = introducedItems(lesson).filter((id) => itemMastery(id, ctx).level < 3);
  const focus: string[] = [];
  const add = (o?: string) => o && !focus.includes(o) && focus.push(o);
  for (const id of missedExit) add(exit.find((s) => s.id === id)?.objective);
  for (const s of lesson.steps) if (isGraded(s) && (s.targets ?? []).some((t) => weakItems.includes(t))) add(s.objective);

  return { ready: m.familiar, exitPassed: m.exitPassed, exitTried: complete.length > 0, missedExit, weakItems, focusObjectives: focus };
}

/**
 * How many more correct answers (in these facets, taken in turn) would make an item Familiar under
 * § 4.2, given its attempts so far. Used to size targeted practice; capped at FAMILIAR_WINDOW, the
 * most the rule can ever need.
 */
export function correctAnswersToFamiliar(attempts: readonly Attempt[], facets: readonly Facet[], availableFacets: number, minAccuracy?: number, minFacets?: number): number {
  const sim = [...attempts];
  const last = sim.at(-1)?.at ?? 0;
  for (let k = 0; k < FAMILIAR_WINDOW; k++) {
    if (isFamiliar(sim, availableFacets, minAccuracy, minFacets)) return k;
    sim.push({ at: last + k + 1, correct: true, facet: facets.length ? facets[k % facets.length] : undefined, context: 'review', stepId: '', runId: '' });
  }
  return FAMILIAR_WINDOW;
}
