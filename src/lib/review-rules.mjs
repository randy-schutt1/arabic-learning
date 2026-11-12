// The review rules shared by the content build, reviews-pull and the Review screen (M7). Plain JS
// so the scripts and the app use the very same rules (like arabic.mjs).

/** Flags whose items need an approval of their own: "approve the rest" never covers them (FR-073). */
export const NEEDS_EXPLICIT_APPROVAL = ['quranic_citation', 'religious_content', 'tajweed'];

/** Fields the teacher may correct in "Approve with edit": text only (Arabic, English, transliteration, glosses, explanations, articulation and common-error notes, feedback), never ids or structure. */
export const TEXT_LEAVES = ['ar', 'en', 'translit', 'literal', 'pausalForm', 'canDo', 'message', 'short', 'long', 'articulation', 'why', 'right', 'wrong'];
/** Of those, the ones that may be added where an item has Arabic but lacks them. */
export const ADDABLE_LEAVES = ['translit', 'literal'];

/**
 * Whether lessons wait for an approval in Review before learners see them (FR-061).
 * **Suspended by the owner on 2026-11-12** (decision log): there is no teacher, only the two
 * learners, who report any problem themselves. While false, every lesson that passes the
 * build's checks is in the learner build, approved or not, unless it is retired. The rules
 * below still say what isn't approved, so Review keeps working. Set to true to bring the gate
 * back; nothing else needs to change.
 */
export const REVIEW_GATE = false;

const BANK_ID = /^(v|g|s|p)\.[A-Za-z0-9.-]+$/;
export const isApproved = (o) => o?.review?.status === 'approved';
export const isRetired = (o) => o?.review?.status === 'retired';

/** Bank item ids anywhere in a value (a step's payload or answer). */
export function bankIdsIn(value, out = new Set()) {
  if (typeof value === 'string') {
    if (BANK_ID.test(value)) out.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => bankIdsIn(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => bankIdsIn(v, out));
  return out;
}

/** Every bank item a lesson introduces, recycles, targets, or names in a step. */
export function bankItemsUsedBy(lesson) {
  const used = new Set([...Object.values(lesson.introduces ?? {}).flat(), ...(lesson.recycles ?? [])]);
  for (const s of lesson.steps ?? []) {
    (s.targets ?? []).forEach((t) => used.add(t));
    bankIdsIn([s.payload, s.answer]).forEach((t) => used.add(t));
  }
  return used;
}

/**
 * What keeps a lesson from learners (FR-061): the lesson itself, any step with a review record of
 * its own that isn't approved (a step without one is covered by the lesson's approval), and every
 * bank item it uses that isn't approved. In that order, without repeats.
 */
export function lessonBlockers(lesson, bankById) {
  const out = [];
  if (!isApproved(lesson)) out.push(lesson.id);
  for (const s of lesson.steps ?? []) if (s.review && !isApproved(s)) out.push(s.id);
  for (const id of bankItemsUsedBy(lesson)) if (!isApproved(bankById.get(id))) out.push(id);
  return [...new Set(out)];
}

/**
 * The text fields of an item that "Approve with edit" may change, as dotted paths with their
 * values. Fields added only where they're missing (translit, literal) are offered beside Arabic.
 * Steps are left out of a lesson's own fields when `skipSteps` is set.
 */
export function editableFields(item, { skipSteps = false } = {}) {
  const out = [];
  const walk = (v, path) => {
    if (Array.isArray(v)) {
      v.forEach((x, i) => walk(x, [...path, String(i)]));
      return;
    }
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (k === 'review' || k === 'sources' || k === 'clips' || k === 'reviewHash') continue;
      if (skipSteps && path.length === 0 && k === 'steps') continue;
      const p = [...path, k];
      if (typeof x === 'string' && TEXT_LEAVES.includes(k)) out.push({ path: p.join('.'), value: x });
      else if (path.length === 0 && k === 'gloss' && Array.isArray(x)) x.forEach((g, i) => typeof g === 'string' && out.push({ path: `gloss.${i}`, value: g }));
      else walk(x, p);
    }
    if (typeof v.ar === 'string' && v.ar.trim()) {
      for (const leaf of ADDABLE_LEAVES) if (v[leaf] === undefined) out.push({ path: [...path, leaf].join('.'), value: '', added: true });
    }
  };
  walk(item, []);
  return out;
}
