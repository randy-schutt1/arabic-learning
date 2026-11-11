// The audio manifest: content/audio/audio.manifest.json (committed) and the clips in public/audio/.
//
// {
//   "schemaVersion": 1,
//   "voice": { "provider": "google", "name": "ar-XA-…", "languageCode": "ar-XA", "speakingRate": 0.9 } | null,
//   "clips": {
//     "<textKey>": { "text": "…", "file": "audio/<sha256 of the bytes, 16 hex>.mp3",
//                    "source": "tts" | "recorded", "voice": "google/ar-XA-…" | "<speaker>", "verified": false }
//   },
//   "recitations": {
//     "<surah>:<ayah>:<from>-<to>": { "file": "audio/….mp3", "source": "recitation", "reciter": "…", "verified": true, "credit": "…" }
//   }
// }
//
// A clip is found by its text: textKey is a hash of the text as it is spoken (spokenText), so
// changed text has no clip until one is made for it. A file is named after a hash of its own
// bytes, so a file can never be stale or swapped unnoticed (the build checks the hash).

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { spokenText } from '../../src/lib/arabic.mjs';

export const SOURCES = ['tts', 'recorded', 'recitation'];

export function emptyManifest() {
  return { schemaVersion: 1, voice: null, clips: {}, recitations: {} };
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

/** Where a recitation is filed: its ayah and word range. */
export const recitationKey = (ref, words) => `${ref}:${words ? `${words[0]}-${words[1]}` : 'all'}`;

export function loadManifest(path) {
  if (!existsSync(path)) return emptyManifest();
  const m = JSON.parse(readFileSync(path, 'utf8'));
  return { ...emptyManifest(), ...m, clips: m.clips ?? {}, recitations: m.recitations ?? {} };
}

/** Writes the whole manifest to a temporary file and renames it over the old one, so a crash never leaves half a file. */
export function saveManifest(path, manifest) {
  const sorted = { ...manifest, clips: Object.fromEntries(Object.entries(manifest.clips).sort(([a], [b]) => a.localeCompare(b))) };
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(sorted, null, 2)}\n`);
  renameSync(tmp, path);
}
