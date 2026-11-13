#!/usr/bin/env node
// Builds the static export and publishes the build's name (Workspace Principle 7).
//
// Every build has a name of its own. `next build` is given it, so the app
// carries it (NEXT_PUBLIC_BUILD), and the server publishes it:
//
//   out/version.json     {"build": "<name>"}: an open copy asks for it when it
//                        comes to the front and loads itself again when it is
//                        not the build that is running (src/lib/keep-current.ts).
//   out/build-info.json  the same name plus the exported files (diagnostics).
//
// No service worker is written: nothing of the app is kept in the browser.
// Adapted from apps/quran-class-mastery/scripts/build-app.mjs.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'out');
const build = process.env.BUILD_NAME || Date.now().toString(36);

// Only one build at a time. Two builds writing .next/ and out/ together leave pages from
// one build beside version.json from the other (seen 2026-11-10: a preview started while
// `npm run check` was running). A lock left by a build that died is ignored.
const LOCK = join(ROOT, '.build.lock');
if (existsSync(LOCK)) {
  const pid = Number(readFileSync(LOCK, 'utf8'));
  let alive = false;
  try {
    process.kill(pid, 0);
    alive = true;
  } catch {
    alive = false;
  }
  if (alive && pid !== process.pid) {
    console.error(`Another build is running (process ${pid}). Wait for it to finish, then try again.`);
    process.exit(1);
  }
}
writeFileSync(LOCK, String(process.pid));
process.on('exit', () => rmSync(LOCK, { force: true }));

// Vercel's build sets NEXT_DEPLOYMENT_ID. With it, Next leaves its build id out
// of the files the router prefetches and expects the server to vouch for them
// in a response header. A static export is served as plain files with no such
// header, so the router would then prefetch nothing and every tab would need
// the network at the moment it is tapped. (Found live on Quran Class Mastery,
// 2026-10-10; a local build never has the variable.)
const env = { ...process.env, NEXT_PUBLIC_BUILD: build };
delete env.NEXT_DEPLOYMENT_ID;

// Content first: validate content/ and write the approved and draft bundles
// (scripts/content/build.mjs). Any content error stops the build here.
const content = spawnSync(process.execPath, [join(ROOT, 'scripts', 'content', 'build.mjs')], { cwd: ROOT, stdio: 'inherit' });
if (content.status !== 0) process.exit(content.status ?? 1);

// Design tokens: every colour pairing in use meets WCAG AA in light and dark (scripts/design/contrast.mjs, DS1).
const contrast = spawnSync(process.execPath, [join(ROOT, 'scripts', 'design', 'contrast.mjs'), '--quiet'], { cwd: ROOT, stdio: 'inherit' });
if (contrast.status !== 0) process.exit(contrast.status ?? 1);

// No new one-off styles outside src/ui (scripts/design/style-ratchet.mjs, DS2).
const style = spawnSync(process.execPath, [join(ROOT, 'scripts', 'design', 'style-ratchet.mjs')], { cwd: ROOT, stdio: 'inherit' });
if (style.status !== 0) process.exit(style.status ?? 1);

const next = spawnSync(process.execPath, [join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'], {
  cwd: ROOT,
  stdio: 'inherit',
  env,
});
if (next.status !== 0) process.exit(next.status ?? 1);

const tree = join(OUT, '__next._tree.txt');
if (existsSync(tree) && !/^0:\{"b":"/m.test(readFileSync(tree, 'utf8'))) {
  console.error('The export carries no build id in out/__next._tree.txt, so the router will not prefetch screens. Was it built with a deployment id?');
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

// The design gallery (/design/) is for development and previews only: a production build
// (Vercel sets VERCEL_ENV=production) leaves it out. Its components ship anyway; the page doesn't.
if (process.env.VERCEL_ENV === 'production') {
  rmSync(join(OUT, 'design'), { recursive: true, force: true });
  for (const f of readdirSync(OUT)) if (/^design\./.test(f)) rmSync(join(OUT, f), { force: true });
  console.log('Production build: the design gallery (/design/) is left out.');
}

// Principle 7: the export must contain no service worker or offline manifest.
const forbidden = walk(OUT).filter((f) => /(^|[\\/])(sw|service-worker|workbox-[^\\/]*)\.js$/.test(f) || /\.webmanifest$/.test(f));
if (forbidden.length) {
  console.error(`The export contains offline-caching files, which this app must not ship:\n${forbidden.join('\n')}`);
  process.exit(1);
}

// The learner files must hold no draft-only content, textbook material or full Qur'an file.
const scan = spawnSync(process.execPath, [join(ROOT, 'scripts', 'content', 'scan-bundle.mjs'), 'out'], { cwd: ROOT, stdio: 'inherit' });
if (scan.status !== 0) process.exit(scan.status ?? 1);

writeFileSync(join(OUT, 'version.json'), `${JSON.stringify({ build })}\n`);

const files = walk(OUT)
  .map((f) => relative(OUT, f).split(sep).join('/'))
  .filter((f) => f !== 'build-info.json' && !f.endsWith('.map') && !f.startsWith('.'))
  .sort();
const bytes = files.reduce((n, f) => n + statSync(join(OUT, f)).size, 0);
writeFileSync(join(OUT, 'build-info.json'), JSON.stringify({ build, files: files.length, bytes, builtAt: new Date().toISOString() }));
console.log(`build ${build}: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(2)} MB exported`);
