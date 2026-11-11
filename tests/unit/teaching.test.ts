import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exitSteps, isGraded, TEACHING_STEPS } from '../../src/domain/content-index';
import { gradeStep } from '../../src/domain/grading';
import { startQueue, advance } from '../../src/features/lesson/queue';
import { loadContentDir, loadQuran } from '../../scripts/content/load.mjs';
import { compileSchema, validateContent } from '../../scripts/content/validate.mjs';
import { bundleContent } from '../../scripts/content/bundle.mjs';
import { collectSpoken } from '../../scripts/audio/collect.mjs';
import { bankOf } from '../../src/features/teaching/bank';
import { morePoints, paragraphs, watchOutOrder } from '../../src/features/teaching/teaching';

// The teaching layer (curriculum 05 § 9, approved 2026-11-11): learn cards are teaching, never
// graded (T1), and nothing is tested before it has been taught (T5).

type Any = any;
const quran = loadQuran('content/quran');
const schema = compileSchema(JSON.parse(readFileSync('content/schema/content.schema.json', 'utf8')));
const good = loadContentDir('tests/fixtures/content-good');
const fixture = () => structuredClone(good.files) as Any[];
const lesson = (files: Any[], id: string) => files.find((f) => f.path.endsWith(`${id}.lesson.json`))!.data;
const codes = (files: Any[]) => [...new Set(validateContent(files, quran, schema).map((e: Any) => e.code))].sort();

const learn = (id: string, target: string) => ({ id, type: 'learn', targets: [target] });

describe('a learn card is teaching, not a test (T1)', () => {
  it('is ungraded, like explain and dialogue', () => {
    expect([...TEACHING_STEPS].sort()).toEqual(['dialogue', 'explain', 'learn']);
    expect(isGraded({ id: 'x', type: 'learn', targets: ['v.bayt'] } as Any)).toBe(false);
    expect(gradeStep({ id: 'x', type: 'learn', targets: ['v.bayt'] } as Any, { choice: 'o1' } as Any)).toEqual({ graded: false, correct: false });
  });

  it('is never part of an exit check, and never comes back as a repeat', () => {
    const l: Any = { id: 'L', steps: [learn('s1', 'v.bayt'), { id: 's2', type: 'multiple_choice', targets: ['v.bayt'], answer: 'o1' }, learn('s3', 'v.bab')] };
    expect(exitSteps(l).map((s: Any) => s.id)).toEqual(['s2']);
    let q = startQueue(l, 0);
    q = advance(q, l, false);
    expect(q.repeated).toEqual([]);
  });
});

describe('nothing is tested before it is taught (T5, code taught_before_tested)', () => {
  it('the good fixture and the real content pass', () => {
    expect(validateContent(fixture(), quran, schema)).toEqual([]);
    expect(validateContent(loadContentDir('content').files, quran, schema)).toEqual([]);
  });

  it('a word tested before its learn card stops the build', () => {
    const f = fixture();
    const l = lesson(f, 'L1.T1.L01');
    const i = l.steps.findIndex((s: Any) => s.type === 'learn' && s.targets.includes('v.bab'));
    const [card] = l.steps.splice(i, 1);
    l.steps.push(card);
    expect(codes(f)).toEqual(['taught_before_tested']);
  });

  it('a word with no learn card at all stops the build', () => {
    const f = fixture();
    const l = lesson(f, 'L1.T1.L01');
    l.steps = l.steps.filter((s: Any) => s.type !== 'learn' || !s.targets.includes('v.bayt'));
    expect(codes(f)).toEqual(['taught_before_tested']);
  });

  it('a grammar point tested before its explain card stops the build', () => {
    const f = fixture();
    const l = lesson(f, 'L1.T1.L02');
    const i = l.steps.findIndex((s: Any) => s.type === 'explain');
    const [card] = l.steps.splice(i, 1);
    l.steps.push(card);
    expect(codes(f)).toEqual(['taught_before_tested']);
  });

  it('a learn card must present exactly one word, phrase or letter', () => {
    const f = fixture();
    const l = lesson(f, 'L1.T1.L01');
    l.steps.unshift({ id: 'ex.L1.T1.L01.90', type: 'learn', targets: ['g.al.definite'] });
    expect(codes(f)).toContain('taught_before_tested');
  });
});

describe('fuller teaching (T2, T6) and its audio', () => {
  const draft = bundleContent(loadContentDir('content').files, quran).draft;
  const bank = bankOf(draft);

  it('every grammar point in the content has a short card (≤ 40 words) and a full explanation (≤ 150 words)', () => {
    const words = (t?: string) => (t ?? '').split(/\s+/).filter(Boolean).length;
    for (const g of draft.grammar) {
      expect(words(g.explanation.short), g.id).toBeLessThanOrEqual(40);
      expect(words(g.explanation.full), g.id).toBeGreaterThan(0);
      expect(words(g.explanation.full), g.id).toBeLessThanOrEqual(150);
      expect(paragraphs(g.explanation.full).length, g.id).toBeGreaterThan(1);
    }
  });

  it('"More" offers the grammar points an explain card teaches', () => {
    const card = draft.lessons.find((l: Any) => l.id === 'L1.F2.L07').steps[0];
    expect(morePoints(card.targets, bank).map((g) => g.id)).toEqual(['g.al.sunmoon']);
    expect(morePoints(['v.misr', 'g.nothing'], bank)).toEqual([]);
    // Only grammar points open under "More", even if a word somehow carries an explanation.
    const odd = new Map([['v.odd', { id: 'v.odd', kind: 'vocab', explanation: { full: 'x' }, commonErrors: [{ tag: 't', wrong: 'a', right: 'b', why: 'c' }] }]]) as Any;
    expect(morePoints(['v.odd'], odd)).toEqual([]);
  });

  it('a re-teach puts the “Watch out” for the learner’s own mistake first (T6)', () => {
    const nisba = bank.get('g.nisba')!;
    expect(watchOutOrder(nisba).map((e) => e.tag)).toEqual(['nisba_gender', 'country_vs_nisba']);
    expect(watchOutOrder(nisba, 'country_vs_nisba').map((e) => e.tag)).toEqual(['country_vs_nisba', 'nisba_gender']);
  });

  it('table cells and grammar examples are spoken, so they get audio', () => {
    const spoken = collectSpoken(draft);
    expect(spoken.get('كِتَابْ')?.uses.join()).toContain('g.pausal table');
    expect(spoken.get('أَمْرِيكِيَّةٌ')?.uses.join()).toContain('g.nisba table');
  });
});
