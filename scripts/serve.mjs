#!/usr/bin/env node
// Serves the static export in out/ the way Vercel does (vercel.json):
// trailing-slash routes, `no-store` on /version.json and /build-info.json,
// long-lived caching on /_next/static. Used by `./start.sh preview` and the
// browser tests.
//
//   node scripts/serve.mjs [--port 3037] [--dir out]

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dirArg = process.argv.indexOf('--dir');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', dirArg > -1 ? process.argv[dirArg + 1] : 'out');
const portArg = process.argv.indexOf('--port');
const PORT = Number(portArg > -1 ? process.argv[portArg + 1] : process.env.PORT ?? 3037);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
};

if (!existsSync(ROOT)) {
  console.error(`No ${ROOT} folder. Run \`npm run build\` first.`);
  process.exit(1);
}

function resolve(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^([/\\])+/, '');
  const full = join(ROOT, clean);
  if (!full.startsWith(ROOT + sep) && full !== ROOT) return null;
  if (existsSync(full) && statSync(full).isFile()) return full;
  const index = join(full, 'index.html');
  if (existsSync(index)) return index;
  return null;
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  // Directory routes without a trailing slash are redirected, as on Vercel with trailingSlash.
  if (!extname(url.pathname) && !url.pathname.endsWith('/')) {
    res.writeHead(308, { location: `${url.pathname}/${url.search}` });
    res.end();
    return;
  }
  const file = resolve(url.pathname);
  if (!file) {
    const notFound = join(ROOT, '404.html');
    res.writeHead(404, { 'content-type': TYPES['.html'] });
    if (existsSync(notFound)) createReadStream(notFound).pipe(res);
    else res.end('Not found');
    return;
  }
  const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff' };
  if (url.pathname === '/version.json' || url.pathname === '/build-info.json' || extname(file) === '.html') headers['cache-control'] = 'no-store';
  else if (url.pathname.startsWith('/_next/static/')) headers['cache-control'] = 'public, max-age=31536000, immutable';
  res.writeHead(200, headers);
  createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`Serving out/ on http://localhost:${PORT}`));
