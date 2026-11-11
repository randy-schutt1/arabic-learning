// Which Arabic in the content is spoken, and where it is used.
//
// Spoken: every vowelled ArabicText that the app offers a Play button for (prompts, what a
// listening step says, explain examples, dialogue lines, the right answers shown in feedback),
// plus the bank items' own forms (Learn cards, Notes, review sessions), and grammar points'
// examples and table cells ("More", Notes). Not spoken:
//   - Qur'anic text. A quran_spot step is never visited, and no Qur'anic text is an ArabicText
//     (it is a reference filled from Tanzil). It is played only from a verified recitation.
//   - Wrong-on-purpose text: options with an errorTag, and listed distractors.
//   - Bare letters and unvowelled text, and sentences with a gap (isSpeakable).

import { isSpeakable, spokenText } from '../../src/lib/arabic.mjs';

const isQuranStep = (s) => s?.type === 'quran_spot' || !!s?.payload?.ref;

/** Map spokenText → { ar, uses: [where] } over a bundle ({ lessons, vocab, grammar, sounds }). */
export function collectSpoken(bundle) {
  const out = new Map();
  const add = (t, where) => {
    if (!isSpeakable(t)) return;
    const key = spokenText(t.ar);
    if (!out.has(key)) out.set(key, { ar: t.ar, uses: [] });
    out.get(key).uses.push(where);
  };
  for (const lesson of bundle.lessons ?? []) {
    for (const s of lesson.steps ?? []) {
      if (isQuranStep(s)) continue;
      const at = `${s.id} (${s.type})`;
      const p = s.payload ?? {};
      const distractors = new Set(p.distractors ?? []);
      add(s.prompt, `${at} prompt`);
      add(p.say, `${at} say`);
      (p.examples ?? []).forEach((e, i) => add(e, `${at} example ${i + 1}`));
      (p.lines ?? []).forEach((l, i) => add(l.text, `${at} line ${i + 1}`));
      for (const o of p.options ?? []) {
        if (o.errorTag || !o.text || distractors.has(o.text.ar)) continue;
        if (String(s.answer) === o.id) add(o.text, `${at} answer`);
      }
    }
  }
  for (const kind of ['vocab', 'grammar', 'sounds']) {
    for (const item of bundle[kind] ?? []) {
      for (const field of ['lemma', 'feminine', 'plural', 'name']) add(item[field], `${item.id} ${field}`);
      // Grammar points show their examples and their table under "More" and in Notes (curriculum 05 § 9).
      (item.examples ?? []).forEach((e, i) => add(e, `${item.id} example ${i + 1}`));
      (item.explanation?.table?.rows ?? []).forEach((row, r) => row.forEach((cell, c) => typeof cell === 'object' && add(cell, `${item.id} table ${r + 1}.${c + 1}`)));
    }
  }
  return out;
}
