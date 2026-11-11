// The audio manifest: content/audio/audio.manifest.json (committed) and the clips in public/audio/.
//
// {
//   "schemaVersion": 2,
//   "voices": [   the generated voices a learner can choose from, in the order offered (the first is
//                 the default until a learner chooses; the order is the blind sample order, A, B, C)
//     { "id": "google/ar-XA-…", "provider": "google", "name": "ar-XA-…", "languageCode": "ar-XA",
//       "speakingRate": 0.9, "label": "Voice A · woman" }
//   ],
//   "clips": {
//     "<textKey>": {
//       "text": "…",
//       "tts": { "<voice id>": { "file": "audio/<sha256 of the bytes, 16 hex>.mp3", "verified": false } },
//       "recorded": { "file": "audio/….mp3", "speaker": "…", "verified": true }      (optional)
//     }
//   },
//   "recitations": {
//     "<surah>:<ayah>:<from>-<to>": { "file": "audio/….mp3", "source": "recitation", "reciter": "…", "verified": true, "credit": "…" }
//   }
// }
//
// A clip is found by its text: textKey is a hash of the text as it is spoken (spokenText), so
// changed text has no clip until one is made for it. A file is named after a hash of its own
// bytes, so a file can never be stale or swapped unnoticed (the build checks the hash).
// A recording, when there is one, is played whatever voice the learner chose.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { spokenText } from '../../src/lib/arabic.mjs';

export const SOURCES = ['tts', 'recorded', 'recitation'];

export function emptyManifest() {
  return { schemaVersion: 2, voices: [], clips: {}, recitations: {} };
}

/** Schema 1 (one chosen voice; one clip per text with a source) read as schema 2. Nothing is lost. */
export function upgradeManifest(m) {
  if ((m.schemaVersion ?? 1) >= 2) return { ...emptyManifest(), ...m, clips: m.clips ?? {}, recitations: m.recitations ?? {} };
  const voices = m.voice ? [{ id: voiceId(m.voice), ...m.voice, label: 'Voice A' }] : [];
  const clips = {};
  for (const [key, c] of Object.entries(m.clips ?? {})) {
    clips[key] =
      c.source === 'recorded'
        ? { text: c.text, tts: {}, recorded: { file: c.file, speaker: c.voice ?? 'unknown', verified: c.verified } }
        : { text: c.text, tts: { [c.voice]: { file: c.file, verified: c.verified } } };
  }
  return { schemaVersion: 2, voices, clips, recitations: m.recitations ?? {} };
}

/** The key a clip is filed under: a hash of the text exactly as the voice is given it. */
export function textKey(ar) {
  return createHash('sha256').update(spokenText(ar), 'utf8').digest('hex').slice(0, 16);
}

/** "audio/<hash of the bytes>.<ext>": a file's name says what is in it. */
export function fileNameFor(bytes, ext = 'mp3') {
  return `audio/${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}.${ext}`;
}

export const voiceId = (voice) => (voice ? `${voice.provider}/${voice.name}` : null);

/** Every file a manifest names. */
export function filesIn(manifest) {
  const out = [];
  for (const c of Object.values(manifest.clips)) {
    for (const t of Object.values(c.tts ?? {})) out.push(t.file);
    if (c.recorded) out.push(c.recorded.file);
  }
  for (const r of Object.values(manifest.recitations ?? {})) out.push(r.file);
  return out;
}

/** Where a recitation is filed: its ayah and word range. */
export const recitationKey = (ref, words) => `${ref}:${words ? `${words[0]}-${words[1]}` : 'all'}`;

export function loadManifest(path) {
  if (!existsSync(path)) return emptyManifest();
  return upgradeManifest(JSON.parse(readFileSync(path, 'utf8')));
}

/** Writes the whole manifest to a temporary file and renames it over the old one, so a crash never leaves half a file. */
export function saveManifest(path, manifest) {
  const sorted = { ...manifest, clips: Object.fromEntries(Object.entries(manifest.clips).sort(([a], [b]) => a.localeCompare(b))) };
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(sorted, null, 2)}\n`);
  renameSync(tmp, path);
}
