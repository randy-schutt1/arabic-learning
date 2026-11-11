// Making clips. Everything that touches the world (the voice service, the disk, the log) is passed
// in, so the rules can be tested with a fake voice:
//   - Qur'anic text never reaches the voice service (guard), whatever list it is handed.
//   - A recorded or recitation clip is never replaced by a generated one.
//   - A generated clip is made again only when the text or the chosen voice changed.
//   - The manifest is saved after every clip (Workspace Principle 6), so a run that stops
//     loses nothing and the next run carries on where it stopped.

import { spokenText } from '../../src/lib/arabic.mjs';
import { fileNameFor, textKey, voiceId } from './manifest.mjs';

/** What a run would do, without calling anything. */
export function planClips({ spoken, manifest, voice, guard, fileExists }) {
  const make = [];
  const keep = [];
  const refused = [];
  for (const [text, { ar, uses }] of [...spoken].sort(([a], [b]) => a.localeCompare(b))) {
    const key = textKey(ar);
    const have = manifest.clips[key];
    const reason = guard(text);
    if (reason) {
      refused.push({ text, uses, reason });
      continue;
    }
    if (have && fileExists(have.file) && (have.source !== 'tts' || have.voice === voiceId(voice))) keep.push({ text, key });
    else make.push({ text, key, uses });
  }
  return { make, keep, refused, chars: make.reduce((n, m) => n + m.text.length, 0) };
}

export async function generateClips({ spoken, manifest, voice, provider, guard, fileExists, writeFile, save, log = () => {} }) {
  if (!voice) throw new Error('No voice is chosen yet (manifest "voice" is null). Compare the samples, then choose one with --use-voice.');
  const plan = planClips({ spoken, manifest, voice, guard, fileExists });
  let made = 0;
  for (const { text, key } of plan.make) {
    // Checked again here, at the last moment, so no change to the plan above can let Qur'an through.
    if (guard(text)) throw new Error(`Refused at the last check: Qur'anic text "${text}"`);
    const bytes = await provider.synthesize({ text: spokenText(text), voice });
    const file = fileNameFor(bytes);
    writeFile(file, bytes);
    manifest.clips[key] = { text, file, source: 'tts', voice: voiceId(voice), verified: false };
    save(manifest);
    made += 1;
    log(`[${made}/${plan.make.length}] ${file}  ${text}`);
  }
  return { made, kept: plan.keep.length, refused: plan.refused, chars: plan.chars };
}

/** Files under audio/ that no clip or recitation names any more. */
export function unusedFiles(manifest, files) {
  const used = new Set([...Object.values(manifest.clips), ...Object.values(manifest.recitations ?? {})].map((c) => c.file));
  return files.filter((f) => !used.has(f));
}
