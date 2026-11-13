export type Counts = Record<string, number>;
export type Tree = Record<string, Counts>;
export type Diff = { file: string; rule: string; was: number; now: number };
export const RULES: Record<string, { why: string; find: (src: string) => string[] }>;
export function scanSource(src: string): Counts;
export function scanTree(root?: string): Tree;
export function compare(counts: Tree, baseline: Tree): { up: Diff[]; down: Diff[] };
