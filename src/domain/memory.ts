// Replays the append-only learner events into per-item memory: attempts, first exposure,
// and an FSRS card per facet. Projections are always rebuildable from events (CLAUDE.md).

import type { ContentIndex } from './content-index';
import { fsrsRating } from './grading';
import { newCard, review, type Card } from './scheduler';
import type { AnswerEvent, Context, Facet, LearnerEvent } from './types';

export interface Attempt {
  at: number;
  correct: boolean;
  facet?: Facet;
  context: Context;
  stepId: string;
  runId: string;
  errorTag?: string;
}

export interface ItemMemory {
  itemId: string;
  firstSeenAt?: number;
  attempts: Attempt[];
  cards: Partial<Record<Facet, Card>>;
}

/** Events in time order; ties keep their given order (ids are time-sortable uuid v7 in the app). */
export function chronological(events: readonly LearnerEvent[]): LearnerEvent[] {
  return events
    .map((e, i) => ({ e, i, t: Date.parse(e.at) }))
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map(({ e }) => e);
}

/** Graded answers that count as evidence: everything except draft preview (FR-062). */
export function evidence(events: readonly LearnerEvent[]): AnswerEvent[] {
  return chronological(events).filter((e): e is AnswerEvent => e.kind === 'answer' && e.context !== 'preview');
}

/** Folds one event into a memory map, in place. Events must arrive in time order. */
function fold(items: Map<string, ItemMemory>, e: LearnerEvent, index: ContentIndex): void {
  if (e.context === 'preview') return;
  const at = Date.parse(e.at);
  for (const id of e.targets) {
    let m = items.get(id);
    if (!m) items.set(id, (m = { itemId: id, attempts: [], cards: {} }));
    if (m.firstSeenAt === undefined) m.firstSeenAt = at;
    if (e.kind !== 'answer') continue;
    m.attempts.push({ at, correct: e.correct, facet: e.facet, context: e.context, stepId: e.stepId, runId: e.runId, errorTag: e.errorTag });
    if (!e.facet) continue;
    const rating = fsrsRating({ ...e, stepType: index.step.get(e.stepId)?.step.type });
    m.cards[e.facet] = review(m.cards[e.facet] ?? newCard(at), at, rating);
  }
}

/** The full projection: every event, in time order. */
export function replayMemory(events: readonly LearnerEvent[], index: ContentIndex): Map<string, ItemMemory> {
  const items = new Map<string, ItemMemory>();
  for (const e of chronological(events)) fold(items, e, index);
  return items;
}

/** The latest time in a memory map (attempts and first exposures). */
function latestAt(memory: Map<string, ItemMemory>): number {
  let t = -Infinity;
  for (const m of memory.values()) t = Math.max(t, m.firstSeenAt ?? -Infinity, m.attempts.at(-1)?.at ?? -Infinity);
  return t;
}

/**
 * The live projection after one more event, without replaying everything.
 * Returns a new map; only the items the event touches are copied, so the old map is unchanged.
 * An event older than what the map already holds (possible after a sync) can't be folded on
 * top, so `undefined` is returned and the caller must replay in full.
 */
export function applyEvent(memory: Map<string, ItemMemory>, e: LearnerEvent, index: ContentIndex): Map<string, ItemMemory> | undefined {
  if (Date.parse(e.at) < latestAt(memory)) return undefined;
  const next = new Map(memory);
  for (const id of e.targets) {
    const m = next.get(id);
    if (m) next.set(id, { ...m, attempts: [...m.attempts], cards: { ...m.cards } });
  }
  fold(next, e, index);
  return next;
}
