// The FSRS adapter (ts-fsrs, pinned). One card per (item, facet). Deterministic: no fuzz,
// and the review time is always passed in.

import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card } from 'ts-fsrs';
import { TARGET_RETENTION } from './params';
import type { FsrsRating } from './grading';

// Short-term (minute-scale) learning steps are off: the lesson itself repeats a missed item
// within the session (FR-022), so the scheduler works in days. A first Good review then comes
// back after about two days, which also suits the 48-hour delayed-recall rule (§ 4.2).
const scheduler = fsrs(generatorParameters({ request_retention: TARGET_RETENTION, enable_fuzz: false, enable_short_term: false }));

const RATING: Record<FsrsRating, Rating.Again | Rating.Hard | Rating.Good | Rating.Easy> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

export type { Card };
export { State };

export function newCard(at: number): Card {
  return createEmptyCard(new Date(at));
}

/** The card after a review at time `at` with the given rating. */
export function review(card: Card, at: number, rating: FsrsRating): Card {
  return scheduler.next(card, new Date(at), RATING[rating]).card;
}

export function isDue(card: Card, now: number): boolean {
  return card.due.getTime() <= now;
}
