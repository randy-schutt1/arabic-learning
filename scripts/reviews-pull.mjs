#!/usr/bin/env node
// Brings the teacher's review decisions into content/ (requirements FR-072). It never commits:
// the owner reads the diff and commits it, and only that commit changes what learners see.
//
//   npm run reviews:pull                 read decisions from the Supabase project (your own login,
//                                        `supabase db query --linked`; no key is stored), apply them
//   npm run reviews:pull -- --dry-run    show what would change, write nothing
//   npm run reviews:pull -- --from FILE  read decisions from a JSON file instead (an array of rows)
//
// The rules (scripts/reviews/apply.mjs): the newest decision per item counts; a decision applies
// only while the item is exactly as the teacher saw it; "approve the rest" never covers a
// Qur'anic, religious or Tajweed item; every change must leave the content valid.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentDir, loadQuran } from './content/load.mjs';
import { compileSchema, validateContent } from './content/validate.mjs';
import { applyReviews } from './reviews/apply.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = join(ROOT, 'content');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const fromFile = args.includes('--from') ? args[args.indexOf('--from') + 1] : null;

const SQL = `select coalesce(jsonb_agg(to_jsonb(r) order by r.seq), '[]'::jsonb)::text as decisions from arabic_learning.content_reviews r`;

/** The decisions array wherever it sits in the CLI's answer (its wrapper isn't documented). */
function findDecisions(value) {
  if (Array.isArray(value) && value.every((v) => v && typeof v === 'object' && 'item_id' in v)) return value;
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      return findDecisions(JSON.parse(value));
    } catch {
      return null;
    }
  }
  if (value && typeof value === 'object') {
    if ('decisions' in value) return findDecisions(value.decisions);
    for (const v of Object.values(value)) {
      const found = findDecisions(v);
      if (found) return found;
    }
  }
  return null;
}

function readDecisions() {
  if (fromFile) return JSON.parse(readFileSync(fromFile, 'utf8'));
  const run = spawnSync('supabase', ['db', 'query', '--linked', '--output-format', 'json', SQL], { cwd: ROOT, encoding: 'utf8' });
  if (run.error || run.status !== 0) {
    console.error('Could not read the decisions with `supabase db query --linked`.');
    console.error('Is the Supabase CLI logged in, and this folder linked (supabase link --project-ref …)?');
    if (run.stderr) console.error(run.stderr.split('\n').slice(0, 5).join('\n'));
    process.exit(1);
  }
  let parsed = run.stdout;
  try {
    parsed = JSON.parse(run.stdout);
  } catch {
    /* text output: searched as it is */
  }
  const decisions = findDecisions(parsed);
  if (!decisions) {
    console.error('The CLI answered, but no list of decisions was found in its output.');
    process.exit(1);
  }
  return decisions;
}

const decisions = readDecisions();
const { files } = loadContentDir(CONTENT);
const quran = loadQuran(join(CONTENT, 'quran'));
const schema = compileSchema(JSON.parse(readFileSync(join(CONTENT, 'schema', 'content.schema.json'), 'utf8')));
const { applied, skipped, touched } = applyReviews(files, decisions, { validate: (f) => validateContent(f, quran, schema) });

console.log(`${decisions.length} decision${decisions.length === 1 ? '' : 's'} in all: ${applied.length} to apply, ${skipped.filter((s) => s.quiet).length} already applied or replaced.`);
for (const a of applied) {
  const d = a.decision;
  const what = d.decision === 'return' ? `RETURNED: ${d.note}` : d.decision === 'approve_edit' ? 'approved with edits' : d.bulk ? 'approved (with the rest of its lesson)' : 'approved';
  console.log(`  ${d.item_id.padEnd(22)} ${what}  (${d.reviewer}, ${String(d.decided_at).slice(0, 10)})`);
  for (const c of a.changes) console.log(`      ${c.path}: ${JSON.stringify(c.before)} → ${JSON.stringify(c.after)}`);
}
const loud = skipped.filter((s) => !s.quiet);
if (loud.length) {
  console.log(`\nNot applied (${loud.length}):`);
  for (const s of loud) console.log(`  ${s.decision.item_id.padEnd(22)} ${s.reason}`);
}
if (applied.some((a) => a.changes.some((c) => c.path.endsWith('ar')))) {
  console.log('\nSome Arabic changed: run `node scripts/gen-audio.mjs` to make its audio (until then it plays in the device voice).');
}

if (dryRun || !touched.length) {
  console.log(dryRun ? '\nDry run: nothing written.' : '\nNothing to write.');
  process.exit(loud.length ? 1 : 0);
}
for (const f of files.filter((x) => touched.includes(x.path))) writeFileSync(join(CONTENT, f.path), `${JSON.stringify(f.data, null, 2)}\n`);
console.log(`\nWrote ${touched.length} file${touched.length === 1 ? '' : 's'}:`);
spawnSync('git', ['diff', '--stat', '--', 'content'], { cwd: ROOT, stdio: 'inherit' });
console.log('\nRead the changes with `git diff content/`, run `npm run check`, then commit them. Nothing is applied until you commit.');
process.exit(loud.length ? 1 : 0);
