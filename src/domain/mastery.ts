// Mastery states 0–5 for items and objectives (curriculum 05 § 4.2), the lesson exit check,
// and lesson mastery. Pure: `now` is always passed in.

import { exitSteps, introducedItems, type ContentIndex } from './content-index';
import type { Attempt, ItemMemory } from './memory';
import { evidence } from './memory';
import { DELAYED_RECALL_MS, FAMILIAR_MIN_ACCURACY, FAMILIAR_MIN_ATTEMPTS, FAMILIAR_MIN_FACETS, FAMILIAR_WINDOW, RETAINED_GAP_MS } from './params';
import type { ContentLesson, LearnerEvent } from './types';

export type MasteryLevel = 0 | 1 | 2 | 3 | 4 | 5;
export const LEVEL_NAME = ['new', 'introduced', 'learning', 'familiar', 'mastered', 'retained'] as const;

export interface EvidenceInput {
  attempts: Attempt[];
  exposedAt?: number;
  /** Distinct facets the content offers: caps the facet requirement. */
  availableFacets: number;
  /** When the relevant lesson's exit check was first passed. */
  exitPassedAt?: number;
  minAccuracy?: number;
  minFacets?: number;
  requireDelayedRecall?: boolean;
}

export interface MasteryDetail {
  level: MasteryLevel;
  accuracy: number;
  /** When the current mastery (level ≥ 4) began; undefined if not mastered now. */
  masteredSince?: number;
  everMastered: boolean;
}

export function isFamiliar(attempts: Attempt[], availableFacets: number, minAccuracy = FAMILIAR_MIN_ACCURACY, minFacets = FAMILIAR_MIN_FACETS): boolean {
  const recent = attempts.slice(-FAMILIAR_WINDOW);
  if (recent.length < FAMILIAR_MIN_ATTEMPTS) return false;
  const accuracy = recent.filter((a) => a.correct).length / recent.length;
  const facets = new Set(attempts.filter((a) => a.correct && a.facet).map((a) => a.facet)).size;
  const neededFacets = Math.min(minFacets, Math.max(1, availableFacets));
  return accuracy >= minAccuracy && facets >= neededFacets;
}

/**
 * § 4.2. Walks attempts in order:
 *  - Mastered begins at the first correct answer ≥ 48 h after first exposure (or after the
 *    last post-mastery miss), once the exit check is passed and the item is Familiar.
 *  - A miss after mastery ends it (§ 5 retention checks: "a miss demotes to state 3"),
 *    and new delayed evidence is needed: a correct answer ≥ 48 h after that miss.
 *  - Retained: mastered, plus a correct answer after a gap ≥ 21 days since the previous attempt.
 *  - An item that was ever mastered never drops below Familiar while it has a correct answer:
 *    § 5 says a miss demotes it *to state 3*, so it counts as Familiar, and one new delayed
 *    correct answer re-masters it (it does not have to rebuild 85% over six attempts first).
 */
export function masteryDetail(input: EvidenceInput, now: number): MasteryDetail {
  const attempts = input.attempts.filter((a) => a.at <= now);
  const exposedAt = input.exposedAt !== undefined && input.exposedAt <= now ? input.exposedAt : attempts[0]?.at;
  const correct = attempts.filter((a) => a.correct).length;
  const recent = attempts.slice(-FAMILIAR_WINDOW);
  const accuracy = recent.length ? recent.filter((a) => a.correct).length / recent.length : 0;
  if (exposedAt === undefined) return { level: 0, accuracy, everMastered: false };
  if (correct === 0) return { level: 1, accuracy, everMastered: false };

  const familiar = isFamiliar(attempts, input.availableFacets, input.minAccuracy, input.minFacets);
  const exitAt = input.exitPassedAt !== undefined && input.exitPassedAt <= now ? input.exitPassedAt : undefined;
  const delay = input.requireDelayedRecall === false ? 0 : DELAYED_RECALL_MS;

  let anchor = exposedAt;
  let masteredSince: number | undefined;
  let everMastered = false;
  attempts.forEach((a, i) => {
    if (a.correct) {
      const familiarThen = everMastered || isFamiliar(attempts.slice(0, i + 1), input.availableFacets, input.minAccuracy, input.minFacets);
      if (masteredSince === undefined && exitAt !== undefined && a.at >= exitAt && a.at - anchor >= delay && familiarThen) {
        masteredSince = a.at;
        everMastered = true;
      }
    } else if (masteredSince !== undefined) {
      masteredSince = undefined;
      anchor = a.at;
    }
  });

  if (masteredSince !== undefined && (familiar || everMastered)) {
    const since = masteredSince;
    const retained = attempts.some((a, i) => a.correct && a.at >= since && i > 0 && a.at - attempts[i - 1].at >= RETAINED_GAP_MS);
    return { level: retained ? 5 : 4, accuracy, masteredSince: since, everMastered };
  }
  if (familiar || everMastered) return { level: 3, accuracy, everMastered };
  return { level: 2, accuracy, everMastered };
}

/** When the lesson's exit check was first passed: a lesson run in which every exit step's first answer was correct. */
export function exitPassedAt(lesson: ContentLesson, events: readonly LearnerEvent[]): number | undefined {
  const exitIds = exitSteps(lesson).map((s) => s.id);
  if (!exitIds.length) return undefined;
  const runs = new Map<string, Map<string, { correct: boolean; at: number }>>();
  for (const e of evidence(events)) {
    if (e.lessonId !== lesson.id || e.context !== 'lesson' || !exitIds.includes(e.stepId)) continue;
    if (!runs.has(e.runId)) runs.set(e.runId, new Map());
    const run = runs.get(e.runId)!;
    if (!run.has(e.stepId)) run.set(e.stepId, { correct: e.correct, at: Date.parse(e.at) });
  }
  let first: number | undefined;
  for (const run of runs.values()) {
    if (exitIds.every((id) => run.get(id)?.correct)) {
      const at = Math.max(...exitIds.map((id) => run.get(id)!.at));
      if (first === undefined || at < first) first = at;
    }
  }
  return first;
}

export interface MasteryContext {
  index: ContentIndex;
  memory: Map<string, ItemMemory>;
  events: readonly LearnerEvent[];
  now: number;
}

const exitCache = new WeakMap<readonly LearnerEvent[], Map<string, number | undefined>>();
function cachedExit(ctx: MasteryContext, lessonId: string): number | undefined {
  let byLesson = exitCache.get(ctx.events);
  if (!byLesson) exitCache.set(ctx.events, (byLesson = new Map()));
  if (!byLesson.has(lessonId)) {
    const l = ctx.index.lesson.get(lessonId);
    byLesson.set(lessonId, l ? exitPassedAt(l, ctx.events) : undefined);
  }
  return byLesson.get(lessonId);
}

export function itemMastery(itemId: string, ctx: MasteryContext): MasteryDetail {
  const m = ctx.memory.get(itemId);
  if (!m) return { level: 0, accuracy: 0, everMastered: false };
  const lessonId = ctx.index.introducedBy.get(itemId);
  const rule = lessonId ? ctx.index.lesson.get(lessonId)?.mastery : undefined;
  return masteryDetail(
    {
      attempts: m.attempts,
      exposedAt: m.firstSeenAt,
      availableFacets: ctx.index.facetsOf.get(itemId)?.size ?? 1,
      // An item no playable lesson introduces has no exit check to wait for.
      exitPassedAt: lessonId ? cachedExit(ctx, lessonId) : m.firstSeenAt,
      minAccuracy: rule?.minAccuracy,
      minFacets: rule?.minFacets,
      requireDelayedRecall: rule?.requireDelayedRecall,
    },
    ctx.now,
  );
}

export function objectiveMastery(objectiveId: string, ctx: MasteryContext): MasteryDetail {
  const lessonId = ctx.index.objectiveLesson.get(objectiveId);
  const lesson = lessonId ? ctx.index.lesson.get(lessonId) : undefined;
  if (!lesson) return { level: 0, accuracy: 0, everMastered: false };
  const answers = evidence(ctx.events).filter((e) => ctx.index.step.get(e.stepId)?.step.objective === objectiveId);
  const firstLessonEvent = ctx.events.filter((e) => e.lessonId === lesson.id && e.context !== 'preview').map((e) => Date.parse(e.at));
  return masteryDetail(
    {
      attempts: answers.map((e) => ({ at: Date.parse(e.at), correct: e.correct, facet: e.facet, context: e.context, stepId: e.stepId, runId: e.runId })),
      exposedAt: firstLessonEvent.length ? Math.min(...firstLessonEvent) : undefined,
      availableFacets: ctx.index.objectiveFacets.get(objectiveId)?.size ?? 1,
      exitPassedAt: cachedExit(ctx, lesson.id),
      minAccuracy: lesson.mastery?.minAccuracy,
      minFacets: lesson.mastery?.minFacets,
      requireDelayedRecall: lesson.mastery?.requireDelayedRecall,
    },
    ctx.now,
  );
}

/** § 4.2: familiar = exit check passed and every introduced item ≥ 3; mastered = every introduced item ≥ 3 and every objective ≥ 4. */
export function lessonMastery(lessonId: string, ctx: MasteryContext): { familiar: boolean; mastered: boolean; exitPassed: boolean; started: boolean } {
  const lesson = ctx.index.lesson.get(lessonId);
  if (!lesson) return { familiar: false, mastered: false, exitPassed: false, started: false };
  const exit = cachedExit(ctx, lessonId);
  const exitPassed = exit !== undefined && exit <= ctx.now;
  const itemsFamiliar = introducedItems(lesson).every((id) => itemMastery(id, ctx).level >= 3);
  const familiar = exitPassed && itemsFamiliar;
  const mastered = familiar && lesson.objectives.every((o) => objectiveMastery(o.id, ctx).level >= 4);
  const started = ctx.events.some((e) => e.lessonId === lessonId && e.context === 'lesson' && Date.parse(e.at) <= ctx.now);
  return { familiar, mastered, exitPassed, started };
}
