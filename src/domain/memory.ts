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

export function replayMemory(events: readonly LearnerEvent[], index: ContentIndex): Map<string, ItemMemory> {
  const items = new Map<string, ItemMemory>();
  const get = (id: string) => {
    let m = items.get(id);
    if (!m) items.set(id, (m = { itemId: id, attempts: [], cards: {} }));
    return m;
  };
  for (const e of chronological(events)) {
    if (e.context === 'preview') continue;
    const at = Date.parse(e.at);
    for (const id of e.targets) {
      const m = get(id);
      if (m.firstSeenAt === undefined) m.firstSeenAt = at;
      if (e.kind !== 'answer') continue;
      m.attempts.push({ at, correct: e.correct, facet: e.facet, context: e.context, stepId: e.stepId, runId: e.runId, errorTag: e.errorTag });
      if (!e.facet) continue;
      const rating = fsrsRating({ ...e, stepType: index.step.get(e.stepId)?.step.type });
      m.cards[e.facet] = review(m.cards[e.facet] ?? newCard(at), at, rating);
    }
  }
  return items;
}
