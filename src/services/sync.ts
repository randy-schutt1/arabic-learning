// Each person's progress in their own account (Course 1 step 4; architecture § 5 as revised
// 2026-11-12). The device keeps studying from its own database; this sends and fetches changes.
//
// Rules:
//  - A profile is put in an account once (`linkProfile`, the import). Everything it holds goes
//    up: answer and exposure events, settings, lesson runs, test attempts, remediation packs.
//    Doing it again, or after a failure, is harmless: the account stores each event once.
//  - Events are append-only everywhere. An event saved here while linked is written to the outbox
//    in the same transaction (services/progress.ts), and leaves the outbox only once the account
//    has answered that it holds it. So a save is never lost to a dropped connection, and the
//    pending count is honest.
//  - Documents go by version (an ISO time): the newer copy wins, here and in the account.
//    Attempts and packs only ever move forward (finished, cleared).
//  - Pulling adds what other devices sent, then the projections are rebuilt from the events.
//  - Only one sync runs at a time on a device.

import type { AppDB, AttemptRow, EventRow, LinkRow, PackRow, SessionRow, SettingsRow } from '@/storage/db';
import { toStorageError } from '@/storage/db';
import { DEFAULT_SETTINGS, type ProgressStore } from './progress';

/** What the account service offers (the arabic_learning functions), as the signed-in user. */
export interface Remote {
  myLearner(): Promise<{ learner: { profile_id: string; name: string } | null }>;
  claim(profileId: string, name: string): Promise<{ profile_id: string; name: string }>;
  push(events: unknown[], docs: RemoteDoc[]): Promise<{ events: number; docs: number }>;
  pull(since: number, limit: number): Promise<{ events: Record<string, unknown>[]; docs: RemoteDoc[]; next: number; more: boolean }>;
}

export interface RemoteDoc {
  kind: 'settings' | 'session' | 'attempt' | 'pack';
  id: string;
  version: string;
  body: Record<string, unknown>;
}

export const PUSH_BATCH = 200;
export const PULL_PAGE = 500;
const EPOCH = '1970-01-01T00:00:00.000Z';

export class SyncError extends Error {
  constructor(
    readonly kind: 'other-account' | 'account-has-other' | 'storage',
    message: string,
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

const iso = (ms: number) => new Date(ms).toISOString();
const attemptVersion = (a: AttemptRow) => a.finishedAt ?? a.startedAt;
const packVersion = (p: PackRow) => iso(p.clearedAt ?? p.createdAt);

export interface SyncResult {
  pushedEvents: number;
  pulledEvents: number;
  /** Pulled anything new: the caller should refresh what it shows. */
  changed: boolean;
}

let running: Promise<unknown> = Promise.resolve();
/** One sync at a time per device. */
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const next = running.then(work, work);
  running = next.catch(() => undefined);
  return next;
}

export class SyncService {
  constructor(
    private readonly db: AppDB,
    private readonly store: ProgressStore,
  ) {}

  link(profileId: string): Promise<LinkRow | undefined> {
    return this.db.links.get(profileId);
  }

  linkForUser(userId: string): Promise<LinkRow | undefined> {
    return this.db.links.where('userId').equals(userId).first();
  }

  /**
   * Puts a local profile in the signed-in account (the import), and queues everything it holds.
   * Refused when the account already holds another profile, or this profile is linked to another account.
   */
  async linkProfile(remote: Remote, user: { id: string; email: string }, profileId: string): Promise<LinkRow> {
    const existing = await this.db.links.get(profileId);
    if (existing && existing.userId !== user.id) throw new SyncError('other-account', 'This profile is kept in another account. Sign in with that account to sync it.');
    const profile = await this.db.profiles.get(profileId);
    if (!profile) throw new SyncError('storage', 'That profile is not on this device.');
    const held = (await remote.myLearner()).learner;
    if (held && held.profile_id !== profileId) throw new SyncError('account-has-other', `This account already holds ${held.name}’s progress.`);
    await remote.claim(profileId, profile.name);
    return this.saveLink(user, profileId, existing);
  }

  /**
   * A new device: the account already holds a profile that isn't here. Makes it here under the same
   * id (settings left to the account's copy), links it, and pulls everything.
   */
  async adoptAccountProfile(remote: Remote, user: { id: string; email: string }): Promise<LinkRow> {
    const held = (await remote.myLearner()).learner;
    if (!held) throw new SyncError('storage', 'This account holds no progress yet.');
    const other = await this.db.links.get(held.profile_id);
    if (other && other.userId !== user.id) throw new SyncError('other-account', 'That profile is kept in another account on this device.');
    await this.guard(() =>
      this.db.transaction('rw', this.db.profiles, this.db.settings, async () => {
        if (!(await this.db.profiles.get(held.profile_id))) {
          await this.db.profiles.add({ id: held.profile_id, name: held.name, createdAt: new Date().toISOString(), mode: 'adult' });
        }
        // The account's settings win: these are only a placeholder until the pull.
        if (!(await this.db.settings.get(held.profile_id))) await this.db.settings.add({ ...DEFAULT_SETTINGS, profileId: held.profile_id, updatedAt: EPOCH });
      }),
    );
    const link = await this.saveLink(user, held.profile_id, other);
    await this.sync(remote, held.profile_id);
    return link;
  }

  private async saveLink(user: { id: string; email: string }, profileId: string, existing?: LinkRow): Promise<LinkRow> {
    const link: LinkRow = existing ?? { profileId, userId: user.id, email: user.email, linkedAt: new Date().toISOString(), pulledSeq: 0, docsPushedVersion: EPOCH };
    await this.guard(() =>
      this.db.transaction('rw', [this.db.links, this.db.outbox, this.db.events], async () => {
        await this.db.links.put({ ...link, email: user.email });
        // Everything the profile holds goes up. Already-stored events are ignored by the account.
        const ids = (await this.db.events.where('profileId').equals(profileId).primaryKeys()) as string[];
        await this.db.outbox.bulkPut(ids.map((key) => ({ key, profileId })));
      }),
    );
    return link;
  }

  /** Saves not yet in the account: events in the outbox, and documents changed since the last push. */
  async pending(profileId: string): Promise<{ events: number; docs: number }> {
    const link = await this.db.links.get(profileId);
    if (!link) return { events: 0, docs: 0 };
    const [events, docs] = await Promise.all([this.db.outbox.where('profileId').equals(profileId).count(), this.changedDocs(profileId, link.docsPushedVersion)]);
    return { events, docs: docs.length };
  }

  private async changedDocs(profileId: string, since: string): Promise<RemoteDoc[]> {
    const [settings, sessions, attempts, packs] = await Promise.all([
      this.db.settings.get(profileId),
      this.db.sessions.where('profileId').equals(profileId).toArray(),
      this.db.attempts.where('profileId').equals(profileId).toArray(),
      this.db.packs.where('profileId').equals(profileId).toArray(),
    ]);
    const docs: RemoteDoc[] = [
      ...(settings && settings.updatedAt !== EPOCH ? [{ kind: 'settings' as const, id: profileId, version: settings.updatedAt, body: settings as unknown as Record<string, unknown> }] : []),
      ...sessions.map((r) => ({ kind: 'session' as const, id: r.id, version: r.updatedAt, body: r as unknown as Record<string, unknown> })),
      ...attempts.map((r) => ({ kind: 'attempt' as const, id: r.id, version: attemptVersion(r), body: r as unknown as Record<string, unknown> })),
      ...packs.map((r) => ({ kind: 'pack' as const, id: r.id, version: packVersion(r), body: r as unknown as Record<string, unknown> })),
    ];
    return docs.filter((d) => d.version > since).sort((a, b) => a.version.localeCompare(b.version));
  }

  /** Sends what is pending, then fetches what other devices sent. Safe to repeat or interrupt. */
  sync(remote: Remote, profileId: string): Promise<SyncResult> {
    return exclusive(async () => {
      const link = await this.db.links.get(profileId);
      if (!link) return { pushedEvents: 0, pulledEvents: 0, changed: false };
      let pushedEvents = 0;

      // 1. Events, in batches; each batch leaves the outbox only after the account holds it.
      for (;;) {
        const keys = (await this.db.outbox.where('profileId').equals(profileId).limit(PUSH_BATCH).primaryKeys()) as string[];
        if (!keys.length) break;
        const rows = (await this.db.events.bulkGet(keys)).filter((r): r is EventRow => !!r);
        await remote.push(rows.map(toRemoteEvent), []);
        await this.db.outbox.bulkDelete(keys);
        pushedEvents += rows.length;
      }

      // 2. Documents changed since the last push, oldest first.
      const docs = await this.changedDocs(profileId, link.docsPushedVersion);
      for (let i = 0; i < docs.length; i += PUSH_BATCH) {
        const batch = docs.slice(i, i + PUSH_BATCH);
        await remote.push([], batch);
        await this.db.links.update(profileId, { docsPushedVersion: batch[batch.length - 1].version });
      }

      // 3. Pull what is new, page by page; each page is applied, then the place is saved.
      let since = link.pulledSeq;
      let pulledEvents = 0;
      let changed = false;
      for (;;) {
        const page = await remote.pull(since, PULL_PAGE);
        const applied = await this.apply(profileId, page.events, page.docs);
        pulledEvents += applied.events;
        changed ||= applied.events + applied.docs > 0;
        since = page.next;
        await this.db.links.update(profileId, { pulledSeq: since });
        if (!page.more) break;
      }
      await this.db.links.update(profileId, { lastSyncedAt: new Date().toISOString() });
      if (changed) this.store.invalidate(profileId);
      return { pushedEvents, pulledEvents, changed };
    });
  }

  /** Adds pulled events (only new ones) and newer documents, in one transaction. */
  private async apply(profileId: string, events: Record<string, unknown>[], docs: RemoteDoc[]): Promise<{ events: number; docs: number }> {
    if (!events.length && !docs.length) return { events: 0, docs: 0 };
    return this.guard(() =>
      this.db.transaction('rw', [this.db.events, this.db.settings, this.db.sessions, this.db.attempts, this.db.packs], async () => {
        const have = await this.db.events.bulkGet(events.map((e) => String(e.id)));
        // An id this device already holds (here, or under another profile) is left alone.
        const fresh = events.filter((_, i) => !have[i]).map((e) => ({ ...e, profileId }) as unknown as EventRow);
        await this.db.events.bulkAdd(fresh);
        let applied = 0;
        for (const d of docs) {
          const body = { ...d.body, profileId } as Record<string, unknown>;
          if (d.kind === 'settings') {
            const mine = await this.db.settings.get(profileId);
            if (mine && mine.updatedAt >= d.version) continue;
            await this.db.settings.put(body as unknown as SettingsRow);
          } else if (d.kind === 'session') {
            const mine = await this.db.sessions.get(d.id);
            if (mine && (mine.profileId !== profileId || mine.updatedAt >= d.version)) continue;
            await this.db.sessions.put(body as unknown as SessionRow);
          } else if (d.kind === 'attempt') {
            const mine = await this.db.attempts.get(d.id);
            if (mine && (mine.profileId !== profileId || attemptVersion(mine) >= d.version)) continue;
            await this.db.attempts.put(body as unknown as AttemptRow);
          } else {
            const mine = await this.db.packs.get(d.id);
            if (mine && (mine.profileId !== profileId || packVersion(mine) >= d.version)) continue;
            await this.db.packs.put(body as unknown as PackRow);
          }
          applied += 1;
        }
        return { events: fresh.length, docs: applied };
      }),
    );
  }

  /** Stops syncing a profile here (signing out keeps the link; this is for removing it). Pending saves are dropped from the outbox. */
  async unlink(profileId: string): Promise<void> {
    await this.guard(() =>
      this.db.transaction('rw', this.db.links, this.db.outbox, async () => {
        await this.db.links.delete(profileId);
        await this.db.outbox.where('profileId').equals(profileId).delete();
      }),
    );
  }

  private async guard<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (e) {
      if (e instanceof SyncError) throw e;
      throw toStorageError(e);
    }
  }
}

/** The event as the account stores it: the domain event and its content version, without the local owner. */
export function toRemoteEvent(row: EventRow): Record<string, unknown> {
  const e: Record<string, unknown> = { ...row };
  delete e.profileId;
  return e;
}
