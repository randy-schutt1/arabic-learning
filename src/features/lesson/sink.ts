// Where a lesson's answers go. The player only talks to a LessonSink.
//
//  - PreviewSink: draft preview (FR-062). Grades with the rules and keeps nothing:
//    preview answers never become progress.
//  - StoreSink: real study. Every answer is saved through ProgressStore (M4) the
//    moment it is graded, in one transaction.

import { gradeStep, type GradeResult, type Response } from '@/domain';
import type { ProgressStore } from '@/services/progress';
import type { Step } from '@/content/types';
import type { RunEntry } from './queue';

export interface AnswerMeta {
  latencyMs: number;
  hinted?: boolean;
  retried?: boolean;
}

/**
 * Where a sitting starts. A lesson run gives its saved `history`, which the player replays to the
 * same queue and recap an uninterrupted sitting would have (queue.ts); a test attempt gives the
 * question to resume at. `warmup`: step ids from earlier lessons this run brings in (chosen once,
 * when the run began).
 */
export interface StartState {
  resumeAt?: number;
  history?: RunEntry[];
  warmup?: string[];
}

export interface LessonSink {
  readonly mode: 'preview' | 'study';
  start(): Promise<StartState>;
  expose(step: Step): Promise<void>;
  answer(step: Step, response: Response, meta: AnswerMeta): Promise<GradeResult>;
  finish(status: 'done' | 'abandoned'): Promise<void>;
}

const eventId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `ev-${Date.now()}-${Math.random()}`);

export class PreviewSink implements LessonSink {
  readonly mode = 'preview' as const;
  async start(): Promise<StartState> {
    return { history: [] };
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
  /**
   * `part: 'recheck'`: a run of the exit check alone, after targeted practice; it is resumed and
   * counted apart from the whole-lesson run. `warmup`: steps to bring in if a new run starts (an
   * open run keeps the warm-up it began with).
   */
  constructor(
    private readonly store: ProgressStore,
    private readonly profileId: string,
    private readonly lessonId: string,
    private readonly opts: { part?: 'recheck'; warmup?: string[] } = {},
  ) {}

  async start(): Promise<StartState> {
    const { part, warmup } = this.opts;
    const open = await this.store.openRun(this.profileId, 'lesson', this.lessonId, part);
    const run =
      open ??
      (await this.store.startRun({ profileId: this.profileId, kind: 'lesson', lessonId: this.lessonId, ...(part ? { part } : {}), ...(!part && warmup?.length ? { warmup } : {}) }));
    this.runId = run.id;
    return { history: await this.store.runHistory(run.id), warmup: run.warmup ?? [] };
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

  async start(): Promise<StartState> {
    for (let open = await this.store.openRun(this.profileId, 'review'); open; open = await this.store.openRun(this.profileId, 'review')) await this.store.endRun(open.id, 'abandoned');
    this.runId = (await this.store.startRun({ profileId: this.profileId, kind: 'review' })).id;
    return { history: [] };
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

  async start(): Promise<StartState> {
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
