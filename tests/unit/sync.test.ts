import 'fake-indexeddb/auto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Response } from '@/domain';
import { ProgressStore } from '@/services/progress';
import { exportBackup, importBackup } from '@/services/backup';
import { SyncError, SyncService, type Remote, type RemoteDoc } from '@/services/sync';
import { AppDB } from '@/storage/db';
import { createFakeCloud, type FakeCloud } from '../shared/fake-cloud';
import { H, index, T0 } from './domain/fixtures';

// Course 1 step 4: each person's progress in their own account, run against the real migration
// (tests/shared/fake-cloud.ts) with two people and several devices, and connections that drop.

const RANDY = '0a0a0a0a-0000-4000-8000-00000000000a';
const AMINA = '0b0b0b0b-0000-4000-8000-00000000000b';
const RIGHT: Record<string, Response> = { c1: { choice: 'o1' }, c2: { choice: 'o1' }, c3: { text: 'باب' }, mp: { choice: 'p1' }, sh: { selfRating: 'good' } };

let cloud: FakeCloud;
beforeAll(async () => {
  cloud = await createFakeCloud();
  await cloud.addUser(RANDY, 'randy@example.test');
  await cloud.addUser(AMINA, 'amina@example.test');
});
afterAll(async () => {
  await cloud.close();
});

/** The account service as one signed-in user sees it; `down` makes every call fail as a dropped connection does. */
function remoteFor(userId: string) {
  const state = { down: false, calls: 0 };
  const call = async <T>(fn: string, args: Record<string, unknown>): Promise<T> => {
    state.calls += 1;
    if (state.down) throw new Error('offline');
    return (await cloud.callAs(fn, args, userId)) as T;
  };
  const remote: Remote = {
    myLearner: () => call('my_learner', {}),
    claim: (p, name) => call('claim_learner', { p_profile_id: p, p_name: name }),
    push: (events, docs) => call('push_changes', { p_events: events, p_docs: docs as RemoteDoc[] }),
    pull: (since, limit) => call('pull_changes', { p_since: since, p_limit: limit }),
  };
  return { remote, state };
}

let devices = 0;
function device(start = T0) {
  const db = new AppDB(`sync-${++devices}-${Math.random()}`);
  const clock = { t: start, now() { return (this.t += 1000); } };
  let n = 0;
  const store = new ProgressStore({ db, index, contentVersion: 'test', clock, newId: () => `d${devices}-${++n}-${Math.random().toString(36).slice(2, 8)}` });
  return { db, store, clock, sync: new SyncService(db, store) };
}

async function study(d: ReturnType<typeof device>, profileId: string, steps = ['c1', 'c2', 'c3']) {
  const run = await d.store.startRun({ profileId, kind: 'lesson', lessonId: 'L1' });
  for (const s of steps) await d.store.submitAnswer({ profileId, runId: run.id, eventId: `${run.id}-${s}`, stepId: s, response: RIGHT[s], latencyMs: 2000 });
  return run;
}
const snapshot = async (d: ReturnType<typeof device>, profileId: string) =>
  JSON.stringify([...(await d.store.rebuild(profileId))].sort(([a], [b]) => a.localeCompare(b)));

describe('putting a profile in an account (the import)', () => {
  it('sends everything the profile holds: answers, settings, lesson runs and test attempts; doing it again changes nothing', async () => {
    const phone = device();
    const p = await phone.store.createProfile('Randy');
    await study(phone, p.id);
    await phone.store.updateSettings(p.id, { dailyGoalMinutes: 20 });
    await phone.store.saveAttempt({ id: 'att-1', profileId: p.id, assessmentId: 'CP', seed: 's', items: [], startedAt: new Date(T0).toISOString(), finishedAt: new Date(T0 + H).toISOString(), overall: 0.9, passed: true });
    const { remote } = remoteFor(RANDY);
    await phone.sync.linkProfile(remote, { id: RANDY, email: 'randy@example.test' }, p.id);
    expect(await phone.sync.pending(p.id)).toMatchObject({ events: 3 });
    await phone.sync.sync(remote, p.id);
    expect(await phone.sync.pending(p.id)).toEqual({ events: 0, docs: 0 });

    const held = await cloud.admin<{ kind: string; n: number }>(`select 'event' as kind, count(*)::int as n from arabic_learning.events where user_id = $1 union all select kind, count(*)::int from arabic_learning.docs where user_id = $1 group by kind order by 1`, [RANDY]);
    expect(held).toEqual([{ kind: 'attempt', n: 1 }, { kind: 'event', n: 3 }, { kind: 'session', n: 1 }, { kind: 'settings', n: 1 }]);

    // Again, and the import again: nothing new is stored.
    await phone.sync.linkProfile(remote, { id: RANDY, email: 'randy@example.test' }, p.id);
    await phone.sync.sync(remote, p.id);
    expect((await cloud.admin<{ n: number }>(`select count(*)::int as n from arabic_learning.events where user_id = $1`, [RANDY]))[0].n).toBe(3);
  });

  it('an account holds one profile: a second profile is refused, and so is another account’s profile', async () => {
    const phone = device();
    const other = await phone.store.createProfile('Someone else');
    await expect(phone.sync.linkProfile(remoteFor(RANDY).remote, { id: RANDY, email: 'randy@example.test' }, other.id)).rejects.toMatchObject({ kind: 'account-has-other' });
    const amina = await phone.store.createProfile('Amina');
    await phone.sync.linkProfile(remoteFor(AMINA).remote, { id: AMINA, email: 'amina@example.test' }, amina.id);
    await expect(phone.sync.linkProfile(remoteFor(RANDY).remote, { id: RANDY, email: 'randy@example.test' }, amina.id)).rejects.toBeInstanceOf(SyncError);
  });
});

describe('studying while linked', () => {
  it('every new answer waits in the outbox until the account holds it; a dropped connection loses nothing and the retry stores each answer once', async () => {
    const phone = device();
    const { remote, state } = remoteFor(RANDY);
    const profileId = (await cloud.callAs('my_learner', {}, RANDY) as { learner: { profile_id: string } }).learner.profile_id;
    await phone.sync.adoptAccountProfile(remote, { id: RANDY, email: 'randy@example.test' });
    const before = (await cloud.admin<{ n: number }>(`select count(*)::int as n from arabic_learning.events where user_id = $1`, [RANDY]))[0].n;

    state.down = true;
    await study(phone, profileId, ['c1', 'c2']);
    expect((await phone.sync.pending(profileId)).events).toBe(2);
    await expect(phone.sync.sync(remote, profileId)).rejects.toThrow('offline');
    expect((await phone.sync.pending(profileId)).events).toBe(2);

    state.down = false;
    await phone.sync.sync(remote, profileId);
    await phone.sync.sync(remote, profileId);
    expect((await phone.sync.pending(profileId)).events).toBe(0);
    expect((await cloud.admin<{ n: number }>(`select count(*)::int as n from arabic_learning.events where user_id = $1`, [RANDY]))[0].n).toBe(before + 2);
  });
});

describe('a new or reset phone, and two devices', () => {
  it('signing in on a new phone brings back the whole profile: the same answers, settings, runs, attempts and the same progress', async () => {
    const phone = device();
    const p = await phone.store.createProfile('Amina');
    await phone.sync.unlink(p.id);
    // Amina's account was linked to her first profile in an earlier test; start a fresh pair.
    const user = '0c0c0c0c-0000-4000-8000-00000000000c';
    await cloud.addUser(user, 'amina2@example.test');
    const { remote } = remoteFor(user);
    await study(phone, p.id);
    await phone.store.updateSettings(p.id, { dailyGoalMinutes: 10, audioRate: 0.75 });
    await phone.sync.linkProfile(remote, { id: user, email: 'amina2@example.test' }, p.id);
    await phone.sync.sync(remote, p.id);

    const fresh = device(T0 + 2 * H);
    await fresh.sync.adoptAccountProfile(remote, { id: user, email: 'amina2@example.test' });
    expect((await fresh.db.profiles.get(p.id))?.name).toBe('Amina');
    expect(await fresh.store.getSettings(p.id)).toMatchObject({ dailyGoalMinutes: 10, audioRate: 0.75 });
    expect((await fresh.store.events(p.id)).map((e) => e.id).sort()).toEqual((await phone.store.events(p.id)).map((e) => e.id).sort());
    expect(await fresh.db.sessions.count()).toBe(await phone.db.sessions.count());
    expect(await snapshot(fresh, p.id)).toBe(await snapshot(phone, p.id));
    // Nothing pulled is sent back as new.
    expect((await fresh.sync.pending(p.id)).events).toBe(0);
  });

  it('answers on two devices meet in both, whichever syncs first', async () => {
    const user = '0d0d0d0d-0000-4000-8000-00000000000d';
    await cloud.addUser(user, 'two@example.test');
    const { remote } = remoteFor(user);
    const phone = device();
    const p = await phone.store.createProfile('Randy');
    await phone.sync.linkProfile(remote, { id: user, email: 'two@example.test' }, p.id);
    await phone.sync.sync(remote, p.id);
    const mac = device(T0 + H);
    await mac.sync.adoptAccountProfile(remote, { id: user, email: 'two@example.test' });

    await study(phone, p.id, ['c1']);
    await study(mac, p.id, ['c2', 'c3']);
    await mac.sync.sync(remote, p.id);
    await phone.sync.sync(remote, p.id);
    await mac.sync.sync(remote, p.id);
    expect((await phone.store.events(p.id)).length).toBe(3);
    expect((await mac.store.events(p.id)).length).toBe(3);
    expect(await snapshot(mac, p.id)).toBe(await snapshot(phone, p.id));
    // A lesson run finished on one device shows finished on the other (the newer copy wins).
    const run = (await phone.db.sessions.toArray()).find((s) => s.status === 'open')!;
    await phone.store.endRun(run.id, 'done');
    await phone.sync.sync(remote, p.id);
    await mac.sync.sync(remote, p.id);
    expect((await mac.db.sessions.get(run.id))?.status).toBe('done');
  });
});

describe('two people on one device (switching accounts)', () => {
  it('each account syncs only its own profile; the other profile and its pending saves are left as they were', async () => {
    const r = '0e0e0e0e-0000-4000-8000-00000000000e';
    const a = '0f0f0f0f-0000-4000-8000-00000000000f';
    await cloud.addUser(r, 'r@example.test');
    await cloud.addUser(a, 'a@example.test');
    const ipad = device();
    const pr = await ipad.store.createProfile('Randy');
    const pa = await ipad.store.createProfile('Amina');
    await ipad.sync.linkProfile(remoteFor(r).remote, { id: r, email: 'r@example.test' }, pr.id);
    await ipad.sync.sync(remoteFor(r).remote, pr.id);
    await study(ipad, pr.id, ['c1']); // Randy's answer, pending, then Randy signs out and Amina signs in.
    await ipad.sync.linkProfile(remoteFor(a).remote, { id: a, email: 'a@example.test' }, pa.id);
    await study(ipad, pa.id, ['c1', 'c2']);
    await ipad.sync.sync(remoteFor(a).remote, pa.id);
    expect((await ipad.sync.pending(pr.id)).events).toBe(1);
    expect((await ipad.sync.pending(pa.id)).events).toBe(0);
    expect((await ipad.sync.linkForUser(a))?.profileId).toBe(pa.id);
    const held = await cloud.admin<{ user_id: string; n: number }>(`select user_id, count(*)::int as n from arabic_learning.events where user_id in ($1, $2) group by 1 order by 1`, [r, a]);
    expect(held).toEqual([{ user_id: r, n: 0 }, { user_id: a, n: 2 }].filter((x) => x.n > 0));
    // Randy signs back in later: his waiting answer goes up then.
    await ipad.sync.sync(remoteFor(r).remote, pr.id);
    expect((await ipad.sync.pending(pr.id)).events).toBe(0);
  });
});

describe('backups still work with accounts', () => {
  it('restoring a backup into a linked profile sends what it added on the next sync', async () => {
    const user = '01010101-0000-4000-8000-000000000001';
    await cloud.addUser(user, 'b@example.test');
    const { remote } = remoteFor(user);
    const old = device();
    const p = await old.store.createProfile('Randy');
    await study(old, p.id);
    const { text } = await exportBackup(old.db, p.id, T0 + H, { version: 't', build: 't' });
    const phone = device();
    await importBackup(phone.db, text);
    await phone.sync.linkProfile(remote, { id: user, email: 'b@example.test' }, p.id);
    await phone.sync.sync(remote, p.id);
    // A later backup from the old phone (one more answer) restored here goes up too.
    await study(old, p.id, ['mp']);
    await importBackup(phone.db, (await exportBackup(old.db, p.id, T0 + 2 * H, { version: 't', build: 't' })).text);
    expect((await phone.sync.pending(p.id)).events).toBe(1);
    await phone.sync.sync(remote, p.id);
    expect((await cloud.admin<{ n: number }>(`select count(*)::int as n from arabic_learning.events where user_id = $1`, [user]))[0].n).toBe(4);
  });
});
