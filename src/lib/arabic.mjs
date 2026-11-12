// The ONE module that inspects, normalises and compares Arabic text (CLAUDE.md).
// Plain JavaScript so build scripts (scripts/content/*.mjs) and the app share it.
// Types: arabic.d.mts. Rules here follow the spelling conventions in
// docs/curriculum/08-qa-report.md § 2.

/** Short vowels, sukūn, shadda, tanwīn and the dagger alif. */
export const FATHATAN = 'ً';
export const DAMMATAN = 'ٌ';
export const KASRATAN = 'ٍ';
export const FATHA = 'َ';
export const DAMMA = 'ُ';
export const KASRA = 'ِ';
export const SHADDA = 'ّ';
export const SUKUN = 'ْ';
export const DAGGER_ALIF = 'ٰ';
export const TATWEEL = 'ـ';

const MARKS = new Set([FATHATAN, DAMMATAN, KASRATAN, FATHA, DAMMA, KASRA, SHADDA, SUKUN, DAGGER_ALIF]);
const VOWELS = new Set([FATHA, DAMMA, KASRA, SUKUN, FATHATAN, DAMMATAN, KASRATAN]);
const TANWIN = new Set([FATHATAN, DAMMATAN, KASRATAN]);

/** Letters U+0621–U+064A (hamza … yā'). */
export function isLetter(ch) {
  const c = ch.codePointAt(0);
  return c >= 0x0621 && c <= 0x064a && ch !== TATWEEL;
}
export function isMark(ch) {
  return MARKS.has(ch);
}

/** The 14 sun letters: after ال they take shadda and the lām is silent. */
export const SUN_LETTERS = new Set([...'تثدذرزسشصضطظلن']);

/** Arabic words in a string (runs of letters and marks). */
export function arabicWords(text) {
  return text.match(/[ء-ْٰٱ]+/g) ?? [];
}

/** Remove harakat (for `arBare` and harakat-insensitive comparison). Keeps letters, including ٱ. */
export function stripHarakat(text) {
  return [...text.normalize('NFC')].filter((ch) => !MARKS.has(ch)).join('');
}

/** A word split into letters, each with the marks that follow it. */
export function clusters(word) {
  const out = [];
  for (const ch of word) {
    if (isMark(ch) && out.length) out[out.length - 1].marks.push(ch);
    else out.push({ letter: ch, marks: [] });
  }
  return out;
}

/**
 * Where an `ال` (with optional proclitic وَ فَ بِ كَ, or لِ + ل) begins, return the
 * index of the cluster holding the lām of the article; otherwise -1.
 */
export function articleLamIndex(cs) {
  const letters = cs.map((c) => c.letter);
  let i = 0;
  if (letters.length > 3 && 'وفبك'.includes(letters[0]) && cs[0].marks.length && letters[1] === 'ا' && letters[2] === 'ل') i = 1;
  if (letters[i] === 'ا' && letters[i + 1] === 'ل' && letters.length > i + 2) return i + 1;
  // لِلّٰهِ (lillāh): li- + the name of Allah, written with one doubled lām (shadda and dagger alif)
  // before ه. That lām is the name's own, not ال before a moon letter, so there is no article to lint.
  if (letters.join('') === 'لله' && cs[1].marks.includes(SHADDA) && cs[1].marks.includes(DAGGER_ALIF)) return -1;
  // لِلْبَيْتِ: lām of "for" + the article whose alif is dropped.
  if (letters[0] === 'ل' && cs[0].marks.includes(KASRA) && letters[1] === 'ل' && letters.length > 2) return 1;
  return -1;
}

/**
 * Completeness of harakat in one fully vowelled word (MSA learner spelling).
 * Allowed bare: ا ى آ ٱ; و after ḍamma and ي after kasra (long vowels);
 * the lām of ال before a sun letter (it carries nothing; the next letter carries shadda).
 * Returns a list of problems (empty = fine).
 */
export function tashkilProblems(word) {
  const problems = [];
  if (word.normalize('NFC') !== word) problems.push('not NFC-normalised');
  if (word.includes(TATWEEL)) problems.push('contains tatweel');
  const cs = clusters(word);
  const lam = articleLamIndex(cs);
  cs.forEach((c, i) => {
    if (!isLetter(c.letter)) return;
    if (c.marks.some((m) => VOWELS.has(m) || m === DAGGER_ALIF)) return;
    if ('اىآ'.includes(c.letter)) return;
    const prev = i > 0 ? cs[i - 1].marks : [];
    if (c.letter === 'و' && prev.includes(DAMMA)) return;
    if (c.letter === 'ي' && prev.includes(KASRA)) return;
    if (i === lam && cs[i + 1] && SUN_LETTERS.has(cs[i + 1].letter)) return;
    problems.push(`no haraka on ${c.letter}${i === cs.length - 1 ? ' (final letter)' : ` (letter ${i + 1})`}`);
  });
  return problems;
}

/**
 * Grammar and spelling lint for one word. Catches errors that a mark-completeness
 * check cannot: marks present but wrong.
 */
export function grammarLintProblems(word) {
  const problems = [];
  const cs = clusters(word);
  const lam = articleLamIndex(cs);
  const last = cs.length - 1;
  cs.forEach((c, i) => {
    const vowels = c.marks.filter((m) => VOWELS.has(m));
    if (vowels.length > 1) problems.push(`two vowels on one letter (${c.letter})`);
    if (c.marks.some((m) => TANWIN.has(m)) && i !== last && !(i === last - 1 && cs[last].letter === 'ا' && c.marks.includes(FATHATAN)) && !(i === last - 1 && 'ىء'.includes(cs[last].letter))) {
      problems.push(`tanwīn before the end of the word (${c.letter})`);
    }
  });
  if (lam >= 0) {
    if (cs.some((c) => c.marks.some((m) => TANWIN.has(m)))) problems.push('ال together with tanwīn');
    const next = cs[lam + 1];
    if (next) {
      if (SUN_LETTERS.has(next.letter)) {
        if (cs[lam].marks.length) problems.push(`lām of ال marked before sun letter ${next.letter}`);
        if (!next.marks.includes(SHADDA)) problems.push(`sun letter ${next.letter} after ال needs shadda`);
      } else {
        if (!cs[lam].marks.includes(SUKUN)) problems.push(`lām of ال needs sukūn before moon letter ${next.letter}`);
        if (next.marks.includes(SHADDA)) problems.push(`moon letter ${next.letter} after ال takes no shadda`);
      }
    }
  }
  return problems;
}

/**
 * Compare two Arabic strings for grading.
 * - exact: identical after NFC and whitespace normalisation
 * - ignore_harakat: identical letters
 * - ignore_case_endings: identical except the final mark(s) of each word
 */
export function arabicEqual(a, b, mode = 'exact') {
  const tidy = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (mode === 'ignore_harakat') return stripHarakat(tidy(a)) === stripHarakat(tidy(b));
  if (mode === 'ignore_case_endings') {
    const drop = (s) =>
      tidy(s)
        .split(' ')
        .map((w) => w.replace(/[ً-ْ]+$/u, ''))
        .join(' ');
    return drop(a) === drop(b);
  }
  return tidy(a) === tidy(b);
}

/** Words of a Tanzil ayah: split on spaces, skipping tokens with no letter (pause marks). */
export function quranWords(ayahText) {
  return ayahText.split(' ').filter((t) => /[ء-يٱ]/u.test(t));
}

// ---------------------------------------------------------------- audio (M6)

const BLANK = /_{2,}|…/;
/** Symbols used between examples in prompts (←, /, —). A voice would read them out or stumble, so they become a pause. */
const SEPARATORS = /\s*(?:←|→|\/|—|–)\s*/g;

/**
 * The text a voice is given for a piece of vowelled Arabic: the same letters and harakat, with
 * the separators between examples turned into the Arabic comma (a pause). Nothing else changes.
 */
export function spokenText(ar) {
  return ar.normalize('NFC').replace(SEPARATORS, '، ').replace(/\s+/g, ' ').trim();
}

/**
 * Whether a piece of Arabic should have audio: it has Arabic letters, it is vowelled (a bare
 * letter or unvowelled word has no single right pronunciation), and it is not a sentence with a
 * gap in it (the gap is the question).
 */
export function isSpeakable(text) {
  if (!text || typeof text.ar !== 'string') return false;
  if ((text.diacritics ?? 'full') === 'none') return false;
  if (BLANK.test(text.ar)) return false;
  return arabicWords(text.ar).some((w) => [...w].some(isLetter));
}

/**
 * A rough letter skeleton for one purpose only: telling whether a string is Qur'anic text before
 * it could reach a generated voice. Harakat, Qur'anic annotation marks and tatweel go; the hamza
 * seats, alif maqṣūra and tā' marbūṭa are folded; and every alif is dropped, because the Uthmani
 * text often writes a long ā as a dagger alif where standard spelling writes ا. Both sides of a
 * comparison must be folded with this. Never use it for grading or display.
 */
export function foldForQuranMatch(text) {
  return text
    .normalize('NFC')
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ا/g, '')
    .replace(/[^ء-ي\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

// ---------------------------------------------------------------- teacher edits (M7)

/** Arabic typed by the teacher in Review: NFC, single spaces, no tatweel, trimmed. */
export function normalizeArabicInput(text) {
  return text.normalize('NFC').replace(/ـ/g, '').replace(/\s+/g, ' ').trim();
}

/** The `arBare` that goes with a vowelled string. */
export function arBareOf(ar) {
  return stripHarakat(ar);
}
