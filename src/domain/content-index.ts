// Lookups over the approved content bundle that the rules need.

import { DEFAULT_EXIT_STEPS } from './params';
import type { ContentAssessment, ContentBundle, ContentLesson, ContentStep, ContentUnit, Facet, Skill } from './types';

/** Steps that teach rather than test (curriculum 05 § 2, § 9): never graded, never an exit check. */
export const TEACHING_STEPS: ReadonlySet<string> = new Set(['explain', 'dialogue', 'learn']);

export interface ContentIndex {
  bundle: ContentBundle;
  lesson: Map<string, ContentLesson>;
  unit: Map<string, ContentUnit>;
  assessment: Map<string, ContentAssessment>;
  step: Map<string, { step: ContentStep; lessonId: string; skill?: Skill }>;
  unitOfLesson: Map<string, ContentUnit>;
  /** Facets the content offers for each item: caps the "≥ 2 facets" rule. */
  facetsOf: Map<string, Set<Facet>>;
  /** Objective id → the facets its steps offer. */
  objectiveFacets: Map<string, Set<Facet>>;
  /** Objective id → lesson id. */
  objectiveLesson: Map<string, string>;
  /** Item id → the lesson that introduces it. */
  introducedBy: Map<string, string>;
  confusables: Map<string, string[]>;
}

export const isGraded = (s: ContentStep) => !TEACHING_STEPS.has(s.type);

export function introducedItems(l: ContentLesson): string[] {
  return Object.values(l.introduces ?? {}).flat();
}

/** The steps that form a lesson's exit check: those marked role "exit", else its last graded steps. */
export function exitSteps(l: ContentLesson): ContentStep[] {
  const marked = l.steps.filter((s) => s.role === 'exit');
  if (marked.length) return marked;
  return l.steps.filter(isGraded).slice(-DEFAULT_EXIT_STEPS);
}

export function buildIndex(bundle: ContentBundle): ContentIndex {
  const idx: ContentIndex = {
    bundle,
    lesson: new Map(bundle.lessons.map((l) => [l.id, l])),
    unit: new Map(bundle.units.map((u) => [u.id, u])),
    assessment: new Map(bundle.assessments.map((a) => [a.id, a])),
    step: new Map(),
    unitOfLesson: new Map(),
    facetsOf: new Map(),
    objectiveFacets: new Map(),
    objectiveLesson: new Map(),
    introducedBy: new Map(),
    confusables: new Map(Object.entries(bundle.confusables ?? {})),
  };
  for (const u of bundle.units) for (const { id } of u.lessons) idx.unitOfLesson.set(id, u);
  for (const l of bundle.lessons) {
    const skillOf = new Map(l.objectives.map((o) => [o.id, o.skill]));
    l.objectives.forEach((o) => {
      idx.objectiveLesson.set(o.id, l.id);
      idx.objectiveFacets.set(o.id, new Set());
    });
    introducedItems(l).forEach((id) => idx.introducedBy.set(id, l.id));
    for (const s of l.steps) {
      idx.step.set(s.id, { step: s, lessonId: l.id, skill: s.objective ? skillOf.get(s.objective) : undefined });
      if (!isGraded(s) || !s.facet) continue;
      for (const t of s.targets ?? []) {
        if (!idx.facetsOf.has(t)) idx.facetsOf.set(t, new Set());
        idx.facetsOf.get(t)!.add(s.facet);
      }
      if (s.objective) idx.objectiveFacets.get(s.objective)?.add(s.facet);
    }
  }
  return idx;
}
