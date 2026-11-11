// Checks content/audio/audio.manifest.json and attaches clips to the bundles.
//
//   checkAudio(manifest, { readFile, quranicReason }) → errors[]
//   attachAudio(bundle, manifest) → bundle with `clip` on each spoken ArabicText that has one
//
// Error codes (added to the validator's 18 in M6):
//   audio_manifest      a clip or recitation entry is malformed, or filed under the wrong key
//   audio_file_missing  an entry names a file that is not in public/
//   audio_file_hash     a file's name is not the hash of its bytes (changed or swapped)
//   quran_tts           a clip that is not a verified recitation holds Qur'anic text (FR-051)

import { createHash } from 'node:crypto';
import { isSpeakable } from '../../src/lib/arabic.mjs';
import { recitationKey, SOURCES, textKey } from '../audio/manifest.mjs';

const FILE = /^audio\/[0-9a-f]{16}\.(mp3|m4a)$/;
const WHERE = 'content/audio/audio.manifest.json';

export function checkAudio(manifest, { readFile, quranicReason }) {
  const errors = [];
  const err = (code, message) => errors.push({ file: WHERE, code, message });
  const checkFile = (label, file) => {
    if (!FILE.test(file ?? '')) return err('audio_manifest', `${label}: file "${file}" must be audio/<16 hex>.mp3`);
    const bytes = readFile(file);
    if (!bytes) return err('audio_file_missing', `${label}: public/${file} does not exist`);
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    if (!file.includes(hash)) err('audio_file_hash', `${label}: public/${file} holds different audio (its hash is ${hash})`);
  };
  for (const [key, c] of Object.entries(manifest.clips ?? {})) {
    const label = `clip ${key}`;
    if (typeof c.text !== 'string' || !c.text) err('audio_manifest', `${label}: no text`);
    else if (textKey(c.text) !== key) err('audio_manifest', `${label}: filed under the wrong key for "${c.text}" (expected ${textKey(c.text)})`);
    if (!['tts', 'recorded'].includes(c.source)) err('audio_manifest', `${label}: source must be "tts" or "recorded" (recitations go under "recitations")`);
    if (typeof c.verified !== 'boolean') err('audio_manifest', `${label}: verified must be true or false`);
    if (typeof c.text === 'string' && quranicReason(c.text)) err('quran_tts', `${label}: "${c.text}" is Qur'anic (${quranicReason(c.text)}). Qur'anic text plays only from a verified recitation.`);
    checkFile(label, c.file);
  }
  for (const [key, r] of Object.entries(manifest.recitations ?? {})) {
    const label = `recitation ${key}`;
    if (!/^\d{1,3}:\d{1,3}:(\d+-\d+|all)$/.test(key)) err('audio_manifest', `${label}: key must be "surah:ayah:from-to"`);
    if (r.source !== 'recitation') err('audio_manifest', `${label}: source must be "recitation"`);
    if (!r.reciter || !r.credit) err('audio_manifest', `${label}: needs reciter and credit`);
    if (typeof r.verified !== 'boolean') err('audio_manifest', `${label}: verified must be true or false`);
    checkFile(label, r.file);
  }
  if (manifest.voice && (!manifest.voice.provider || !manifest.voice.name)) err('audio_manifest', 'voice needs provider and name');
  if (!SOURCES.includes('recitation')) err('audio_manifest', 'internal: recitation source missing');
  return errors;
}

const clipOf = (c) => ({ file: c.file, source: c.source, ...(c.voice ? { voice: c.voice } : {}), verified: c.verified });

/** A copy of the bundle with each spoken ArabicText's clip, and each Qur'anic step's verified recitation. */
export function attachAudio(bundle, manifest) {
  const visit = (v) => {
    if (Array.isArray(v)) return v.map(visit);
    if (!v || typeof v !== 'object') return v;
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = visit(x);
    if (out.type === 'quran_spot' && out.payload?.ref) {
      const r = manifest.recitations?.[recitationKey(out.payload.ref, out.payload.words)];
      if (r?.verified) out.payload = { ...out.payload, recitation: { file: r.file, source: 'recitation', reciter: r.reciter, credit: r.credit, verified: true } };
      return out;
    }
    if (typeof out.ar === 'string' && isSpeakable(out)) {
      const c = manifest.clips?.[textKey(out.ar)];
      if (c) out.clip = clipOf(c);
    }
    return out;
  };
  return visit(bundle);
}

/** How many of the spoken texts (collect.mjs) have a clip. */
export function audioCoverage(spoken, manifest) {
  const keys = [...spoken.values()].map((s) => textKey(s.ar));
  return { spoken: keys.length, withClip: keys.filter((k) => manifest.clips?.[k]).length };
}
