// Personalised remediation (curriculum 05 § 6): repeated error tags or a failed test skill
// create a short targeted pack; a correct exit item clears it.

import { shuffle } from '@/lib/random';
import { isGraded, type ContentIndex } from './content-index';
import { evidence } from './memory';
import { REMEDIATION_MAX_ITEMS, REMEDIATION_TRIGGER_COUNT, REMEDIATION_WINDOW_MS } from './params';
import type { ContentStep, LearnerEvent } from './types';

export interface RemediationPack {
  id: string;
  /** An error tag, or "skill:<skill>" for a failed assessment skill. */
  tag: string;
  createdAt: number;
  explainStepId?: string;
  itemStepIds: string[];
  exitStepId: string;
}

export interface PackRecord {
  tag: string;
  createdAt: number;
  clearedAt?: number;
}

/**
 * § 6.2: tags that need a new pack now. An error tag needs one when it occurred at least 3 times
 * in the last 7 days, counting only errors after the latest pack for that tag; a failed skill
 * needs one at once. Never while a pack for the same tag is still active.
 */
export function remediationTriggers(events: readonly LearnerEvent[], now: number, packs: readonly PackRecord[], failedSkills: readonly string[] = []): string[] {
  const active = new Set(packs.filter((p) => p.clearedAt === undefined).map((p) => p.tag));
  const lastPack = new Map<string, number>();
  for (const p of packs) lastPack.set(p.tag, Math.max(lastPack.get(p.tag) ?? -Infinity, p.createdAt));
  const counts = new Map<string, number>();
  for (const e of evidence(events)) {
    const at = Date.parse(e.at);
    if (e.correct || !e.errorTag || at > now || now - at > REMEDIATION_WINDOW_MS) continue;
    if (at <= (lastPack.get(e.errorTag) ?? -Infinity)) continue;
    counts.set(e.errorTag, (counts.get(e.errorTag) ?? 0) + 1);
  }
  const tags = [...counts].filter(([tag, n]) => n >= REMEDIATION_TRIGGER_COUNT && !active.has(tag)).map(([tag]) => tag);
  for (const s of failedSkills) if (!active.has(`skill:${s}`)) tags.push(`skill:${s}`);
  return tags.sort();
}

function carriesTag(step: ContentStep, tag: string): boolean {
  if (step.payload?.options?.some((o) => o.errorTag === tag)) return true;
  if (step.feedback?.byError && tag in step.feedback.byError) return true;
  const distractorTags = (step.payload?.distractorTags ?? {}) as Record<string, string>;
  return Object.values(distractorTags).includes(tag);
}

const SOUND_LOOP = ['minimal_pair', 'shadow', 'read_aloud'];

/**
 * § 6.2–6.4: one re-teach `explain`, up to 10 targeted items, and one exit item, all from
 * lessons the learner has already seen. A sound confusion runs minimal_pair → shadow → read_aloud
 * first. Returns undefined when nothing in the seen lessons carries the tag.
 */
export function buildRemediationPack(tag: string, index: ContentIndex, seenLessonIds: readonly string[], seed: string, createdAt: number): RemediationPack | undefined {
  const seen = new Set(seenLessonIds);
  const steps = [...index.step.values()].filter((s) => seen.has(s.lessonId));
  const skill = tag.startsWith('skill:') ? tag.slice(6) : undefined;
  const tagged = steps.filter((s) => isGraded(s.step) && (skill ? s.skill === skill : carriesTag(s.step, tag)));
  if (!tagged.length) return undefined;
  const items = new Set(tagged.flatMap((s) => s.step.targets ?? []));
  const candidates = steps.filter((s) => isGraded(s.step) && (s.step.targets ?? []).some((t) => items.has(t))).map((s) => s.step);

  const remediateId = tagged.map((s) => s.step.feedback?.byError?.[tag]?.remediate).find((id) => id && index.step.get(id)?.step.type === 'explain');
  const explain = remediateId ?? steps.find((s) => s.step.type === 'explain' && (s.step.targets ?? []).some((t) => items.has(t)))?.step.id;

  const mixed = shuffle(candidates, `${seed}:${tag}`);
  const isSound = candidates.some((s) => s.type === 'minimal_pair');
  const ordered = isSound ? [...mixed].sort((a, b) => rank(a) - rank(b)) : mixed;
  const exit = ordered.length > 1 ? ordered[ordered.length - 1] : ordered[0];
  const body = (ordered.length > 1 ? ordered.slice(0, -1) : ordered).slice(0, REMEDIATION_MAX_ITEMS);
  return { id: `pack:${tag}:${createdAt}`, tag, createdAt, explainStepId: explain, itemStepIds: body.map((s) => s.id), exitStepId: exit.id };

  function rank(s: ContentStep): number {
    const i = SOUND_LOOP.indexOf(s.type);
    return i === -1 ? SOUND_LOOP.length : i;
  }
}

/** A pack is cleared by a correct answer to its exit item in that pack's own run. */
export function packClearedAt(pack: RemediationPack, events: readonly LearnerEvent[]): number | undefined {
  const done = evidence(events).find((e) => e.context === 'remediation' && e.runId === pack.id && e.stepId === pack.exitStepId && e.correct);
  return done ? Date.parse(done.at) : undefined;
}
