// Grades one answer to one step, and maps the result to an FSRS rating (curriculum 05 § 4.1).
// Pure: Arabic comparison goes through src/lib/arabic.mjs, the only module that compares Arabic.

import { arabicEqual, type CompareMode } from '@/lib/arabic.mjs';
import { TEACHING_STEPS } from './content-index';
import { FAST_ANSWER_MS } from './params';
import type { ContentStep, SelfRating } from './types';

export type Response =
  | { choice: string }
  | { pairs: Record<string, string> }
  | { tiles: string[] }
  | { text: string }
  | { mark: string }
  | { selfRating: SelfRating };

export interface GradeResult {
  /** False for steps that teach rather than test (explain, dialogue, learn). */
  graded: boolean;
  correct: boolean;
  errorTag?: string;
}

const CHOICE = new Set(['listen_choose', 'multiple_choice', 'image_choose', 'minimal_pair', 'quran_spot', 'translate_ar_en', 'write_letter_form', 'error_spot']);
const TILES = new Set(['sentence_build', 'word_order']);
const TYPED = new Set(['fill_blank', 'dictation', 'listen_transcribe', 'transform', 'translate_en_ar']);
const SELF = new Set(['flashcard', 'read_aloud', 'shadow', 'speak_respond', 'trace_letter']);

const accepted = (answer: unknown): string[] => (Array.isArray(answer) ? answer.map(String) : answer === undefined ? [] : [String(answer)]);

function compareMode(step: ContentStep): CompareMode {
  const m = step.grading?.mode;
  return m === 'ignore_harakat' || m === 'ignore_case_endings' ? m : 'exact';
}

/** The error tag a wrong tile answer earns: the tag of the first distractor tile used (payload.distractorTags), if any. */
function tileErrorTag(step: ContentStep, tiles: string[]): string | undefined {
  const tags = (step.payload?.distractorTags ?? {}) as Record<string, string>;
  return tiles.map((t) => tags[t]).find(Boolean);
}

export function gradeStep(step: ContentStep, response: Response): GradeResult {
  if (TEACHING_STEPS.has(step.type)) return { graded: false, correct: false };

  if (SELF.has(step.type) && 'selfRating' in response) {
    return { graded: true, correct: response.selfRating !== 'again' };
  }
  if (CHOICE.has(step.type) && 'choice' in response) {
    const correct = accepted(step.answer).includes(response.choice);
    const chosen = step.payload?.options?.find((o) => o.id === response.choice);
    return { graded: true, correct, errorTag: correct ? undefined : chosen?.errorTag };
  }
  if (step.type === 'match' && 'pairs' in response) {
    const expected = (step.answer ?? {}) as Record<string, string>;
    const keys = Object.keys(expected);
    const correct = keys.length === Object.keys(response.pairs).length && keys.every((k) => response.pairs[k] === expected[k]);
    return { graded: true, correct };
  }
  if (TILES.has(step.type) && 'tiles' in response) {
    const built = response.tiles.join(' ');
    const correct = accepted(step.answer).some((a) => arabicEqual(a, built, 'exact'));
    return { graded: true, correct, errorTag: correct ? undefined : tileErrorTag(step, response.tiles) };
  }
  if (TYPED.has(step.type) && 'text' in response) {
    const mode = compareMode(step);
    const correct = accepted(step.answer).some((a) => arabicEqual(a, response.text, mode));
    return { graded: true, correct };
  }
  if (step.type === 'vocalize' && 'mark' in response) {
    return { graded: true, correct: accepted(step.answer).includes(response.mark) };
  }
  throw new Error(`gradeStep: response shape does not fit step type "${step.type}" (${step.id})`);
}

export type FsrsRating = 'again' | 'hard' | 'good' | 'easy';

/**
 * § 4.1: correct and fast = Easy; correct = Good; correct after a hint or a retry = Hard; wrong = Again.
 * A self-graded step uses the learner's own rating. "Fast" applies only to choice-type steps,
 * where speed reflects recall rather than typing.
 */
export function fsrsRating(a: { correct: boolean; hinted: boolean; retried?: boolean; latencyMs: number; selfRating?: SelfRating; stepType?: string }): FsrsRating {
  if (a.selfRating) return a.selfRating;
  if (!a.correct) return 'again';
  if (a.hinted || a.retried) return 'hard';
  if (a.stepType && CHOICE.has(a.stepType) && a.latencyMs < FAST_ANSWER_MS) return 'easy';
  return 'good';
}
