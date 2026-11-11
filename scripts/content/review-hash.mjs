// The hash of a content item as the teacher sees it in Review (M7). The teacher's decision carries
// it, and reviews-pull applies a decision only while the item still has the same hash: an item
// changed since it was reviewed is never approved by an old decision.
//
// What counts: everything in the item except review records, at any depth. A lesson's hash
// covers its steps, because approving a lesson approves the steps that have no review record of
// their own (bundle.mjs). Keys are sorted, so formatting never changes a hash.

import { createHash } from 'node:crypto';

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .filter((k) => k !== 'review')
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export function reviewHash(item) {
  return createHash('sha256').update(canonical(item), 'utf8').digest('hex').slice(0, 32);
}

/** The kind of a bank item as Review names it, from its bank. */
export const KIND_OF_BANK = { vocab_bank: 'vocab', grammar_bank: 'grammar', sound_bank: 'sound' };
