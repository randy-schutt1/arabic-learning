// Pure helpers for the teaching layer (curriculum 05 § 9).

import type { BankItem } from '@/content/types';

/** The grammar points an explain card teaches, which have something more to show under "More". */
export function morePoints(targets: string[] | undefined, bank: Map<string, BankItem & { kind: string }>): (BankItem & { kind: string })[] {
  return (targets ?? [])
    .map((id) => bank.get(id))
    .filter((g): g is BankItem & { kind: string } => !!g && g.kind === 'grammar' && !!(g.explanation?.full || g.explanation?.table || g.commonErrors?.length));
}

/**
 * What a re-teach shows (T6): the full explanation, open, with the "Watch out" note for the
 * learner's own mistake first. Without a tag it is the normal "More".
 */
export function watchOutOrder(point: BankItem, tag?: string): NonNullable<BankItem['commonErrors']> {
  const all = point.commonErrors ?? [];
  if (!tag) return all;
  return [...all.filter((e) => e.tag === tag), ...all.filter((e) => e.tag !== tag)];
}

/** Paragraphs of a full explanation: a blank line starts a new one. */
export const paragraphs = (text?: string) => (text ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

/** The items a lesson introduces, in its own order: words and phrases, letters, then grammar. */
export function introducedOf(lesson: { introduces?: Record<string, string[]> }): string[] {
  const i = lesson.introduces ?? {};
  return [...(i.vocab ?? []), ...(i.phrases ?? []), ...(i.sounds ?? []), ...(i.grammar ?? [])];
}
