// What a learner sees on Today, Path and Progress, computed from the content and their own events.
// Pure: the clock (`now`) and the seed come in from the caller, like the rules in src/domain.

import {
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
