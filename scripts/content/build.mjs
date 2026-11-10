#!/usr/bin/env node
// Validates content/ and writes the two bundles.
//
//   node scripts/content/build.mjs          validate + write bundles (fails on any error)
//   node scripts/content/build.mjs --check  validate only
//
// Outputs (generated, gitignored):
//   src/content/approved.generated.json   imported by the app: approved, playable content only
//   public/content/draft.json             everything, for draft preview and teacher review only;
//                                         fetched at runtime, never imported into the app's code

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentDir, loadQuran } from './load.mjs';
import { compileSchema, validateContent } from './validate.mjs';
import { bundleContent } from './bundle.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CONTENT = join(ROOT, 'content');
const checkOnly = process.argv.includes('--check');

const { files, parseErrors } = loadContentDir(CONTENT);
const quran = loadQuran(join(CONTENT, 'quran'));
const schema = JSON.parse(readFileSync(join(CONTENT, 'schema', 'content.schema.json'), 'utf8'));
const errors = [...parseErrors, ...validateContent(files, quran, compileSchema(schema))];

if (errors.length) {
  console.error(`Content check failed: ${errors.length} problem${errors.length === 1 ? '' : 's'}`);
  for (const e of errors) console.error(`  content/${e.file}  [${e.code}]  ${e.message}`);
  process.exit(1);
}

const { approved, draft, report } = bundleContent(files, quran);
const awaiting = Object.keys(report.awaitingReview).length;
console.log(
  `Content OK: ${files.length} files, ${report.lessons} lessons (${report.playable} playable, ${awaiting} awaiting teacher review), ` +
    `${report.bankItems} bank items (${report.approvedBankItems} approved)`,
);
if (checkOnly) process.exit(0);

mkdirSync(join(ROOT, 'src', 'content'), { recursive: true });
mkdirSync(join(ROOT, 'public', 'content'), { recursive: true });
writeFileSync(join(ROOT, 'src', 'content', 'approved.generated.json'), `${JSON.stringify(approved)}\n`);
writeFileSync(join(ROOT, 'public', 'content', 'draft.json'), `${JSON.stringify(draft)}\n`);
writeFileSync(join(ROOT, 'src', 'content', 'review-report.generated.json'), `${JSON.stringify(report, null, 2)}\n`);
