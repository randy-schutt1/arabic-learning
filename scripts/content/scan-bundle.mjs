#!/usr/bin/env node
// Scans the static export (out/) after `next build` (requirement NFR-009, security.md § 3).
// Fails the build when the learner-facing files contain:
//   - draft-only content (a draft lesson or bank item's id or Arabic text), outside out/content/draft.json
//   - textbook material: source-note markers, PDF data or PDF file names
//   - the full Tanzil file (only the ayah fragments the build extracts may ship)

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripHarakat } from '../../src/lib/arabic.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, process.argv[2] ?? 'out');
const DRAFT_PATH = 'content/draft.json';

const FORBIDDEN = [
  { text: '[INFERENCE]', why: 'textbook source-notes text' },
  { text: 'Citation format', why: 'textbook source-notes text' },
  { text: '%PDF-', why: 'PDF data' },
  { text: 'Bayna_Yadayk', why: 'textbook PDF name' },
  { text: 'Madinah-Arabic-Reader', why: 'textbook PDF name' },
  { text: 'PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK', why: 'the full Tanzil Qur’an file' },
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Distinctive strings of draft-only items: their ids and their Arabic, both as written and without harakat. */
export function draftOnlyStrings(approved, draft) {
  const approvedText = JSON.stringify(approved);
  const approvedIds = new Set([...approved.lessons.map((l) => l.id), ...approved.vocab.map((v) => v.id), ...approved.grammar.map((g) => g.id), ...approved.sounds.map((s) => s.id)]);
  const out = new Set();
  const collectAr = (v) => {
    if (Array.isArray(v)) v.forEach(collectAr);
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'ar' && typeof x === 'string' && stripHarakat(x).replace(/\s/g, '').length >= 4 && !approvedText.includes(x)) out.add(x);
        else collectAr(x);
      }
    }
  };
  for (const kind of ['lessons', 'vocab', 'grammar', 'sounds']) {
    for (const item of draft[kind]) {
      if (approvedIds.has(item.id)) continue;
      // An awaiting lesson's id is listed in the learner bundle's unit index on purpose (to show "awaiting review").
      if (!approvedText.includes(`"${item.id}"`)) out.add(`"${item.id}"`);
      collectAr(item);
    }
  }
  return [...out];
}

export function scanExport(outDir, approved, draft) {
  const problems = [];
  const needles = draftOnlyStrings(approved, draft);
  for (const file of walk(outDir)) {
    const rel = relative(outDir, file).split(sep).join('/');
    if (/\.pdf$/i.test(rel)) problems.push(`${rel}: a PDF file is in the export`);
    if (!/\.(html|js|txt|json|css|rsc)$/.test(rel)) continue;
    const text = readFileSync(file, 'utf8');
    for (const f of FORBIDDEN) if (text.includes(f.text)) problems.push(`${rel}: contains ${f.why} ("${f.text}")`);
    if (rel === DRAFT_PATH) continue;
    for (const n of needles) if (text.includes(n)) problems.push(`${rel}: contains draft-only content ${n}`);
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!existsSync(OUT)) {
    console.error(`No ${OUT}. Run the build first.`);
    process.exit(1);
  }
  const approved = JSON.parse(readFileSync(join(ROOT, 'src', 'content', 'approved.generated.json'), 'utf8'));
  const draft = JSON.parse(readFileSync(join(ROOT, 'public', 'content', 'draft.json'), 'utf8'));
  const problems = scanExport(OUT, approved, draft);
  if (problems.length) {
    console.error(`Bundle scan failed: ${problems.length} problem${problems.length === 1 ? '' : 's'}`);
    problems.slice(0, 50).forEach((p) => console.error(`  ${p}`));
    process.exit(1);
  }
  console.log('Bundle scan OK: no draft-only content, textbook material or full Qur’an file in the learner files.');
}
