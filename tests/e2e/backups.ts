import { expect, type Page, type TestInfo } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { draft } from './lesson-driver';

// A learner restored from a backup that holds a full history of some units (every step answered
// right, a few hours ago), built here from the content. Shared by the checkpoint and course tests.

const TEACHING = new Set(['learn', 'explain', 'dialogue']);
const SELF = new Set(['read_aloud', 'shadow', 'speak_respond', 'flashcard', 'trace_letter']);

export function unitsBackup(info: TestInfo, units: string[], name = 'units.json'): string {
  const t0 = Date.now() - 3 * 3_600_000;
  let t = t0;
  const events: unknown[] = [];
  const base = { profileId: 'p-e2e', contentVersion: 'e2e' };
  for (const unitId of units) {
    for (const { id } of draft.units.find((u) => u.id === unitId)!.lessons) {
      const lesson = draft.lessons.find((l) => l.id === id)!;
      const ordered = [...lesson.steps.filter((s) => s.role !== 'exit'), ...lesson.steps.filter((s) => s.role === 'exit')];
      for (const s of ordered) {
        t += 1000;
        const common = { ...base, id: `e2e-${s.id}`, at: new Date(t).toISOString(), context: 'lesson', runId: `run-${id}`, lessonId: id, targets: s.targets ?? [] };
        if (TEACHING.has(s.type)) events.push({ ...common, kind: 'exposure' });
        else events.push({ ...common, kind: 'answer', stepId: s.id, ...(s.facet ? { facet: s.facet } : {}), correct: true, hinted: false, latencyMs: 2000, ...(SELF.has(s.type) ? { selfRating: 'good' } : {}) });
      }
    }
  }
  const at = new Date(t0).toISOString();
  const backup = {
    format: 'arabic-learning-backup',
    version: 1,
    exportedAt: new Date(t).toISOString(),
    app: { version: 'e2e', build: 'e2e' },
    profile: { id: 'p-e2e', name: 'Randy', createdAt: at, mode: 'adult' },
    settings: { profileId: 'p-e2e', dailyGoalMinutes: 15, translitOverride: 'curriculum', audioRate: 1, draftPreview: false, updatedAt: at },
    events,
    sessions: [],
    attempts: [],
    packs: [],
  };
  const file = info.outputPath(name);
  writeFileSync(file, JSON.stringify(backup));
  return file;
}

export async function restoreUnits(page: Page, info: TestInfo, units: string[]) {
  await page.goto('/');
  await page.getByTestId('backup-file').setInputFiles(unitsBackup(info, units));
  await page.locator('[data-action="restore"]').click();
  await expect(page.getByTestId('today-next')).toBeVisible();
}
