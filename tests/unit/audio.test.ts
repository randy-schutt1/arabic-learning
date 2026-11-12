import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { foldForQuranMatch, isSpeakable, quranWords, spokenText } from '../../src/lib/arabic.mjs';
import { loadContentDir, loadQuran } from '../../scripts/content/load.mjs';
import { bundleContent } from '../../scripts/content/bundle.mjs';
import { attachAudio, checkAudio } from '../../scripts/content/audio-check.mjs';
import { collectSpoken } from '../../scripts/audio/collect.mjs';
import { buildQuranGuard, quranTextsIn } from '../../scripts/audio/quran-guard.mjs';
import { emptyManifest, fileNameFor, loadManifest, textKey, upgradeManifest } from '../../scripts/audio/manifest.mjs';
import { generateClips, planClips, unusedFiles } from '../../scripts/audio/generate.mjs';
import { pickSampleVoices } from '../../scripts/audio/google.mjs';
import { chooseClip, clipLabel, playbackPlan } from '../../src/features/audio/playback';
import { Recorder, type RecordPlatform } from '../../src/features/audio/recorder';

// M6 "done when": pilot audio generated; Qur'an never goes to TTS (tested). Qur'anic text is
// kept from a generated voice at four points, each tested here on its own:
//   1. the collector never lists it (collect.mjs);
//   2. the guard refuses it even when it is listed (quran-guard.mjs, generate.mjs);
//   3. the build refuses a manifest clip that holds it (audio-check.mjs, code quran_tts);
//   4. the player never plays it from a clip or the device's voice (playback.ts).

type Any = any;
const quran = loadQuran('content/quran');
const good = loadContentDir('tests/fixtures/content-good');
const fixtureBundles = () => bundleContent(structuredClone(good.files), quran);
const real = bundleContent(loadContentDir('content').files, quran);

/** Al-Fātiḥah 1:2 in standard (non-Uthmani) spelling. */
const FATIHA_2_STANDARD = 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ';
const voiceNamed = (name: string, label = name) => ({ id: `fake/${name}`, provider: 'fake', name, languageCode: 'ar-XA', speakingRate: 0.9, label });
const fakeVoice = voiceNamed('ar-test-1', 'Voice A · woman');
const offering = (...voices: Any[]) => ({ ...emptyManifest(), voices }) as Any;

function fakeProvider(failAt?: number) {
  const calls: string[] = [];
  return {
    calls,
    async synthesize({ text, voice }: { text: string; voice: Any }) {
      if (failAt !== undefined && calls.length === failAt) throw new Error('voice service down');
      calls.push(text);
      return Buffer.from(`mp3:${voice.name}:${text}`);
    },
  };
}

function disk() {
  const files = new Map<string, Buffer>();
  const saves: number[] = [];
  return {
    files,
    saves,
    fileExists: (rel: string) => files.has(rel),
    writeFile: (rel: string, bytes: Buffer) => void files.set(rel, bytes),
    save: (m: Any) => void saves.push(Object.keys(m.clips).length),
  };
}

function spokenOf(texts: string[]) {
  return new Map(texts.map((t) => [spokenText(t), { ar: t, uses: ['test'] }]));
}

describe('Arabic helpers for audio (arabic.mjs)', () => {
  it('spokenText keeps letters and harakat and turns separators into a pause', () => {
    expect(spokenText('مِصْرُ ← مِصْرِيٌّ / مِصْرِيَّةٌ')).toBe('مِصْرُ، مِصْرِيٌّ، مِصْرِيَّةٌ');
    expect(spokenText('الْقَمَرُ — الشَّمْسُ')).toBe('الْقَمَرُ، الشَّمْسُ');
    expect(spokenText('  بَيْتٌ  ')).toBe('بَيْتٌ');
  });

  it('isSpeakable: vowelled Arabic only; not a bare letter, an empty prompt, or a sentence with a gap', () => {
    expect(isSpeakable({ ar: 'بَ' })).toBe(true);
    expect(isSpeakable({ ar: 'ب', diacritics: 'none' })).toBe(false);
    expect(isSpeakable({ ar: '' })).toBe(false);
    expect(isSpeakable({ ar: 'هِيَ مِنْ سُورِيَا. هِيَ ___' })).toBe(false);
    expect(isSpeakable({ ar: 'أَنَا مِنْ …' })).toBe(false);
    expect(isSpeakable(undefined)).toBe(false);
  });

  it('foldForQuranMatch gives Uthmani and standard spelling the same skeleton', () => {
    expect(foldForQuranMatch(quran.ayahs.get('1:2')!)).toEqual(foldForQuranMatch(FATIHA_2_STANDARD));
    expect(foldForQuranMatch(quran.ayahs.get('1:3')!)).toEqual(foldForQuranMatch('الرَّحْمَنِ الرَّحِيمِ'));
  });
});

describe('1. the collector lists what is spoken, and never Qur’anic text', () => {
  it('skips a quran_spot step entirely, even its prompt', () => {
    const { draft } = fixtureBundles();
    const step = draft.lessons.find((l: Any) => l.id === 'L1.T2.L01').steps[1];
    step.prompt = { ar: 'ذَٰلِكَ الْكِتَابُ', en: 'planted' };
    const spoken = [...collectSpoken(draft).keys()];
    expect(spoken.length).toBeGreaterThan(0);
    for (const t of spoken) {
      expect(foldForQuranMatch(t).join(' ')).not.toBe(foldForQuranMatch(step.payload.text).join(' '));
      expect(t).not.toContain('ذَٰلِكَ');
    }
  });

  it('lists prompts, listening text, examples, dialogue lines, right answers and bank forms; not wrong-on-purpose options', () => {
    const spoken = collectSpoken(real.draft);
    const where = (t: string) => spoken.get(spokenText(t))?.uses.join(' | ') ?? '';
    expect(where('أَنَا مِنْ سُورِيَا.')).toContain('say');
    expect(where('الشَّمْسُ')).toContain('example');
    expect(where('مِنْ أَيْنَ أَنْتِ؟')).toContain('line');
    expect(where('سُورِيَّةٌ')).toContain('answer');
    expect(where('مِصْرُ')).toContain('v.misr lemma');
    // Wrong on purpose (error-tagged options in L1.F2.L07.03)
    expect(spoken.has('الشَمْسُ')).toBe(false);
    expect(spoken.has('الْشَّمْسُ')).toBe(false);
    // Bare letters and gapped prompts
    expect(spoken.has('ب')).toBe(false);
    expect([...spoken.keys()].some((t) => t.includes('___'))).toBe(false);
  });
});

describe('2. the Qur’an guard', () => {
  const guard = buildQuranGuard(quran, quranTextsIn(fixtureBundles().draft));

  it('refuses an ayah in Uthmani or standard spelling, a fragment of one, and a four-word run inside other text', () => {
    expect(guard(quran.ayahs.get('1:2')!)).toBeTruthy();
    expect(guard(FATIHA_2_STANDARD)).toBeTruthy();
    expect(guard('الرَّحْمَنِ الرَّحِيمِ')).toBeTruthy();
    expect(guard(`قَالَ الْمُعَلِّمُ: ${FATIHA_2_STANDARD}`)).toBeTruthy();
    const longAyah = quranWords(quran.ayahs.get('2:255')!).slice(10, 16).join(' ');
    expect(guard(`هٰذَا ${longAyah} هُنَا`)).toBeTruthy();
  });

  it('refuses Qur’anic text that a lesson shows', () => {
    expect(guard('ذَٰلِكَ ٱلْكِتَـٰبُ')).toBeTruthy();
    expect(guard('ذَلِكَ الْكِتَابُ')).toBeTruthy();
  });

  it('lets ordinary Arabic through: single words, and every spoken text in the content except the known formulas', () => {
    expect(guard('الْكِتَابُ')).toBeNull();
    expect(guard('الْحَمْدُ')).toBeNull();
    const realGuard = buildQuranGuard(quran, quranTextsIn(real.draft));
    const refused = [...collectSpoken(real.draft).keys()].filter((t) => realGuard(t));
    // Everyday formulas (F4.L02–L03) that are also runs of Qur'anic words: refused on purpose, so the
    // phone's own voice or a recording reads them. Any other refusal is Qur'an slipping into content.
    const FORMULAS = ['بِسْمِ اللّٰهِ', 'الْحَمْدُ لِلّٰهِ', 'إِنْ شَاءَ اللّٰهُ'].map((t) => t.normalize('NFC'));
    expect(refused.sort()).toEqual([...FORMULAS].sort());
  });
});

describe('gen-audio: making clips', () => {
  const guard = buildQuranGuard(quran, []);

  it('never sends Qur’anic text to the voice service, whatever list it is given', async () => {
    const p = fakeProvider();
    const manifest = offering(fakeVoice);
    const out = await generateClips({ spoken: spokenOf(['بَيْتٌ', FATIHA_2_STANDARD, quran.ayahs.get('1:3')!]), manifest, provider: p, guard, ...disk() });
    expect(p.calls).toEqual(['بَيْتٌ']);
    expect(out.refused.map((r: Any) => r.text)).toEqual(expect.arrayContaining([FATIHA_2_STANDARD]));
    expect(out.refused).toHaveLength(2);
    expect(Object.values(manifest.clips).map((c: Any) => c.text)).toEqual(['بَيْتٌ']);
  });

  it('makes a clip of every text in every voice offered, so each learner can choose', async () => {
    const p = fakeProvider();
    const a = voiceNamed('ar-a', 'Voice A · woman');
    const b = voiceNamed('ar-b', 'Voice B · man');
    const manifest = offering(a, b);
    await generateClips({ spoken: spokenOf(['بَيْتٌ', 'كِتَابٌ']), manifest, provider: p, guard, ...disk() });
    expect(p.calls).toHaveLength(4);
    expect(Object.keys(manifest.clips[textKey('بَيْتٌ')].tts).sort()).toEqual(['fake/ar-a', 'fake/ar-b']);
  });

  it('saves the manifest after every clip, so a run that stops loses nothing and the next carries on', async () => {
    const texts = ['بَيْتٌ', 'كِتَابٌ', 'الْقَمَرُ', 'الشَّمْسُ'];
    const d = disk();
    const manifest = offering(fakeVoice);
    await expect(generateClips({ spoken: spokenOf(texts), manifest, provider: fakeProvider(2), guard, ...d })).rejects.toThrow('voice service down');
    expect(d.saves).toEqual([1, 2]);
    expect(Object.keys(manifest.clips)).toHaveLength(2);
    const again = fakeProvider();
    const out = await generateClips({ spoken: spokenOf(texts), manifest, provider: again, guard, ...d });
    expect(again.calls).toHaveLength(2);
    expect(out).toMatchObject({ made: 2, kept: 2 });
  });

  it('names each file after the hash of its bytes, and marks the clip not yet verified', async () => {
    const d = disk();
    const manifest = offering(fakeVoice);
    await generateClips({ spoken: spokenOf(['بَيْتٌ']), manifest, provider: fakeProvider(), guard, ...d });
    const clip = manifest.clips[textKey('بَيْتٌ')].tts[fakeVoice.id];
    const bytes = d.files.get(clip.file)!;
    expect(clip.file).toBe(`audio/${createHash('sha256').update(bytes).digest('hex').slice(0, 16)}.mp3`);
    expect(clip).toEqual({ file: clip.file, verified: false });
  });

  it('a text with a recording gets no generated clips, and the recording is never replaced', async () => {
    const d = disk();
    const manifest = offering(fakeVoice, voiceNamed('ar-test-2'));
    const recordedFile = fileNameFor(Buffer.from('teacher'));
    d.files.set(recordedFile, Buffer.from('teacher'));
    manifest.clips[textKey('كِتَابٌ')] = { text: 'كِتَابٌ', tts: {}, recorded: { file: recordedFile, speaker: 'teacher', verified: true } };
    const p = fakeProvider();
    await generateClips({ spoken: spokenOf(['بَيْتٌ', 'كِتَابٌ']), manifest, provider: p, guard, ...d });
    expect(p.calls).toEqual(['بَيْتٌ', 'بَيْتٌ']);
    expect(manifest.clips[textKey('كِتَابٌ')]).toEqual({ text: 'كِتَابٌ', tts: {}, recorded: { file: recordedFile, speaker: 'teacher', verified: true } });
  });

  it('refuses to run before voices are offered; a dry run plans per voice', async () => {
    await expect(generateClips({ spoken: spokenOf(['بَيْتٌ']), manifest: emptyManifest(), provider: fakeProvider(), guard, ...disk() })).rejects.toThrow(/No voices are offered/);
    const plan = planClips({ spoken: spokenOf(['بَيْتٌ', FATIHA_2_STANDARD]), manifest: offering(fakeVoice, voiceNamed('x')), guard, fileExists: () => false });
    expect(plan.make.map((m: Any) => `${m.voice.name} ${m.text}`)).toEqual(['ar-test-1 بَيْتٌ', 'x بَيْتٌ']);
    expect(plan.refused).toHaveLength(1);
  });

  it('reads a schema-1 manifest (one voice) as schema 2 without losing a clip', () => {
    const v1 = {
      schemaVersion: 1,
      voice: { provider: 'google', name: 'ar-XA-Chirp3-HD-Achird', languageCode: 'ar-XA', speakingRate: 0.9 },
      clips: {
        k1: { text: 'بَيْتٌ', file: 'audio/aaaaaaaaaaaaaaaa.mp3', source: 'tts', voice: 'google/ar-XA-Chirp3-HD-Achird', verified: false },
        k2: { text: 'كِتَابٌ', file: 'audio/bbbbbbbbbbbbbbbb.mp3', source: 'recorded', voice: 'teacher', verified: true },
      },
    };
    const m = upgradeManifest(v1);
    expect(m.voices.map((v: Any) => v.id)).toEqual(['google/ar-XA-Chirp3-HD-Achird']);
    expect(m.clips.k1.tts['google/ar-XA-Chirp3-HD-Achird']).toEqual({ file: 'audio/aaaaaaaaaaaaaaaa.mp3', verified: false });
    expect(m.clips.k2.recorded).toEqual({ file: 'audio/bbbbbbbbbbbbbbbb.mp3', speaker: 'teacher', verified: true });
  });

  it('prune finds only files nothing uses', () => {
    const manifest: Any = { ...emptyManifest(), clips: { k: { text: 'x', tts: { v: { file: 'audio/aaaaaaaaaaaaaaaa.mp3' } } } } };
    expect(unusedFiles(manifest, ['audio/aaaaaaaaaaaaaaaa.mp3', 'audio/bbbbbbbbbbbbbbbb.mp3'])).toEqual(['audio/bbbbbbbbbbbbbbbb.mp3']);
  });

  it('picks three voices to compare: a man and a woman in the best tier, a man in the next', () => {
    const v = (name: string, tier: string, gender: string) => ({ provider: 'google', name, languageCode: 'ar-XA', tier, gender });
    const voices = [v('ar-XA-Standard-A', 'Standard', 'FEMALE'), v('ar-XA-Wavenet-B', 'Wavenet', 'MALE'), v('ar-XA-Wavenet-A', 'Wavenet', 'FEMALE'), v('ar-XA-Chirp3-HD-Kore', 'Chirp3-HD', 'FEMALE'), v('ar-XA-Chirp3-HD-Charon', 'Chirp3-HD', 'MALE')];
    expect(pickSampleVoices(voices).map((x: Any) => x.name)).toEqual(['ar-XA-Chirp3-HD-Charon', 'ar-XA-Chirp3-HD-Kore', 'ar-XA-Wavenet-B']);
  });
});

describe('3. the build checks the audio manifest', () => {
  const guard = buildQuranGuard(quran, quranTextsIn(fixtureBundles().draft));
  const bytes = Buffer.from('mp3:bayt');
  const file = fileNameFor(bytes);
  const disk = (files: Record<string, Buffer>) => (rel: string) => files[rel] ?? null;
  const voice = { id: 'google/x', provider: 'google', name: 'x', label: 'Voice A · woman' };
  const manifestWith = (clips: Record<string, Any>) => ({ ...emptyManifest(), voices: [voice], clips });
  const codesOf = (m: Any, files: Record<string, Buffer> = { [file]: bytes }) => [...new Set(checkAudio(m, { readFile: disk(files), quranicReason: guard }).map((e: Any) => e.code))].sort();
  const ok = (text = 'بَيْتٌ') => ({ text, tts: { 'google/x': { file, verified: false } } });

  it('a good manifest passes, and so does the real one', () => {
    expect(codesOf(manifestWith({ [textKey('بَيْتٌ')]: ok() }))).toEqual([]);
    const realManifest = loadManifest('content/audio/audio.manifest.json');
    const readPublic = (rel: string) => (existsSync(`public/${rel}`) ? readFileSync(`public/${rel}`) : null);
    expect(checkAudio(realManifest, { readFile: readPublic, quranicReason: buildQuranGuard(quran, quranTextsIn(real.draft)) })).toEqual([]);
  });

  it('audio_manifest: a clip filed under the wrong key, in a voice not offered, or a voice with no label', () => {
    expect(codesOf(manifestWith({ [textKey('كِتَابٌ')]: ok() }))).toEqual(['audio_manifest']);
    expect(codesOf(manifestWith({ [textKey('بَيْتٌ')]: { text: 'بَيْتٌ', tts: { 'google/other': { file, verified: false } } } }))).toEqual(['audio_manifest']);
    expect(codesOf({ ...manifestWith({}), voices: [{ ...voice, label: '' }] })).toEqual(['audio_manifest']);
  });

  it('audio_file_missing: the file is not in public/', () => {
    expect(codesOf(manifestWith({ [textKey('بَيْتٌ')]: ok() }), {})).toEqual(['audio_file_missing']);
  });

  it('audio_file_hash: the file was changed or swapped', () => {
    expect(codesOf(manifestWith({ [textKey('بَيْتٌ')]: ok() }), { [file]: Buffer.from('something else') })).toEqual(['audio_file_hash']);
  });

  it('quran_tts: a generated (or any non-recitation) clip of Qur’anic text', () => {
    expect(codesOf(manifestWith({ [textKey(FATIHA_2_STANDARD)]: ok(FATIHA_2_STANDARD) }))).toEqual(['quran_tts']);
    const shown = 'ذَٰلِكَ ٱلْكِتَـٰبُ';
    expect(codesOf(manifestWith({ [textKey(shown)]: { text: shown, tts: {}, recorded: { file, speaker: 'x', verified: true } } }))).toEqual(['quran_tts']);
  });
});

describe('clips in the bundles', () => {
  const bayt = fileNameFor(Buffer.from('bayt'));
  const baytB = fileNameFor(Buffer.from('bayt-b'));
  const qalam = fileNameFor(Buffer.from('qalam'));
  const voices = [
    { id: 'g/a', provider: 'g', name: 'a', label: 'Voice A · woman' },
    { id: 'g/b', provider: 'g', name: 'b', label: 'Voice B · man' },
  ];

  it('each spoken text gets its clip in every voice, in the order offered; the learner bundle carries no clip of draft-only text', () => {
    const { approved, draft } = fixtureBundles();
    const spoken = [...collectSpoken(draft).values()];
    const draftOnly = spoken.find((s) => s.ar.includes('قَلَمٌ'))!;
    const approvedText = spoken.find((s) => JSON.stringify(approved).includes(s.ar))!;
    const manifest: Any = {
      ...emptyManifest(),
      voices,
      clips: {
        [textKey(approvedText.ar)]: { text: approvedText.ar, tts: { 'g/b': { file: baytB, verified: false }, 'g/a': { file: bayt, verified: false } } },
        [textKey(draftOnly.ar)]: { text: draftOnly.ar, tts: { 'g/a': { file: qalam, verified: false } } },
      },
    };
    const a = attachAudio(approved, manifest);
    const aText = JSON.stringify(a);
    expect(aText).toContain(bayt);
    expect(aText).not.toContain(qalam);
    expect(JSON.stringify(attachAudio(draft, manifest))).toContain(qalam);
    const find = (v: Any): Any => (Array.isArray(v) ? v.map(find).find(Boolean) : v && typeof v === 'object' ? (v.ar === approvedText.ar && v.clips ? v : Object.values(v).map(find).find(Boolean)) : undefined);
    expect(find(a.lessons).clips.tts.map((c: Any) => c.voice)).toEqual(['g/a', 'g/b']);
    expect(a.voices).toEqual([
      { id: 'g/a', label: 'Voice A · woman', sample: bayt },
      { id: 'g/b', label: 'Voice B · man', sample: baytB },
    ]);
  });

  it('a Qur’anic step gets a recitation only when it is verified, and never a clip', () => {
    const { draft } = fixtureBundles();
    const step = () => attachAudio(draft, manifest).lessons.find((l: Any) => l.id === 'L1.T2.L01').steps[1];
    const shown = draft.lessons.find((l: Any) => l.id === 'L1.T2.L01').steps[1].payload.text;
    const manifest: Any = {
      ...emptyManifest(),
      voices,
      clips: { [textKey(shown)]: { text: shown, tts: { 'g/a': { file: bayt, verified: false } } } },
      recitations: { '2:2:1-2': { file: qalam, source: 'recitation', reciter: 'R', credit: 'C', verified: false } },
    };
    expect(step().payload.recitation).toBeUndefined();
    expect(JSON.stringify(step())).not.toContain(bayt);
    manifest.recitations['2:2:1-2'].verified = true;
    expect(step().payload.recitation).toMatchObject({ file: qalam, source: 'recitation', verified: true });
  });
});

describe('4. the playback chain (FR-050–FR-052)', () => {
  const ttsA = { file: 'audio/0123456789abcdef.mp3', source: 'tts' as const, voice: 'g/a', verified: false };
  const ttsB = { file: 'audio/1111111111111111.mp3', source: 'tts' as const, voice: 'g/b', verified: false };
  const recorded = { file: 'audio/2222222222222222.mp3', source: 'recorded' as const, voice: 'teacher', verified: true };
  const text = { ar: 'بَيْتٌ', clips: { tts: [ttsA, ttsB] } };

  it('plays the clip first, labelled with its source', () => {
    expect(playbackPlan({ text, deviceVoice: true })).toEqual({ kind: 'file', url: '/audio/0123456789abcdef.mp3', label: 'Generated voice · not yet reviewed', source: 'tts' });
  });

  it('plays the learner’s chosen voice; the first voice offered until they choose; a recording over any voice', () => {
    expect(chooseClip(text.clips, 'g/b')).toBe(ttsB);
    expect(chooseClip(text.clips, null)).toBe(ttsA);
    expect(chooseClip(text.clips, 'g/gone')).toBe(ttsA);
    expect(chooseClip({ recorded, tts: [ttsA, ttsB] }, 'g/b')).toBe(recorded);
    expect(playbackPlan({ text, voice: 'g/b', deviceVoice: true })).toMatchObject({ kind: 'file', url: '/audio/1111111111111111.mp3' });
  });

  it('then the device’s Arabic voice; then nothing, said plainly', () => {
    expect(playbackPlan({ text: { ar: 'بَيْتٌ' }, deviceVoice: true })).toEqual({ kind: 'device', label: 'Device voice' });
    expect(playbackPlan({ text, deviceVoice: true, fileFailed: true })).toEqual({ kind: 'device', label: 'Device voice' });
    expect(playbackPlan({ text: { ar: 'بَيْتٌ' }, deviceVoice: false })).toEqual({ kind: 'none', reason: 'no_arabic_voice' });
    expect(playbackPlan({ text: { ar: 'ب', diacritics: 'none' }, deviceVoice: true })).toEqual({ kind: 'none', reason: 'not_speakable' });
  });

  it('Qur’anic text never plays from a generated clip or the device’s voice, whatever voice is chosen', () => {
    const none = { kind: 'none', reason: 'quran_no_recitation' };
    expect(playbackPlan({ text, voice: 'g/b', quranic: true, deviceVoice: true })).toEqual(none);
    expect(playbackPlan({ text: { ar: FATIHA_2_STANDARD }, quranic: true, deviceVoice: true })).toEqual(none);
    const recitation = { file: 'audio/fedcba9876543210.mp3', source: 'recitation' as const, reciter: 'Reciter', verified: false };
    expect(playbackPlan({ quranic: true, recitation, deviceVoice: true })).toEqual(none);
    expect(playbackPlan({ quranic: true, recitation: { ...recitation, source: 'tts' as never, verified: true }, deviceVoice: true })).toEqual(none);
    const verified = { ...recitation, verified: true };
    expect(playbackPlan({ quranic: true, recitation: verified, deviceVoice: true })).toMatchObject({ kind: 'file', label: 'Recitation · Reciter' });
    expect(playbackPlan({ quranic: true, recitation: verified, deviceVoice: true, fileFailed: true })).toEqual(none);
  });

  it('labels every source', () => {
    expect(clipLabel({ ...ttsA, verified: true })).toBe('Generated voice · reviewed');
    expect(clipLabel(recorded)).toBe('Recorded · reviewed');
    expect(clipLabel({ ...recorded, verified: false })).toBe('Recorded · not yet reviewed');
  });
});

describe('recording for speaking steps (FR-053)', () => {
  function platform(opts: { deny?: string; noData?: boolean } = {}) {
    const log: string[] = [];
    let resolveMic: (() => void) | undefined;
    const p: RecordPlatform & { log: string[]; releaseMic?: () => void } = {
      log,
      getUserMedia: () => {
        log.push('mic asked');
        if (opts.deny) return Promise.reject(Object.assign(new Error('no'), { name: opts.deny }));
        return new Promise((resolve) => {
          resolveMic = () => resolve({ getTracks: () => [{ stop: () => log.push('mic closed') }] });
          p.releaseMic = resolveMic;
          if (!(p as Any).holdMic) resolveMic();
        });
      },
      recorder: () => {
        const rec: Any = {
          mimeType: 'audio/webm',
          ondataavailable: null,
          onstop: null,
          start: () => log.push('rec start'),
          stop: () => {
            log.push('rec stop');
            if (!opts.noData) rec.ondataavailable?.({ data: 'chunk' });
            rec.onstop?.();
          },
        };
        return rec;
      },
      canRecord: () => true,
      hold: () => {
        log.push('held');
        return `blob:${log.length}`;
      },
      release: (url) => log.push(`released ${url}`),
    };
    return p;
  }

  it('asks for the microphone only on Record, and closes it when recording stops', async () => {
    const p = platform();
    const r = new Recorder(p);
    expect(p.log).toEqual([]);
    expect(await r.start()).toBeUndefined();
    const out = await r.stop();
    expect(out).toHaveProperty('url');
    expect(p.log).toEqual(['mic asked', 'rec start', 'rec stop', 'mic closed', 'held']);
  });

  it('lets go of the old recording when a new one replaces it, and on discard', async () => {
    const p = platform();
    const r = new Recorder(p);
    await r.start();
    const first = (await r.stop()) as { url: string };
    await r.start();
    await r.stop();
    expect(p.log).toContain(`released ${first.url}`);
    r.discard();
    expect(p.log.filter((l) => l.startsWith('released'))).toHaveLength(2);
  });

  it('closes a microphone that arrives after the step was left', async () => {
    const p = platform();
    (p as Any).holdMic = true;
    const r = new Recorder(p);
    const started = r.start();
    r.cancel();
    p.releaseMic!();
    expect(await started).toBe('interrupted');
    expect(p.log).toEqual(['mic asked', 'mic closed']);
  });

  it('says why a capture failed, and never gives an answer for it', async () => {
    expect(await new Recorder(platform({ deny: 'NotAllowedError' })).start()).toBe('denied');
    expect(await new Recorder(platform({ deny: 'NotFoundError' })).start()).toBe('noMicrophone');
    expect(await new Recorder({}).start()).toBe('unsupported');
    const r = new Recorder(platform({ noData: true }));
    await r.start();
    expect(await r.stop()).toEqual({ failure: 'silence' });
  });
});
