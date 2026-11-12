import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFakeCloud, type FakeCloud } from '../shared/fake-cloud';

// Accounts and sync (Course 1 step 4): supabase/migrations run on an in-process Postgres, and two
// signed-in people, plus a caller who isn't signed in, try everything the API would let them try.
// Each account sees and changes only its own learner, events and documents.

const A = '0a0a0a0a-0000-4000-8000-00000000000a';
const B = '0b0b0b0b-0000-4000-8000-00000000000b';
const DENIED = '42501';

let cloud: FakeCloud;

async function codeOf(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
  return 'no error';
}

const event = (id: string, extra: Record<string, unknown> = {}) => ({ kind: 'answer', id, at: '2026-11-12T09:00:00.000Z', context: 'lesson', runId: 'run-1', lessonId: 'L1.F1.L01', stepId: 'ex.L1.F1.L01.03', targets: ['s.ba'], facet: 'listen', correct: true, hinted: false, latencyMs: 2000, contentVersion: 'b1', ...extra });
const doc = (id: string, version: string, body: Record<string, unknown> = {}) => ({ kind: 'session', id, version, body: { id, updatedAt: version, ...body } });
type Pulled = { events: { id: string }[]; docs: { id: string; version: string; body: Record<string, unknown> }[]; next: number; more: boolean };

beforeAll(async () => {
  cloud = await createFakeCloud();
  await cloud.addUser(A, 'randy@example.test');
  await cloud.addUser(B, 'amina@example.test');
});

afterAll(async () => {
  await cloud.close();
});

describe('accounts: who holds which profile', () => {
  it('someone not signed in can do nothing', async () => {
    for (const [fn, args] of [
      ['my_learner', {}],
      ['claim_learner', { p_profile_id: 'p-x', p_name: 'X' }],
      ['push_changes', { p_events: [], p_docs: [] }],
      ['pull_changes', { p_since: 0, p_limit: 10 }],
    ] as const) {
      expect(await codeOf(cloud.call(fn, args, null)), fn).toBe(DENIED);
    }
    for (const t of ['learners', 'events', 'docs']) expect(await codeOf(cloud.asAnon(null, `select * from arabic_learning.${t}`)), t).toBe(DENIED);
  });

  it('a new account holds nothing; claiming a profile puts it there, and claiming it again is harmless', async () => {
    expect(await cloud.callAs('my_learner', {}, A)).toEqual({ learner: null });
    const first = await cloud.callAs('claim_learner', { p_profile_id: 'p-randy', p_name: ' Randy ' }, A);
    expect(first).toMatchObject({ profile_id: 'p-randy', name: 'Randy' });
    expect(await cloud.callAs('claim_learner', { p_profile_id: 'p-randy', p_name: 'Randy' }, A)).toMatchObject({ profile_id: 'p-randy' });
    expect(await cloud.callAs('my_learner', {}, A)).toMatchObject({ learner: { profile_id: 'p-randy', name: 'Randy' } });
  });

  it('an account holds one profile, and a profile is in one account', async () => {
    expect(await codeOf(cloud.callAs('claim_learner', { p_profile_id: 'p-other', p_name: 'Other' }, A))).toBe('AL409');
    expect(await codeOf(cloud.callAs('claim_learner', { p_profile_id: 'p-randy', p_name: 'Amina' }, B))).toBe('23505');
    expect(await cloud.callAs('claim_learner', { p_profile_id: 'p-amina', p_name: 'Amina' }, B)).toMatchObject({ profile_id: 'p-amina' });
  });

  it('nobody can add a learner row for someone else, or see another account’s', async () => {
    await cloud.addUser('0c0c0c0c-0000-4000-8000-00000000000c', 'c@example.test');
    expect(await codeOf(cloud.asUser(A, `insert into arabic_learning.learners (user_id, profile_id, name) values ('0c0c0c0c-0000-4000-8000-00000000000c', 'p-c', 'C')`))).toBe(DENIED);
    expect(await cloud.asUser(A, 'select profile_id from arabic_learning.learners')).toEqual([{ profile_id: 'p-randy' }]);
    expect(await cloud.asUser(B, 'select profile_id from arabic_learning.learners')).toEqual([{ profile_id: 'p-amina' }]);
  });
});

describe('sync: events and documents', () => {
  it('pushing before choosing a profile is refused', async () => {
    await cloud.addUser('0d0d0d0d-0000-4000-8000-00000000000d', 'd@example.test');
    expect(await codeOf(cloud.callAs('push_changes', { p_events: [event('e-d')], p_docs: [] }, '0d0d0d0d-0000-4000-8000-00000000000d'))).toBe(DENIED);
  });

  it('events are stored once however often they are sent; a document is replaced only by a newer version', async () => {
    expect(await cloud.callAs('push_changes', { p_events: [event('e-1'), event('e-2')], p_docs: [doc('run-1', '2026-11-12T09:00:00.000Z')] }, A)).toEqual({ events: 2, docs: 1 });
    expect(await cloud.callAs('push_changes', { p_events: [event('e-1'), event('e-2')], p_docs: [doc('run-1', '2026-11-12T09:00:00.000Z')] }, A)).toEqual({ events: 0, docs: 0 });
    expect(await cloud.callAs('push_changes', { p_events: [], p_docs: [doc('run-1', '2026-11-12T08:00:00.000Z', { status: 'stale' })] }, A)).toEqual({ events: 0, docs: 0 });
    expect(await cloud.callAs('push_changes', { p_events: [], p_docs: [doc('run-1', '2026-11-12T10:00:00.000Z', { status: 'done' })] }, A)).toEqual({ events: 0, docs: 1 });
    const pulled = (await cloud.callAs('pull_changes', { p_since: 0, p_limit: 100 }, A)) as Pulled;
    expect(pulled.events.map((e) => e.id)).toEqual(['e-1', 'e-2']);
    expect(pulled.docs).toEqual([expect.objectContaining({ id: 'run-1', version: '2026-11-12T10:00:00.000Z', body: expect.objectContaining({ status: 'done' }) })]);
  });

  it('each account pulls only its own changes, in pages, and a changed document comes again after the last pull', async () => {
    await cloud.callAs('push_changes', { p_events: [event('e-b1')], p_docs: [] }, B);
    const bOnly = (await cloud.callAs('pull_changes', { p_since: 0, p_limit: 100 }, B)) as Pulled;
    expect(bOnly.events.map((e) => e.id)).toEqual(['e-b1']);
    expect(bOnly.docs).toEqual([]);

    const page1 = (await cloud.callAs('pull_changes', { p_since: 0, p_limit: 1 }, A)) as Pulled;
    expect(page1.events.map((e) => e.id)).toEqual(['e-1']);
    expect(page1.more).toBe(true);
    const page2 = (await cloud.callAs('pull_changes', { p_since: page1.next, p_limit: 100 }, A)) as Pulled;
    expect(page2.more).toBe(false);
    const caughtUp = page2.next;
    expect(((await cloud.callAs('pull_changes', { p_since: caughtUp, p_limit: 100 }, A)) as Pulled).docs).toEqual([]);
    await cloud.callAs('push_changes', { p_events: [], p_docs: [doc('run-1', '2026-11-12T11:00:00.000Z')] }, A);
    const again = (await cloud.callAs('pull_changes', { p_since: caughtUp, p_limit: 100 }, A)) as Pulled;
    expect(again.docs.map((d) => d.version)).toEqual(['2026-11-12T11:00:00.000Z']);
  });

  it('events are append-only, rows can’t be written for another account, and another account’s rows can’t be changed or seen', async () => {
    expect(await codeOf(cloud.asUser(A, `update arabic_learning.events set body = body where id = 'e-1'`))).toBe(DENIED);
    expect(await codeOf(cloud.asUser(A, `delete from arabic_learning.events where id = 'e-1'`))).toBe(DENIED);
    expect(await codeOf(cloud.asUser(A, `delete from arabic_learning.docs where id = 'run-1'`))).toBe(DENIED);
    expect(await codeOf(cloud.asUser(A, `insert into arabic_learning.events (user_id, id, body) values ('${B}', 'e-x', '{"id":"e-x","kind":"answer"}')`))).toBe(DENIED);
    expect(await codeOf(cloud.asUser(A, `update arabic_learning.events set seq = 1`))).toBe(DENIED);
    // Updating B's document as A touches nothing: the row is invisible to A.
    await cloud.callAs('push_changes', { p_events: [], p_docs: [doc('run-b', '2026-11-12T09:00:00.000Z')] }, B);
    expect(await cloud.asUser(A, `update arabic_learning.docs set version = '2026-12-01T00:00:00.000Z' where id = 'run-b' returning id`)).toEqual([]);
    expect(await cloud.asUser(A, `select id from arabic_learning.events order by id`)).toEqual([{ id: 'e-1' }, { id: 'e-2' }]);
    expect(await cloud.asUser(B, `select id from arabic_learning.docs`)).toEqual([{ id: 'run-b' }]);
  });

  it('refuses malformed changes: an event whose id doesn’t match, an unknown kind, too many at once', async () => {
    expect(await codeOf(cloud.asUser(A, `insert into arabic_learning.events (user_id, id, body) values ('${A}', 'e-z', '{"id":"e-other","kind":"answer"}')`))).toBe('23514');
    expect(await codeOf(cloud.callAs('push_changes', { p_events: [event('e-k', { kind: 'deleted' })], p_docs: [] }, A))).toBe('23514');
    expect(await codeOf(cloud.callAs('push_changes', { p_events: [], p_docs: [{ ...doc('d', '2026-11-12T09:00:00.000Z'), kind: 'profile' }] }, A))).toBe('23514');
    expect(await codeOf(cloud.callAs('push_changes', { p_events: Array.from({ length: 501 }, (_, i) => event(`e-many-${i}`)), p_docs: [] }, A))).toBe('22023');
  });

  it('removing an account (in Supabase Auth) removes everything it held', async () => {
    await cloud.admin(`delete from auth.users where id = $1`, [B]);
    expect(await cloud.admin(`select count(*)::int as n from arabic_learning.events where user_id = $1`, [B])).toEqual([{ n: 0 }]);
    expect(await cloud.admin(`select count(*)::int as n from arabic_learning.learners where user_id = $1`, [B])).toEqual([{ n: 0 }]);
  });
});
