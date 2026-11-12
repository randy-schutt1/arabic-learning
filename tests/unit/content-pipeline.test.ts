import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContentDir, loadQuran } from '../../scripts/content/load.mjs';
import { compileSchema, validateContent } from '../../scripts/content/validate.mjs';
import { bundleContent } from '../../scripts/content/bundle.mjs';
import { scanExport } from '../../scripts/content/scan-bundle.mjs';
import { REVIEW_GATE } from '../../src/lib/review-rules.mjs';

// The good fixture is a two-unit course in which every check passes and one lesson
// (L1.T2.L01) is blocked only by a draft word. Each "bad" test plants one fault in a
// copy of it and asserts that the matching error code (and only that kind) appears.

type File = { path: string; data: any };
const schema = compileSchema(JSON.parse(readFileSync('content/schema/content.schema.json', 'utf8')));
const quran = loadQuran('content/quran');
const good = loadContentDir('tests/fixtures/content-good');

function fixture(): File[] {
  return structuredClone(good.files) as File[];
}
function file(files: File[], suffix: string): any {
  const f = files.find((x) => x.path.endsWith(suffix));
  if (!f) throw new Error(`no fixture file ending ${suffix}`);
  return f.data;
}
function lesson(files: File[], id: string): any {
  return file(files, `${id}.lesson.json`);
}
function vocab(files: File[], id: string): any {
  return file(files, 'banks/vocab.json').items.find((v: any) => v.id === id);
}
function codes(files: File[], q = quran): string[] {
  return [...new Set(validateContent(files, q, schema).map((e: any) => e.code))].sort();
}

describe('content validation: the good fixture', () => {
  it('has no errors and no parse errors', () => {
    expect(good.parseErrors).toEqual([]);
    expect(validateContent(fixture(), quran, schema)).toEqual([]);
  });

  it('the Tanzil text is intact and complete', () => {
    expect(quran.intact).toBe(true);
    expect(quran.ayahs.size).toBe(6236);
  });

  it('the real content folder is valid too', () => {
    const real = loadContentDir('content');
    expect(real.parseErrors).toEqual([]);
    expect(validateContent(real.files, quran, schema)).toEqual([]);
  });
});

describe('content validation: each planted fault is caught', () => {
  it('schema: a lesson without its mastery rule', () => {
    const f = fixture();
    delete lesson(f, 'L1.T1.L01').mastery;
    expect(codes(f)).toEqual(['schema']);
  });

  it('duplicate id', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L02').steps[3].id = 'ex.L1.T1.L02.01';
    expect(codes(f)).toEqual(['duplicate_id']);
  });

  it('a reference to something that does not exist', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L01').steps[5].targets = ['v.nothing'];
    expect(codes(f)).toContain('missing_ref');
  });

  it('a word used before the lesson that teaches it', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L01').recycles = ['v.kitab'];
    expect(codes(f)).toEqual(['used_before_taught']);
  });

  it('a word used in a step payload before it is taught', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L01').steps[5].payload.hintIds = ['v.qalam'];
    expect(codes(f)).toEqual(['used_before_taught']);
  });

  it('a grammar point taught before what it depends on', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L01').introduces.grammar = ['g.al.definite'];
    lesson(f, 'L1.T1.L02').introduces.grammar = ['g.tanwin.indef'];
    lesson(f, 'L1.T1.L02').recycles = ['v.bab'];
    expect(codes(f)).toContain('grammar_dependency_later');
  });

  it('a grammar dependency cycle', () => {
    const f = fixture();
    file(f, 'banks/grammar.json').items[0].dependsOn = ['g.al.definite'];
    expect(codes(f)).toContain('grammar_cycle');
  });

  it('a word introduced by two lessons', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L02').introduces.vocab = ['v.kitab', 'v.bab'];
    expect(codes(f)).toContain('introduced_twice');
  });

  it('introducedIn that disagrees with the lesson that introduces it', () => {
    const f = fixture();
    vocab(f, 'v.bab').introducedIn = 'L1.T1.L02';
    expect(codes(f)).toEqual(['introduced_in_mismatch']);
  });

  it('a lesson whose order disagrees with its unit', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L02').order = 1;
    expect(codes(f)).toEqual(['unit_mismatch']);
  });

  it('unvowelled Arabic', () => {
    const f = fixture();
    vocab(f, 'v.bayt').lemma.ar = 'بيت';
    expect(codes(f)).toEqual(['tashkil']);
  });

  it('ال together with tanwīn outside an error-tagged option', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L02').steps[2].payload.right[0].text.ar = 'الْبَابٌ';
    expect(codes(f)).toEqual(['grammar_lint']);
  });

  it('a sun letter after ال without shadda', () => {
    const f = fixture();
    file(f, 'banks/grammar.json').items[1].examples[1].ar = 'التَاجِرُ';
    expect(codes(f)).toEqual(['grammar_lint']);
  });

  it('an error-tagged option and a listed distractor may be wrong on purpose', () => {
    const f = fixture();
    expect(lesson(f, 'L1.T1.L02').steps[3].payload.options[0].text.ar).toBe('الْبَابٌ');
    expect(lesson(f, 'L1.T1.L02').steps[4].payload.distractors).toEqual(['الْكِتَابٌ']);
    expect(codes(f)).toEqual([]);
  });

  it('tanwīn on a word the content marks as a diptote (curriculum D11, DUR1 L22–23)', () => {
    const withDiptotes = () => {
      const f = fixture();
      file(f, 'banks/vocab.json').items.push(
        { id: 'v.masjid', lemma: { ar: 'مَسْجِدٌ', en: 'a mosque' }, plural: { ar: 'مَسَاجِدُ', en: 'mosques' }, pluralDeclension: 'diptote', pos: 'noun', gloss: ['mosque'], review: { status: 'approved' } },
        { id: 'v.zaynab', lemma: { ar: 'زَيْنَبُ', en: 'Zaynab' }, declension: 'diptote', pos: 'proper_noun', gloss: ['Zaynab'], review: { status: 'approved' } },
      );
      return f;
    };
    const examples = (f: File[]) => file(f, 'banks/grammar.json').items[0].examples;
    const ok = withDiptotes();
    examples(ok)[0].ar = 'مَسَاجِدُ';
    examples(ok)[1].ar = 'وَزَيْنَبُ';
    expect(codes(ok)).toEqual([]);
    const plural = withDiptotes();
    examples(plural)[0].ar = 'مَسَاجِدٌ';
    expect(codes(plural)).toEqual(['diptote_tanwin']);
    const name = withDiptotes();
    examples(name)[1].ar = 'وَزَيْنَبٌ';
    expect(codes(name)).toEqual(['diptote_tanwin']);
    const onPurpose = withDiptotes();
    lesson(onPurpose, 'L1.T1.L02').steps[3].payload.options[0].text.ar = 'مَسَاجِدٌ';
    expect(codes(onPurpose)).toEqual([]);
  });

  it('arBare that is not the vowelled text without harakat', () => {
    const f = fixture();
    vocab(f, 'v.bab').lemma.arBare = 'بيت';
    expect(codes(f)).toEqual(['ar_bare_mismatch']);
  });

  it('Qur’anic text typed by hand that differs from Tanzil (even by an invisible tatweel)', () => {
    const f = fixture();
    lesson(f, 'L1.T2.L01').steps[1].payload.text = 'ذَٰلِكَ ٱلْكِتَٰبُ';
    expect(codes(f)).toEqual(['quran_text_mismatch']);
  });

  it('an ayah that does not exist, or words outside the ayah', () => {
    const f = fixture();
    lesson(f, 'L1.T2.L01').steps[1].payload.ref = '2:999';
    expect(codes(f)).toEqual(['quran_ref']);
    const g = fixture();
    lesson(g, 'L1.T2.L01').steps[1].payload.words = [1, 40];
    expect(codes(g)).toEqual(['quran_ref']);
    const h = fixture();
    vocab(h, 'v.kitab').quran.exampleRefs = ['115:1'];
    expect(codes(h)).toEqual(['quran_ref']);
  });

  it('Qur’anic content without the quranic_citation review flag', () => {
    const f = fixture();
    lesson(f, 'L1.T2.L01').steps[1].review.flags = [];
    expect(codes(f)).toEqual(['quran_flag_missing']);
  });

  it('a file that is not valid JSON', () => {
    const dir = mkdtempSync(join(tmpdir(), 'content-'));
    writeFileSync(join(dir, 'broken.json'), '{ "kind": "unit", ');
    const loaded = loadContentDir(dir);
    expect(loaded.parseErrors.map((e: any) => e.code)).toEqual(['json_parse']);
  });

  it('a changed Tanzil file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'quran-'));
    copyFileSync('content/quran/sources.json', join(dir, 'sources.json'));
    const text = readFileSync('content/quran/quran-uthmani.txt', 'utf8').replace('1|2|ٱلْحَمْدُ', '1|2|الْحَمْدُ');
    writeFileSync(join(dir, 'quran-uthmani.txt'), text);
    const changed = loadQuran(dir);
    expect(changed.intact).toBe(false);
    expect(codes(fixture(), changed)).toEqual(['quran_text_changed']);
  });
});

describe('bundles', () => {
  const { approved, draft, report } = bundleContent(fixture(), quran);

  it('only fully approved lessons are playable; a lesson using a draft word waits for review', () => {
    expect(approved.lessons.map((l: any) => l.id)).toEqual(['L1.T1.L01', 'L1.T1.L02']);
    expect(report.awaitingReview).toEqual({ 'L1.T2.L01': ['v.qalam'] });
    const t2 = approved.units.find((u: any) => u.id === 'L1.T2');
    expect(t2.lessons).toEqual([{ id: 'L1.T2.L01', status: 'awaiting_review' }]);
  });

  it('the learner bundle contains no draft item at all', () => {
    const text = JSON.stringify(approved);
    expect(text).not.toContain('v.qalam');
    expect(text).not.toContain('قَلَمٌ');
    expect(approved.vocab.map((v: any) => v.id).sort()).toEqual(['v.bab', 'v.bayt', 'v.kitab']);
  });

  it('a lesson whose own review is not approved is not playable', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L02').review = { status: 'teacher_review' };
    expect(bundleContent(f, quran).approved.lessons.map((l: any) => l.id)).toEqual(['L1.T1.L01']);
  });

  it('a step returned by the teacher blocks its lesson', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L02').steps[2].review = { status: 'draft', notes: 'returned' };
    const b = bundleContent(f, quran);
    expect(b.report.awaitingReview['L1.T1.L02']).toEqual(['ex.L1.T1.L02.01']);
  });

  it('with the review gate off, every lesson but a retired one is playable, and the report still lists what is not approved', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L02').review = { status: 'retired' };
    const open = bundleContent(f, quran, { gate: false });
    expect(open.approved.lessons.map((l: any) => l.id)).toEqual(['L1.T1.L01', 'L1.T2.L01']);
    expect(open.approved.units.find((u: any) => u.id === 'L1.T2').lessons).toEqual([{ id: 'L1.T2.L01', status: 'available' }]);
    expect(open.approved.vocab.map((v: any) => v.id)).toContain('v.qalam');
    expect(open.report.awaitingReview['L1.T2.L01']).toEqual(['v.qalam']);
    expect(open.report.reviewGate).toBe(false);
  });

  it('the shipped setting (owner, 2026-11-12) has the gate off, so the real learner build holds every lesson', () => {
    expect(REVIEW_GATE).toBe(false);
    const real = loadContentDir('content').files;
    const all = real.filter((x: any) => x.data.kind === 'lesson').map((x: any) => x.data.id).sort();
    expect(bundleContent(real, quran, { gate: REVIEW_GATE }).approved.lessons.map((l: any) => l.id).sort()).toEqual(all);
  });

  it('learner copies drop source citations and reviewer notes', () => {
    const f = fixture();
    lesson(f, 'L1.T1.L01').sources = [{ book: 'MAR1', locator: 'Lesson 1, p.3' }];
    lesson(f, 'L1.T1.L01').review = { status: 'approved', notes: 'checked by teacher' };
    const text = JSON.stringify(bundleContent(f, quran).approved);
    expect(text).not.toContain('MAR1');
    expect(text).not.toContain('checked by teacher');
  });

  it('Qur’anic text in bundles comes from Tanzil, with credit', () => {
    const step = draft.lessons.find((l: any) => l.id === 'L1.T2.L01').steps[1];
    expect(step.payload.text).toBe('ذَٰلِكَ ٱلْكِتَـٰبُ');
    expect(step.payload.credit).toContain('tanzil.net');
  });
});

describe('bundle scan of the export', () => {
  const { approved, draft } = bundleContent(fixture(), quran);
  const makeOut = (files: Record<string, string>) => {
    const dir = mkdtempSync(join(tmpdir(), 'out-'));
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(join(dir, name, '..'), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  };

  it('passes a clean export, including draft content in its own file', () => {
    const out = makeOut({ 'index.html': '<html>ok</html>', '_next/static/app.js': JSON.stringify(approved), 'content/draft.json': JSON.stringify(draft) });
    expect(scanExport(out, approved, draft)).toEqual([]);
  });

  it('fails when draft-only content leaks into the app code', () => {
    const out = makeOut({ '_next/static/chunk.js': `x=${JSON.stringify(draft.vocab)}` });
    const problems = scanExport(out, approved, draft);
    expect(problems.some((p: string) => p.includes('v.qalam'))).toBe(true);
  });

  it('fails on textbook material or the full Qur’an file', () => {
    expect(scanExport(makeOut({ 'a.js': '%PDF-1.7' }), approved, draft)).toHaveLength(1);
    expect(scanExport(makeOut({ 'notes.txt': 'a claim [INFERENCE]' }), approved, draft)).toHaveLength(1);
    expect(scanExport(makeOut({ 'q.txt': '# PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK' }), approved, draft)).toHaveLength(1);
    expect(scanExport(makeOut({ 'book.pdf': 'x' }), approved, draft)).toHaveLength(1);
  });
});
