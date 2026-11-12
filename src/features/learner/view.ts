// What a learner sees on Today, Path and Progress, computed from the content and their own events.
// Pure: the clock (`now`) and the seed come in from the caller, like the rules in src/domain.

import {
  correctAnswersToFamiliar,
  exitSteps,
  isGraded,
  lessonReadiness,
  type Facet,
  type LessonReadiness,
  assessmentOpen,
  assessmentState,
  passedAssessmentIds,
  type AssessmentState,
  type AttemptRecord,
  buildReviewSession,
  dueCards,
  itemMastery,
  lessonStatus,
  nextAction,
  nextLesson,
  overdueItems,
  pickReviewStep,
  type ContentIndex,
  type DueCard,
  type GateContext,
  type ItemMemory,
  type LearnerEvent,
  type LessonStatus,
  type LockReason,
  type MasteryLevel,
  type NextAction,
} from '@/domain';
import type { Bundle, Lesson } from '@/content/types';
import { shuffle } from '@/lib/random';

export interface LessonView {
  id: string;
  title: string;
  status: LessonStatus;
  reason?: LockReason;
}

/** A unit test (§ 5), e.g. the Foundations checkpoint, and where the learner stands with it. */
export interface TestView {
  id: string;
  title: string;
  intro?: string;
  items: number;
  state: AssessmentState;
  /** Score of the latest finished attempt, 0–1. */
  lastScore?: number;
}

export interface UnitView {
  id: string;
  title: string;
  lessons: LessonView[];
  tests: TestView[];
}

export interface LearnerView {
  units: UnitView[];
  due: DueCard[];
  /** Distinct items with a review due now. */
  dueItems: number;
  next: NextAction;
  /** A failed test waiting for its retake time, if any (shown on Today when nothing else is next). */
  waitingTest?: TestView;
  /** Items the learner has met, by mastery level (index = level 0–5). */
  byLevel: number[];
  lessonsFamiliar: number;
  lessonsMastered: number;
  /** Days with at least one answer, and the run of days up to today (or yesterday). */
  studyDays: number;
  streak: number;
}

export interface ViewInput {
  bundle: Bundle;
  index: ContentIndex;
  events: readonly LearnerEvent[];
  memory: Map<string, ItemMemory>;
  now: number;
  passedAssessments?: ReadonlySet<string>;
  /** This learner's test attempts (stored AttemptRows); passes open the next unit. */
  attempts?: readonly (AttemptRecord & { overall?: number })[];
  /** The learner's local day for a time (their time zone), as YYYY-MM-DD. */
  dayOf?: (t: number) => string;
}

const utcDay = (t: number) => new Date(t).toISOString().slice(0, 10);

export function gateContext(i: ViewInput, dueItems: number): GateContext {
  return { index: i.index, memory: i.memory, events: i.events, now: i.now, passedAssessments: i.passedAssessments ?? passedAssessmentIds(i.attempts ?? []), overdueItems: dueItems };
}

export function levelOf(i: ViewInput): (itemId: string) => MasteryLevel {
  const ctx = { index: i.index, memory: i.memory, events: i.events, now: i.now };
  const cache = new Map<string, MasteryLevel>();
  return (id) => {
    if (!cache.has(id)) cache.set(id, itemMastery(id, ctx).level);
    return cache.get(id)!;
  };
}

/** Consecutive study days ending today, or yesterday if today has none yet. */
export function streakOf(days: ReadonlySet<string>, today: string): number {
  const step = (d: string) => utcDay(Date.parse(`${d}T12:00:00Z`) - 86_400_000);
  let d = days.has(today) ? today : step(today);
  let n = 0;
  while (days.has(d)) {
    n += 1;
    d = step(d);
  }
  return n;
}

export function learnerView(i: ViewInput): LearnerView {
  const level = levelOf(i);
  const due = dueCards(i.memory, level, i.now);
  const dueItems = overdueItems(due);
  const ctx = gateContext(i, dueItems);
  const titleOf = new Map(i.bundle.lessons.map((l) => [l.id, l.title.en]));
  const units = [...i.bundle.units]
    .sort((a, b) => a.order - b.order)
    .map((u) => ({
      id: u.id,
      title: u.title.en,
      lessons: u.lessons.map((l) => ({ id: l.id, title: titleOf.get(l.id) ?? l.id, ...lessonStatus(l.id, ctx) })),
      tests: (u.assessments ?? []).flatMap((id) => {
        const a = i.index.assessment.get(id);
        if (!a) return [];
        const mine = (i.attempts ?? []).filter((x) => x.assessmentId === id && x.finishedAt).sort((x, y) => x.finishedAt!.localeCompare(y.finishedAt!));
        return [{
          id,
          title: a.title?.en ?? 'Unit test',
          intro: a.intro,
          items: a.blueprint.reduce((n, r) => n + r.count, 0),
          state: assessmentState(a, assessmentOpen(id, ctx), i.attempts ?? [], i.now),
          lastScore: mine.at(-1)?.overall,
        }];
      }),
    }));
  const tests = units.flatMap((u) => u.tests);
  const openTest = tests.find((t) => t.state.status === 'open' || t.state.status === 'in_progress');
  const statuses = units.flatMap((u) => u.lessons.map((l) => l.status));
  const byLevel = [0, 0, 0, 0, 0, 0];
  for (const id of i.memory.keys()) byLevel[level(id)] += 1;
  const day = i.dayOf ?? utcDay;
  const days = new Set(i.events.filter((e) => e.kind === 'answer').map((e) => day(Date.parse(e.at))));
  return {
    units,
    due,
    dueItems,
    next: nextAction({ dueItems, assessmentId: openTest?.id, nextLessonId: nextLesson(ctx) }),
    waitingTest: tests.find((t) => t.state.status === 'wait'),
    byLevel,
    lessonsFamiliar: statuses.filter((s) => s === 'familiar' || s === 'mastered').length,
    lessonsMastered: statuses.filter((s) => s === 'mastered').length,
    studyDays: days.size,
    streak: streakOf(days, day(i.now)),
  };
}

/**
 * A practice session (FR-034): the due cards within the daily goal, each played as a step from a
 * lesson the learner has already seen, least recently used first. Returned as a lesson the player
 * can run. Undefined when nothing is due or no step can practise what is due.
 */
export function practiceSession(i: ViewInput, goalMinutes: number, seed: string): Lesson | undefined {
  const level = levelOf(i);
  const due = dueCards(i.memory, level, i.now);
  if (!due.length) return undefined;
  const learned = (itemId: string) => {
    const m = i.memory.get(itemId);
    if (!m) return undefined;
    const [facet, card] = (Object.entries(m.cards) as [DueCard['facet'], { due: Date }][])[0] ?? [];
    return facet ? { itemId, facet, due: card.due.getTime() } : undefined;
  };
  const confusables = new Map(Object.entries(i.index.bundle.confusables ?? {}));
  const cards = buildReviewSession(due, goalMinutes, seed, confusables, learned);
  const seen = new Set(i.events.map((e) => e.lessonId).filter((x): x is string => !!x));
  const lastUsed = new Map<string, number>();
  for (const e of i.events) if (e.kind === 'answer') lastUsed.set(e.stepId, Math.max(lastUsed.get(e.stepId) ?? 0, Date.parse(e.at)));
  const steps: Lesson['steps'] = [];
  const used = new Set<string>();
  for (const c of cards) {
    const id = pickReviewStep(c.itemId, c.facet, i.index, seen, lastUsed, seed);
    if (!id || used.has(id)) continue;
    used.add(id);
    const lesson = i.bundle.lessons.find((l) => l.steps.some((s) => s.id === id));
    const step = lesson?.steps.find((s) => s.id === id);
    if (step) steps.push({ ...step, role: undefined });
  }
  if (!steps.length) return undefined;
  return {
    id: `practice:${seed}`,
    title: { ar: '', en: 'Practice' },
    unit: '',
    order: 0,
    objectives: [],
    steps,
  } as unknown as Lesson;
}

/** The readiness of one lesson for this learner (domain/readiness.ts). */
export function readinessOf(i: ViewInput, lessonId: string): LessonReadiness {
  return lessonReadiness(lessonId, { index: i.index, memory: i.memory, events: i.events, now: i.now });
}

/** The most steps a targeted practice round asks (about five minutes, like a remediation pack, curriculum 05 § 6.2). */
export const TARGETED_MAX_STEPS = 12;

/**
 * Targeted practice for a lesson that is not ready (curriculum 05 § 4.2, § 6): steps that practise
 * the items still short of Familiar and the targets of the exit questions missed, from this lesson
 * (never its exit check, which the recheck asks fresh) and from lessons already seen. Each item gets
 * as many steps as the Familiar rule still needs (at least two), spread out so the same step never
 * comes twice in a row. Answers are saved as practice; they count as evidence like any review.
 * Undefined when nothing is short or no step can practise it.
 */
export function targetedPractice(i: ViewInput, lessonId: string, seed: string): Lesson | undefined {
  const lesson = i.bundle.lessons.find((l) => l.id === lessonId);
  if (!lesson) return undefined;
  const r = readinessOf(i, lessonId);
  const exitIds = new Set(exitSteps(lesson).map((s) => s.id));
  const focus = [...r.weakItems];
  for (const id of r.missedExit) for (const t of lesson.steps.find((s) => s.id === id)?.targets ?? []) if (!focus.includes(t)) focus.push(t);
  if (!focus.length) return undefined;

  const seen = new Set(i.events.map((e) => e.lessonId).filter((x): x is string => !!x));
  seen.add(lessonId);
  const all = i.bundle.lessons.flatMap((l) => (seen.has(l.id) ? l.steps.map((s) => ({ s, own: l.id === lessonId })) : []));
  const candidatesFor = (item: string) => {
    const own = all.filter(({ s, own }) => own && isGraded(s) && !exitIds.has(s.id) && (s.targets ?? []).includes(item)).map(({ s }) => s);
    const earlier = all.filter(({ s, own }) => !own && isGraded(s) && (s.targets ?? []).includes(item)).map(({ s }) => s);
    return shuffle(own, `${seed}:${item}`).concat(shuffle(earlier, `${seed}:${item}:earlier`));
  };

  const plan = focus
    .map((item) => {
      const steps = candidatesFor(item);
      const m = i.memory.get(item);
      const facets = [...new Set(steps.map((s) => s.facet).filter((f): f is Facet => !!f))];
      const need = Math.max(2, correctAnswersToFamiliar(m?.attempts ?? [], facets, i.index.facetsOf.get(item)?.size ?? 1, lesson.mastery?.minAccuracy, lesson.mastery?.minFacets));
      return { item, steps, need, given: 0, next: 0 };
    })
    .filter((p) => p.steps.length);
  if (!plan.length) return undefined;

  const out: Lesson['steps'] = [];
  while (out.length < TARGETED_MAX_STEPS && plan.some((p) => p.given < p.need)) {
    let added = false;
    for (const p of plan) {
      if (p.given >= p.need || out.length >= TARGETED_MAX_STEPS) continue;
      // The item's next step, skipping one that would repeat the step just before.
      let step = p.steps[p.next % p.steps.length];
      if (out.at(-1)?.id === step.id && p.steps.length > 1) step = p.steps[++p.next % p.steps.length];
      if (out.at(-1)?.id === step.id) continue;
      p.next += 1;
      out.push({ ...step, role: undefined });
      added = true;
      // A step that practises several focus items counts for each of them.
      for (const q of plan) if ((step.targets ?? []).includes(q.item)) q.given += 1;
    }
    if (!added) break;
  }
  if (!out.length) return undefined;
  return {
    id: `practice:${lessonId}:${seed}`,
    title: { ar: '', en: `Practice: ${lesson.title.en}` },
    unit: lesson.unit,
    order: lesson.order,
    objectives: lesson.objectives,
    steps: out,
  } as unknown as Lesson;
}

/** How many warm-up steps a lesson brings in from earlier lessons (curriculum 05 § 3, step 1, kept short for the pilot). */
export const WARMUP_STEPS = 2;

/**
 * A warm-up for a lesson (curriculum 05 § 3, step 1: review weighted toward what the lesson builds
 * on): graded steps from earlier lessons for the items this lesson recycles, or the items its
 * prerequisite lessons introduced, but only items the learner has already answered. Least recently
 * answered first. Empty for a first lesson or a learner who has not met those items.
 */
export function warmupSteps(i: ViewInput, lessonId: string, seed: string): string[] {
  const lesson = i.bundle.lessons.find((l) => l.id === lessonId) as (Lesson & { recycles?: string[] }) | undefined;
  if (!lesson) return [];
  const builtOn = [...(lesson.recycles ?? [])];
  for (const p of lesson.prerequisites?.hard ?? []) {
    const pl = i.bundle.lessons.find((l) => l.id === p);
    for (const t of Object.values(pl?.introduces ?? {}).flat()) if (!builtOn.includes(t)) builtOn.push(t);
  }
  const met = builtOn
    .filter((id) => (i.memory.get(id)?.attempts.length ?? 0) > 0)
    .sort((a, b) => (i.memory.get(a)!.attempts.at(-1)!.at - i.memory.get(b)!.attempts.at(-1)!.at) || a.localeCompare(b));
  const seen = new Set(i.events.map((e) => e.lessonId).filter((x): x is string => !!x && x !== lessonId));
  const lastUsed = new Map<string, number>();
  for (const e of i.events) if (e.kind === 'answer') lastUsed.set(e.stepId, Math.max(lastUsed.get(e.stepId) ?? 0, Date.parse(e.at)));
  const out: string[] = [];
  for (const item of met) {
    if (out.length >= WARMUP_STEPS) break;
    const id = (['recognize', 'listen'] as Facet[]).map((f) => pickReviewStep(item, f, i.index, seen, lastUsed, `${seed}:warmup`)).find(Boolean);
    if (id && !out.includes(id) && i.index.step.get(id)?.lessonId !== lessonId) out.push(id);
  }
  return out;
}
