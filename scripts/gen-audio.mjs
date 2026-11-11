#!/usr/bin/env node
// Generated audio for the course (milestone M6). Local only: the key never reaches the app.
//
//   node scripts/gen-audio.mjs --voices            list the provider's Arabic voices
//   node scripts/gen-audio.mjs --samples           the same 10 words in 3 voices → audio-samples/index.html
//   node scripts/gen-audio.mjs --offer-voices      offer the 3 sample voices to learners (A, B, C, as on the sample page)
//   node scripts/gen-audio.mjs --dry-run           what a run would make, and how many characters (no key needed)
//   node scripts/gen-audio.mjs                     make the clips that are missing, in every voice offered
//   node scripts/gen-audio.mjs --prune             delete files in public/audio/ that nothing uses
//
// Needs TTS_PROVIDER=google and TTS_API_KEY in .env.local. The key is sent in a request header
// and is never printed. Qur'anic text is never sent (scripts/audio/quran-guard.mjs).
// Every clip is saved, and the manifest rewritten, the moment it is made: a run that stops
// loses nothing, and running again carries on.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentDir, loadQuran } from './content/load.mjs';
import { bundleContent } from './content/bundle.mjs';
import { collectSpoken } from './audio/collect.mjs';
import { buildQuranGuard, quranTextsIn } from './audio/quran-guard.mjs';
import { loadManifest, saveManifest, voiceId } from './audio/manifest.mjs';
import { generateClips, planClips, unusedFiles } from './audio/generate.mjs';
import { googleProvider, pickSampleVoices } from './audio/google.mjs';
import { blindOrder, LETTERS, sampleFile, samplePage } from './audio/samples.mjs';
import { spokenText } from '../src/lib/arabic.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const MANIFEST = join(ROOT, 'content', 'audio', 'audio.manifest.json');
const SAMPLES = join(ROOT, 'content', 'audio', 'samples.json');
const SAMPLE_DIR = join(ROOT, 'audio-samples');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);

function env() {
  const path = join(ROOT, '.env.local');
  const out = {};
  if (existsSync(path)) {
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
  return { ...out, ...Object.fromEntries(['TTS_PROVIDER', 'TTS_API_KEY'].filter((k) => process.env[k]).map((k) => [k, process.env[k]])) };
}

function provider() {
  const e = env();
  if (!e.TTS_API_KEY) {
    console.error('No TTS_API_KEY in .env.local. Add TTS_PROVIDER=google and TTS_API_KEY=… (see .env.example).');
    process.exit(2);
  }
  if ((e.TTS_PROVIDER ?? 'google') !== 'google') {
    console.error(`TTS_PROVIDER "${e.TTS_PROVIDER}" isn't supported; only "google" is.`);
    process.exit(2);
  }
  return googleProvider(e.TTS_API_KEY);
}

function content() {
  const { files } = loadContentDir(join(ROOT, 'content'));
  const quran = loadQuran(join(ROOT, 'content', 'quran'));
  const { draft } = bundleContent(files, quran);
  return { draft, guard: buildQuranGuard(quran, quranTextsIn(draft)) };
}

const fileExists = (rel) => existsSync(join(PUBLIC, rel));
const writeFile = (rel, bytes) => {
  mkdirSync(dirname(join(PUBLIC, rel)), { recursive: true });
  writeFileSync(join(PUBLIC, rel), bytes);
};

async function main() {
  if (flag('--voices')) {
    const voices = await provider().listVoices();
    for (const v of voices) console.log(`${v.name.padEnd(32)} ${v.tier.padEnd(10)} ${v.gender}`);
    console.log(`${voices.length} Arabic voices. Picked for the comparison: ${pickSampleVoices(voices).map((v) => v.name).join(', ')}`);
    return;
  }

  if (flag('--samples')) {
    const { draft, guard } = content();
    const spoken = collectSpoken(draft);
    const { samples } = JSON.parse(readFileSync(SAMPLES, 'utf8'));
    const missing = samples.filter((s) => !spoken.has(spokenText(s.ar)));
    if (missing.length) throw new Error(`Sample words no longer in the content: ${missing.map((s) => s.ar).join(', ')}`);
    const refused = samples.filter((s) => guard(spokenText(s.ar)));
    if (refused.length) throw new Error(`Refused (Qur'anic): ${refused.map((s) => s.ar).join(', ')}`);
    const p = provider();
    const voices = blindOrder(pickSampleVoices(await p.listVoices()));
    mkdirSync(SAMPLE_DIR, { recursive: true });
    let made = 0;
    for (const [vi, voice] of voices.entries()) {
      for (const [i, s] of samples.entries()) {
        const file = join(SAMPLE_DIR, sampleFile(LETTERS[vi], i));
        if (existsSync(file)) continue;
        writeFileSync(file, await p.synthesize({ text: spokenText(s.ar), voice: { ...voice, speakingRate: 0.9 } }));
        made += 1;
        console.log(`voice ${LETTERS[vi]} ${i + 1}/${samples.length}  ${s.ar}`);
      }
    }
    writeFileSync(join(SAMPLE_DIR, 'key.json'), `${JSON.stringify(Object.fromEntries(voices.map((v, i) => [LETTERS[i], v])), null, 2)}\n`);
    writeFileSync(join(SAMPLE_DIR, 'index.html'), samplePage({ samples, voices }));
    console.log(`${made} new sample clips. Open audio-samples/index.html to compare.`);
    return;
  }

  const manifest = loadManifest(MANIFEST);

  if (flag('--offer-voices')) {
    // The same voices, in the same blind order, as the sample page: Voice A there is Voice A in the app.
    const voices = blindOrder(pickSampleVoices(await provider().listVoices()));
    const word = (g) => (g === 'FEMALE' ? 'woman' : g === 'MALE' ? 'man' : 'voice');
    manifest.voices = voices.map((v, i) => ({ id: voiceId(v), provider: v.provider, name: v.name, languageCode: v.languageCode, speakingRate: 0.9, label: `Voice ${LETTERS[i]} · ${word(v.gender)}` }));
    saveManifest(MANIFEST, manifest);
    console.log(`Learners can choose from: ${manifest.voices.map((v) => `${v.label} (${v.name})`).join(', ')}. Run gen-audio again to make their clips.`);
    return;
  }

  if (flag('--prune')) {
    const dir = join(PUBLIC, 'audio');
    const files = existsSync(dir) ? readdirSync(dir).map((f) => `audio/${f}`) : [];
    const unused = unusedFiles(manifest, files);
    unused.forEach((f) => rmSync(join(PUBLIC, f)));
    console.log(`Removed ${unused.length} unused file${unused.length === 1 ? '' : 's'}.`);
    return;
  }

  const { draft, guard } = content();
  const spoken = collectSpoken(draft);
  const report = (refused) => {
    for (const r of refused) console.error(`  REFUSED (Qur'anic: ${r.reason}): ${r.text}\n    used in ${r.uses.join('; ')}`);
  };

  if (flag('--dry-run')) {
    const plan = planClips({ spoken, manifest, guard, fileExists });
    console.log(`${spoken.size} spoken texts × ${manifest.voices.length} voices: ${plan.keep} clips in place, ${plan.make.length} to make (${plan.chars} characters), ${plan.refused.length} refused.`);
    for (const m of plan.make) console.log(`  make  ${m.voice.label}  ${m.text}`);
    report(plan.refused);
    process.exit(plan.refused.length ? 1 : 0);
  }

  const result = await generateClips({
    spoken,
    manifest,
    provider: provider(),
    guard,
    fileExists,
    writeFile,
    save: (m) => saveManifest(MANIFEST, m),
    log: (line) => console.log(line),
  });
  console.log(`Made ${result.made} clips (${result.chars} characters), kept ${result.kept}, refused ${result.refused.length}.`);
  report(result.refused);
  if (result.refused.length) process.exit(1);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
