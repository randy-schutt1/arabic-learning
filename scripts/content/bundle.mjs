// Splits validated content into the learner bundle (approved only) and the draft bundle.
//
//   bundleContent(files, quran) → { approved, draft, report }
//
// A lesson is playable for learners only when the lesson, every one of its steps,
// every bank item it introduces, recycles or targets, and every Qur'anic text it
// shows are approved (requirements FR-061, FR-073). Otherwise it is listed as
// awaiting review. Qur'anic text is taken from the Tanzil file here, so the app
// never ships the whole text and never shows hand-typed ayahs.

import { quranWords } from '../../src/lib/arabic.mjs';

const BANK_ID = /^(v|g|s|p)\.[A-Za-z0-9.-]+$/;
const isApproved = (o) => o?.review?.status === 'approved';

function bankIdsIn(value, out = new Set()) {
  if (typeof value === 'string') {
    if (BANK_ID.test(value)) out.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => bankIdsIn(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => bankIdsIn(v, out));
  return out;
}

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

export function bundleContent(files, quran) {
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
    const blockers = [];
    if (!isApproved(l)) blockers.push(l.id);
    for (const s of l.steps ?? []) if (s.review && !isApproved(s)) blockers.push(s.id);
    const used = new Set([...Object.values(l.introduces ?? {}).flat(), ...(l.recycles ?? [])]);
    for (const s of l.steps ?? []) {
      (s.targets ?? []).forEach((t) => used.add(t));
      bankIdsIn([s.payload, s.answer]).forEach((t) => used.add(t));
    }
    for (const id of used) if (!isApproved(bank.get(id))) blockers.push(id);
    if (blockers.length) awaiting.set(l.id, [...new Set(blockers)]);
    else playable.set(l.id, { lesson: l, used });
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
    assessments: assessments.filter(isApproved),
  });

  const draft = {
    units: unitIndex,
    lessons: lessons.map((l) => withQuranText(l, quran)),
    vocab: bankList('vocab_bank', new Set(bank.keys())),
    grammar: bankList('grammar_bank', new Set(bank.keys())),
    sounds: bankList('sound_bank', new Set(bank.keys())),
    assessments,
  };

  const report = {
    lessons: lessons.length,
    playable: playable.size,
    awaitingReview: Object.fromEntries(awaiting),
    bankItems: bank.size,
    approvedBankItems: [...bank.values()].filter(isApproved).length,
  };
  return { approved, draft, report };
}
