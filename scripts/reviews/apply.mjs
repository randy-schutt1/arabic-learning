// Applies the teacher's decisions to the content files (requirements FR-071–FR-073). Pure apart
// from the `validate` function it is given: nothing is read or written here.
//
//   applyReviews(files, decisions, { validate }) → { applied, skipped, touched }
//
// The rules:
//   - Per item, the newest decision counts (order of arrival); older ones are reported as replaced.
//   - A decision already applied (its id is the item's review.decisionId) is not applied again.
//   - A decision is applied only while the item is exactly as the teacher saw it (reviewHash).
//   - A bulk approval ("approve the rest of this lesson") never approves a Qur'anic, religious or
//     Tajweed item (FR-073); those need a decision of their own.
//   - An edit may change only the text of a field: Arabic, English, transliteration, literal
//     gloss, pausal form, can-do statement, explanation, articulation or common-error note,
//     feedback message, or one of a word's glosses. The
//     Arabic is normalised through arabic.mjs, and arBare beside it is made again.
//   - After each decision the whole content is checked (validate). A decision that leaves it
//     invalid is undone and reported, and the next one is tried.

import { arBareOf, normalizeArabicInput } from '../../src/lib/arabic.mjs';
import { KIND_OF_BANK, reviewHash } from '../content/review-hash.mjs';

import { ADDABLE_LEAVES, NEEDS_EXPLICIT_APPROVAL, TEXT_LEAVES as LEAVES } from '../../src/lib/review-rules.mjs';

export { NEEDS_EXPLICIT_APPROVAL };
const TEXT_LEAVES = new Set(LEAVES);
const ADDABLE = new Set(ADDABLE_LEAVES);

/** Every reviewable item in the content, by id: { kind, file, get(), parentLesson? }. */
export function indexItems(files) {
  const items = new Map();
  for (const f of files) {
    const d = f.data;
    if (KIND_OF_BANK[d.kind]) d.items.forEach((it, i) => items.set(it.id, { kind: KIND_OF_BANK[d.kind], file: f, get: () => f.data.items[i] }));
    else if (d.kind === 'lesson') {
      items.set(d.id, { kind: 'lesson', file: f, get: () => f.data });
      d.steps.forEach((s, i) => items.set(s.id, { kind: 'step', file: f, get: () => f.data.steps[i] }));
    }
  }
  return items;
}

const date = (iso) => String(iso).slice(0, 10);

/** Applies one edit map to an item; returns the changes, or a reason it can't be applied. */
function applyEdit(item, edit) {
  const changes = [];
  for (const [path, value] of Object.entries(edit ?? {})) {
    const parts = path.split('.');
    const leaf = parts.at(-1);
    const isGloss = parts.length === 2 && parts[0] === 'gloss' && /^\d+$/.test(leaf);
    if (!TEXT_LEAVES.has(leaf) && !isGloss) return { error: `"${path}" is not a text field that can be edited` };
    if (typeof value !== 'string' || !value.trim()) return { error: `"${path}" must be non-empty text` };
    let parent = item;
    for (const p of parts.slice(0, -1)) {
      parent = parent?.[/^\d+$/.test(p) ? Number(p) : p];
      if (!parent || typeof parent !== 'object') return { error: `"${path}" does not exist in this item` };
    }
    const key = /^\d+$/.test(leaf) ? Number(leaf) : leaf;
    const before = parent[key];
    if (typeof before !== 'string' && !(before === undefined && ADDABLE.has(leaf) && typeof parent.ar === 'string')) return { error: `"${path}" does not exist in this item` };
    const after = leaf === 'ar' ? normalizeArabicInput(value) : value.trim();
    if (after === before) continue;
    parent[key] = after;
    changes.push({ path, before, after });
    if (leaf === 'ar' && typeof parent.arBare === 'string') parent.arBare = arBareOf(after);
  }
  return { changes };
}

export function applyReviews(files, decisions, { validate }) {
  const items = indexItems(files);
  const applied = [];
  const skipped = [];
  const touched = new Set();

  const ordered = [...decisions].sort((a, b) => Number(a.seq ?? 0) - Number(b.seq ?? 0) || String(a.decided_at).localeCompare(String(b.decided_at)));
  const latest = new Map();
  for (const d of ordered) {
    const prev = latest.get(d.item_id);
    if (prev) skipped.push({ decision: prev, reason: 'replaced by a later decision on the same item', quiet: true });
    latest.set(d.item_id, d);
  }

  for (const id of [...latest.keys()].sort()) {
    const d = latest.get(id);
    const found = items.get(id);
    if (!found) {
      skipped.push({ decision: d, reason: 'no such item in the content' });
      continue;
    }
    if (found.kind !== d.item_kind) {
      skipped.push({ decision: d, reason: `the item is a ${found.kind}, not a ${d.item_kind}` });
      continue;
    }
    const item = found.get();
    if (item.review?.decisionId === d.id) {
      skipped.push({ decision: d, reason: 'already applied', quiet: true });
      continue;
    }
    if (reviewHash(item) !== d.item_hash) {
      skipped.push({ decision: d, reason: 'the item has changed since the teacher saw it; it needs reviewing again' });
      continue;
    }
    const flags = item.review?.flags ?? [];
    if (d.bulk && flags.some((f) => NEEDS_EXPLICIT_APPROVAL.includes(f))) {
      skipped.push({ decision: d, reason: `flagged ${flags.filter((f) => NEEDS_EXPLICIT_APPROVAL.includes(f)).join(', ')}: needs an approval of its own, not "approve the rest"` });
      continue;
    }

    const before = structuredClone(found.file.data);
    let changes = [];
    if (d.decision === 'approve_edit') {
      const out = applyEdit(item, d.edit);
      if (out.error) {
        found.file.data = before;
        skipped.push({ decision: d, reason: out.error });
        continue;
      }
      changes = out.changes;
    }
    const review = { ...(item.review ?? {}), reviewedBy: d.reviewer, reviewedAt: date(d.decided_at), decisionId: d.id };
    if (d.decision === 'return') {
      Object.assign(review, { status: 'draft', needsTeacherReview: true, notes: `Returned by ${d.reviewer} on ${date(d.decided_at)}: ${d.note}` });
    } else {
      Object.assign(review, { status: 'approved', needsTeacherReview: false });
      if (d.note) review.notes = `${d.reviewer} on ${date(d.decided_at)}: ${d.note}`;
      else delete review.notes;
    }
    item.review = review;

    const errors = validate(files);
    if (errors.length) {
      found.file.data = before;
      skipped.push({ decision: d, reason: `the content would not pass its checks: ${errors.slice(0, 3).map((e) => `[${e.code}] ${e.message}`).join('; ')}` });
      continue;
    }
    touched.add(found.file.path);
    applied.push({ decision: d, kind: found.kind, file: found.file.path, changes });
  }
  return { applied, skipped, touched: [...touched].sort() };
}
