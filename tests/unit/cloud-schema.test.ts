import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFakeCloud, type FakeCloud } from '../shared/fake-cloud';

// Runs supabase/migrations on an in-process Postgres (tests/shared/fake-cloud.ts) and checks who
// can do what with the teacher's review decisions (M7, requirements FR-070–FR-073, security.md).

const TEACHER = 'T'.repeat(20) + 'e4-_'.repeat(6); // 44 characters, shaped like a real code
const RETIRED = 'R'.repeat(43);
const STRANGER = 'S'.repeat(43);
const DENIED = '42501';
const CHECK_FAILED = '23514';
const BAD_REQUEST = '22023';

let cloud: FakeCloud;

async function codeOf(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
  return 'no error';
}

let n = 0;
function decision(extra: Record<string, unknown> = {}) {
  n += 1;
  return { id: `decision-${String(n).padStart(4, '0')}`, item_id: 'v.misr', item_kind: 'vocab', item_hash: 'a1b2c3d4e5f60718', content_version: 'build-1', decision: 'approve', edit: null, note: null, bulk: false, ...extra };
}

beforeAll(async () => {
  cloud = await createFakeCloud();
  await cloud.addTeacher(TEACHER, 'Ustadh Test');
  await cloud.addTeacher(RETIRED, 'Old Code', false);
});

afterAll(async () => {
  await cloud.close();
});

describe('cloud schema: structure', () => {
  it('turns row level security on, and forces it, for every table', async () => {
    const rows = await cloud.admin<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'arabic_learning' and c.relkind = 'r' order by 1`,
    );
    expect(rows.map((r) => r.relname)).toEqual(['content_reviews', 'docs', 'events', 'learners', 'teacher_codes']);
    for (const r of rows) expect(r, r.relname).toMatchObject({ relrowsecurity: true, relforcerowsecurity: true });
  });

  it('has no function that runs with more rights than its caller', async () => {
    const rows = await cloud.admin<{ name: string; definer: boolean }>(
      `select p.proname as name, p.prosecdef as definer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'arabic_learning' order by 1`,
    );
    expect(rows.map((r) => r.name)).toEqual(['caller_teacher_hash', 'claim_learner', 'docs_next_seq', 'my_learner', 'my_reviews', 'pull_changes', 'push_changes', 'submit_reviews', 'teacher_name', 'whoami']);
    expect(rows.filter((r) => r.definer)).toEqual([]);
  });

  it('grants the API roles only reading and adding (and, for accounts, renaming and newer documents); never removing, never changing an event', async () => {
    const rows = await cloud.admin<{ grantee: string; table_name: string; privilege_type: string }>(
      `select grantee, table_name, privilege_type from information_schema.role_table_grants
        where table_schema = 'arabic_learning' and grantee in ('anon', 'authenticated', 'PUBLIC') order by 1, 2, 3`,
    );
    expect(rows.map((r) => `${r.grantee} ${r.table_name} ${r.privilege_type}`)).toEqual([
      'anon content_reviews SELECT',
      'anon teacher_codes SELECT',
      'authenticated docs SELECT',
      'authenticated events SELECT',
      'authenticated learners SELECT',
    ]);
    // Column grants: what a signed-in user may write. Never seq, received_at, created_at, or an event's body after the fact.
    const writable = await cloud.admin<{ t: string }>(
      `select table_name || '.' || column_name || ' ' || privilege_type as t from information_schema.column_privileges
        where table_schema = 'arabic_learning' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE') order by 1`,
    );
    expect(writable.map((r) => r.t)).toEqual([
      'docs.body INSERT', 'docs.body UPDATE', 'docs.id INSERT', 'docs.kind INSERT', 'docs.user_id INSERT', 'docs.version INSERT', 'docs.version UPDATE',
      'events.body INSERT', 'events.id INSERT', 'events.user_id INSERT',
      'learners.name INSERT', 'learners.name UPDATE', 'learners.profile_id INSERT', 'learners.user_id INSERT',
    ]);
    const cols = await cloud.admin<{ column_name: string }>(
      `select column_name from information_schema.column_privileges where table_schema = 'arabic_learning' and table_name = 'content_reviews' and grantee = 'anon' and privilege_type = 'INSERT' order by 1`,
    );
    expect(cols.map((c) => c.column_name)).not.toContain('decided_at');
    expect(cols.map((c) => c.column_name)).not.toContain('seq');
  });
});

describe('cloud schema: who is a teacher', () => {
  it('names the teacher for their code, and nobody else', async () => {
    expect(await cloud.call('whoami', {}, TEACHER)).toEqual({ teacher: 'Ustadh Test' });
    expect(await cloud.call('whoami', {}, null)).toEqual({ teacher: null });
    expect(await cloud.call('whoami', {}, STRANGER)).toEqual({ teacher: null });
    expect(await cloud.call('whoami', {}, RETIRED)).toEqual({ teacher: null });
    expect(await cloud.call('whoami', {}, 'short')).toEqual({ teacher: null });
  });

  it('shows nobody the code hashes, except the row of the code they hold', async () => {
    expect(await cloud.asAnon(null, 'select * from arabic_learning.teacher_codes')).toEqual([]);
    expect(await cloud.asAnon(STRANGER, 'select * from arabic_learning.teacher_codes')).toEqual([]);
    expect(await cloud.asAnon(RETIRED, 'select * from arabic_learning.teacher_codes')).toEqual([]);
    expect(await cloud.asAnon(TEACHER, 'select reviewer_name from arabic_learning.teacher_codes')).toEqual([{ reviewer_name: 'Ustadh Test' }]);
  });

  it('lets nobody add, change or remove a code through the API', async () => {
    expect(await codeOf(cloud.asAnon(TEACHER, `insert into arabic_learning.teacher_codes (code_hash, reviewer_name) values (repeat('a', 64), 'x')`))).toBe(DENIED);
    expect(await codeOf(cloud.asAnon(TEACHER, `update arabic_learning.teacher_codes set active = true`))).toBe(DENIED);
    expect(await codeOf(cloud.asAnon(TEACHER, `delete from arabic_learning.teacher_codes`))).toBe(DENIED);
  });
});

describe('cloud schema: decisions', () => {
  it('a teacher adds decisions under their own name, at the database’s time; sending again stores nothing twice', async () => {
    const d = decision();
    expect(await cloud.call('submit_reviews', { decisions: [d] }, TEACHER)).toBe(1);
    expect(await cloud.call('submit_reviews', { decisions: [d] }, TEACHER)).toBe(0);
    const mine = (await cloud.call('my_reviews', {}, TEACHER)) as Record<string, unknown>[];
    expect(mine.filter((r) => r.id === d.id)).toEqual([expect.objectContaining({ id: d.id, reviewer: 'Ustadh Test', decision: 'approve', bulk: false })]);
    expect(typeof mine[0].decided_at).toBe('string');
  });

  it('refuses anyone who is not an active teacher', async () => {
    for (const code of [null, STRANGER, RETIRED]) {
      expect(await codeOf(cloud.call('submit_reviews', { decisions: [decision()] }, code))).toBe(DENIED);
      expect(await cloud.call('my_reviews', {}, code)).toEqual([]);
    }
  });

  it('cannot be written under another name, or at another time, even straight into the table', async () => {
    const d = decision();
    const insert = (reviewer: string) =>
      cloud.asAnon(TEACHER, `insert into arabic_learning.content_reviews (id, item_id, item_kind, item_hash, content_version, decision, reviewer) values ($1, 'v.misr', 'vocab', 'a1b2c3d4e5f60718', 'b', 'approve', $2)`, [d.id, reviewer]);
    expect(await codeOf(insert('Someone Else'))).toBe(DENIED);
    expect(await codeOf(cloud.asAnon(TEACHER, `insert into arabic_learning.content_reviews (id, item_id, item_kind, item_hash, content_version, decision, reviewer, decided_at) values ('x-timed-0001', 'v.misr', 'vocab', 'a1b2c3d4e5f60718', 'b', 'approve', 'Ustadh Test', '2020-01-01')`))).toBe(DENIED);
    expect(await codeOf(insert('Ustadh Test'))).toBe('no error');
  });

  it('is append-only: no decision can be changed or removed through the API', async () => {
    await cloud.call('submit_reviews', { decisions: [decision()] }, TEACHER);
    expect(await codeOf(cloud.asAnon(TEACHER, `update arabic_learning.content_reviews set decision = 'return'`))).toBe(DENIED);
    expect(await codeOf(cloud.asAnon(TEACHER, `delete from arabic_learning.content_reviews`))).toBe(DENIED);
  });

  it('a teacher sees only their own decisions', async () => {
    const other = 'O'.repeat(43);
    await cloud.addTeacher(other, 'Second Teacher');
    await cloud.call('submit_reviews', { decisions: [decision({ item_id: 'v.suri' })] }, other);
    const mine = (await cloud.call('my_reviews', {}, TEACHER)) as { reviewer: string }[];
    expect(new Set(mine.map((r) => r.reviewer))).toEqual(new Set(['Ustadh Test']));
  });

  it('keeps decisions well formed: a return needs a note, an edit goes only with "approve with edit", a bulk decision only approves', async () => {
    const send = (d: Record<string, unknown>) => codeOf(cloud.call('submit_reviews', { decisions: [decision(d)] }, TEACHER));
    expect(await send({ decision: 'return', note: '  ' })).toBe(CHECK_FAILED);
    expect(await send({ decision: 'return', note: 'The kasra on the mīm is missing.' })).toBe('no error');
    expect(await send({ decision: 'approve_edit', edit: null })).toBe(CHECK_FAILED);
    expect(await send({ decision: 'approve', edit: { 'lemma.en': 'x' } })).toBe(CHECK_FAILED);
    expect(await send({ decision: 'approve_edit', edit: { 'lemma.en': 'Egypt (the country)' } })).toBe('no error');
    expect(await send({ decision: 'return', note: 'x', bulk: true })).toBe(CHECK_FAILED);
    expect(await send({ item_kind: 'teacher' })).toBe(CHECK_FAILED);
    expect(await codeOf(cloud.call('submit_reviews', { decisions: { not: 'a list' } }, TEACHER))).toBe(BAD_REQUEST);
  });
});
