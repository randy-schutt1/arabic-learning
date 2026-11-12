// Taking a unit test (curriculum 05 § 5; FR-041, FR-042), over the progress store.
//
//  - An attempt is drawn once, from a fresh seed, avoiding the previous attempt's items where the
//    pool allows, and saved (AttemptRow) with its run before the first question. The run's id is
//    the attempt's id, so every answer carries it.
//  - Leaving part way keeps the attempt: it resumes at the next unanswered question.
//  - Finishing scores the attempt from its own answers (the first answer to each item; an
//    unanswered item is wrong) and saves the score. A pass is final; a fail can be retaken after
//    `retakeAfterHours`.

import { assessmentState, assessmentOpen, drawAssessment, scoreAssessment, type AnswerEvent, type ContentAssessment, type GateContext, type Score } from '@/domain';
import type { Lesson, Step } from '@/content/types';
import type { AttemptRow } from '@/storage/db';
import { ProgressError, type ProgressStore } from './progress';

export interface PreparedAttempt {
  attempt: AttemptRow;
  /** The drawn items as a lesson the player can run, in order, with no exit-check roles. */
  lesson: Lesson;
  /** Questions already answered (the next one to show). */
  resumeAt: number;
}

/** The drawn items as a playable lesson. */
export function attemptLesson(attempt: AttemptRow, steps: ReadonlyMap<string, Step>, title: string): Lesson {
  const list = attempt.items.map((i) => steps.get(i.stepId)).filter((s): s is Step => !!s).map((s) => ({ ...s, role: undefined }));
  return { id: `test:${attempt.id}`, title: { ar: '', en: title }, unit: '', order: 0, objectives: [], steps: list } as unknown as Lesson;
}

/**
 * Resume the learner's unfinished attempt at this test, or start a new one if the test is open.
 * Refuses (ProgressError) when the test is locked, waiting for its retake time, or already passed.
 */
export async function prepareAttempt(
  store: ProgressStore,
  ctx: GateContext,
  a: ContentAssessment,
  profileId: string,
  steps: ReadonlyMap<string, Step>,
  opts: { now: number; newId: () => string },
): Promise<PreparedAttempt> {
  const attempts = await store.listAttempts(profileId);
  const state = assessmentState(a, assessmentOpen(a.id, ctx), attempts, opts.now);
  const title = a.title?.en ?? 'Unit test';
  if (state.status === 'in_progress') {
    const attempt = attempts.find((x) => x.id === state.attemptId)!;
    const run = (await store.run(attempt.id)) ?? (await store.startRun({ id: attempt.id, profileId, kind: 'assessment', assessmentId: a.id }));
    if (run.status !== 'open') throw new ProgressError(`Attempt ${attempt.id} was closed without being scored`);
    return { attempt, lesson: attemptLesson(attempt, steps, title), resumeAt: run.stepIndex };
  }
  if (state.status !== 'open') throw new ProgressError(`${title} is ${state.status === 'wait' ? 'waiting for its retake time' : state.status}`);

  const previous = attempts.filter((x) => x.assessmentId === a.id).sort((x, y) => x.startedAt.localeCompare(y.startedAt)).at(-1);
  const seed = opts.newId();
  const draw = drawAssessment(a, ctx.index, seed, previous?.items.map((i) => i.stepId) ?? []);
  if (!draw.items.length) throw new ProgressError(`${title} has no questions to draw yet`);
  const attempt: AttemptRow = { id: opts.newId(), profileId, assessmentId: a.id, seed, items: draw.items, startedAt: new Date(opts.now).toISOString() };
  await store.saveAttempt(attempt);
  await store.startRun({ id: attempt.id, profileId, kind: 'assessment', assessmentId: a.id });
  return { attempt, lesson: attemptLesson(attempt, steps, title), resumeAt: 0 };
}

/** Score the attempt from its own answers, save the score, and close its run. Safe to call twice. */
export async function finishAttempt(store: ProgressStore, a: ContentAssessment, attempt: AttemptRow, now: number): Promise<Score> {
  const answers = (await store.events(attempt.profileId)).filter((e): e is AnswerEvent => e.kind === 'answer' && e.runId === attempt.id);
  const score = scoreAssessment(a, attempt.items.map((i) => ({ ...i, skill: i.skill as Score['failedSkills'][number] })), answers, attempt.id);
  const current = (await store.listAttempts(attempt.profileId)).find((x) => x.id === attempt.id);
  if (!current?.finishedAt) {
    await store.saveAttempt({ ...attempt, finishedAt: new Date(now).toISOString(), overall: score.overall, bySkill: score.bySkill, byArea: score.byArea, passed: score.passed });
    await store.endRun(attempt.id, 'done');
  }
  return score;
}
