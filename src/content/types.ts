// Shapes of the content bundles written by scripts/content/build.mjs
// (src/content/approved.generated.json and public/content/draft.json).
// The full contract is content/schema/content.schema.json.

import type { ContentBundle, ContentLesson, ContentStep, Facet, Skill } from '@/domain/types';

/** A clip from the audio manifest, attached by the content build (scripts/content/audio-check.mjs). */
export interface Clip {
  file: string;
  source: 'tts' | 'recorded' | 'recitation';
  voice?: string;
  verified: boolean;
  reciter?: string;
  credit?: string;
}

/** All the clips of one text: a recording (played whatever the voice), and one generated clip per voice offered. */
export interface Clips {
  recorded?: Clip;
  tts: Clip[];
}

/** A generated voice a learner can choose (Settings), with a sample clip when one exists. */
export interface VoiceOption {
  id: string;
  label: string;
  sample?: string;
}

export interface ArabicText {
  ar: string;
  clips?: Clips;
  en: string;
  translit?: string;
  literal?: string;
  audio?: string;
  diacritics?: 'full' | 'case_endings_omitted' | 'partial' | 'none';
  pausalForm?: string;
}

export interface Option {
  id: string;
  text?: ArabicText;
  errorTag?: string;
}

export interface Step extends Omit<ContentStep, 'payload'> {
  prompt?: ArabicText;
  payload?: Record<string, unknown> & {
    say?: ArabicText;
    options?: Option[];
    examples?: ArabicText[];
    lines?: { speaker: string; text: ArabicText }[];
    left?: { id: string; text: ArabicText }[];
    right?: { id: string; text: ArabicText }[];
    tiles?: string[];
    distractors?: string[];
    template?: string;
    bank?: string[];
    letter?: string;
    form?: string;
    allowSelfReport?: boolean;
    text?: string;
    credit?: string;
    recitation?: Clip;
  };
  review?: { status: string };
}

export interface Lesson extends Omit<ContentLesson, 'steps'> {
  title: ArabicText;
  track?: 'core' | 'foundations' | 'quran_bridge' | 'tajweed';
  estimatedMinutes?: number;
  objectives: { id: string; canDo: string; skill: Skill }[];
  steps: Step[];
  review?: { status: string };
}

/** A table under a grammar point's "More" (curriculum 05 § 9, T2). Cells are text or Arabic. */
export interface GrammarTable {
  head: string[];
  rows: (string | ArabicText)[][];
}

export interface BankItem {
  id: string;
  lemma?: ArabicText;
  name?: ArabicText;
  letter?: string;
  feminine?: ArabicText;
  plural?: ArabicText;
  confusables?: string[];
  contrasts?: string[];
  // Words and phrases
  pos?: string;
  gender?: 'm' | 'f';
  gloss?: string[];
  introducedIn?: string;
  // Letters
  forms?: { isolated?: string; initial?: string; medial?: string; final?: string };
  articulation?: string;
  sun?: boolean;
  // Grammar points
  explanation?: { short?: string; full?: string; table?: GrammarTable };
  examples?: ArabicText[];
  commonErrors?: { tag: string; wrong: string; right: string; why: string }[];
  review?: { status: string; flags?: string[] };
}

export interface Bundle {
  units: { id: string; order: number; title: { en: string; ar?: string }; track: string; prerequisites: { hard?: string[] }; lessons: { id: string; status: 'available' | 'awaiting_review' }[]; assessments: string[] }[];
  lessons: Lesson[];
  vocab: BankItem[];
  grammar: BankItem[];
  sounds: BankItem[];
  assessments: ContentBundle['assessments'];
  voices?: VoiceOption[];
}

export type { Facet };

/** The rules' view of a content bundle: lessons as they are, plus confusable items. */
export function toDomainBundle(b: Bundle): ContentBundle {
  const confusables: Record<string, string[]> = {};
  for (const item of [...b.vocab, ...b.sounds]) {
    const linked = [...(item.confusables ?? []), ...(item.contrasts ?? [])];
    if (linked.length) confusables[item.id] = linked;
  }
  return { units: b.units, lessons: b.lessons, assessments: b.assessments, confusables };
}
