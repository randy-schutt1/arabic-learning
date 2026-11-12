// Application commands over storage and the learning rules (docs/architecture.md § 2, § 4).
// Components call these; they never touch Dexie or the rules directly.
//
// Guarantees:
//  - An answer is graded and saved in one transaction, at the moment it is graded (FR-023).
//    The live projection is updated only after the transaction commits, so a failed save
//    leaves nothing behind and the caller gets a StorageError (NFR-007).
//  - Submitting the same event id twice records it once (a double tap is harmless).
//  - Projections are always rebuildable from events; `rebuild` does exactly that.

import { applyEvent, chronological as chronologicalEvents, gradeStep, isGraded, replayMemory, type AnswerEvent, type ContentIndex, type ExposureEvent, type GradeResult, type ItemMemory, type LearnerEvent, type Response } from '@/domain';
import { toStorageError, type AppDB, type EventRow, type PackRow, type AttemptRow, type ProfileRow, type SessionRow, type SettingsRow } from '@/storage/db';

/** A request the rules refuse (wrong run, unknown step, ungraded step). Not a storage failure. */
export class ProgressError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProgressError';
  }
}

export interface Clock {
  now(): number;
}
export const systemClock: Clock = { now: () => Date.now() };

export interface StoreOptions {
  db: AppDB;
  index: ContentIndex;
  /** Build id of the content the events are answered against. */
  contentVersion: string;
  clock?: Clock;
  newId?: () => string;
}

export const DEFAULT_SETTINGS: Omit<SettingsRow, 'profileId' | 'updatedAt'> = {
  dailyGoalMinutes: 15,
  translitOverride: 'curriculum',
  audioRate: 1,
  draftPreview: false,
};

export interface AnswerInput {
  profileId: string;
  runId: string;
  /** Made by the caller before submitting, so a repeated submit is recognised. */
  eventId: string;
  stepId: string;
  response: Response;
  hinted?: boolean;
  retried?: boolean;
  latencyMs: number;
}

export interface AnswerOutcome {
  event: AnswerEvent;
  grade: GradeResult;
  /** True when this event id had already been saved; nothing new was written. */
  duplicate: boolean;
}

/**
 * The version for an edit of a saved row: now, or just after the version it edits if that is later
 * (another device's clock ahead of this one). Sync keeps the newer copy, so an edit must always be
 * newer than what it edits.
 */
export function editVersion(previous: string | undefined, now: string): string {
  if (!previous || previous < now) return now;
  return new Date(Date.parse(previous) + 1).toISOString();
}

/** The domain event inside a stored row (drops the owner and content version). */
function strip(row: EventRow): LearnerEvent {
  const e: Partial<EventRow> = { ...row };
  delete e.profileId;
  delete e.contentVersion;
  return e as LearnerEvent;
}

export class ProgressStore {
  private readonly db: AppDB;
  private readonly index: ContentIndex;
  private readonly contentVersion: string;
  private readonly clock: Clock;
  private readonly newId: () => string;
  /** Live projections per profile, kept in step with the database after each commit. */
  private readonly live = new Map<string, { events: LearnerEvent[]; memory: Map<string, ItemMemory> }>();

  constructor(o: StoreOptions) {
    this.db = o.db;
    this.index = o.index;
    this.contentVersion = o.contentVersion;
    this.clock = o.clock ?? systemClock;
    this.newId = o.newId ?? (() => crypto.randomUUID());
  }

  private iso(): string {
    return new Date(this.clock.now()).toISOString();
  }

  private async guard<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (e) {
      if (e instanceof ProgressError) throw e;
      throw toStorageError(e);
    }
  }

  // ── Profiles and settings (FR-001, FR-002, FR-100) ───────────────────────

  async createProfile(name: string, goal: SettingsRow['dailyGoalMinutes'] = 15): Promise<ProfileRow> {
    const trimmed = name.trim();
    if (!trimmed) throw new ProgressError('A profile needs a name.');
    const at = this.iso();
    const profile: ProfileRow = { id: this.newId(), name: trimmed, createdAt: at, mode: 'adult' };
    await this.guard(() =>
      this.db.transaction('rw', this.db.profiles, this.db.settings, async () => {
        await this.db.profiles.add(profile);
        await this.db.settings.add({ ...DEFAULT_SETTINGS, dailyGoalMinutes: goal, profileId: profile.id, updatedAt: at });
      }),
    );
    // Ask the browser not to evict this storage (security.md § 4). A refusal is not an error.
    await navigator.storage?.persist?.().catch(() => false);
    return profile;
  }

  listProfiles(): Promise<ProfileRow[]> {
    return this.guard(() => this.db.profiles.toArray()).then((ps) => ps.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)));
  }

  async getSettings(profileId: string): Promise<SettingsRow> {
    const s = await this.guard(() => this.db.settings.get(profileId));
    if (!s) throw new ProgressError(`No settings for profile ${profileId}`);
    return s;
  }

  async updateSettings(profileId: string, patch: Partial<Omit<SettingsRow, 'profileId' | 'updatedAt'>>): Promise<SettingsRow> {
    return this.guard(() =>
      this.db.transaction('rw', this.db.settings, async () => {
        const current = await this.db.settings.get(profileId);
        if (!current) throw new ProgressError(`No settings for profile ${profileId}`);
        const next = { ...current, ...patch, profileId, updatedAt: editVersion(current.updatedAt, this.iso()) };
        await this.db.settings.put(next);
        return next;
      }),
    );
  }

  // ── Runs (lesson sittings, review sessions, packs, attempts) ──────────────

  async startRun(r: Pick<SessionRow, 'profileId' | 'kind' | 'lessonId' | 'assessmentId' | 'packId' | 'part' | 'warmup'> & { id?: string }): Promise<SessionRow> {
    const at = this.iso();
    const session: SessionRow = { ...r, id: r.id ?? this.newId(), status: 'open', stepIndex: 0, startedAt: at, updatedAt: at };
    await this.guard(() => this.db.sessions.add(session));
    return session;
  }

  async endRun(runId: string, status: 'done' | 'abandoned' = 'done'): Promise<void> {
    const at = this.iso();
    await this.guard(() =>
      this.db.transaction('rw', this.db.sessions, async () => {
        const run = await this.db.sessions.get(runId);
        await this.db.sessions.update(runId, { status, endedAt: at, updatedAt: editVersion(run?.updatedAt, at) });
      }),
    );
  }

  /** One run by its id (a test attempt's run has the attempt's id). */
  run(runId: string): Promise<SessionRow | undefined> {
    return this.guard(() => this.db.sessions.get(runId));
  }

  /**
   * The most recent open run of a kind, to resume where the learner left off (FR-023). For lessons,
   * `part` tells a whole-lesson run from a recheck run (undefined = whole lesson).
   */
  async openRun(profileId: string, kind: SessionRow['kind'], lessonId?: string, part?: SessionRow['part']): Promise<SessionRow | undefined> {
    const open = await this.guard(() => this.db.sessions.where('[profileId+status]').equals([profileId, 'open']).toArray());
    return open
      .filter((s) => s.kind === kind && (lessonId === undefined || s.lessonId === lessonId) && (kind !== 'lesson' || s.part === part))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }

  /**
   * A run's saved events, oldest first, as the player replays them (features/lesson/queue.ts). A run
   * saved before exposures carried their step id is completed from its `stepIndex`: the teaching
   * steps before that point were shown.
   */
  async runHistory(runId: string): Promise<{ stepId?: string; correct?: boolean }[]> {
    const run = await this.guard(() => this.db.sessions.get(runId));
    if (!run) return [];
    const rows = await this.guard(() => this.db.events.where('[profileId+at]').between([run.profileId, ''], [run.profileId, '\uffff']).toArray());
    const mine = rows.filter((r) => r.runId === runId).map(strip);
    const entries = chronologicalEvents(mine).map((e) => (e.kind === 'answer' ? { stepId: e.stepId, correct: e.correct } : { stepId: e.stepId }));
    const lesson = run.lessonId ? this.index.lesson.get(run.lessonId) : undefined;
    if (lesson && mine.some((e) => e.kind === 'exposure' && !e.stepId)) {
      const shown = new Set(entries.map((e) => e.stepId));
      lesson.steps.forEach((s, i) => {
        if (i < run.stepIndex && !isGraded(s) && !shown.has(s.id)) entries.push({ stepId: s.id });
      });
    }
    return entries;
  }

  // ── Answers and exposures ─────────────────────────────────────────────────

  private async runFor(profileId: string, runId: string): Promise<SessionRow> {
    const run = await this.db.sessions.get(runId);
    if (!run || run.profileId !== profileId) throw new ProgressError(`Run ${runId} does not belong to this profile`);
    if (run.status !== 'open') throw new ProgressError(`Run ${runId} is already ${run.status}`);
    return run;
  }

  async submitAnswer(a: AnswerInput): Promise<AnswerOutcome> {
    const found = this.index.step.get(a.stepId);
    if (!found) throw new ProgressError(`Unknown step ${a.stepId}`);
    const grade = gradeStep(found.step, a.response);
    if (!grade.graded) throw new ProgressError(`Step ${a.stepId} is not graded; record an exposure instead`);

    const result = await this.guard(() =>
      this.db.transaction('rw', [this.db.events, this.db.sessions, this.db.links, this.db.outbox], async () => {
        const existing = await this.db.events.get(a.eventId);
        if (existing) {
          if (existing.profileId !== a.profileId || existing.kind !== 'answer') throw new ProgressError(`Event id ${a.eventId} is already used`);
          return { event: strip(existing) as AnswerEvent, duplicate: true };
        }
        const run = await this.runFor(a.profileId, a.runId);
        const at = this.iso();
        const event: AnswerEvent = {
          kind: 'answer',
          id: a.eventId,
          at,
          context: run.kind,
          runId: run.id,
          ...(run.lessonId ? { lessonId: run.lessonId } : {}),
          ...(run.assessmentId ? { assessmentId: run.assessmentId } : {}),
          stepId: a.stepId,
          targets: found.step.targets ?? [],
          ...(found.step.facet ? { facet: found.step.facet } : {}),
          correct: grade.correct,
          ...(grade.errorTag ? { errorTag: grade.errorTag } : {}),
          hinted: !!a.hinted,
          ...(a.retried ? { retried: true } : {}),
          latencyMs: Math.max(0, Math.round(a.latencyMs)),
          ...('selfRating' in a.response ? { selfRating: a.response.selfRating } : {}),
        };
        await this.db.events.add({ ...event, profileId: a.profileId, contentVersion: this.contentVersion });
        await this.queueForAccount(a.profileId, event.id);
        const stepIndex = run.lessonId ? Math.max(run.stepIndex, this.stepPosition(run.lessonId, a.stepId) + 1) : run.stepIndex + 1;
        await this.db.sessions.update(run.id, { stepIndex, updatedAt: editVersion(run.updatedAt, at) });
        return { event, duplicate: false };
      }),
    );
    if (!result.duplicate) this.afterCommit(a.profileId, result.event);
    return { ...result, grade };
  }

  /** Records that items were presented (explain, dialogue), which makes them "Introduced". */
  async recordExposure(x: { profileId: string; runId: string; eventId: string; targets: string[]; stepId?: string }): Promise<ExposureEvent> {
    const event = await this.guard(() =>
      this.db.transaction('rw', [this.db.events, this.db.sessions, this.db.links, this.db.outbox], async () => {
        const existing = await this.db.events.get(x.eventId);
        if (existing) return strip(existing) as ExposureEvent;
        const run = await this.runFor(x.profileId, x.runId);
        const at = this.iso();
        const e: ExposureEvent = { kind: 'exposure', id: x.eventId, at, context: run.kind, runId: run.id, ...(run.lessonId ? { lessonId: run.lessonId } : {}), targets: x.targets, ...(x.stepId ? { stepId: x.stepId } : {}) };
        await this.db.events.add({ ...e, profileId: x.profileId, contentVersion: this.contentVersion });
        await this.queueForAccount(x.profileId, e.id);
        if (x.stepId && run.lessonId) await this.db.sessions.update(run.id, { stepIndex: Math.max(run.stepIndex, this.stepPosition(run.lessonId, x.stepId) + 1), updatedAt: editVersion(run.updatedAt, at) });
        return e;
      }),
    );
    this.afterCommit(x.profileId, event);
    return event;
  }

  /** Inside an event's transaction: a profile kept in an account sends the event there on the next sync. */
  private async queueForAccount(profileId: string, eventId: string): Promise<void> {
    if (await this.db.links.get(profileId)) await this.db.outbox.put({ key: eventId, profileId });
  }

  private stepPosition(lessonId: string, stepId: string): number {
    return this.index.lesson.get(lessonId)?.steps.findIndex((s) => s.id === stepId) ?? -1;
  }

  /** Keeps the live projection in step after a commit: fold the event in, or replay if it is out of order. */
  private afterCommit(profileId: string, e: LearnerEvent): void {
    const state = this.live.get(profileId);
    if (!state) return; // Loaded lazily on the next read.
    if (state.events.some((x) => x.id === e.id)) return;
    const events = [...state.events, e];
    const memory = applyEvent(state.memory, e, this.index) ?? replayMemory(events, this.index);
    this.live.set(profileId, { events, memory });
  }

  // ── Reading progress ──────────────────────────────────────────────────────

  async events(profileId: string): Promise<LearnerEvent[]> {
    const rows = await this.guard(() => this.db.events.where('[profileId+at]').between([profileId, ''], [profileId, '￿']).toArray());
    return rows.map(strip);
  }

  /** The live projection (loaded once, then kept in step). */
  async memory(profileId: string): Promise<Map<string, ItemMemory>> {
    let state = this.live.get(profileId);
    if (!state) {
      const events = await this.events(profileId);
      state = { events, memory: replayMemory(events, this.index) };
      this.live.set(profileId, state);
    }
    return state.memory;
  }

  /** A projection rebuilt from the stored events alone, ignoring the live cache. */
  async rebuild(profileId: string): Promise<Map<string, ItemMemory>> {
    return replayMemory(await this.events(profileId), this.index);
  }

  /** Forget the live projection (after an import or a sync merge). */
  invalidate(profileId?: string): void {
    if (profileId) this.live.delete(profileId);
    else this.live.clear();
  }

  // ── Assessment attempts and remediation packs ─────────────────────────────

  saveAttempt(a: AttemptRow): Promise<string> {
    return this.guard(() => this.db.attempts.put(a));
  }
  listAttempts(profileId: string): Promise<AttemptRow[]> {
    return this.guard(() => this.db.attempts.where('profileId').equals(profileId).toArray());
  }
  savePack(p: PackRow): Promise<string> {
    return this.guard(() => this.db.packs.put(p));
  }
  listPacks(profileId: string): Promise<PackRow[]> {
    return this.guard(() => this.db.packs.where('profileId').equals(profileId).toArray());
  }
  async markPackCleared(packId: string, clearedAt: number): Promise<void> {
    await this.guard(() => this.db.packs.update(packId, { clearedAt }));
  }
}
