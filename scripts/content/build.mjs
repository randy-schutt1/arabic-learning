#!/usr/bin/env node
// Validates content/ and writes the two bundles.
//
//   node scripts/content/build.mjs          validate + write bundles (fails on any error)
//   node scripts/content/build.mjs --check  validate only
//
// Outputs (generated, gitignored):
//   src/content/approved.generated.json   imported by the app: the playable content (approved only
//                                         while the review gate is on; see REVIEW_GATE)
//   public/content/draft.json             everything, for draft preview and teacher review only;
//                                         fetched at runtime, never imported into the app's code

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentDir, loadQuran } from './load.mjs';
import { compileSchema, validateContent } from './validate.mjs';
import { bundleContent } from './bundle.mjs';
import { attachAudio, audioCoverage, checkAudio } from './audio-check.mjs';
import { loadManifest } from '../audio/manifest.mjs';
import { collectSpoken } from '../audio/collect.mjs';
import { buildQuranGuard, quranTextsIn } from '../audio/quran-guard.mjs';
import { REVIEW_GATE } from '../../src/lib/review-rules.mjs';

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

const bundles = bundleContent(files, quran, { gate: REVIEW_GATE });

// Audio (M6): the manifest is checked like content, then each spoken text gets its clip.
const manifest = loadManifest(join(CONTENT, 'audio', 'audio.manifest.json'));
const readPublic = (rel) => (existsSync(join(ROOT, 'public', rel)) ? readFileSync(join(ROOT, 'public', rel)) : null);
const audioErrors = checkAudio(manifest, { readFile: readPublic, quranicReason: buildQuranGuard(quran, quranTextsIn(bundles.draft)) });
if (audioErrors.length) {
  console.error(`Audio check failed: ${audioErrors.length} problem${audioErrors.length === 1 ? '' : 's'}`);
  for (const e of audioErrors) console.error(`  ${e.file}  [${e.code}]  ${e.message}`);
  process.exit(1);
}
const approved = attachAudio(bundles.approved, manifest);
const draft = attachAudio(bundles.draft, manifest);
const { report } = bundles;
const cover = audioCoverage(collectSpoken(bundles.draft), manifest);
const awaiting = Object.keys(report.awaitingReview).length;
console.log(
  `Content OK: ${files.length} files, ${report.lessons} lessons (${report.playable} playable, ` +
    `${REVIEW_GATE ? `${awaiting} awaiting review` : `review gate off; ${awaiting} not yet approved`}), ` +
    `${report.bankItems} bank items (${report.approvedBankItems} approved)`,
);
console.log(`Audio OK: ${cover.withClip} of ${cover.spoken} spoken texts have a clip in all ${cover.voices} voices (or a recording); the rest use the device's Arabic voice`);
if (checkOnly) process.exit(0);

mkdirSync(join(ROOT, 'src', 'content'), { recursive: true });
mkdirSync(join(ROOT, 'public', 'content'), { recursive: true });
writeFileSync(join(ROOT, 'src', 'content', 'approved.generated.json'), `${JSON.stringify(approved)}\n`);
writeFileSync(join(ROOT, 'public', 'content', 'draft.json'), `${JSON.stringify(draft)}\n`);
writeFileSync(join(ROOT, 'src', 'content', 'review-report.generated.json'), `${JSON.stringify(report, null, 2)}\n`);
