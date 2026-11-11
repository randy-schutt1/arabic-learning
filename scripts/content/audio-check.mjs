// Checks content/audio/audio.manifest.json and attaches clips to the bundles.
//
//   checkAudio(manifest, { readFile, quranicReason }) → errors[]
//   attachAudio(bundle, manifest) → bundle with `clips` on each spoken ArabicText that has any,
//                                   and `voices` (the voices a learner can choose, with a sample)
//
// Error codes (added to the validator's 18 in M6):
//   audio_manifest      a clip or recitation entry is malformed, or filed under the wrong key
//   audio_file_missing  an entry names a file that is not in public/
//   audio_file_hash     a file's name is not the hash of its bytes (changed or swapped)
//   quran_tts           a clip that is not a verified recitation holds Qur'anic text (FR-051)

import { createHash } from 'node:crypto';
import { isSpeakable } from '../../src/lib/arabic.mjs';
import { recitationKey, textKey } from '../audio/manifest.mjs';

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
  const offered = new Set((manifest.voices ?? []).map((v) => v.id));
  for (const v of manifest.voices ?? []) {
    if (!v.id || !v.provider || !v.name || !v.label || v.id !== `${v.provider}/${v.name}`) err('audio_manifest', `voice ${v.id ?? '?'}: needs id ("provider/name"), provider, name and label`);
  }
  for (const [key, c] of Object.entries(manifest.clips ?? {})) {
    const label = `clip ${key}`;
    if (typeof c.text !== 'string' || !c.text) err('audio_manifest', `${label}: no text`);
    else if (textKey(c.text) !== key) err('audio_manifest', `${label}: filed under the wrong key for "${c.text}" (expected ${textKey(c.text)})`);
    if (typeof c.text === 'string' && quranicReason(c.text)) err('quran_tts', `${label}: "${c.text}" is Qur'anic (${quranicReason(c.text)}). Qur'anic text plays only from a verified recitation.`);
    if (!c.tts || typeof c.tts !== 'object') err('audio_manifest', `${label}: tts must be an object of voice → clip`);
    for (const [voice, t] of Object.entries(c.tts ?? {})) {
      if (!offered.has(voice)) err('audio_manifest', `${label}: voice ${voice} is not one of the voices offered`);
      if (typeof t.verified !== 'boolean') err('audio_manifest', `${label} (${voice}): verified must be true or false`);
      checkFile(`${label} (${voice})`, t.file);
    }
    if (c.recorded) {
      if (!c.recorded.speaker) err('audio_manifest', `${label}: a recording needs its speaker`);
      if (typeof c.recorded.verified !== 'boolean') err('audio_manifest', `${label} (recorded): verified must be true or false`);
      checkFile(`${label} (recorded)`, c.recorded.file);
    }
  }
  for (const [key, r] of Object.entries(manifest.recitations ?? {})) {
    const label = `recitation ${key}`;
    if (!/^\d{1,3}:\d{1,3}:(\d+-\d+|all)$/.test(key)) err('audio_manifest', `${label}: key must be "surah:ayah:from-to"`);
    if (r.source !== 'recitation') err('audio_manifest', `${label}: source must be "recitation"`);
    if (!r.reciter || !r.credit) err('audio_manifest', `${label}: needs reciter and credit`);
    if (typeof r.verified !== 'boolean') err('audio_manifest', `${label}: verified must be true or false`);
    checkFile(label, r.file);
  }
  return errors;
}

/**
 * The clips of one text, as the app gets them: the recording if there is one, and the generated
 * clip in each voice offered, in the order offered (the first is the default voice).
 */
function clipsFor(c, voices) {
  const tts = voices.filter((v) => c.tts?.[v.id]).map((v) => ({ file: c.tts[v.id].file, source: 'tts', voice: v.id, verified: c.tts[v.id].verified }));
  const recorded = c.recorded ? { file: c.recorded.file, source: 'recorded', voice: c.recorded.speaker, verified: c.recorded.verified } : undefined;
  return { ...(recorded ? { recorded } : {}), tts };
}

/** The voices a learner can choose from, each with a sample: its clip of the first spoken text in the bundle. */
function voicesFor(bundle, manifest, spokenInOrder) {
  const sampleKey = spokenInOrder.map((ar) => textKey(ar)).find((k) => (manifest.voices ?? []).every((v) => manifest.clips?.[k]?.tts?.[v.id]));
  return (manifest.voices ?? []).map((v) => ({ id: v.id, label: v.label, ...(sampleKey ? { sample: manifest.clips[sampleKey].tts[v.id].file } : {}) }));
}

/** A copy of the bundle with each spoken ArabicText's clips, each Qur'anic step's verified recitation, and the voices on offer. */
export function attachAudio(bundle, manifest) {
  const voices = manifest.voices ?? [];
  const spokenInOrder = [];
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
      if (c) {
        out.clips = clipsFor(c, voices);
        spokenInOrder.push(out.ar);
      }
    }
    return out;
  };
  const withClips = visit(bundle);
  return { ...withClips, voices: voicesFor(bundle, manifest, spokenInOrder) };
}

/** How many of the spoken texts (collect.mjs) have a clip. */
export function audioCoverage(spoken, manifest) {
  const keys = [...spoken.values()].map((s) => textKey(s.ar));
  const complete = (k) => manifest.clips?.[k]?.recorded || (manifest.voices ?? []).every((v) => manifest.clips?.[k]?.tts?.[v.id]);
  return { spoken: keys.length, withClip: keys.filter(complete).length, voices: (manifest.voices ?? []).length };
}
