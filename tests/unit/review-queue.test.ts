import { describe, expect, it } from 'vitest';
import { loadContentDir, loadQuran } from '../../scripts/content/load.mjs';
import { bundleContent } from '../../scripts/content/bundle.mjs';
import { buildQueue, currentDecisions, restOfLesson, type Decision } from '../../src/features/review/queue';
import { editableFields } from '../../src/lib/review-rules.mjs';
import type { Bundle } from '../../src/content/types';

// The Review screen's queue (M7, FR-070, FR-073) must hold exactly what keeps lessons from learners.

type Any = any;
const quran = loadQuran('content/quran');
const built = () => bundleContent(structuredClone(loadContentDir('content').files), quran);

describe('the review queue', () => {
  it('holds exactly the items the build says keep each lesson from learners', () => {
    const { draft, report } = built();
    const groups = buildQueue(draft as Bundle);
    const queued = new Set(groups.flatMap((g) => g.items.map((i) => i.id)));
    expect(queued).toEqual(new Set(Object.values(report.awaitingReview as Record<string, string[]>).flat()));
    // Every lesson still awaiting review has its group, in course order (F1.L01 was approved on 2026-11-11).
    expect(groups.map((g) => g.lessonId)).toEqual(Object.keys(report.awaitingReview));
    expect(groups.map((g) => g.lessonId)).not.toContain('L1.F1.L01');
    for (const g of groups) {
      expect(g.items.at(-1)!.kind).toBe('lesson');
      for (const i of g.items) expect(i.hash).toMatch(/^[0-9a-f]{32}$/);
    }
  });

  it('“approve the rest” never includes an item that needs its own approval, or one already decided', () => {
    const { draft } = built();
    const b = draft as Any;
    b.vocab.find((v: Any) => v.id === 'v.misri').review.flags = ['religious_content'];
    b.grammar.find((g: Any) => g.id === 'g.nisba').review.flags = ['quranic_citation'];
    const group = buildQueue(b).find((g) => g.lessonId === 'L1.U01.L05')!;
    const decided = new Map<string, Decision>([['v.misr', { item_id: 'v.misr' } as Decision]]);
    const rest = restOfLesson(group, decided).map((i) => i.id);
    expect(rest).not.toContain('v.misri');
    expect(rest).not.toContain('g.nisba');
    expect(rest).not.toContain('v.misr');
    expect(rest).toContain('v.suri');
    expect(group.items.find((i) => i.id === 'v.misri')!.explicit).toBe(true);
  });

  it('a decision on an older version of an item does not count', () => {
    const groups = buildQueue(built().draft as Bundle);
    const item = groups[0].items[0];
    const old = { item_id: item.id, item_hash: '0'.repeat(32) } as Decision;
    const now = { item_id: item.id, item_hash: item.hash } as Decision;
    expect(currentDecisions(groups, [old]).has(item.id)).toBe(false);
    expect(currentDecisions(groups, [old, now]).get(item.id)).toBe(now);
  });

  it('offers only text fields to edit: never ids, review records, sources or structure', () => {
    const { draft } = built();
    const misr = (draft as Any).vocab.find((v: Any) => v.id === 'v.misr');
    const paths = editableFields(misr).map((f) => f.path);
    expect(paths).toEqual(expect.arrayContaining(['lemma.ar', 'lemma.en', 'gloss.0', 'lemma.translit']));
    for (const p of paths) expect(p).not.toMatch(/^(id|review|sources|introducedIn|pos|gender|declension)/);
  });
});
