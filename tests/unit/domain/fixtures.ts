// A small course and helpers for scripting learner histories on a fake clock.
// Arabic in steps is test data only (it exercises grading), not learner content.

import { buildIndex, type AnswerEvent, type ContentBundle, type ContentStep, type ExposureEvent, type LearnerEvent } from '@/domain';

export const H = 3_600_000;
export const D = 24 * H;
export const T0 = Date.parse('2026-01-05T09:00:00Z');
export const iso = (t: number) => new Date(t).toISOString();

const step = (s: ContentStep) => s;

export const bundle: ContentBundle = {
  units: [
    { id: 'U1', order: 1, prerequisites: { hard: [] }, lessons: [{ id: 'L1', status: 'available' }, { id: 'L2', status: 'available' }], assessments: ['A1'] },
    { id: 'U2', order: 2, prerequisites: { hard: ['U1'] }, lessons: [{ id: 'L3', status: 'available' }, { id: 'L4', status: 'awaiting_review' }], assessments: [] },
  ],
  lessons: [
    {
      id: 'L1',
      unit: 'U1',
      order: 1,
      objectives: [{ id: 'o1', skill: 'vocabulary' }, { id: 'o1b', skill: 'listening' }],
      introduces: { vocab: ['v.a'], sounds: ['s.x'] },
      steps: [
        step({ id: 'e1', type: 'explain', targets: ['v.a'] }),
        step({ id: 'c1', type: 'listen_choose', objective: 'o1b', targets: ['v.a'], facet: 'listen', payload: { options: [{ id: 'o1' }, { id: 'o2', errorTag: 'confuse_ab' }] }, answer: 'o1', feedback: { byError: { confuse_ab: { remediate: 'e1' } } } }),
        step({ id: 'c2', type: 'multiple_choice', objective: 'o1', targets: ['v.a'], facet: 'recognize', payload: { options: [{ id: 'o1' }, { id: 'o2', errorTag: 'confuse_ab' }] }, answer: 'o1' }),
        step({ id: 'c3', type: 'dictation', objective: 'o1', targets: ['v.a'], facet: 'spell', answer: 'بَابٌ', grading: { mode: 'ignore_harakat' } }),
        step({ id: 'mp', type: 'minimal_pair', objective: 'o1b', targets: ['s.x'], facet: 'listen', payload: { options: [{ id: 'p1' }, { id: 'p2', errorTag: 'x_vs_y' }] }, answer: 'p1' }),
        step({ id: 'sh', type: 'shadow', objective: 'o1b', targets: ['s.x'], facet: 'produce_spoken' }),
        step({ id: 'x1', type: 'listen_choose', objective: 'o1b', targets: ['v.a'], facet: 'listen', role: 'exit', payload: { options: [{ id: 'o1' }, { id: 'o2' }] }, answer: 'o1' }),
        step({ id: 'x2', type: 'multiple_choice', objective: 'o1', targets: ['s.x'], facet: 'recognize', role: 'exit', payload: { options: [{ id: 'p1' }, { id: 'p2', errorTag: 'x_vs_y' }] }, answer: 'p1' }),
      ],
      mastery: { minAccuracy: 0.85, minFacets: 2, requireDelayedRecall: true },
    },
    {
      id: 'L2',
      unit: 'U1',
      order: 2,
      objectives: [{ id: 'o2', skill: 'grammar' }],
      introduces: { vocab: ['v.b'] },
      steps: [
        step({ id: 'm1', type: 'match', objective: 'o2', targets: ['v.b', 'v.a'], facet: 'recognize', answer: { l1: 'r2', l2: 'r1' } }),
        step({ id: 'sb', type: 'sentence_build', objective: 'o2', targets: ['v.b'], facet: 'produce_written', payload: { tiles: ['هٰذَا', 'بَيْتٌ', 'هٰذِهِ'], distractorTags: { 'هٰذِهِ': 'demonstrative_gender' } }, answer: ['هٰذَا بَيْتٌ'] }),
        step({ id: 'g1', type: 'multiple_choice', objective: 'o2', targets: ['v.b'], facet: 'recognize', payload: { options: [{ id: 'a' }, { id: 'b' }] }, answer: 'a' }),
        step({ id: 'g2', type: 'fill_blank', objective: 'o2', targets: ['v.b'], facet: 'recall', answer: 'بَيْتٌ', grading: { mode: 'ignore_case_endings' } }),
      ],
    },
    {
      id: 'L3',
      unit: 'U2',
      order: 1,
      objectives: [{ id: 'o3', skill: 'reading' }],
      introduces: { vocab: ['v.c'] },
      steps: [step({ id: 'r1', type: 'multiple_choice', objective: 'o3', targets: ['v.c'], facet: 'recognize', payload: { options: [{ id: 'a' }] }, answer: 'a' })],
    },
  ],
  assessments: [
    {
      id: 'A1',
      type: 'checkpoint',
      scope: ['U1'],
      blueprint: [
        { skill: 'listening', count: 2, area: 'sounds' },
        { skill: 'vocabulary', count: 2 },
        { skill: 'grammar', count: 2 },
      ],
      passRule: { overall: 0.8, perSkillFloor: 0.7, retakeAfterHours: 24, areaFloors: { sounds: 0.95 } },
    },
  ],
  confusables: { 'v.a': ['v.b'], 'v.b': ['v.a'] },
};

export const index = buildIndex(bundle);

let n = 0;
/** A graded answer to step `stepId` at time `t`. Targets and facet come from the step. */
export function ans(t: number, stepId: string, correct: boolean, o: Partial<AnswerEvent> = {}): AnswerEvent {
  const s = index.step.get(stepId);
  if (!s) throw new Error(`no step ${stepId}`);
  return {
    kind: 'answer',
    id: `e${++n}`,
    at: iso(t),
    context: 'lesson',
    runId: 'run1',
    lessonId: s.lessonId,
    stepId,
    targets: s.step.targets ?? [],
    facet: s.step.facet,
    correct,
    hinted: false,
    latencyMs: 6_000,
    ...o,
  };
}

export function seen(t: number, lessonId: string, targets: string[], o: Partial<ExposureEvent> = {}): ExposureEvent {
  return { kind: 'exposure', id: `e${++n}`, at: iso(t), context: 'lesson', runId: 'run1', lessonId, targets, ...o };
}

/** L1 taken once at T0 with everything right: exit passed, v.a and s.x familiar. */
export function l1Done(t = T0, runId = 'run1'): LearnerEvent[] {
  const o = { runId };
  return [
    seen(t, 'L1', ['v.a', 's.x'], o),
    ans(t + 60_000, 'c1', true, o),
    ans(t + 120_000, 'c2', true, o),
    ans(t + 180_000, 'c3', true, o),
    ans(t + 240_000, 'mp', true, o),
    ans(t + 300_000, 'sh', true, { ...o, selfRating: 'good' }),
    ans(t + 360_000, 'x1', true, o),
    ans(t + 420_000, 'x2', true, o),
  ];
}
