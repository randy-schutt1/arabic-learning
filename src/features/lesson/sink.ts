// Where a lesson's answers go. The player only talks to a LessonSink.
//
//  - PreviewSink: draft preview (FR-062). Grades with the rules and keeps nothing:
//    preview answers never become progress.
//  - StoreSink: real study. Every answer is saved through ProgressStore (M4) the
//    moment it is graded, in one transaction.

import { gradeStep, type GradeResult, type Response } from '@/domain';
import type { ProgressStore } from '@/services/progress';
import type { Step } from '@/content/types';

export interface AnswerMeta {
  latencyMs: number;
  hinted?: boolean;
  retried?: boolean;
}

export interface LessonSink {
  readonly mode: 'preview' | 'study';
  start(): Promise<{ resumeAt: number }>;
  expose(step: Step): Promise<void>;
  answer(step: Step, response: Response, meta: AnswerMeta): Promise<GradeResult>;
  finish(status: 'done' | 'abandoned'): Promise<void>;
}

const eventId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `ev-${Date.now()}-${Math.random()}`);

export class PreviewSink implements LessonSink {
  readonly mode = 'preview' as const;
  async start() {
    return { resumeAt: 0 };
  }
  async expose() {}
  async answer(step: Step, response: Response) {
    return gradeStep(step, response);
  }
  async finish() {}
}

export class StoreSink implements LessonSink {
  readonly mode = 'study' as const;
  private runId?: string;
  constructor(
    private readonly store: ProgressStore,
    private readonly profileId: string,
    private readonly lessonId: string,
  ) {}

  async start() {
    const open = await this.store.openRun(this.profileId, 'lesson', this.lessonId);
    const run = open ?? (await this.store.startRun({ profileId: this.profileId, kind: 'lesson', lessonId: this.lessonId }));
    this.runId = run.id;
    return { resumeAt: run.stepIndex };
  }

  async expose(step: Step) {
    if (!this.runId) throw new Error('StoreSink.start() was not called');
    await this.store.recordExposure({ profileId: this.profileId, runId: this.runId, eventId: eventId(), targets: step.targets ?? [], stepId: step.id });
  }

  async answer(step: Step, response: Response, meta: AnswerMeta) {
    if (!this.runId) throw new Error('StoreSink.start() was not called');
    const out = await this.store.submitAnswer({ profileId: this.profileId, runId: this.runId, eventId: eventId(), stepId: step.id, response, ...meta });
    return out.grade;
  }

  async finish(status: 'done' | 'abandoned') {
    if (this.runId) await this.store.endRun(this.runId, status);
  }
}

/**
 * A practice session (review, FR-034): always a fresh run, built from what is due now, so an
 * unfinished one is closed rather than resumed (its answers are already saved).
 */
export class PracticeSink implements LessonSink {
  readonly mode = 'study' as const;
  private runId?: string;
  constructor(
    private readonly store: ProgressStore,
    private readonly profileId: string,
  ) {}

  async start() {
    for (let open = await this.store.openRun(this.profileId, 'review'); open; open = await this.store.openRun(this.profileId, 'review')) await this.store.endRun(open.id, 'abandoned');
    this.runId = (await this.store.startRun({ profileId: this.profileId, kind: 'review' })).id;
    return { resumeAt: 0 };
  }

  async expose(step: Step) {
    if (!this.runId) throw new Error('PracticeSink.start() was not called');
    await this.store.recordExposure({ profileId: this.profileId, runId: this.runId, eventId: eventId(), targets: step.targets ?? [], stepId: step.id });
  }

  async answer(step: Step, response: Response, meta: AnswerMeta) {
    if (!this.runId) throw new Error('PracticeSink.start() was not called');
    const out = await this.store.submitAnswer({ profileId: this.profileId, runId: this.runId, eventId: eventId(), stepId: step.id, response, ...meta });
    return out.grade;
  }

  async finish(status: 'done' | 'abandoned') {
    if (this.runId) await this.store.endRun(this.runId, status);
  }
}

/**
 * A unit test attempt (curriculum 05 § 5): answers go to the attempt's run, which was opened when
 * the attempt was drawn (services/assessment.ts). Tests have no teaching steps. Finishing scores
 * the attempt (`onFinish`); leaving part way keeps it for later.
 */
export class AssessmentSink implements LessonSink {
  readonly mode = 'study' as const;
  constructor(
    private readonly store: ProgressStore,
    private readonly profileId: string,
    private readonly attemptId: string,
    private readonly resumeAt: number,
    private readonly onFinish: () => Promise<void>,
  ) {}

  async start() {
    return { resumeAt: this.resumeAt };
  }

  async expose() {}

  async answer(step: Step, response: Response, meta: AnswerMeta) {
    const out = await this.store.submitAnswer({ profileId: this.profileId, runId: this.attemptId, eventId: eventId(), stepId: step.id, response, ...meta });
    return out.grade;
  }

  async finish(status: 'done' | 'abandoned') {
    if (status === 'done') await this.onFinish();
  }
}
