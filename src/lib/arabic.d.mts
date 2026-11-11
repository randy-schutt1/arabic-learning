export const FATHATAN: string;
export const DAMMATAN: string;
export const KASRATAN: string;
export const FATHA: string;
export const DAMMA: string;
export const KASRA: string;
export const SHADDA: string;
export const SUKUN: string;
export const DAGGER_ALIF: string;
export const TATWEEL: string;
export const SUN_LETTERS: Set<string>;

export interface Cluster {
  letter: string;
  marks: string[];
}

export type CompareMode = 'exact' | 'ignore_harakat' | 'ignore_case_endings';

export function isLetter(ch: string): boolean;
export function isMark(ch: string): boolean;
export function arabicWords(text: string): string[];
export function stripHarakat(text: string): string;
export function clusters(word: string): Cluster[];
export function articleLamIndex(cs: Cluster[]): number;
export function tashkilProblems(word: string): string[];
export function grammarLintProblems(word: string): string[];
export function arabicEqual(a: string, b: string, mode?: CompareMode): boolean;
export function quranWords(ayahText: string): string[];
export function spokenText(ar: string): string;
export function isSpeakable(text: { ar?: string; diacritics?: string } | null | undefined): boolean;
export function foldForQuranMatch(text: string): string[];
export function normalizeArabicInput(text: string): string;
export function arBareOf(ar: string): string;
