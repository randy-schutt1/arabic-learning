// Types the learning rules work on. Content types are the subset of the content schema
// (content/schema/content.schema.json) that the rules read; events follow docs/data-model.md.

export type Facet = 'recognize' | 'recall' | 'listen' | 'spell' | 'produce_spoken' | 'produce_written' | 'analyze';
export type Skill = 'listening' | 'speaking' | 'reading' | 'writing' | 'grammar' | 'vocabulary' | 'pronunciation' | 'script';
export type SelfRating = 'again' | 'hard' | 'good' | 'easy';
export type Context = 'lesson' | 'review' | 'remediation' | 'assessment' | 'preview';

// ── Content ──────────────────────────────────────────────────────────────

export interface ContentOption {
  id: string;
  errorTag?: string;
}

export interface ContentStep {
  id: string;
  type: string;
  objective?: string;
  targets?: string[];
  facet?: Facet;
  /** "exit": part of the lesson's exit check (schema v0.2). */
  role?: 'exit';
  payload?: Record<string, unknown> & { options?: ContentOption[] };
  answer?: unknown;
  grading?: { mode?: string; threshold?: number };
  feedback?: { byError?: Record<string, { message?: string; remediate?: string }> };
}

export interface ContentLesson {
  id: string;
  unit: string;
  order: number;
  objectives: { id: string; skill: Skill }[];
  prerequisites?: { hard?: string[]; soft?: string[] };
  introduces?: { vocab?: string[]; grammar?: string[]; sounds?: string[]; phrases?: string[] };
  steps: ContentStep[];
  mastery?: { minAccuracy?: number; minFacets?: number; requireDelayedRecall?: boolean };
}

export interface ContentUnit {
  id: string;
  order: number;
  prerequisites?: { hard?: string[] };
  lessons: { id: string; status: 'available' | 'awaiting_review' }[];
  assessments?: string[];
}

export interface BlueprintRow {
  skill: Skill;
  count: number;
  stepTypes?: string[];
  targets?: string[];
  /** A named area with its own floor (e.g. the Foundations checkpoint's "letters"). */
  area?: string;
}

export interface ContentAssessment {
  id: string;
  type?: string;
  /** Learner-facing name and one-line description (content schema). */
  title?: { en: string; ar?: string };
  intro?: string;
  scope: string[];
  blueprint: BlueprintRow[];
  passRule?: { overall?: number; perSkillFloor?: number; retakeAfterHours?: number; areaFloors?: Record<string, number> };
}

export interface ContentBundle {
  units: ContentUnit[];
  lessons: ContentLesson[];
  assessments: ContentAssessment[];
  /** Item id → ids of items easily confused with it (vocab `confusables`, sound `contrasts`). */
  confusables?: Record<string, string[]>;
}

// ── Learner events (append-only; docs/data-model.md) ─────────────────────

interface EventBase {
  id: string;
  /** ISO time the event happened (passed in; the rules never read the clock). */
  at: string;
  context: Context;
  /** One lesson sitting, review session, remediation pack or assessment attempt. */
  runId: string;
  lessonId?: string;
  assessmentId?: string;
}

/** An item was presented (explain, dialogue, first appearance). Makes it "Introduced". */
export interface ExposureEvent extends EventBase {
  kind: 'exposure';
  targets: string[];
  /** The teaching step shown, so a reopened lesson can rebuild where it was (saved since 2026-11-12; older exposures have none). */
  stepId?: string;
}

/** A graded answer. */
export interface AnswerEvent extends EventBase {
  kind: 'answer';
  stepId: string;
  targets: string[];
  facet?: Facet;
  correct: boolean;
  errorTag?: string;
  hinted: boolean;
  /** Second try within the same step. */
  retried?: boolean;
  latencyMs: number;
  /** Self-graded steps (flashcard, speaking, tracing). */
  selfRating?: SelfRating;
}

export type LearnerEvent = ExposureEvent | AnswerEvent;
