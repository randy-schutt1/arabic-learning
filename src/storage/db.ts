// The one versioned IndexedDB database (docs/data-model.md § 1). Answer and exposure events
// are the source of truth; memory projections are rebuilt from them in memory and are not
// stored (decision log, M4). localStorage holds only the active profile id.

import Dexie, { type Table } from 'dexie';
import type { LearnerEvent } from '@/domain/types';

export const DB_NAME = 'arabic-learning';
export const SCHEMA_VERSION = 2;

export interface ProfileRow {
  id: string;
  name: string;
  createdAt: string;
  mode: 'adult';
}

export interface SettingsRow {
  profileId: string;
  dailyGoalMinutes: 5 | 10 | 15 | 20;
  translitOverride: 'curriculum' | 'always' | 'never';
  audioRate: 0.75 | 1;
  deviceVoiceName?: string;
  draftPreview: boolean;
  /** Last-writer-wins key for sync (M8). */
  updatedAt: string;
}

/** A stored event: the domain event plus its owner and the content build it was answered against. */
export type EventRow = LearnerEvent & { profileId: string; contentVersion: string };

/** One sitting: a lesson, review session, remediation pack or assessment attempt. Its id is the events' runId. */
export interface SessionRow {
  id: string;
  profileId: string;
  kind: 'lesson' | 'review' | 'remediation' | 'assessment' | 'preview';
  lessonId?: string;
  assessmentId?: string;
  packId?: string;
  /** A lesson run that is only the exit check again, after targeted practice (a "recheck"). Absent for a whole lesson. */
  part?: 'recheck';
  /** Graded steps from earlier lessons brought into this lesson run as a warm-up, chosen when it started. */
  warmup?: string[];
  status: 'open' | 'done' | 'abandoned';
  /** Index of the next step to show, for resuming (FR-023). */
  stepIndex: number;
  startedAt: string;
  updatedAt: string;
  endedAt?: string;
}

export interface AttemptRow {
  id: string;
  profileId: string;
  assessmentId: string;
  seed: string;
  items: { stepId: string; skill: string; area?: string }[];
  startedAt: string;
  finishedAt?: string;
  overall?: number;
  bySkill?: Record<string, number>;
  byArea?: Record<string, number>;
  passed?: boolean;
}

export interface PackRow {
  id: string;
  profileId: string;
  tag: string;
  createdAt: number;
  explainStepId?: string;
  itemStepIds: string[];
  exitStepId: string;
  clearedAt?: number;
}

/**
 * A local profile kept in a Google account (Course 1 step 4). One row per linked profile; the
 * account holds that one profile. Not part of backups: it says where this device syncs.
 */
export interface LinkRow {
  profileId: string;
  /** The Supabase Auth user id of the account. */
  userId: string;
  email: string;
  linkedAt: string;
  /** The last change (seq) pulled from the account. */
  pulledSeq: number;
  /** The newest document version (settings, run, attempt, pack) sent to the account. */
  docsPushedVersion: string;
  lastSyncedAt?: string;
}

/** An event saved here and not yet stored in the account. Written in the same transaction as the event. */
export interface OutboxRow {
  key: string;
  profileId: string;
}

export class AppDB extends Dexie {
  profiles!: Table<ProfileRow, string>;
  settings!: Table<SettingsRow, string>;
  events!: Table<EventRow, string>;
  sessions!: Table<SessionRow, string>;
  attempts!: Table<AttemptRow, string>;
  packs!: Table<PackRow, string>;
  links!: Table<LinkRow, string>;
  outbox!: Table<OutboxRow, string>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(SCHEMA_VERSION).stores({
      profiles: 'id',
      settings: 'profileId',
      events: 'id, profileId, [profileId+at]',
      sessions: 'id, profileId, [profileId+status]',
      attempts: 'id, profileId, assessmentId',
      packs: 'id, profileId, tag',
      syncQueue: 'eventId, profileId',
    });
    // Accounts and sync: links and the outbox. The unused syncQueue of version 1 is removed.
    this.version(2).stores({
      syncQueue: null,
      links: 'profileId, userId',
      outbox: 'key, profileId',
    });
  }
}

/** Why storage failed. Shown to the learner; an answer is never reported as saved when it wasn't (NFR-007). */
export class StorageError extends Error {
  constructor(
    readonly kind: 'unavailable' | 'quota' | 'failed',
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

export function toStorageError(e: unknown): StorageError {
  if (e instanceof StorageError) return e;
  const name = (e as { name?: string })?.name ?? '';
  const inner = (e as { inner?: { name?: string } })?.inner?.name ?? '';
  if (name === 'QuotaExceededError' || inner === 'QuotaExceededError') return new StorageError('quota', 'This device has no room left to save progress.', e);
  if (/MissingAPI|InvalidState|OpenFailed|DatabaseClosed|SecurityError/.test(name) || /InvalidState|SecurityError/.test(inner)) {
    return new StorageError('unavailable', 'This browser is not letting the app save progress (private mode or blocked site data?).', e);
  }
  return new StorageError('failed', 'Saving failed. Nothing was recorded; try again.', e);
}

/** Opens the database, turning a refusal into a StorageError the UI can explain. */
export async function openDb(name = DB_NAME): Promise<AppDB> {
  const db = new AppDB(name);
  try {
    await db.open();
    return db;
  } catch (e) {
    throw toStorageError(e);
  }
}
