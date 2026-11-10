// What is open to the learner (curriculum 05 § 4.3; requirements FR-012, FR-032).
// A locked lesson always says why, so the Path screen can name the missing prerequisite.

import { lessonMastery, type MasteryContext } from './mastery';
import { REVIEW_DEBT_CAP } from './params';

export type LessonStatus = 'awaiting_review' | 'locked' | 'available' | 'in_progress' | 'familiar' | 'mastered';

export interface LockReason {
  kind: 'awaiting_review' | 'unit_locked' | 'previous_lesson' | 'prerequisite' | 'review_debt';
  /** The lesson, unit or assessment that must be done first. */
  needs?: string;
}

export interface GateContext extends MasteryContext {
  /** Assessments passed so far (from scored AssessmentAttempts). */
  passedAssessments: ReadonlySet<string>;
  /** Distinct items with a due card now (session.overdueItems). */
  overdueItems: number;
  mode?: 'adult' | 'child';
}

/** A unit is complete enough to open the next: all its lessons ≥ Familiar and its assessments passed (§ 4.3; Foundations gate = F4's checkpoint). */
export function unitComplete(unitId: string, ctx: GateContext): boolean {
  const u = ctx.index.unit.get(unitId);
  if (!u) return false;
  return u.lessons.every((l) => l.status === 'available' && lessonMastery(l.id, ctx).familiar) && (u.assessments ?? []).every((a) => ctx.passedAssessments.has(a));
}

/** § 4.2: unit mastered = all lessons mastered + its assessments passed. */
export function unitMastered(unitId: string, ctx: GateContext): boolean {
  const u = ctx.index.unit.get(unitId);
  if (!u) return false;
  return u.lessons.every((l) => l.status === 'available' && lessonMastery(l.id, ctx).mastered) && (u.assessments ?? []).every((a) => ctx.passedAssessments.has(a));
}

export function unitLockReason(unitId: string, ctx: GateContext): LockReason | undefined {
  const u = ctx.index.unit.get(unitId);
  for (const p of u?.prerequisites?.hard ?? []) if (!unitComplete(p, ctx)) return { kind: 'unit_locked', needs: p };
  return undefined;
}

/** § 4.3: a unit's mastery test opens when all its lessons are ≥ Familiar. */
export function assessmentOpen(assessmentId: string, ctx: GateContext): boolean {
  const unit = [...ctx.index.unit.values()].find((u) => (u.assessments ?? []).includes(assessmentId));
  if (!unit || unitLockReason(unit.id, ctx)) return false;
  return unit.lessons.every((l) => l.status === 'available' && lessonMastery(l.id, ctx).familiar);
}

function prerequisiteMet(id: string, ctx: GateContext): boolean {
  if (ctx.index.lesson.has(id)) return lessonMastery(id, ctx).familiar;
  if (ctx.index.unit.has(id)) return unitComplete(id, ctx);
  if (ctx.index.assessment.has(id)) return ctx.passedAssessments.has(id);
  return false; // Not playable yet (e.g. awaiting review): the gate stays shut.
}

export function lessonStatus(lessonId: string, ctx: GateContext): { status: LessonStatus; reason?: LockReason } {
  const unit = ctx.index.unitOfLesson.get(lessonId);
  const entry = unit?.lessons.find((l) => l.id === lessonId);
  if (!unit || !entry || entry.status !== 'available' || !ctx.index.lesson.has(lessonId)) {
    return { status: 'awaiting_review', reason: { kind: 'awaiting_review' } };
  }
  const m = lessonMastery(lessonId, ctx);
  if (m.mastered) return { status: 'mastered' };
  if (m.familiar) return { status: 'familiar' };

  const unitLock = unitLockReason(unit.id, ctx);
  if (unitLock) return { status: 'locked', reason: unitLock };
  const position = unit.lessons.findIndex((l) => l.id === lessonId);
  if (position > 0) {
    const previous = unit.lessons[position - 1].id;
    if (!prerequisiteMet(previous, ctx)) return { status: 'locked', reason: { kind: 'previous_lesson', needs: previous } };
  }
  for (const p of ctx.index.lesson.get(lessonId)!.prerequisites?.hard ?? []) {
    if (!prerequisiteMet(p, ctx)) return { status: 'locked', reason: { kind: 'prerequisite', needs: p } };
  }
  if (m.started) return { status: 'in_progress' };
  // § 4.3 review debt cap: a lesson not yet started waits while too many reviews are overdue.
  if (ctx.overdueItems > REVIEW_DEBT_CAP[ctx.mode ?? 'adult']) return { status: 'locked', reason: { kind: 'review_debt' } };
  return { status: 'available' };
}

/** The next lesson to offer: the first in course order that is in progress, else the first available. */
export function nextLesson(ctx: GateContext): string | undefined {
  const order = [...ctx.index.unit.values()].sort((a, b) => a.order - b.order).flatMap((u) => u.lessons.map((l) => l.id));
  const statuses = order.map((id) => ({ id, s: lessonStatus(id, ctx).status }));
  return statuses.find((x) => x.s === 'in_progress')?.id ?? statuses.find((x) => x.s === 'available')?.id;
}
