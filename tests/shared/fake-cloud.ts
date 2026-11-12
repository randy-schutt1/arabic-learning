import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

// A stand-in for the Supabase project, for tests only. Adapted from
// apps/quran-class-mastery/tests/shared/fake-cloud.ts.
//
// The real migration files (supabase/migrations) run unchanged on an in-process Postgres 17.
// What Supabase itself provides is stubbed: the anon and authenticated roles, and the way its
// API passes request headers to the database. The migrations run as a role that can bypass
// row level security but is not a superuser, which is how Supabase's `postgres` role is set up.
//
// call() does what the API does for POST /rest/v1/rpc/<function>: become the anon role,
// expose the request headers, run the function, return JSON.

const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');
export const SCHEMA = 'arabic_learning';
export const TEACHER_HEADER = 'x-al-teacher';

const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role project_owner nologin bypassrls;
  grant create on database postgres to project_owner;
  -- Supabase Auth's part: its users, and auth.uid() read from the request's verified JWT claims.
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $f$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $f$;
  grant usage on schema auth to anon, authenticated, project_owner;
  grant execute on function auth.uid() to anon, authenticated, project_owner;
  grant select, insert, delete, references on auth.users to project_owner;
`;

export class CloudCallError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'CloudCallError';
  }
}

export interface FakeCloud {
  db: PGlite;
  /** Call a function the way the API would, with the given teacher code in the request header. */
  call(fn: string, args: Record<string, unknown>, teacherCode: string | null): Promise<unknown>;
  /** Run SQL as the anon role with the given teacher code, for checks on direct table access. */
  asAnon<T = Record<string, unknown>>(teacherCode: string | null, sql: string, params?: unknown[]): Promise<T[]>;
  /** Run SQL as the project owner would from the dashboard or `supabase db query --linked`. */
  admin<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Register a teacher code (its hash) as the project owner does by hand. */
  addTeacher(code: string, name: string, active?: boolean): Promise<void>;
  /** A Supabase Auth user, as a first Google sign-in creates one. */
  addUser(id: string, email: string): Promise<void>;
  /** Call a function as a signed-in user (the authenticated role, with that user's JWT claims). */
  callAs(fn: string, args: Record<string, unknown>, userId: string): Promise<unknown>;
  /** Run SQL as a signed-in user, for checks on direct table access. */
  asUser<T = Record<string, unknown>>(userId: string, sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

interface FunctionInfo {
  returnsSet: boolean;
  args: { name: string; type: string }[];
}

export async function createFakeCloud(): Promise<FakeCloud> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS).filter((name) => name.endsWith('.sql')).sort();
  if (files.length === 0) throw new Error('No migration files found.');
  await db.exec('set role project_owner');
  for (const file of files) await db.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  await db.exec('reset role');

  const functions = new Map<string, FunctionInfo>();
  const described = await db.query<{ name: string; returns_set: boolean; arg_names: string[] | null; arg_types: string[] }>(
    `select p.proname as name, p.proretset as returns_set, p.proargnames as arg_names,
            array(select t::regtype::text from unnest(p.proargtypes) t) as arg_types
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = $1`,
    [SCHEMA],
  );
  for (const f of described.rows) functions.set(f.name, { returnsSet: f.returns_set, args: f.arg_types.map((type, i) => ({ name: (f.arg_names ?? [])[i], type })) });

  /** Who is calling: a teacher code (or null) as the anon role, or a signed-in user. */
  type Who = string | null | { userId: string };
  const withRole = async <T>(who: Who, run: (tx: { query: PGlite['query'] }) => Promise<T>): Promise<T> =>
    db.transaction(async (tx) => {
      const user = who !== null && typeof who === 'object' ? who.userId : null;
      const code = typeof who === 'string' ? who : null;
      const headers = code === null ? {} : { [TEACHER_HEADER]: code };
      await tx.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(headers)]);
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [user ? JSON.stringify({ sub: user, role: 'authenticated' }) : '']);
      await tx.exec(user ? 'set local role authenticated' : 'set local role anon');
      return run(tx as unknown as { query: PGlite['query'] });
    }) as Promise<T>;

  const rethrow = (error: unknown): never => {
    const e = error as { code?: string; message?: string };
    throw new CloudCallError(e.code ?? 'XX000', e.message ?? String(error));
  };

  const admin = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => {
    await db.exec('set role project_owner');
    try {
      return (await db.query<T>(sql, params)).rows;
    } finally {
      await db.exec('reset role');
    }
  };

  const run = async (fn: string, args: Record<string, unknown>, who: Who): Promise<unknown> => {
    const info = functions.get(fn);
    if (!info) throw new CloudCallError('PGRST202', `Could not find the function ${SCHEMA}.${fn}`);
    const unknown = Object.keys(args).filter((name) => !info.args.some((a) => a.name === name));
    if (unknown.length > 0 || Object.keys(args).length !== info.args.length) throw new CloudCallError('PGRST202', `Could not find the function ${SCHEMA}.${fn} with those arguments`);
    const values = info.args.map((a) => (a.type === 'jsonb' || a.type === 'json' ? JSON.stringify(args[a.name]) : args[a.name]));
    const list = info.args.map((a, i) => `${a.name} => $${i + 1}::${a.type}`).join(', ');
    try {
      const result = await withRole(who, async (tx) => {
        const { rows } = await tx.query<{ v: unknown }>(`select ${SCHEMA}.${fn}(${list}) as v`, values);
        return info.returnsSet ? rows.map((r) => r.v) : rows[0].v;
      });
      // The API answers in JSON: a time arrives as text, never as a Date.
      return JSON.parse(JSON.stringify(result ?? null)) as unknown;
    } catch (error) {
      return rethrow(error);
    }
  };

  return {
    db,
    admin,
    async addTeacher(code, name, active = true) {
      await admin(`insert into ${SCHEMA}.teacher_codes (code_hash, reviewer_name, active) values (encode(sha256(convert_to($1, 'UTF8')), 'hex'), $2, $3)`, [code, name, active]);
    },
    async call(fn, args, code) {
      return run(fn, args, code);
    },
    async callAs(fn, args, userId) {
      return run(fn, args, { userId });
    },
    async addUser(id, email) {
      await admin('insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing', [id, email]);
    },
    async asUser<T>(userId: string, sql: string, params: unknown[] = []) {
      try {
        return await withRole({ userId }, async (tx) => (await tx.query<T>(sql, params)).rows);
      } catch (error) {
        return rethrow(error);
      }
    },
    async asAnon<T>(code: string | null, sql: string, params: unknown[] = []) {
      try {
        return await withRole(code, async (tx) => (await tx.query<T>(sql, params)).rows);
      } catch (error) {
        return rethrow(error);
      }
    },
    async close() {
      await db.close();
    },
  };
}
