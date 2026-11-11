// The last guard before a generated voice: text that is Qur'an is refused (requirements FR-051).
//
// The content already keeps Qur'anic text out of the spoken list (collect.mjs), and the build
// refuses a generated clip of it (scripts/content/audio-check.mjs). This guard catches what the
// structure cannot: Qur'anic words typed into an ordinary field. It compares letter skeletons
// (foldForQuranMatch) with the Tanzil text. A text is refused when
//   - all of it (two words or more) is a run of consecutive words of one ayah, or
//   - it contains a run of four or more consecutive words of one ayah, or
//   - it is, or contains, Qur'anic text shown in the content (quran_spot).
// A single word is not refused: most Qur'anic words are also ordinary Arabic.

import { foldForQuranMatch, quranWords } from '../../src/lib/arabic.mjs';

const RUN = 4;

export function buildQuranGuard(quran, contentQuranTexts = []) {
  const grams = new Map([[2, new Set()], [3, new Set()], [RUN, new Set()]]);
  for (const ayah of quran.ayahs.values()) {
    const words = foldForQuranMatch(quranWords(ayah).join(' '));
    for (const [n, set] of grams) for (let i = 0; i + n <= words.length; i++) set.add(words.slice(i, i + n).join(' '));
  }
  const shown = contentQuranTexts.map((t) => foldForQuranMatch(t).join(' ')).filter(Boolean);

  /** Why the text is Qur'anic, or null when it is not. */
  return function quranicReason(text) {
    const words = foldForQuranMatch(text);
    const joined = words.join(' ');
    if (shown.some((q) => joined === q || ` ${joined} `.includes(` ${q} `))) return 'it is Qur’anic text shown in a lesson';
    if ((words.length === 2 || words.length === 3) && grams.get(words.length).has(joined)) return 'all of it is consecutive words of an ayah';
    for (let i = 0; i + RUN <= words.length; i++) {
      if (grams.get(RUN).has(words.slice(i, i + RUN).join(' '))) return `it contains ${RUN} consecutive words of an ayah`;
    }
    return null;
  };
}

/** The Qur'anic text a bundle shows (filled from Tanzil by the bundler). */
export function quranTextsIn(bundle) {
  return (bundle.lessons ?? []).flatMap((l) => (l.steps ?? []).filter((s) => s.type === 'quran_spot' && s.payload?.text).map((s) => s.payload.text));
}
