// Making clips. Everything that touches the world (the voice service, the disk, the log) is passed
// in, so the rules can be tested with a fake voice:
//   - Qur'anic text never reaches the voice service (guard), whatever list it is handed.
//   - Every voice on offer (manifest.voices) gets a clip of every spoken text, so each learner
//     can choose the voice they like (decision log, M6).
//   - A text with a recording gets no generated clips: the recording plays for every voice, and
//     is never replaced.
//   - A generated clip is made again only when the text changed (a new key) or it is missing.
//   - The manifest is saved after every clip (Workspace Principle 6), so a run that stops
//     loses nothing and the next run carries on where it stopped.

import { spokenText } from '../../src/lib/arabic.mjs';
import { fileNameFor, filesIn, textKey } from './manifest.mjs';

/** What a run would do, without calling anything: one entry per (text, voice) to make. */
export function planClips({ spoken, manifest, guard, fileExists }) {
  const make = [];
  const refused = [];
  let keep = 0;
  for (const [text, { ar, uses }] of [...spoken].sort(([a], [b]) => a.localeCompare(b))) {
    const key = textKey(ar);
    const have = manifest.clips[key];
    const reason = guard(text);
    if (reason) {
      refused.push({ text, uses, reason });
      continue;
    }
    if (have?.recorded && fileExists(have.recorded.file)) {
      keep += 1;
      continue;
    }
    for (const voice of manifest.voices) {
      const clip = have?.tts?.[voice.id];
      if (clip && fileExists(clip.file)) keep += 1;
      else make.push({ text, key, voice, uses });
    }
  }
  return { make, keep, refused, chars: make.reduce((n, m) => n + m.text.length, 0) };
}

export async function generateClips({ spoken, manifest, provider, guard, fileExists, writeFile, save, log = () => {} }) {
  if (!manifest.voices?.length) throw new Error('No voices are offered yet (manifest "voices" is empty). Run gen-audio --offer-voices first.');
  const plan = planClips({ spoken, manifest, guard, fileExists });
  let made = 0;
  for (const { text, key, voice } of plan.make) {
    // Checked again here, at the last moment, so no change to the plan above can let Qur'an through.
    if (guard(text)) throw new Error(`Refused at the last check: Qur'anic text "${text}"`);
    const bytes = await provider.synthesize({ text: spokenText(text), voice });
    const file = fileNameFor(bytes);
    writeFile(file, bytes);
    const entry = (manifest.clips[key] ??= { text, tts: {} });
    entry.tts ??= {};
    entry.tts[voice.id] = { file, verified: false };
    save(manifest);
    made += 1;
    log(`[${made}/${plan.make.length}] ${voice.label}  ${file}  ${text}`);
  }
  return { made, kept: plan.keep, refused: plan.refused, chars: plan.chars };
}

/** Files under audio/ that nothing in the manifest names any more. */
export function unusedFiles(manifest, files) {
  const used = new Set(filesIn(manifest));
  return files.filter((f) => !used.has(f));
}
