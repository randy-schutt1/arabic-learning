// What the teacher reviews, built from the draft bundle (FR-070): the items that keep each lesson
// from learners, grouped by lesson in course order, with the teacher's decisions laid over them.
// Pure; uses the same rules as the content build (src/lib/review-rules.mjs).

import { lessonBlockers, NEEDS_EXPLICIT_APPROVAL } from '@/lib/review-rules.mjs';
import type { Bundle } from '@/content/types';

export type ItemKind = 'lesson' | 'step' | 'vocab' | 'grammar' | 'sound';

export interface ReviewItem {
  id: string;
  kind: ItemKind;
  hash: string;
  flags: string[];
  /** Needs an approval of its own: "approve the rest" never covers it (FR-073). */
  explicit: boolean;
  /** The item as it is in the draft bundle. */
  data: Record<string, unknown>;
  /** Lessons that use it. */
  usedIn: string[];
}

export interface Decision {
  id: string;
  item_id: string;
  item_kind: ItemKind;
  item_hash: string;
  decision: 'approve' | 'approve_edit' | 'return';
  edit: Record<string, string> | null;
  note: string | null;
  bulk: boolean;
  reviewer?: string;
  decided_at?: string;
}

export interface LessonGroup {
  lessonId: string;
  title: string;
  unit: string;
  items: ReviewItem[];
}

type Raw = Record<string, unknown> & { id: string; review?: { status?: string; flags?: string[] }; reviewHash?: string };

export function buildQueue(bundle: Bundle): LessonGroup[] {
  const bank = new Map<string, Raw & { kind: ItemKind }>();
  for (const [kind, list] of [['vocab', bundle.vocab], ['grammar', bundle.grammar], ['sound', bundle.sounds]] as const) {
    for (const it of list as unknown as Raw[]) bank.set(it.id, { ...it, kind });
  }
  const order = new Map(bundle.units.flatMap((u) => u.lessons.map((l, i) => [l.id, u.order * 1000 + i] as const)));
  const lessons = [...bundle.lessons].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  const usedIn = new Map<string, string[]>();
  const blockers = new Map<string, string[]>();
  for (const l of lessons) {
    const ids = lessonBlockers(l, bank);
    blockers.set(l.id, ids);
    ids.forEach((id) => usedIn.set(id, [...(usedIn.get(id) ?? []), l.id]));
  }

  const placed = new Set<string>();
  const groups: LessonGroup[] = [];
  for (const l of lessons) {
    const items: ReviewItem[] = [];
    for (const id of blockers.get(l.id) ?? []) {
      if (placed.has(id)) continue;
      placed.add(id);
      const lesson = l as unknown as Raw;
      const step = (l.steps as unknown as Raw[]).find((s) => s.id === id);
      const raw: (Raw & { kind?: ItemKind }) | undefined = id === l.id ? { ...lesson, kind: 'lesson' } : step ? { ...step, kind: 'step' } : bank.get(id);
      if (!raw) continue;
      const flags = raw.review?.flags ?? [];
      items.push({ id, kind: raw.kind!, hash: String(raw.reviewHash ?? ''), flags, explicit: flags.some((f) => NEEDS_EXPLICIT_APPROVAL.includes(f)), data: raw, usedIn: usedIn.get(id) ?? [] });
    }
    // The lesson card goes last in its group: its words and rules are decided first.
    items.sort((a, b) => Number(a.kind === 'lesson') - Number(b.kind === 'lesson'));
    if (items.length) groups.push({ lessonId: l.id, title: l.title.en, unit: l.unit, items });
  }
  return groups;
}

/**
 * The teacher's latest decision on each item, when it was made on the item as it is now. A
 * decision on an older version of the item doesn't count: the item needs reviewing again.
 */
export function currentDecisions(groups: LessonGroup[], decisions: Decision[]): Map<string, Decision> {
  const hashOf = new Map(groups.flatMap((g) => g.items.map((i) => [i.id, i.hash] as const)));
  const out = new Map<string, Decision>();
  for (const d of decisions) if (hashOf.get(d.item_id) === d.item_hash) out.set(d.item_id, d);
  return out;
}

/** The items "approve the rest of this lesson" would approve: undecided, and not needing their own approval. */
export function restOfLesson(group: LessonGroup, decided: Map<string, Decision>): ReviewItem[] {
  return group.items.filter((i) => !decided.has(i.id) && !i.explicit);
}
