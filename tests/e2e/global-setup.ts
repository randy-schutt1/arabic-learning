import { createServer, type IncomingMessage, type Server } from 'node:http';
import { CloudCallError, createFakeCloud, type FakeCloud } from '../shared/fake-cloud';
import { CLOUD_PORT, TEACHER_CODE, TEACHER_NAME } from './cloud';

// A stand-in for the Supabase API, for browser tests only (adapted from Quran Class Mastery).
//   POST /rest/v1/rpc/<function>   runs the real migration's function on an in-process Postgres,
//                                  as the anon role, with the request's x-al-teacher header
// Test routes:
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
const STATUS: Record<string, number> = { '42501': 401, '23514': 400, '22023': 400, PGRST202: 404 };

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

export default async function globalSetup(): Promise<() => Promise<void>> {
  let cloud = await freshCloud();
  let outage = false;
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
          return send(200, { ok: true });
        }
        if (url.pathname === '/__test/reviews') return send(200, await cloud.admin('select * from arabic_learning.content_reviews order by seq'));
        if (outage && url.pathname.startsWith('/rest/')) return void req.socket.destroy();
        if (req.method === 'OPTIONS') return send(200, {});
        const m = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(url.pathname);
        if (!m || req.method !== 'POST') return send(404, { message: 'not found' });
        if (req.headers['content-profile'] !== 'arabic_learning') return send(406, { message: 'wrong schema' });
        const raw = await readBody(req);
        const code = typeof req.headers['x-al-teacher'] === 'string' ? req.headers['x-al-teacher'] : null;
        try {
          return send(200, await cloud.call(m[1], raw ? JSON.parse(raw) : {}, code));
        } catch (error) {
          if (error instanceof CloudCallError) return send(STATUS[error.code] ?? 400, { code: error.code, message: error.message });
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
