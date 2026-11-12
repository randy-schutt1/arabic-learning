// Daily review, retention checks and the one next action on Today
// (curriculum 05 § 4.1, § 5, § 6.3; requirements FR-010, FR-034).

import { shuffle } from '@/lib/random';
import { isGraded, type ContentIndex } from './content-index';
import type { MasteryLevel } from './mastery';
import type { ItemMemory } from './memory';
import { DAY, FACET_TIER, RETENTION_CHECK_DAYS, RETENTION_CHECK_ITEMS, SECONDS_PER_REVIEW_ITEM } from './params';
import { isDue } from './scheduler';
import type { Facet } from './types';

export interface DueCard {
  itemId: string;
  facet: Facet;
  due: number;
}

/** § 4.1: listen/recognize first; recall/spell once the item is Learning (≥ 2); spoken production once Familiar (≥ 3). */
export function facetUnlocked(facet: Facet, level: MasteryLevel): boolean {
  const tier = FACET_TIER[facet];
  return tier === 1 || (tier === 2 && level >= 2) || (tier === 3 && level >= 3);
}

export function dueCards(memory: Map<string, ItemMemory>, levelOf: (itemId: string) => MasteryLevel, now: number): DueCard[] {
  const out: DueCard[] = [];
  for (const m of memory.values()) {
    const level = levelOf(m.itemId);
    for (const [facet, card] of Object.entries(m.cards) as [Facet, NonNullable<ItemMemory['cards'][Facet]>][]) {
      if (isDue(card, now) && facetUnlocked(facet, level)) out.push({ itemId: m.itemId, facet, due: card.due.getTime() });
    }
  }
  return out.sort((a, b) => a.due - b.due || a.itemId.localeCompare(b.itemId) || a.facet.localeCompare(b.facet));
}

/** § 4.3 review debt: distinct items with at least one due card. */
export function overdueItems(due: readonly DueCard[]): number {
  return new Set(due.map((d) => d.itemId)).size;
}

/**
 * FR-034: a review session within the daily goal. Most overdue first; a learned confusable of
 * an included item joins it (interleaving letters and sounds that are easily confused), then
 * the order is shuffled with the seed and no item appears twice in a row.
 */
export function buildReviewSession(
  due: readonly DueCard[],
  goalMinutes: number,
  seed: string,
  confusables: ReadonlyMap<string, string[]>,
  learnedCard: (itemId: string) => DueCard | undefined,
): DueCard[] {
  const cap = Math.max(1, Math.floor((goalMinutes * 60) / SECONDS_PER_REVIEW_ITEM));
  const picked: DueCard[] = [];
  const key = (d: DueCard) => `${d.itemId}|${d.facet}`;
  const have = new Set<string>();
  const add = (d: DueCard) => {
    if (picked.length < cap && !have.has(key(d))) {
      picked.push(d);
      have.add(key(d));
    }
  };
  for (const d of due) {
    add(d);
    for (const c of confusables.get(d.itemId) ?? []) {
      if (picked.some((p) => p.itemId === c)) continue;
      const card = learnedCard(c);
      if (card) add(card);
    }
    if (picked.length >= cap) break;
  }
  const mixed = shuffle(picked, seed);
  for (let i = 1; i < mixed.length; i++) {
    if (mixed[i].itemId !== mixed[i - 1].itemId) continue;
    const j = mixed.findIndex((d, k) => k > i && d.itemId !== mixed[i].itemId && (k + 1 >= mixed.length || mixed[k + 1]?.itemId !== mixed[i - 1].itemId));
    if (j > 0) [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed;
}

/** § 5: which retention checks (days after unit mastery) are due and not yet done. */
export function retentionChecksDue(unitMasteredAt: number, now: number, done: ReadonlySet<number>): number[] {
  return RETENTION_CHECK_DAYS.filter((d) => now - unitMasteredAt >= d * DAY && !done.has(d));
}

/** § 5: the items of a retention check: up to 5 mastered items of the unit, least recently answered first. */
export function retentionCheckItems(unitItems: readonly string[], memory: Map<string, ItemMemory>, levelOf: (id: string) => MasteryLevel): string[] {
  return unitItems
    .filter((id) => levelOf(id) >= 4)
    .sort((a, b) => (memory.get(a)?.attempts.at(-1)?.at ?? 0) - (memory.get(b)?.attempts.at(-1)?.at ?? 0) || a.localeCompare(b))
    .slice(0, RETENTION_CHECK_ITEMS);
}

/** A step from a lesson already seen that practises this item in this facet; the least recently used first, ties broken by the seed. */
export function pickReviewStep(itemId: string, facet: Facet, index: ContentIndex, seenLessonIds: ReadonlySet<string>, lastUsed: ReadonlyMap<string, number>, seed: string): string | undefined {
  const options = [...index.step.values()].filter((s) => seenLessonIds.has(s.lessonId) && isGraded(s.step) && s.step.facet === facet && (s.step.targets ?? []).includes(itemId)).map((s) => s.step.id);
  return shuffle(options, `${seed}:${itemId}:${facet}`).sort((a, b) => (lastUsed.get(a) ?? 0) - (lastUsed.get(b) ?? 0))[0];
}

export type NextAction =
  | { kind: 'review'; count: number }
  | { kind: 'remediation'; packId: string }
  | { kind: 'assessment'; assessmentId: string }
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'done' };

/** FR-010 / § 6.3: due reviews first, then active remediation, then an open unit test (§ 5), then the next lesson. */
export function nextAction(s: { dueItems: number; activePackId?: string; assessmentId?: string; nextLessonId?: string }): NextAction {
  if (s.dueItems > 0) return { kind: 'review', count: s.dueItems };
  if (s.activePackId) return { kind: 'remediation', packId: s.activePackId };
  if (s.assessmentId) return { kind: 'assessment', assessmentId: s.assessmentId };
  if (s.nextLessonId) return { kind: 'lesson', lessonId: s.nextLessonId };
  return { kind: 'done' };
}

/** § 6.3: the three weakest objectives still short of Mastered, lowest accuracy first. */
export function weakestObjectives(objectives: readonly { id: string; level: MasteryLevel; accuracy: number }[], n = 3): string[] {
  return objectives
    .filter((o) => o.level >= 1 && o.level < 4)
    .sort((a, b) => a.accuracy - b.accuracy || a.level - b.level || a.id.localeCompare(b.id))
    .slice(0, n)
    .map((o) => o.id);
}
