// Backup export and import (requirements FR-081; docs/data-model.md).
//
// Export: one JSON file holding a profile, its settings and everything it did.
// Import: the file is validated in full first. Then it is applied in ONE transaction,
// so it lands whole or not at all. Import only ADDS: events are merged by id (importing
// the same file twice changes nothing), and nothing already on the device is deleted or
// overwritten, except that settings take whichever copy was changed last. A file that
// can't be read never touches stored progress.

import { z } from 'zod';
import { toStorageError, type AppDB, type EventRow } from '@/storage/db';

export const BACKUP_FORMAT = 'arabic-learning-backup';
export const BACKUP_VERSION = 1;

const iso = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'not a date');
const id = z.string().min(1).max(200);
const facet = z.enum(['recognize', 'recall', 'listen', 'spell', 'produce_spoken', 'produce_written', 'analyze']);
const context = z.enum(['lesson', 'review', 'remediation', 'assessment', 'preview']);

const eventBase = {
  id,
  at: iso,
  context,
  runId: id,
  lessonId: id.optional(),
  assessmentId: id.optional(),
  profileId: id,
  contentVersion: z.string(),
  targets: z.array(id),
};

export const eventSchema = z.discriminatedUnion('kind', [
  z.object({ ...eventBase, kind: z.literal('exposure'), stepId: id.optional() }).strict(),
  z
    .object({
      ...eventBase,
      kind: z.literal('answer'),
      stepId: id,
      facet: facet.optional(),
      correct: z.boolean(),
      errorTag: z.string().optional(),
      hinted: z.boolean(),
      retried: z.boolean().optional(),
      latencyMs: z.number().nonnegative(),
      selfRating: z.enum(['again', 'hard', 'good', 'easy']).optional(),
    })
    .strict(),
]);

const profileSchema = z.object({ id, name: z.string().min(1), createdAt: iso, mode: z.literal('adult') }).strict();
const settingsSchema = z
  .object({
    profileId: id,
    dailyGoalMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]),
    translitOverride: z.enum(['curriculum', 'always', 'never']),
    audioRate: z.union([z.literal(0.75), z.literal(1)]),
    deviceVoiceName: z.string().optional(),
    draftPreview: z.boolean(),
    updatedAt: iso,
  })
  .strict();
const sessionSchema = z
  .object({
    id,
    profileId: id,
    kind: context,
    lessonId: id.optional(),
    assessmentId: id.optional(),
    packId: id.optional(),
    part: z.literal('recheck').optional(),
    warmup: z.array(id).optional(),
    status: z.enum(['open', 'done', 'abandoned']),
    stepIndex: z.number().int().nonnegative(),
    startedAt: iso,
    updatedAt: iso,
    endedAt: iso.optional(),
  })
  .strict();
const attemptSchema = z
  .object({
    id,
    profileId: id,
    assessmentId: id,
    seed: z.string(),
    items: z.array(z.object({ stepId: id, skill: z.string(), area: z.string().optional() }).strict()),
    startedAt: iso,
    finishedAt: iso.optional(),
    overall: z.number().min(0).max(1).optional(),
    bySkill: z.record(z.string(), z.number()).optional(),
    byArea: z.record(z.string(), z.number()).optional(),
    passed: z.boolean().optional(),
  })
  .strict();
const packSchema = z
  .object({ id, profileId: id, tag: z.string(), createdAt: z.number(), explainStepId: id.optional(), itemStepIds: z.array(id), exitStepId: id, clearedAt: z.number().optional() })
  .strict();

const envelopeSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(BACKUP_VERSION),
    exportedAt: iso,
    app: z.object({ version: z.string(), build: z.string() }).strict(),
    profile: profileSchema,
    settings: settingsSchema,
    events: z.array(eventSchema),
    sessions: z.array(sessionSchema),
    attempts: z.array(attemptSchema),
    packs: z.array(packSchema),
  })
  .strict();

export type Backup = z.infer<typeof envelopeSchema>;

export class BackupError extends Error {
  constructor(readonly problems: string[]) {
    super(`This backup can't be restored: ${problems.slice(0, 3).join('; ')}${problems.length > 3 ? ` (and ${problems.length - 3} more)` : ''}`);
    this.name = 'BackupError';
  }
}

export async function exportBackup(db: AppDB, profileId: string, now: number, app: Backup['app']): Promise<{ text: string; fileName: string; backup: Backup }> {
  try {
    const [profile, settings, events, sessions, attempts, packs] = await db.transaction('r', [db.profiles, db.settings, db.events, db.sessions, db.attempts, db.packs], () =>
      Promise.all([
        db.profiles.get(profileId),
        db.settings.get(profileId),
        db.events.where('profileId').equals(profileId).sortBy('at'),
        db.sessions.where('profileId').equals(profileId).toArray(),
        db.attempts.where('profileId').equals(profileId).toArray(),
        db.packs.where('profileId').equals(profileId).toArray(),
      ]),
    );
    if (!profile || !settings) throw new Error(`No profile ${profileId}`);
    const backup = { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date(now).toISOString(), app, profile, settings, events, sessions, attempts, packs } as Backup;
    const day = backup.exportedAt.slice(0, 10);
    const safeName = profile.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'profile';
    return { text: JSON.stringify(backup), fileName: `arabic-learning-${safeName}-${day}.json`, backup };
  } catch (e) {
    throw toStorageError(e);
  }
}

/** Reads and checks a backup without touching storage. Every problem found is listed. */
export function inspectBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError(['the file is not JSON (was it cut short?)']);
  }
  if ((json as { format?: unknown })?.format !== BACKUP_FORMAT) throw new BackupError(['this is not an Arabic Learning backup file']);
  const version = (json as { version?: unknown }).version;
  if (typeof version === 'number' && version > BACKUP_VERSION) throw new BackupError([`it was written by a newer app (format ${version}); update the app first`]);
  const parsed = envelopeSchema.safeParse(json);
  if (!parsed.success) throw new BackupError(parsed.error.issues.map((i) => `${i.path.join('.') || 'file'}: ${i.message}`));
  const b = parsed.data;
  const problems: string[] = [];
  const owner = b.profile.id;
  if (b.settings.profileId !== owner) problems.push('settings belong to a different profile');
  for (const [name, rows] of [['events', b.events], ['sessions', b.sessions], ['attempts', b.attempts], ['packs', b.packs]] as const) {
    const ids = new Set<string>();
    for (const r of rows) {
      if (r.profileId !== owner) problems.push(`${name}: ${r.id} belongs to a different profile`);
      if (ids.has(r.id)) problems.push(`${name}: ${r.id} appears twice`);
      ids.add(r.id);
    }
  }
  if (problems.length) throw new BackupError(problems);
  return b;
}

export interface ImportResult {
  profileId: string;
  createdProfile: boolean;
  eventsAdded: number;
  eventsAlreadyPresent: number;
}

/**
 * Restores a backup into this device, whole or not at all. If anything is wrong (the file,
 * or an event id already used by another profile here), it throws and nothing is changed.
 */
export async function importBackup(db: AppDB, text: string): Promise<ImportResult> {
  const b = inspectBackup(text);
  try {
    return await db.transaction('rw', [db.profiles, db.settings, db.events, db.sessions, db.attempts, db.packs, db.links, db.outbox], async () => {
      const owner = b.profile.id;
      const existingProfile = await db.profiles.get(owner);
      if (!existingProfile) await db.profiles.add(b.profile);

      const currentSettings = await db.settings.get(owner);
      if (!currentSettings || currentSettings.updatedAt < b.settings.updatedAt) await db.settings.put(b.settings);

      const already = await db.events.bulkGet(b.events.map((e) => e.id));
      const fresh: EventRow[] = [];
      let present = 0;
      already.forEach((row, i) => {
        if (!row) fresh.push(b.events[i] as EventRow);
        else if (row.profileId !== owner) throw new BackupError([`event ${row.id} already belongs to another profile on this device`]);
        else present += 1;
      });
      await db.events.bulkAdd(fresh);
      // A profile kept in an account sends what the backup added there on the next sync.
      if (await db.links.get(owner)) await db.outbox.bulkPut(fresh.map((e) => ({ key: e.id, profileId: owner })));

      for (const [table, rows] of [
        [db.sessions, b.sessions],
        [db.attempts, b.attempts],
        [db.packs, b.packs],
      ] as const) {
        const have = await (table as typeof db.sessions).bulkGet(rows.map((r) => r.id));
        for (let i = 0; i < rows.length; i++) {
          if (!have[i]) await (table as typeof db.sessions).add(rows[i] as never);
          else if (have[i]!.profileId !== owner) throw new BackupError([`${rows[i].id} already belongs to another profile on this device`]);
        }
      }
      return { profileId: owner, createdProfile: !existingProfile, eventsAdded: fresh.length, eventsAlreadyPresent: present };
    });
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw toStorageError(e);
  }
}
