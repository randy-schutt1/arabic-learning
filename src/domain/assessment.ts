// Assessments drawn from pools by blueprint, and scored (curriculum 05 § 5; FR-041, FR-042).

import { shuffle } from '@/lib/random';
import { isGraded, type ContentIndex } from './content-index';
import { HOUR, PASS_OVERALL, PASS_SKILL_FLOOR, RETAKE_AFTER_HOURS } from './params';
import type { AnswerEvent, BlueprintRow, ContentAssessment, Skill } from './types';

export interface DrawnItem {
  stepId: string;
  skill: Skill;
  area?: string;
}

export interface Draw {
  items: DrawnItem[];
  /** Blueprint rows the pool could not fill completely. */
  shortfall: { row: number; wanted: number; got: number }[];
}

function scopeLessons(a: ContentAssessment, index: ContentIndex): Set<string> {
  const out = new Set<string>();
  for (const id of a.scope) {
    if (index.lesson.has(id)) out.add(id);
    else index.unit.get(id)?.lessons.forEach((l) => index.lesson.has(l.id) && out.add(l.id));
  }
  return out;
}

function fits(row: BlueprintRow, step: { type: string; targets?: string[] }, skill?: Skill): boolean {
  if (skill !== row.skill) return false;
  if (row.stepTypes?.length && !row.stepTypes.includes(step.type)) return false;
  if (row.targets?.length && !(step.targets ?? []).some((t) => row.targets!.includes(t))) return false;
  return true;
}

/**
 * Draw items row by row with a seed. Steps from the previous attempt are used only if
 * nothing else fits, so a retake is different whenever the pool allows (§ 5).
 */
export function drawAssessment(a: ContentAssessment, index: ContentIndex, seed: string, previous: readonly string[] = []): Draw {
  const lessons = scopeLessons(a, index);
  const pool = [...index.step.values()].filter((s) => lessons.has(s.lessonId) && isGraded(s.step));
  const used = new Set<string>();
  const before = new Set(previous);
  const items: DrawnItem[] = [];
  const shortfall: Draw['shortfall'] = [];
  a.blueprint.forEach((row, r) => {
    const fitting = shuffle(
      pool.filter((s) => !used.has(s.step.id) && fits(row, s.step, s.skill)),
      `${seed}:${a.id}:${r}`,
    );
    const fresh = fitting.filter((s) => !before.has(s.step.id));
    const repeat = fitting.filter((s) => before.has(s.step.id));
    const chosen = [...fresh, ...repeat].slice(0, row.count);
    chosen.forEach((s) => {
      used.add(s.step.id);
      items.push({ stepId: s.step.id, skill: row.skill, area: row.area });
    });
    if (chosen.length < row.count) shortfall.push({ row: r, wanted: row.count, got: chosen.length });
  });
  return { items, shortfall };
}

export interface Score {
  overall: number;
  bySkill: Partial<Record<Skill, number>>;
  byArea: Record<string, number>;
  passed: boolean;
  /** Skills below their floor: each gets a remediation pack (§ 6.2). */
  failedSkills: Skill[];
  failedAreas: string[];
}

/** Score an attempt: the first answer to each drawn item in this attempt's run counts; an unanswered item is wrong. */
export function scoreAssessment(a: ContentAssessment, drawn: readonly DrawnItem[], answers: readonly AnswerEvent[], runId: string): Score {
  const first = new Map<string, boolean>();
  for (const e of answers) if (e.runId === runId && e.context === 'assessment' && !first.has(e.stepId)) first.set(e.stepId, e.correct);
  const ratio = (xs: DrawnItem[]) => (xs.length ? xs.filter((x) => first.get(x.stepId)).length / xs.length : 1);
  const group = <K extends string>(key: (x: DrawnItem) => K | undefined) => {
    const out = {} as Record<K, number>;
    const keys = [...new Set(drawn.map(key).filter((k): k is K => k !== undefined))];
    for (const k of keys) out[k] = ratio(drawn.filter((x) => key(x) === k));
    return out;
  };
  const overall = ratio([...drawn]);
  const bySkill = group((x) => x.skill);
  const byArea = group((x) => x.area);
  const floor = a.passRule?.perSkillFloor ?? PASS_SKILL_FLOOR;
  const failedSkills = (Object.keys(bySkill) as Skill[]).filter((s) => (bySkill[s] ?? 0) < floor);
  const failedAreas = Object.entries(a.passRule?.areaFloors ?? {})
    .filter(([area, min]) => (byArea[area] ?? 0) < min)
    .map(([area]) => area);
  const passed = drawn.length > 0 && overall >= (a.passRule?.overall ?? PASS_OVERALL) && !failedSkills.length && !failedAreas.length;
  return { overall, bySkill, byArea, passed, failedSkills, failedAreas };
}

/** § 5: a failed attempt may be retaken after `retakeAfterHours` (default 24). */
export function retakeAllowedAt(a: ContentAssessment, lastFailedAt: number): number {
  return lastFailedAt + (a.passRule?.retakeAfterHours ?? RETAKE_AFTER_HOURS) * HOUR;
}

/** An attempt as the rules see it (the stored AttemptRow carries more). */
export interface AttemptRecord {
  id: string;
  assessmentId: string;
  startedAt: string;
  finishedAt?: string;
  passed?: boolean;
}

export type AssessmentState =
  | { status: 'locked' }
  | { status: 'open'; lastAttemptId?: string }
  | { status: 'in_progress'; attemptId: string }
  | { status: 'wait'; retakeAt: number; attemptId: string }
  | { status: 'passed'; attemptId: string };

/**
 * Where a learner stands with one test (§ 5). Any passed attempt is final. Otherwise an unfinished
 * attempt is resumed; a failed one waits `retakeAfterHours`; and after that the test opens only when
 * `open` (its unit's lessons are all familiar again: `assessmentOpen`).
 */
export function assessmentState(a: ContentAssessment, open: boolean, attempts: readonly AttemptRecord[], now: number): AssessmentState {
  const mine = attempts.filter((x) => x.assessmentId === a.id).sort((x, y) => x.startedAt.localeCompare(y.startedAt) || x.id.localeCompare(y.id));
  const passed = mine.filter((x) => x.passed).at(-1);
  if (passed) return { status: 'passed', attemptId: passed.id };
  const unfinished = mine.filter((x) => !x.finishedAt).at(-1);
  if (unfinished) return { status: 'in_progress', attemptId: unfinished.id };
  const last = mine.at(-1);
  // A fail's own wrong answers can drop the unit below familiar, so the wait is shown first.
  const retakeAt = last?.finishedAt ? retakeAllowedAt(a, Date.parse(last.finishedAt)) : undefined;
  if (last && retakeAt !== undefined && now < retakeAt) return { status: 'wait', retakeAt, attemptId: last.id };
  if (!open) return { status: 'locked' };
  return last ? { status: 'open', lastAttemptId: last.id } : { status: 'open' };
}

/** The tests this learner has passed (gating: `GateContext.passedAssessments`). */
export function passedAssessmentIds(attempts: readonly AttemptRecord[]): Set<string> {
  return new Set(attempts.filter((x) => x.passed).map((x) => x.assessmentId));
}
