export type Theme = 'light' | 'dark';
export type Tokens = Record<Theme, Record<string, string>>;
export type Pair = { fg: string; bg: string; min: number; use: string };
export type Row = Pair & { theme: Theme; ratio: number; ok: boolean; missing?: string };

export const TEXT: number;
export const UI: number;
export const PAIRS: Pair[];
export function parseTokens(css: string): Tokens;
export function ratio(a: string, b: string): number;
export function checkPairs(tokens: Tokens, pairs?: Pair[]): Row[];
