import { createHash, randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { CloudCallError, createFakeCloud, type FakeCloud } from '../shared/fake-cloud';
import { CLOUD_PORT, TEACHER_CODE, TEACHER_NAME } from './cloud';

// A stand-in for the Supabase API, for browser tests only (adapted from Quran Class Mastery).
//   POST /rest/v1/rpc/<function>   runs the real migration's function on an in-process Postgres,
//                                  as the anon role, with the request's x-al-teacher header
//   GET  /auth/v1/authorize        Google sign-in as Supabase Auth runs it (PKCE): sends the browser
//                                  straight back with a code, as the account /__test/google chose
//   POST /auth/v1/token            ?grant_type=pkce (checks the verifier) or refresh_token
//   POST /auth/v1/logout
// A request with a signed-in user's access token runs as the authenticated role with that user.
// Test routes:
//   POST /__test/google?email=…    the Google account the next sign-in uses (?deny=1: the person cancels)
//   POST /__test/expire-tokens     every access token issued so far expires (the app must refresh)
//   POST /__test/end-sessions      every sign-in ends: access tokens expire and refreshing is refused
//   GET  /__test/account?email=…   what that account holds: its learner, and counts of events and docs
//   POST /__test/reset             a fresh database with the test teacher registered
//   GET  /__test/reviews           every stored decision (as the project owner reads them)
//   POST /__test/outage?on=1|0     drop every API connection, the way a lost network does
// The HTTP-to-SQL translation is this project's approximation of Supabase's API: these tests show
// the app and the database rules working together, not Supabase's API itself.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST,GET,OPTIONS',
  'Access-Control-Allow-Headers': 'apikey,authorization,content-profile,accept-profile,content-type,x-al-teacher',
  'Access-Control-Max-Age': '600',
};
const STATUS: Record<string, number> = { '42501': 401, '23514': 400, '22023': 400, '23505': 409, AL409: 409, PGRST202: 404 };

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

async function freshCloud(): Promise<FakeCloud> {
  const cloud = await createFakeCloud();
  await cloud.addTeacher(TEACHER_CODE, TEACHER_NAME);
  return cloud;
}

/** The same Supabase Auth user id for an email, every run. */
const userIdFor = (email: string) => {
  const h = createHash('sha256').update(email).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export default async function globalSetup(): Promise<() => Promise<void>> {
  let cloud = await freshCloud();
  let outage = false;
  let google: { email: string } | { deny: true } = { email: 'randy@example.test' };
  const codes = new Map<string, { email: string; challenge: string }>();
  const access = new Map<string, { email: string; expired: boolean }>();
  const refresh = new Map<string, string>();
  const issue = async (email: string) => {
    await cloud.addUser(userIdFor(email), email);
    const accessToken = b64url(randomBytes(24));
    const refreshToken = b64url(randomBytes(24));
    access.set(accessToken, { email, expired: false });
    refresh.set(refreshToken, email);
    return { access_token: accessToken, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refreshToken, user: { id: userIdFor(email), email } };
  };
  const server: Server = createServer((req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    void (async () => {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname === '/__test/outage' && req.method === 'POST') {
          outage = url.searchParams.get('on') === '1';
          return send(200, { outage });
        }
        if (url.pathname === '/__test/reset' && req.method === 'POST') {
          await cloud.close();
          cloud = await freshCloud();
          outage = false;
          google = { email: 'randy@example.test' };
          codes.clear();
          access.clear();
          refresh.clear();
          return send(200, { ok: true });
        }
        if (url.pathname === '/__test/google' && req.method === 'POST') {
          google = url.searchParams.get('deny') ? { deny: true } : { email: url.searchParams.get('email') ?? 'randy@example.test' };
          return send(200, google);
        }
        if (url.pathname === '/__test/expire-tokens' && req.method === 'POST') {
          for (const t of access.values()) t.expired = true;
          return send(200, { ok: true });
        }
        if (url.pathname === '/__test/end-sessions' && req.method === 'POST') {
          for (const t of access.values()) t.expired = true;
          refresh.clear();
          return send(200, { ok: true });
        }
        if (url.pathname === '/__test/account') {
          const id = userIdFor(url.searchParams.get('email') ?? '');
          const [learner] = await cloud.admin('select profile_id, name from arabic_learning.learners where user_id = $1', [id]);
          const [counts] = await cloud.admin<{ events: number; docs: number }>(
            'select (select count(*)::int from arabic_learning.events where user_id = $1) as events, (select count(*)::int from arabic_learning.docs where user_id = $1) as docs',
            [id],
          );
          const eventIds = (await cloud.admin<{ id: string }>('select id from arabic_learning.events where user_id = $1 order by id', [id])).map((r) => r.id);
          return send(200, { learner: learner ?? null, ...counts, eventIds });
        }
        if (url.pathname === '/__test/reviews') return send(200, await cloud.admin('select * from arabic_learning.content_reviews order by seq'));
        if (outage && url.pathname.startsWith('/rest/')) return void req.socket.destroy();
        if (req.method === 'OPTIONS') return send(200, {});
        if (url.pathname === '/auth/v1/authorize') {
          const back = new URL(url.searchParams.get('redirect_to') ?? 'http://localhost/');
          if ('deny' in google) {
            back.searchParams.set('error', 'access_denied');
            back.searchParams.set('error_description', 'The person cancelled the Google sign-in');
          } else {
            const code = b64url(randomBytes(16));
            codes.set(code, { email: google.email, challenge: url.searchParams.get('code_challenge') ?? '' });
            back.searchParams.set('code', code);
          }
          res.writeHead(302, { Location: back.toString() });
          return void res.end();
        }
        if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
          const body = JSON.parse((await readBody(req)) || '{}') as Record<string, string>;
          if (url.searchParams.get('grant_type') === 'pkce') {
            const c = codes.get(body.auth_code);
            codes.delete(body.auth_code);
            const ok = c && b64url(createHash('sha256').update(body.code_verifier ?? '').digest()) === c.challenge;
            return ok ? send(200, await issue(c.email)) : send(400, { error: 'invalid_grant', error_description: 'code or verifier refused' });
          }
          const email = refresh.get(body.refresh_token);
          refresh.delete(body.refresh_token);
          return email ? send(200, await issue(email)) : send(400, { error: 'invalid_grant', error_description: 'refresh token refused' });
        }
        if (url.pathname === '/auth/v1/logout') {
          const t = (req.headers.authorization ?? '').replace(/^Bearer /, '');
          access.delete(t);
          res.writeHead(204, CORS);
          return void res.end();
        }
        const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname);
        if (!m || req.method !== 'POST') return send(404, { message: 'not found' });
        if (req.headers['content-profile'] !== 'arabic_learning') return send(406, { message: 'wrong schema' });
        const raw = await readBody(req);
        const code = typeof req.headers['x-al-teacher'] === 'string' ? req.headers['x-al-teacher'] : null;
        const bearer = (req.headers.authorization ?? '').replace(/^Bearer /, '');
        const user = access.get(bearer);
        if (user?.expired) return send(401, { code: 'PGRST303', message: 'JWT expired' });
        try {
          if (user) return send(200, await cloud.callAs(m[1], raw ? JSON.parse(raw) : {}, userIdFor(user.email)));
          return send(200, await cloud.call(m[1], raw ? JSON.parse(raw) : {}, code));
        } catch (error) {
          // As Supabase's API: a refusal is 401 for a caller with no sign-in, 403 for a signed-in one.
          if (error instanceof CloudCallError) return send(user && error.code === '42501' ? 403 : STATUS[error.code] ?? 400, { code: error.code, message: error.message });
          throw error;
        }
      } catch (error) {
        send(500, { message: String(error) });
      }
    })();
  });
  await new Promise<void>((resolve) => server.listen(CLOUD_PORT, '127.0.0.1', resolve));
  return async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await cloud.close();
  };
}
