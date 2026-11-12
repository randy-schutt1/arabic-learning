export const NEEDS_EXPLICIT_APPROVAL: string[];
export const TEXT_LEAVES: string[];
export const ADDABLE_LEAVES: string[];
/** False while the owner has suspended the review gate (2026-11-12): every lesson reaches learners. */
export const REVIEW_GATE: boolean;
export function isApproved(o: unknown): boolean;
export function isRetired(o: unknown): boolean;
export function bankIdsIn(value: unknown, out?: Set<string>): Set<string>;
export function bankItemsUsedBy(lesson: unknown): Set<string>;
export function lessonBlockers(lesson: unknown, bankById: Map<string, unknown>): string[];
export function editableFields(item: unknown, opts?: { skipSteps?: boolean }): { path: string; value: string; added?: boolean }[];
