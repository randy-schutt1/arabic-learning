import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContentDir, loadQuran } from '../../scripts/content/load.mjs';
import { compileSchema, validateContent } from '../../scripts/content/validate.mjs';
import { bundleContent } from '../../scripts/content/bundle.mjs';
import { reviewHash } from '../../scripts/content/review-hash.mjs';
import { applyReviews, indexItems } from '../../scripts/reviews/apply.mjs';

// M7: the teacher's decisions reach the content only through these rules (FR-071–FR-073), and
// only approved content reaches learners (FR-061, UAT 5).

type Any = any;
const quran = loadQuran('content/quran');
const schema = compileSchema(JSON.parse(readFileSync('content/schema/content.schema.json', 'utf8')));
const realFiles = loadContentDir('content').files;
const fresh = () => structuredClone(realFiles) as Any[];
const validate = (files: Any[]) => validateContent(files, quran, schema);

let seq = 0;
function decide(files: Any[], itemId: string, extra: Record<string, unknown> = {}) {
  const found = indexItems(files).get(itemId)!;
  seq += 1;
  return {
    seq,
    id: `d-${String(seq).padStart(5, '0')}`,
    item_id: itemId,
    item_kind: found.kind,
    item_hash: reviewHash(found.get()),
    content_version: 'test',
    decision: 'approve',
    edit: null,
    note: null,
    bulk: false,
    reviewer: 'Ustadh Test',
    decided_at: '2026-11-12T18:00:00Z',
    ...extra,
  };
}
const item = (files: Any[], id: string) => indexItems(files).get(id)!.get();
const playable = (files: Any[]) => bundleContent(files, quran).approved.lessons.map((l: Any) => l.id);
const blockersOf = (lessonId: string) => (bundleContent(realFiles, quran).report.awaitingReview[lessonId] ?? []) as string[];
const playableNow = playable(realFiles);

describe('applying the teacher’s decisions', () => {
  it('approve sets the status, the reviewer, the date and the decision id', () => {
    const files = fresh();
    const d = decide(files, 'v.misr');
    const out = applyReviews(files, [d], { validate });
    expect(out.applied).toHaveLength(1);
    expect(item(files, 'v.misr').review).toMatchObject({ status: 'approved', reviewedBy: 'Ustadh Test', reviewedAt: '2026-11-12', decisionId: d.id, needsTeacherReview: false });
    expect(out.touched).toEqual(['banks/vocab.L1.json']);
  });

  it('return keeps the item a draft and records the teacher’s note', () => {
    const files = fresh();
    applyReviews(files, [decide(files, 'v.suri', { decision: 'return', note: 'Use the other spelling.' })], { validate });
    expect(item(files, 'v.suri').review).toMatchObject({ status: 'draft', needsTeacherReview: true, notes: 'Returned by Ustadh Test on 2026-11-12: Use the other spelling.' });
  });

  it('approve with edit changes only that text, normalised, and keeps the content valid', () => {
    const files = fresh();
    const out = applyReviews(files, [decide(files, 'v.misr', { decision: 'approve_edit', edit: { 'lemma.en': 'Egypt (the country)', 'gloss.0': 'Egypt' } })], { validate });
    expect(out.applied[0].changes).toEqual([{ path: 'lemma.en', before: 'Egypt', after: 'Egypt (the country)' }]);
    expect(item(files, 'v.misr').lemma).toEqual({ ar: 'مِصْرُ', en: 'Egypt (the country)' });
  });

  it('an edit that breaks the content’s checks is undone and reported; the next decision still applies', () => {
    const files = fresh();
    const original = structuredClone(item(files, 'v.suri'));
    const bad = decide(files, 'v.suri', { decision: 'approve_edit', edit: { 'lemma.ar': 'سوريا' } }); // unvowelled
    const good = decide(files, 'v.misr');
    const out = applyReviews(files, [bad, good], { validate });
    expect(out.skipped.map((s: Any) => s.reason).join()).toMatch(/\[tashkil\]/);
    expect(item(files, 'v.suri')).toEqual(original);
    expect(item(files, 'v.misr').review.status).toBe('approved');
  });

  it('an edit can only change text fields that exist', () => {
    const files = fresh();
    for (const edit of [{ id: 'v.other' }, { 'review.status': 'approved' }, { introducedIn: 'L1.F1.L01' }, { 'lemma.nothing.ar': 'x' }]) {
      const out = applyReviews(files, [decide(files, 'v.amrika', { decision: 'approve_edit', edit })], { validate });
      expect(out.applied, JSON.stringify(edit)).toEqual([]);
    }
    expect(item(files, 'v.amrika').review.status).toBe('draft');
  });

  it('never applies a decision to an item that changed after the teacher saw it', () => {
    const files = fresh();
    const d = decide(files, 'v.pakistan');
    item(files, 'v.pakistan').lemma.en = 'Pakistan (changed by the author)';
    const out = applyReviews(files, [d], { validate });
    expect(out.applied).toEqual([]);
    expect(out.skipped[0].reason).toMatch(/changed since the teacher saw it/);
  });

  it('a lesson’s approval covers its steps: changing any step makes it stale', () => {
    const files = fresh();
    const d = decide(files, 'L1.F1.L01');
    item(files, 'L1.F1.L01').steps.find((s: Any) => s.id === 'ex.L1.F1.L01.04').prompt.en = 'Changed after review';
    expect(applyReviews(files, [d], { validate }).applied).toEqual([]);
  });

  it('the newest decision on an item counts, and a pull run twice changes nothing more', () => {
    const files = fresh();
    const first = decide(files, 'g.nisba', { decision: 'return', note: 'Check the example.' });
    const second = decide(files, 'g.nisba');
    expect(applyReviews(files, [second, first], { validate }).applied.map((a: Any) => a.decision.id)).toEqual([second.id]);
    const again = applyReviews(files, [first, second], { validate });
    expect(again.applied).toEqual([]);
    expect(again.touched).toEqual([]);
  });

  it('“approve the rest” never approves a Qur’anic, religious or Tajweed item (FR-073)', () => {
    const files = fresh();
    item(files, 'g.pausal').review.flags = ['tajweed'];
    const bulk = decide(files, 'g.pausal', { bulk: true });
    expect(applyReviews(files, [bulk], { validate }).skipped[0].reason).toMatch(/needs an approval of its own/);
    expect(item(files, 'g.pausal').review.status).toBe('draft');
    const explicit = decide(files, 'g.pausal');
    expect(applyReviews(files, [explicit], { validate }).applied).toHaveLength(1);
  });

  it('refuses a decision for an unknown item or the wrong kind', () => {
    const files = fresh();
    const d = decide(files, 'v.misr');
    expect(applyReviews(files, [{ ...d, item_id: 'v.nothing' }], { validate }).skipped[0].reason).toMatch(/no such item/);
    expect(applyReviews(files, [{ ...d, item_kind: 'grammar' }], { validate }).skipped[0].reason).toMatch(/not a grammar/);
  });
});

describe('from decisions to the learner build', () => {
  it('a lesson reaches learners only when it and every item it uses are approved', () => {
    const files = fresh();
    const blockers = blockersOf('L1.F2.L07');
    expect(blockers).toEqual(['L1.F2.L07', 'g.al.sunmoon', 'g.hamzat.wasl', 'g.pausal']);
    applyReviews(files, blockers.slice(0, -1).map((id) => decide(files, id)), { validate });
    expect(playable(files)).toEqual(playableNow);
    applyReviews(files, [decide(files, 'g.pausal')], { validate });
    expect(playable(files).sort()).toEqual([...playableNow, 'L1.F2.L07'].sort());
  });

  it('L1.F1.L01 is in the learner build, approved by the teacher (pulled 2026-11-11)', () => {
    expect(playableNow).toContain('L1.F1.L01');
    expect(blockersOf('L1.F1.L01')).toEqual([]);
  });

  it('a returned item keeps its lesson out of the learner build', () => {
    const files = fresh();
    const blockers = blockersOf('L1.F2.L07');
    applyReviews(files, blockers.map((id) => decide(files, id, id === 'g.pausal' ? { decision: 'return', note: 'Explain waqf more simply.' } : {})), { validate });
    expect(playable(files)).not.toContain('L1.F2.L07');
    expect(bundleContent(files, quran).report.awaitingReview['L1.F2.L07']).toEqual(['g.pausal']);
  });

  it('approving all three pilots makes all three playable, and the learner bundle then passes the draft scan inputs', () => {
    const files = fresh();
    const all = [...new Set(['L1.F1.L01', 'L1.F2.L07', 'L1.U01.L05'].flatMap(blockersOf))];
    const out = applyReviews(files, all.map((id) => decide(files, id)), { validate });
    expect(out.skipped).toEqual([]);
    expect(playable(files).sort()).toEqual(['L1.F1.L01', 'L1.F2.L07', 'L1.U01.L05']);
    expect(validate(files)).toEqual([]);
  });
});
