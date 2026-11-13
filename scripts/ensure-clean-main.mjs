// Refuses to go on unless this folder is a clean checkout of `main` that matches GitHub.
//
// `vercel deploy` uploads the working folder as it is, not a commit. `npm run deploy` and
// `npm run updates:live` (which publishes a second build) both deploy to production, so a feature
// branch or an uncommitted edit here would go live. On 2026-11-13 the live update check was
// started on the DS3 branch with DS3 uncommitted; it was stopped before the upload.
//
//   node scripts/ensure-clean-main.mjs        (exit 1 with the reason, or 0)

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();

export function problems() {
  const out = [];
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  if (branch !== 'main') out.push(`on branch ${branch}, not main`);
  // .claude/ is local tooling and never uploaded (.vercelignore).
  const dirty = git('status', '--porcelain').split('\n').filter((l) => l && !/^\?\? \.claude\/$/.test(l));
  if (dirty.length) out.push(`uncommitted changes:\n  ${dirty.join('\n  ')}`);
  try {
    git('fetch', '--quiet', 'origin', 'main');
    if (git('rev-parse', 'HEAD') !== git('rev-parse', 'refs/remotes/origin/main')) out.push('main differs from origin/main (push or pull first)');
  } catch {
    out.push('could not reach GitHub to compare main with origin/main');
  }
  return out;
}

/** Exits the process with the reasons when this folder isn't a clean `main`. */
export function requireCleanMain() {
  const found = problems();
  if (found.length) {
    console.error(`Not deploying: this folder must be a clean checkout of main.\n- ${found.join('\n- ')}`);
    process.exit(1);
  }
  console.log('ok   a clean checkout of main, the same as GitHub');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) requireCleanMain();
