// The style ratchet (docs/design-system.md § 3, DS2).
//
// Outside src/ui/, feature code builds screens from the design system's components instead of
// one-off classes. The screens written before DS2 still hold one-off classes, so this check
// counts them per file against a committed baseline (scripts/design/style-baseline.json):
//   - a count above its baseline, or any in a file with no baseline, fails: no new one-off styles;
//   - a count below its baseline also fails, until the baseline is lowered with
//       npm run style -- --update
//     so each screen moved onto src/ui (DS3, DS4) locks its improvement in.
// It runs in `npm run build` and in tests/unit/design-ratchet.test.ts.

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BASELINE = join(ROOT, 'scripts', 'design', 'style-baseline.json');

/** What is counted, and why it belongs in src/ui instead. */
export const RULES = {
  'text-size': { why: 'an arbitrary text-[NNpx] size: use the type scale (text-body, text-ar-medium…)', find: (src) => src.match(/\btext-\[\d+(?:\.\d+)?(?:px|rem)\]/g) ?? [] },
  radius: { why: 'a retired radius: use rounded-lg, rounded-xl or rounded-full', find: (src) => src.match(/\brounded-(?:2xl|3xl|md|sm|\[[^\]]+\])(?![\w-])/g) ?? [] },
  'disabled-opacity': { why: 'a disabled look by opacity: Button and IconButton carry the one disabled look', find: (src) => src.match(/\bdisabled:opacity-\d+\b/g) ?? [] },
  'button-recipe': {
    why: 'a hand-built filled button (bg-accent + text-accent-ink, or bg-wrong + text-wrong-ink): use Button or ButtonLink',
    find: (src) => classStrings(src).filter((c) => (/\bbg-accent\b/.test(c) && /\btext-accent-ink\b/.test(c) && /\bmin-h-1[1-4]\b/.test(c)) || (/\bbg-wrong\b/.test(c) && /\btext-wrong-ink\b/.test(c))),
  },
  svg: { why: 'an inline <svg>: add the icon to src/ui/icons.tsx', find: (src) => src.match(/<svg\b/g) ?? [] },
};

/** The literal class strings in a file: className="…", className={`…`}, and quoted strings inside className={…} expressions. */
function classStrings(src) {
  const out = [];
  for (const m of src.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)) out.push(m[1] ?? m[2]);
  for (const m of src.matchAll(/\b(?:tone|className|cls)\s*[:=]\s*'([^']*)'/g)) out.push(m[1]);
  return out;
}

/** Counts per rule for one file's source; rules with no hits are left out. */
export function scanSource(src) {
  const counts = {};
  for (const [rule, { find }] of Object.entries(RULES)) {
    const n = find(src).length;
    if (n) counts[rule] = n;
  }
  return counts;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Counts for every .tsx file under src/, except src/ui/ (the design system itself). */
export function scanTree(root = ROOT) {
  const result = {};
  for (const file of walk(join(root, 'src'))) {
    if (!file.endsWith('.tsx')) continue;
    const rel = relative(root, file).split(sep).join('/');
    if (rel.startsWith('src/ui/')) continue;
    const counts = scanSource(readFileSync(file, 'utf8'));
    if (Object.keys(counts).length) result[rel] = counts;
  }
  return result;
}

/** Differences from the baseline: `up` (new one-off styles) and `down` (baseline to lower). */
export function compare(counts, baseline) {
  const up = [];
  const down = [];
  const files = new Set([...Object.keys(counts), ...Object.keys(baseline)]);
  for (const file of [...files].sort()) {
    for (const rule of Object.keys(RULES)) {
      const now = counts[file]?.[rule] ?? 0;
      const was = baseline[file]?.[rule] ?? 0;
      if (now > was) up.push({ file, rule, was, now });
      else if (now < was) down.push({ file, rule, was, now });
    }
  }
  return { up, down };
}

function main() {
  const counts = scanTree();
  if (process.argv.includes('--update')) {
    writeFileSync(BASELINE, `${JSON.stringify(counts, null, 2)}\n`);
    const total = Object.values(counts).reduce((n, c) => n + Object.values(c).reduce((a, b) => a + b, 0), 0);
    console.log(`style: baseline written, ${total} one-off styles in ${Object.keys(counts).length} files`);
    return;
  }
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
  const { up, down } = compare(counts, baseline);
  for (const d of up) console.log(`NEW   ${d.file}: ${d.rule} ${d.was} → ${d.now}. ${RULES[d.rule].why}`);
  for (const d of down) console.log(`LOWER ${d.file}: ${d.rule} ${d.was} → ${d.now}. Good: lock it in with npm run style -- --update`);
  if (up.length || down.length) {
    console.log(`style: ${up.length} new one-off style(s), ${down.length} baseline(s) to lower`);
    process.exit(1);
  }
  const total = Object.values(counts).reduce((n, c) => n + Object.values(c).reduce((a, b) => a + b, 0), 0);
  console.log(`style: matches the baseline (${total} one-off styles left in ${Object.keys(counts).length} files, none new)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
