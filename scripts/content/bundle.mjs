// Splits validated content into the learner bundle and the draft bundle.
//
//   bundleContent(files, quran, { gate }) → { approved, draft, report }
//
// With the review gate on (the default here, and requirements FR-061, FR-073), a lesson is
// playable for learners only when the lesson, every one of its steps, every bank item it
// introduces, recycles or targets, and every Qur'anic text it shows are approved; otherwise
// it is listed as awaiting review. With the gate off (REVIEW_GATE in review-rules.mjs, which
// the content build passes: suspended by the owner on 2026-11-12), every lesson that isn't
// retired is playable. Either way the report lists what isn't approved yet, for Review.
// The learner bundle keeps its old name ("approved") so nothing else has to change. Qur'anic text is taken from the Tanzil file here, so the app
// never ships the whole text and never shows hand-typed ayahs.

import { quranWords } from '../../src/lib/arabic.mjs';
import { bankItemsUsedBy, isApproved, isRetired, lessonBlockers } from '../../src/lib/review-rules.mjs';
import { reviewHash } from './review-hash.mjs';

/** Learner-facing copy: drops planning fields (source citations, reviewer notes). */
function forLearners(obj) {
  if (Array.isArray(obj)) return obj.map(forLearners);
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'sources') continue;
    if (k === 'review') {
      out.review = { status: v.status };
      continue;
    }
    out[k] = forLearners(v);
  }
  return out;
}

function withQuranText(lesson, quran) {
  return {
    ...lesson,
    steps: (lesson.steps ?? []).map((s) => {
      if (s.type !== 'quran_spot') return s;
      const words = quranWords(quran.ayahs.get(s.payload.ref) ?? '');
      const [from, to] = s.payload.words ?? [1, words.length];
      return { ...s, payload: { ...s.payload, text: words.slice(from - 1, to).join(' '), credit: 'Tanzil Project, tanzil.net' } };
    }),
  };
}

export function bundleContent(files, quran, { gate = true } = {}) {
  const bank = new Map();
  const lessons = [];
  const units = [];
  const assessments = [];
  for (const { data } of files) {
    if (data.kind === 'vocab_bank' || data.kind === 'grammar_bank' || data.kind === 'sound_bank') data.items.forEach((it) => bank.set(it.id, { ...it, bankKind: data.kind }));
    else if (data.kind === 'lesson') lessons.push(data);
    else if (data.kind === 'unit') units.push(data);
    else if (data.kind === 'assessment') assessments.push(data);
  }

  const playable = new Map();
  const awaiting = new Map();
  for (const l of lessons) {
    const blockers = lessonBlockers(l, bank);
    if (blockers.length) awaiting.set(l.id, blockers);
    if (gate ? !blockers.length : !isRetired(l)) playable.set(l.id, { lesson: l, used: bankItemsUsedBy(l) });
  }

  const approvedBank = new Set();
  for (const { used } of playable.values()) used.forEach((id) => approvedBank.add(id));
  const bankList = (kind, ids) =>
    [...ids]
      .map((id) => bank.get(id))
      .filter((it) => it && it.bankKind === kind)
      .map((it) => {
        const copy = { ...it };
        delete copy.bankKind;
        return copy;
      });

  const unitIndex = units
    .sort((a, b) => a.order - b.order)
    .map((u) => ({
      id: u.id,
      order: u.order,
      title: u.title,
      track: u.track ?? 'core',
      prerequisites: u.prerequisites ?? { hard: [] },
      lessons: u.lessons.map((id) => ({ id, status: playable.has(id) ? 'available' : 'awaiting_review' })),
      assessments: u.assessments ?? [],
    }));

  const approved = forLearners({
    units: unitIndex,
    lessons: [...playable.values()].map(({ lesson }) => withQuranText(lesson, quran)),
    vocab: bankList('vocab_bank', approvedBank),
    grammar: bankList('grammar_bank', approvedBank),
    sounds: bankList('sound_bank', approvedBank),
    assessments: assessments.filter((a) => (gate ? isApproved(a) : !isRetired(a))),
  });

  // The draft bundle is what the teacher reviews (M7): each item carries the hash of its source
  // form, taken before anything is added here, so a decision can be matched to what was seen.
  const hashedLesson = (l) => ({
    ...withQuranText(l, quran),
    reviewHash: reviewHash(l),
    steps: withQuranText(l, quran).steps.map((s, i) => ({ ...s, reviewHash: reviewHash(l.steps[i]) })),
  });
  const hashedBank = (kind) => bankList(kind, new Set(bank.keys())).map((it) => ({ ...it, reviewHash: reviewHash(it) }));
  const draft = {
    units: unitIndex,
    lessons: lessons.map(hashedLesson),
    vocab: hashedBank('vocab_bank'),
    grammar: hashedBank('grammar_bank'),
    sounds: hashedBank('sound_bank'),
    assessments,
  };

  const report = {
    reviewGate: gate,
    lessons: lessons.length,
    playable: playable.size,
    awaitingReview: Object.fromEntries(awaiting),
    bankItems: bank.size,
    approvedBankItems: [...bank.values()].filter(isApproved).length,
  };
  return { approved, draft, report };
}
