import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assessmentState,
  passedAssessmentIds,
  type AttemptRecord,
  buildRemediationPack,
  buildReviewSession,
  drawAssessment,
  dueCards,
  exitPassedAt,
  facetUnlocked,
  fsrsRating,
  gradeStep,
  itemMastery,
  lessonMastery,
  lessonStatus,
  masteryDetail,
  nextAction,
  nextLesson,
  objectiveMastery,
  overdueItems,
  packClearedAt,
  pickReviewStep,
  remediationTriggers,
  replayMemory,
  retakeAllowedAt,
  retentionCheckItems,
  retentionChecksDue,
  scoreAssessment,
  unitComplete,
  unitMastered,
  weakestObjectives,
  type Attempt,
  type GateContext,
  type LearnerEvent,
} from '@/domain';
import { ans, bundle, D, H, index, iso, l1Done, seen, T0 } from './fixtures';

const step = (id: string) => index.step.get(id)!.step;
const ctxAt = (events: LearnerEvent[], now: number, extra: Partial<GateContext> = {}): GateContext => ({
  index,
  memory: replayMemory(events, index),
  events,
  now,
  passedAssessments: new Set(),
  overdueItems: 0,
  ...extra,
});
const at = (t: number, correct: boolean, facet: Attempt['facet'] = 'recognize'): Attempt => ({ at: t, correct, facet, context: 'review', stepId: 's', runId: 'r' });

// ── § 4.1 grading and FSRS ratings ─────────────────────────────────────────
describe('grading (§ 4.1)', () => {
  it('choice steps: the chosen option decides, and a wrong option yields its error tag', () => {
    expect(gradeStep(step('c1'), { choice: 'o1' })).toEqual({ graded: true, correct: true, errorTag: undefined });
    expect(gradeStep(step('c1'), { choice: 'o2' })).toEqual({ graded: true, correct: false, errorTag: 'confuse_ab' });
  });

  it('typed answers use the step grading mode through the Arabic module', () => {
    expect(gradeStep(step('c3'), { text: 'باب' }).correct).toBe(true); // ignore_harakat
    expect(gradeStep(step('c3'), { text: 'بيت' }).correct).toBe(false);
    expect(gradeStep(step('g2'), { text: 'بَيْتُ' }).correct).toBe(true); // ignore_case_endings
  });

  it('tile answers must be built exactly, and a distractor tile yields its tag', () => {
    expect(gradeStep(step('sb'), { tiles: ['هٰذَا', 'بَيْتٌ'] }).correct).toBe(true);
    expect(gradeStep(step('sb'), { tiles: ['هٰذِهِ', 'بَيْتٌ'] })).toEqual({ graded: true, correct: false, errorTag: 'demonstrative_gender' });
  });

  it('match needs every pair right; explain is not graded; self-graded steps use the self rating', () => {
    expect(gradeStep(step('m1'), { pairs: { l1: 'r2', l2: 'r1' } }).correct).toBe(true);
    expect(gradeStep(step('m1'), { pairs: { l1: 'r1', l2: 'r2' } }).correct).toBe(false);
    expect(gradeStep(step('e1'), { choice: 'x' }).graded).toBe(false);
    expect(gradeStep(step('sh'), { selfRating: 'again' }).correct).toBe(false);
  });

  it('a response that does not fit the step type is a programming error, not a wrong answer', () => {
    expect(() => gradeStep(step('c1'), { text: 'x' })).toThrow(/does not fit/);
  });

  it('FSRS rating: wrong = Again; hint or retry = Hard; fast choice = Easy; otherwise Good; self rating wins', () => {
    expect(fsrsRating({ correct: false, hinted: false, latencyMs: 1000 })).toBe('again');
    expect(fsrsRating({ correct: true, hinted: true, latencyMs: 1000, stepType: 'multiple_choice' })).toBe('hard');
    expect(fsrsRating({ correct: true, hinted: false, retried: true, latencyMs: 1000 })).toBe('hard');
    expect(fsrsRating({ correct: true, hinted: false, latencyMs: 1000, stepType: 'multiple_choice' })).toBe('easy');
    expect(fsrsRating({ correct: true, hinted: false, latencyMs: 1000, stepType: 'dictation' })).toBe('good');
    expect(fsrsRating({ correct: true, hinted: false, latencyMs: 9000, stepType: 'multiple_choice' })).toBe('good');
    expect(fsrsRating({ correct: true, hinted: false, latencyMs: 1000, selfRating: 'hard' })).toBe('hard');
  });
});

describe('memory replay (§ 4.1)', () => {
  it('keeps one FSRS card per item and facet, and is deterministic', () => {
    const events = l1Done();
    const a = replayMemory(events, index);
    const b = replayMemory([...events].reverse(), index);
    expect(Object.keys(a.get('v.a')!.cards).sort()).toEqual(['listen', 'recognize', 'spell']);
    expect(JSON.stringify([...a])).toBe(JSON.stringify([...b]));
  });

  it('a wrong answer brings the card back sooner than a right one', () => {
    const base = l1Done();
    const later = T0 + 3 * D;
    const right = replayMemory([...base, ans(later, 'c2', true)], index).get('v.a')!.cards.recognize!.due.getTime();
    const wrong = replayMemory([...base, ans(later, 'c2', false)], index).get('v.a')!.cards.recognize!.due.getTime();
    expect(wrong).toBeLessThan(right);
  });

  it('draft-preview answers never count (FR-062)', () => {
    const m = replayMemory([ans(T0, 'c1', true, { context: 'preview' })], index);
    expect(m.size).toBe(0);
  });
});

// ── § 4.2 mastery states ──────────────────────────────────────────────────
describe('mastery states (§ 4.2)', () => {
  const base = { availableFacets: 3, exposedAt: T0, exitPassedAt: T0 };

  it('0 New, 1 Introduced, 2 Learning', () => {
    expect(masteryDetail({ attempts: [], availableFacets: 3 }, T0).level).toBe(0);
    expect(masteryDetail({ attempts: [], ...base }, T0).level).toBe(1);
    expect(masteryDetail({ attempts: [at(T0, false)], ...base }, T0).level).toBe(1);
    expect(masteryDetail({ attempts: [at(T0, true)], ...base }, T0).level).toBe(2);
  });

  it('3 Familiar needs ≥ 85% of the last 6, ≥ 2 facets, and at least 3 attempts', () => {
    const three = [at(T0, true, 'listen'), at(T0 + 1, true, 'recognize'), at(T0 + 2, true, 'recognize')];
    expect(masteryDetail({ attempts: three, ...base, exitPassedAt: undefined }, T0 + 3).level).toBe(3);
    expect(masteryDetail({ attempts: three.slice(0, 2), ...base, exitPassedAt: undefined }, T0 + 3).level).toBe(2);
    const oneFacet = [at(T0, true), at(T0 + 1, true), at(T0 + 2, true)];
    expect(masteryDetail({ attempts: oneFacet, ...base, exitPassedAt: undefined }, T0 + 3).level).toBe(2);
    // 5 of 6 = 83% < 85%
    const fiveOfSix = [at(T0, false, 'listen'), ...[1, 2, 3, 4, 5].map((i) => at(T0 + i, true, i % 2 ? 'listen' : 'recognize'))];
    expect(masteryDetail({ attempts: fiveOfSix, ...base, exitPassedAt: undefined }, T0 + 9).level).toBe(2);
  });

  it('the facet requirement is capped by the facets the content offers for the item', () => {
    const oneFacet = [at(T0, true), at(T0 + 1, true), at(T0 + 2, true)];
    expect(masteryDetail({ attempts: oneFacet, ...base, availableFacets: 1, exitPassedAt: undefined }, T0 + 3).level).toBe(3);
  });

  it('4 Mastered needs a correct answer ≥ 48 h after first exposure and a passed exit check', () => {
    const early = [at(T0, true, 'listen'), at(T0 + 1, true, 'recognize'), at(T0 + 2, true, 'recognize')];
    const at47 = [...early, at(T0 + 47 * H, true)];
    const at49 = [...early, at(T0 + 49 * H, true)];
    expect(masteryDetail({ attempts: at47, ...base }, T0 + 50 * H).level).toBe(3);
    expect(masteryDetail({ attempts: at49, ...base }, T0 + 50 * H).level).toBe(4);
    expect(masteryDetail({ attempts: at49, ...base, exitPassedAt: undefined }, T0 + 50 * H).level).toBe(3);
  });

  it('5 Retained needs a correct answer after a gap ≥ 21 days', () => {
    const mastered = [at(T0, true, 'listen'), at(T0 + 1, true, 'recognize'), at(T0 + 2, true, 'recognize'), at(T0 + 49 * H, true)];
    const after20 = [...mastered, at(T0 + 49 * H + 20 * D, true)];
    const after21 = [...mastered, at(T0 + 49 * H + 21 * D, true)];
    expect(masteryDetail({ attempts: after20, ...base }, T0 + 60 * D).level).toBe(4);
    expect(masteryDetail({ attempts: after21, ...base }, T0 + 60 * D).level).toBe(5);
  });

  it('a miss after mastery demotes to 3 (never below), and needs new evidence ≥ 48 h after the miss', () => {
    const mastered = [at(T0, true, 'listen'), at(T0 + 1, true, 'recognize'), at(T0 + 2, true, 'recognize'), at(T0 + 49 * H, true)];
    const miss = T0 + 10 * D;
    const missed = [...mastered, at(miss, false), at(miss + H, true), at(miss + 2 * H, true)];
    expect(masteryDetail({ attempts: missed, ...base }, miss + 3 * H).level).toBe(3);
    expect(masteryDetail({ attempts: [...missed, at(miss + 24 * H, true)], ...base }, miss + 25 * H).level).toBe(3);
    expect(masteryDetail({ attempts: [...missed, at(miss + 49 * H, true)], ...base }, miss + 50 * H).level).toBe(4);
    // Even with accuracy below 85%, an item that was mastered stays at 3, not 2.
    const twoMisses = [...mastered, at(miss, false), at(miss + H, false)];
    expect(masteryDetail({ attempts: twoMisses, ...base }, miss + 2 * H).level).toBe(3);
  });

  it('evaluates only what had happened by `now`', () => {
    const mastered = [at(T0, true, 'listen'), at(T0 + 1, true, 'recognize'), at(T0 + 2, true, 'recognize'), at(T0 + 49 * H, true)];
    expect(masteryDetail({ attempts: mastered, ...base }, T0 + 10).level).toBe(3);
  });
});

describe('lesson exit check and lesson mastery (§ 3, § 4.2)', () => {
  it('passes only in a run where every exit step is right the first time', () => {
    const l1 = index.lesson.get('L1')!;
    const firstRun = [ans(T0, 'x1', false), ans(T0 + 1000, 'x1', true), ans(T0 + 2000, 'x2', true)];
    expect(exitPassedAt(l1, firstRun)).toBeUndefined();
    const secondRun = [ans(T0 + D, 'x1', true, { runId: 'run2' }), ans(T0 + D + 1000, 'x2', true, { runId: 'run2' })];
    expect(exitPassedAt(l1, [...firstRun, ...secondRun])).toBe(T0 + D + 1000);
  });

  it('a lesson without marked exit steps uses its last three graded steps', () => {
    const l2 = index.lesson.get('L2')!;
    const events = [ans(T0, 'sb', true), ans(T0 + 1, 'g1', true), ans(T0 + 2, 'g2', true)];
    expect(exitPassedAt(l2, events)).toBe(T0 + 2);
  });

  it('familiar after one good run; mastered only after delayed recall on every objective', () => {
    const events = l1Done();
    expect(lessonMastery('L1', ctxAt(events, T0 + H))).toMatchObject({ familiar: true, mastered: false, exitPassed: true });
    expect(itemMastery('v.a', ctxAt(events, T0 + H)).level).toBe(3);
    const review = T0 + 3 * D;
    const later = [...events, ans(review, 'c2', true, { context: 'review', runId: 'rev' }), ans(review + 1, 'c1', true, { context: 'review', runId: 'rev' }), ans(review + 2, 'x2', true, { context: 'review', runId: 'rev' })];
    const c = ctxAt(later, review + H);
    expect(itemMastery('v.a', c).level).toBe(4);
    expect(objectiveMastery('o1', c).level).toBe(4);
    expect(objectiveMastery('o1b', c).level).toBe(4);
    expect(lessonMastery('L1', c).mastered).toBe(true);
  });
});

// ── § 4.3 gating ──────────────────────────────────────────────────────────
describe('gating (§ 4.3)', () => {
  it('the next lesson in a unit opens when the previous one is Familiar, and says why until then', () => {
    expect(lessonStatus('L1', ctxAt([], T0))).toEqual({ status: 'available' });
    expect(lessonStatus('L2', ctxAt([], T0))).toEqual({ status: 'locked', reason: { kind: 'previous_lesson', needs: 'L1' } });
    expect(lessonStatus('L2', ctxAt(l1Done(), T0 + H))).toEqual({ status: 'available' });
    expect(lessonStatus('L1', ctxAt(l1Done(), T0 + H)).status).toBe('familiar');
  });

  it('a unit opens only when the units it depends on are complete, assessments included (the Foundations gate)', () => {
    const allU1 = [...l1Done(), ans(T0 + H, 'sb', true, { runId: 'r2' }), ans(T0 + H + 1, 'g1', true, { runId: 'r2' }), ans(T0 + H + 2, 'g2', true, { runId: 'r2' }), ans(T0 + H + 3, 'm1', true, { runId: 'r2' })];
    const now = T0 + 2 * H;
    expect(lessonMastery('L2', ctxAt(allU1, now)).familiar).toBe(true);
    expect(lessonStatus('L3', ctxAt(allU1, now))).toEqual({ status: 'locked', reason: { kind: 'unit_locked', needs: 'U1' } });
    expect(unitComplete('U1', ctxAt(allU1, now))).toBe(false);
    const passed = ctxAt(allU1, now, { passedAssessments: new Set(['A1']) });
    expect(unitComplete('U1', passed)).toBe(true);
    expect(lessonStatus('L3', passed)).toEqual({ status: 'available' });
    expect(unitMastered('U1', passed)).toBe(false);
  });

  it('content awaiting teacher review is never playable', () => {
    expect(lessonStatus('L4', ctxAt([], T0)).status).toBe('awaiting_review');
  });

  it('review debt above 60 pauses lessons not yet started, but never one in progress', () => {
    const debt = ctxAt([], T0, { overdueItems: 61 });
    expect(lessonStatus('L1', debt)).toEqual({ status: 'locked', reason: { kind: 'review_debt' } });
    expect(lessonStatus('L1', ctxAt([], T0, { overdueItems: 60 })).status).toBe('available');
    const started = ctxAt([ans(T0, 'c1', true)], T0 + 1, { overdueItems: 61 });
    expect(lessonStatus('L1', started).status).toBe('in_progress');
    expect(lessonStatus('L1', ctxAt([], T0, { overdueItems: 31, mode: 'child' })).status).toBe('locked');
  });

  it('the next lesson offered is the one in progress, else the first available', () => {
    expect(nextLesson(ctxAt([], T0))).toBe('L1');
    expect(nextLesson(ctxAt(l1Done(), T0 + H))).toBe('L2');
  });
});

// ── § 5 assessments ───────────────────────────────────────────────────────
describe('assessments (§ 5)', () => {
  const a1 = index.assessment.get('A1')!;

  it('draws by blueprint, deterministically for a seed', () => {
    const d1 = drawAssessment(a1, index, 'seed-1');
    expect(drawAssessment(a1, index, 'seed-1')).toEqual(d1);
    const skills = d1.items.map((i) => index.step.get(i.stepId)!.skill);
    expect(skills.filter((s) => s === 'listening')).toHaveLength(2);
    expect(skills.filter((s) => s === 'vocabulary')).toHaveLength(2);
    expect(new Set(d1.items.map((i) => i.stepId)).size).toBe(d1.items.length);
    expect(d1.items.filter((i) => i.skill === 'listening').every((i) => i.area === 'sounds')).toBe(true);
  });

  it('a retake avoids the previous items when the pool allows, and reports any shortfall', () => {
    const first = drawAssessment(a1, index, 's1');
    const retake = drawAssessment(a1, index, 's2', first.items.map((i) => i.stepId));
    const listeningBefore = first.items.filter((i) => i.skill === 'listening').map((i) => i.stepId);
    const listeningAgain = retake.items.filter((i) => i.skill === 'listening').map((i) => i.stepId);
    expect(listeningAgain.some((id) => !listeningBefore.includes(id))).toBe(true);
    const grammarPool = [...index.step.values()].filter((s) => s.skill === 'grammar').length;
    const big = { ...a1, blueprint: [{ skill: 'grammar' as const, count: grammarPool + 2 }] };
    expect(drawAssessment(big, index, 's').shortfall).toEqual([{ row: 0, wanted: grammarPool + 2, got: grammarPool }]);
  });

  it('passes at ≥ 80% overall, ≥ 70% per skill and every area floor; an unanswered item is wrong', () => {
    const drawn = [
      { stepId: 'c1', skill: 'listening' as const, area: 'sounds' },
      { stepId: 'mp', skill: 'listening' as const, area: 'sounds' },
      { stepId: 'c2', skill: 'vocabulary' as const },
      { stepId: 'c3', skill: 'vocabulary' as const },
      { stepId: 'g1', skill: 'grammar' as const },
    ];
    const run = (wrong: string[], skip: string[] = []) =>
      drawn.filter((d) => !skip.includes(d.stepId)).map((d, i) => ans(T0 + i, d.stepId, !wrong.includes(d.stepId), { context: 'assessment', runId: 'att1' }));
    expect(scoreAssessment(a1, drawn, run([]), 'att1')).toMatchObject({ overall: 1, passed: true });
    const soundMiss = scoreAssessment(a1, drawn, run(['mp']), 'att1');
    expect(soundMiss).toMatchObject({ overall: 0.8, passed: false, failedAreas: ['sounds'], failedSkills: ['listening'] });
    const unanswered = scoreAssessment(a1, drawn, run([], ['g1']), 'att1');
    expect(unanswered.failedSkills).toEqual(['grammar']);
    // Answers from another attempt don't count.
    expect(scoreAssessment(a1, drawn, run([]), 'att2').overall).toBe(0);
  });

  it('a test is locked until its unit is familiar, then open; an unfinished attempt resumes; a fail waits 24 h; any pass is final', () => {
    const at = (id: string, extra: Partial<AttemptRecord> = {}): AttemptRecord => ({ id, assessmentId: 'A1', startedAt: iso(T0), ...extra });
    expect(assessmentState(a1, false, [], T0)).toEqual({ status: 'locked' });
    expect(assessmentState(a1, true, [], T0)).toEqual({ status: 'open' });
    expect(assessmentState(a1, true, [at('t1')], T0)).toEqual({ status: 'in_progress', attemptId: 't1' });
    const failed = at('t1', { finishedAt: iso(T0 + H), passed: false });
    expect(assessmentState(a1, true, [failed], T0 + 2 * H)).toEqual({ status: 'wait', retakeAt: T0 + 25 * H, attemptId: 't1' });
    // A fail's wrong answers are evidence too, and can drop the unit below familiar: the wait shows first,
    // and after it the test stays locked until the lessons are familiar again.
    expect(assessmentState(a1, false, [failed], T0 + 2 * H)).toEqual({ status: 'wait', retakeAt: T0 + 25 * H, attemptId: 't1' });
    expect(assessmentState(a1, false, [failed], T0 + 25 * H)).toEqual({ status: 'locked' });
    expect(assessmentState(a1, true, [failed], T0 + 25 * H)).toEqual({ status: 'open', lastAttemptId: 't1' });
    const passed = at('t2', { startedAt: iso(T0 + 26 * H), finishedAt: iso(T0 + 27 * H), passed: true });
    // A pass stays a pass, even if the unit's lessons later slip below familiar.
    expect(assessmentState(a1, false, [failed, passed], T0 + 28 * H)).toEqual({ status: 'passed', attemptId: 't2' });
    // Another test's attempts don't count.
    expect(assessmentState(a1, true, [{ ...passed, assessmentId: 'B1' }], T0)).toEqual({ status: 'open' });
    expect([...passedAssessmentIds([failed, passed, { ...failed, id: 't3', assessmentId: 'B1' }])]).toEqual(['A1']);
  });

  it('a failed attempt can be retaken after 24 hours', () => {
    expect(retakeAllowedAt(a1, T0)).toBe(T0 + 24 * H);
    expect(retakeAllowedAt({ ...a1, passRule: undefined }, T0)).toBe(T0 + 24 * H);
  });

  it('without its own pass rule, a test uses the defaults: 80% overall and 70% in every skill', () => {
    const plain = { ...a1, passRule: undefined };
    // 10 items: 8 right overall, but grammar 2 of 3 (67%) is under the 70% floor.
    const drawn = [
      ...['c1', 'mp', 'x1', 'sh'].map((id) => ({ stepId: id, skill: 'listening' as const })),
      ...['c2', 'c3', 'x2'].map((id) => ({ stepId: id, skill: 'vocabulary' as const })),
      ...['g1', 'g2', 'sb'].map((id) => ({ stepId: id, skill: 'grammar' as const })),
    ];
    const answers = (items: typeof drawn, wrong: string[]) => items.map((d, i) => ans(T0 + i, d.stepId, !wrong.includes(d.stepId), { context: 'assessment', runId: 'p' }));
    // Skill floor: 80% overall, but grammar at 2/3 (67%) is under 70%.
    expect(scoreAssessment(plain, drawn, answers(drawn, ['sb', 'x1']), 'p')).toMatchObject({ overall: 0.8, passed: false, failedSkills: ['grammar'] });
    // 90% overall, every skill ≥ 75%: passes.
    expect(scoreAssessment(plain, drawn, answers(drawn, ['c1']), 'p')).toMatchObject({ overall: 0.9, passed: true, failedSkills: [] });
    // Overall: every skill at 3/4 (75%, above the floor), but 75% overall is under 80%.
    const eight = [...['c1', 'mp', 'x1', 'sh'].map((id) => ({ stepId: id, skill: 'listening' as const })), ...['c2', 'c3', 'x2', 'g1'].map((id) => ({ stepId: id, skill: 'vocabulary' as const }))];
    expect(scoreAssessment(plain, eight, answers(eight, ['c1', 'c2']), 'p')).toMatchObject({ overall: 0.75, passed: false, failedSkills: [] });
  });
});

// ── § 6 remediation ───────────────────────────────────────────────────────
describe('remediation (§ 6)', () => {
  const wrongC1 = (t: number) => ans(t, 'c1', false, { errorTag: 'confuse_ab' });

  it('three of the same error tag within 7 days create a pack; two, or three spread over 8 days, do not', () => {
    expect(remediationTriggers([wrongC1(T0), wrongC1(T0 + H), wrongC1(T0 + 2 * H)], T0 + 3 * H, [])).toEqual(['confuse_ab']);
    expect(remediationTriggers([wrongC1(T0), wrongC1(T0 + H)], T0 + 3 * H, [])).toEqual([]);
    expect(remediationTriggers([wrongC1(T0), wrongC1(T0 + 4 * D), wrongC1(T0 + 8 * D)], T0 + 8 * D, [])).toEqual([]);
  });

  it('no second pack while one is active, and errors before a pack are not counted again', () => {
    const errors = [wrongC1(T0), wrongC1(T0 + H), wrongC1(T0 + 2 * H)];
    expect(remediationTriggers(errors, T0 + 3 * H, [{ tag: 'confuse_ab', createdAt: T0 + 2 * H + 1 }])).toEqual([]);
    expect(remediationTriggers(errors, T0 + 3 * H, [{ tag: 'confuse_ab', createdAt: T0 + 2 * H + 1, clearedAt: T0 + 2 * H + 2 }])).toEqual([]);
  });

  it('a failed assessment skill creates a skill pack', () => {
    expect(remediationTriggers([], T0, [], ['grammar'])).toEqual(['skill:grammar']);
  });

  it('a pack has a re-teach explain, targeted items and a separate exit item', () => {
    const pack = buildRemediationPack('confuse_ab', index, ['L1', 'L2'], 'seed', T0)!;
    expect(pack.explainStepId).toBe('e1');
    expect(pack.itemStepIds.length).toBeGreaterThan(0);
    expect(pack.itemStepIds).not.toContain(pack.exitStepId);
    for (const id of [...pack.itemStepIds, pack.exitStepId]) expect(index.step.get(id)!.step.targets).toContain('v.a');
    expect(buildRemediationPack('never_seen_tag', index, ['L1'], 'seed', T0)).toBeUndefined();
  });

  it('a sound confusion runs minimal_pair → shadow → read_aloud first (§ 6.4)', () => {
    const pack = buildRemediationPack('x_vs_y', index, ['L1'], 'seed', T0)!;
    const types = [...pack.itemStepIds, pack.exitStepId].map((id) => index.step.get(id)!.step.type);
    expect(types[0]).toBe('minimal_pair');
    expect(types.indexOf('shadow')).toBeGreaterThan(types.indexOf('minimal_pair'));
  });

  it('a pack clears only with a correct exit answer in the pack’s own run', () => {
    const pack = buildRemediationPack('confuse_ab', index, ['L1'], 'seed', T0)!;
    const elsewhere = ans(T0 + H, pack.exitStepId, true, { context: 'review', runId: 'rev' });
    expect(packClearedAt(pack, [elsewhere])).toBeUndefined();
    const inPack = ans(T0 + 2 * H, pack.exitStepId, true, { context: 'remediation', runId: pack.id });
    expect(packClearedAt(pack, [elsewhere, inPack])).toBe(T0 + 2 * H);
  });
});

// ── Sessions and the next action ──────────────────────────────────────────
describe('review sessions and Today (§ 4.1, § 5, § 6.3, FR-010, FR-034)', () => {
  it('facets unlock in tiers: listen/recognize first, recall/spell at 2, spoken production at 3', () => {
    expect(facetUnlocked('listen', 1)).toBe(true);
    expect(facetUnlocked('spell', 1)).toBe(false);
    expect(facetUnlocked('spell', 2)).toBe(true);
    expect(facetUnlocked('produce_spoken', 2)).toBe(false);
    expect(facetUnlocked('produce_spoken', 3)).toBe(true);
  });

  it('due cards come from the FSRS schedule, most overdue first, only for unlocked facets', () => {
    const events = l1Done();
    const memory = replayMemory(events, index);
    const ctx = ctxAt(events, T0 + 30 * D);
    const due = dueCards(memory, (id) => itemMastery(id, ctx).level, T0 + 30 * D);
    expect(due.length).toBeGreaterThan(0);
    expect(due.map((d) => d.due)).toEqual([...due.map((d) => d.due)].sort((a, b) => a - b));
    expect(overdueItems(due)).toBe(2);
    expect(dueCards(memory, () => 1, T0 + 30 * D).every((d) => ['listen', 'recognize', 'analyze'].includes(d.facet))).toBe(true);
    expect(dueCards(memory, () => 3, T0 + H)).toEqual([]);
  });

  it('a session fits the daily goal, pulls in learned confusables, and never repeats an item back to back', () => {
    const due = Array.from({ length: 40 }, (_, i) => ({ itemId: i < 20 ? 'v.a' : `v.z${i}`, facet: i % 2 ? ('listen' as const) : ('recognize' as const), due: T0 + i }));
    const session = buildReviewSession(due, 5, 'seed', new Map(), () => undefined);
    expect(session).toHaveLength(20); // 5 minutes at 15 s per item
    const withConfusable = buildReviewSession([{ itemId: 'v.a', facet: 'listen', due: T0 }], 5, 'seed', index.confusables, (id) => (id === 'v.b' ? { itemId: 'v.b', facet: 'recognize', due: T0 + D } : undefined));
    expect(withConfusable.map((d) => d.itemId).sort()).toEqual(['v.a', 'v.b']);
    const mixed = buildReviewSession(
      [
        { itemId: 'a', facet: 'listen', due: 1 },
        { itemId: 'a', facet: 'recognize', due: 2 },
        { itemId: 'b', facet: 'listen', due: 3 },
        { itemId: 'b', facet: 'recognize', due: 4 },
      ],
      5,
      'x',
      new Map(),
      () => undefined,
    );
    for (let i = 1; i < mixed.length; i++) expect(mixed[i].itemId).not.toBe(mixed[i - 1].itemId);
  });

  it('retention checks fall due 7, 21 and 60 days after unit mastery, each once, with up to 5 mastered items', () => {
    expect(retentionChecksDue(T0, T0 + 6 * D, new Set())).toEqual([]);
    expect(retentionChecksDue(T0, T0 + 7 * D, new Set())).toEqual([7]);
    expect(retentionChecksDue(T0, T0 + 61 * D, new Set([7]))).toEqual([21, 60]);
    const memory = replayMemory(l1Done(), index);
    expect(retentionCheckItems(['v.a', 's.x', 'v.b'], memory, (id) => (id === 'v.b' ? 2 : 4))).toEqual(['v.a', 's.x']);
  });

  it('review uses a step from a lesson already seen, in the right facet, least recently used first', () => {
    const seenL1 = new Set(['L1']);
    expect(pickReviewStep('v.a', 'listen', index, seenL1, new Map([['c1', T0 + 5]]), 's')).toBe('x1');
    expect(pickReviewStep('v.a', 'spell', index, seenL1, new Map(), 's')).toBe('c3');
    expect(pickReviewStep('v.b', 'recognize', index, seenL1, new Map(), 's')).toBeUndefined();
  });

  it('Today: due reviews first, then active remediation, then the next lesson', () => {
    expect(nextAction({ dueItems: 3, activePackId: 'p', nextLessonId: 'L2' })).toEqual({ kind: 'review', count: 3 });
    expect(nextAction({ dueItems: 0, activePackId: 'p', nextLessonId: 'L2' })).toEqual({ kind: 'remediation', packId: 'p' });
    expect(nextAction({ dueItems: 0, nextLessonId: 'L2' })).toEqual({ kind: 'lesson', lessonId: 'L2' });
    expect(nextAction({ dueItems: 0 })).toEqual({ kind: 'done' });
    // An open unit test comes after reviews and remediation, before the next lesson.
    expect(nextAction({ dueItems: 0, assessmentId: 'A1', nextLessonId: 'L3' })).toEqual({ kind: 'assessment', assessmentId: 'A1' });
    expect(nextAction({ dueItems: 2, assessmentId: 'A1' })).toEqual({ kind: 'review', count: 2 });
    expect(nextAction({ dueItems: 0, activePackId: 'p', assessmentId: 'A1' })).toEqual({ kind: 'remediation', packId: 'p' });
  });

  it('the three weakest objectives still short of Mastered, lowest accuracy first', () => {
    const objs = [
      { id: 'a', level: 2 as const, accuracy: 0.5 },
      { id: 'b', level: 3 as const, accuracy: 0.9 },
      { id: 'c', level: 4 as const, accuracy: 0.2 },
      { id: 'd', level: 1 as const, accuracy: 0 },
      { id: 'e', level: 2 as const, accuracy: 0.6 },
    ];
    expect(weakestObjectives(objs)).toEqual(['d', 'a', 'e']);
  });
});

// ── Purity (CLAUDE.md): no clock, no randomness, no storage in the rules ───
describe('purity of src/domain', () => {
  it('no file reads the clock, a random source, storage or the network', () => {
    const dir = join(process.cwd(), 'src', 'domain');
    for (const f of readdirSync(dir)) {
      const code = readFileSync(join(dir, f), 'utf8').replace(/\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/Date\.now\(|new Date\(\)|Math\.random|localStorage|indexedDB|fetch\(|window\.|document\./);
    }
  });

  it('the fixture course is internally consistent', () => {
    expect(bundle.lessons.flatMap((l) => l.steps).length).toBe(index.step.size);
    expect(seen(T0, 'L1', ['v.a']).kind).toBe('exposure');
  });
});
