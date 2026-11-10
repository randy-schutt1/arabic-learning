// Every number the learning rules use, in one place. Each cites the curriculum rule it
// implements (docs/curriculum/05-exercise-assessment-framework.md). Change the curriculum
// and this file together, and a scenario test must fail first (CLAUDE.md).

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

/** § 4.1: FSRS target retention. Fuzz off so scheduling is deterministic. */
export const TARGET_RETENTION = 0.9;

/** § 4.1: a correct answer faster than this (ms) on a choice-type step rates Easy. */
export const FAST_ANSWER_MS = 4_000;

/** § 4.2 state 3 Familiar: accuracy over the last N attempts. */
export const FAMILIAR_WINDOW = 6;
export const FAMILIAR_MIN_ACCURACY = 0.85;
/** § 4.2 state 3 Familiar: distinct facets answered correctly (capped by the facets the content offers for the item). */
export const FAMILIAR_MIN_FACETS = 2;
/**
 * § 4.2 state 3 Familiar needs "≥ 85% over the last 6 attempts". With fewer attempts the
 * window is all attempts, but at least this many are required, so one lucky answer is
 * never "reliable". (Interpretation recorded in docs/decision-log.md, M3.)
 */
export const FAMILIAR_MIN_ATTEMPTS = 3;

/** § 4.2 state 4 Mastered: a correct answer at least this long after first exposure. */
export const DELAYED_RECALL_MS = 48 * HOUR;

/** § 4.2 state 5 Retained: a correct answer after a gap of at least this long since the previous attempt. */
export const RETAINED_GAP_MS = 21 * DAY;

/** § 4.3: overdue items above which new lessons pause. Child cap kept for the future child mode. */
export const REVIEW_DEBT_CAP = { adult: 60, child: 30 } as const;

/** § 3 step 7: when a lesson marks no exit steps, its last N graded steps are the exit check. */
export const DEFAULT_EXIT_STEPS = 3;

/** § 5: assessment defaults (overridden by an Assessment's passRule). */
export const PASS_OVERALL = 0.8;
export const PASS_SKILL_FLOOR = 0.7;
export const RETAKE_AFTER_HOURS = 24;

/** § 5: spaced retention checks after unit mastery. */
export const RETENTION_CHECK_DAYS = [7, 21, 60] as const;
export const RETENTION_CHECK_ITEMS = 5;

/** § 6.2: the same error tag this many times within the window creates a remediation pack. */
export const REMEDIATION_TRIGGER_COUNT = 3;
export const REMEDIATION_WINDOW_MS = 7 * DAY;
/** § 6.2: targeted items per pack. */
export const REMEDIATION_MIN_ITEMS = 6;
export const REMEDIATION_MAX_ITEMS = 10;

/** FR-034: rough seconds per review item, to fit a session into the daily goal. */
export const SECONDS_PER_REVIEW_ITEM = 15;

/** § 4.1: facets unlock in tiers; tier 2 needs item state ≥ 2, tier 3 needs state ≥ 3. */
export const FACET_TIER = {
  listen: 1,
  recognize: 1,
  analyze: 1,
  recall: 2,
  spell: 2,
  produce_written: 2,
  produce_spoken: 3,
} as const;
