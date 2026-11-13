// Colour contrast check for the design tokens (docs/design-system.md § 1.1, DS1).
//
// Reads the light and dark token values from src/app/globals.css and checks every
// pairing the components actually use against WCAG 2.2 AA: 4.5:1 for text, 3:1 for
// UI parts (borders that identify a control, focus rings, icons). Run it with
//   node scripts/design/contrast.mjs
// It prints every pairing and exits 1 if any required pairing fails. `npm run check`
// and `npm run build` both run it, so a token change that breaks contrast stops the build.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TEXT = 4.5;
export const UI = 3;

/**
 * Every foreground/background pairing in use, with the level it must reach.
 * `min: 0` marks a pairing WCAG exempts (inactive controls, decoration): it is
 * reported, never failed. Add a row here when a component starts using a new pairing.
 */
export const PAIRS = [
  // Text. On the correct and wrong washes, text is always ink: correct and wrong
  // reach only about 4.4:1 there in light mode, enough for borders, not for text.
  { fg: 'ink', bg: 'paper', min: TEXT, use: 'body text' },
  { fg: 'ink', bg: 'surface', min: TEXT, use: 'body text on cards' },
  { fg: 'ink', bg: 'surface-sunk', min: TEXT, use: 'text in wells and tracks' },
  { fg: 'ink', bg: 'accent-wash', min: TEXT, use: 'selected tile text' },
  { fg: 'ink', bg: 'mastery-wash', min: TEXT, use: 'mastered row text' },
  { fg: 'ink', bg: 'correct-wash', min: TEXT, use: 'feedback sheet, correct' },
  { fg: 'ink', bg: 'wrong-wash', min: TEXT, use: 'feedback sheet, wrong; error banners' },
  { fg: 'muted', bg: 'paper', min: TEXT, use: 'secondary text' },
  { fg: 'muted', bg: 'surface', min: TEXT, use: 'secondary text on cards' },
  { fg: 'muted', bg: 'surface-sunk', min: TEXT, use: 'secondary text in wells' },
  { fg: 'accent', bg: 'paper', min: TEXT, use: 'links, active tab' },
  { fg: 'accent', bg: 'surface', min: TEXT, use: 'secondary button label' },
  { fg: 'accent', bg: 'accent-wash', min: TEXT, use: 'selected segment label' },
  { fg: 'accent-ink', bg: 'accent', min: TEXT, use: 'primary button label' },
  { fg: 'correct', bg: 'surface', min: TEXT, use: 'correct label' },
  { fg: 'wrong', bg: 'paper', min: TEXT, use: 'error text' },
  { fg: 'wrong', bg: 'surface', min: TEXT, use: 'error text on cards, record button' },
  { fg: 'wrong-ink', bg: 'wrong', min: TEXT, use: 'danger button label' },
  { fg: 'correct', bg: 'paper', min: TEXT, use: 'Familiar / Passed pill on the page' },
  { fg: 'draft', bg: 'paper', min: TEXT, use: 'Draft pill' },
  { fg: 'draft', bg: 'surface', min: TEXT, use: 'Draft pill on cards' },
  // UI parts
  { fg: 'accent', bg: 'paper', min: UI, use: 'focus ring, selected border' },
  { fg: 'accent', bg: 'surface', min: UI, use: 'focus ring, selected border on cards' },
  { fg: 'correct', bg: 'correct-wash', min: UI, use: 'correct tile border and its ✓ mark' },
  { fg: 'wrong', bg: 'wrong-wash', min: UI, use: 'wrong tile border and its ✕ mark' },
  { fg: 'correct-ink', bg: 'correct', min: UI, use: 'check mark in the correct badge' },
  { fg: 'wrong-ink', bg: 'wrong', min: UI, use: 'cross in the wrong badge' },
  { fg: 'mastery', bg: 'surface', min: UI, use: 'mastered gold stroke' },
  { fg: 'mastery', bg: 'mastery-wash', min: UI, use: 'mastered gold stroke on its tint' },
  { fg: 'accent', bg: 'surface-sunk', min: UI, use: 'progress bar fill on its track' },
  { fg: 'mastery', bg: 'surface-sunk', min: UI, use: 'mastered progress fill on its track' },
  { fg: 'mastery', bg: 'paper', min: UI, use: 'Mastered pill border on the page' },
  { fg: 'wrong', bg: 'surface', min: UI, use: 'error banner border, danger outline' },
  // Exempt, reported only
  { fg: 'disabled-ink', bg: 'paper', min: 0, use: 'disabled outlined control on the page (exempt)' },
  { fg: 'disabled-ink', bg: 'surface-sunk', min: 0, use: 'disabled control (WCAG 1.4.3 exempts inactive controls)' },
  { fg: 'line', bg: 'surface', min: 0, use: 'hairline (decoration; controls carry a label or fill)' },
  { fg: 'rule', bg: 'surface', min: 0, use: 'copybook baseline (decoration)' },
];

/** The `--name: #hex;` declarations of the light `:root` block and the dark one. */
export function parseTokens(css) {
  const read = (block) => {
    const out = {};
    for (const m of block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)) out[m[1]] = m[2].toLowerCase();
    return out;
  };
  const dark = css.match(/@media \(prefers-color-scheme: dark\)\s*{\s*:root\s*{([^}]*)}/);
  const light = css.match(/^:root\s*{([^}]*)}/m);
  if (!light || !dark) throw new Error('globals.css: could not find the light and dark :root blocks');
  return { light: read(light[1]), dark: read(dark[1]) };
}

function channel(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio of two opaque colours, 1 to 21. */
export function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every pairing in both themes; `ok` is false for a required pairing below its minimum or a token that's missing. */
export function checkPairs(tokens, pairs = PAIRS) {
  const rows = [];
  for (const theme of ['light', 'dark']) {
    for (const p of pairs) {
      const fg = tokens[theme][p.fg];
      const bg = tokens[theme][p.bg];
      if (!fg || !bg) {
        rows.push({ theme, ...p, ratio: NaN, ok: false, missing: !fg ? p.fg : p.bg });
        continue;
      }
      const r = ratio(fg, bg);
      rows.push({ theme, ...p, ratio: r, ok: p.min === 0 || r >= p.min });
    }
  }
  return rows;
}

function main() {
  const css = readFileSync(fileURLToPath(new URL('../../src/app/globals.css', import.meta.url)), 'utf8');
  const rows = checkPairs(parseTokens(css));
  const quiet = process.argv.includes('--quiet');
  for (const r of rows) {
    if (quiet && r.ok) continue;
    const need = r.min === 0 ? 'exempt' : `≥ ${r.min}`;
    const got = r.missing ? `missing --${r.missing}` : r.ratio.toFixed(2);
    console.log(`${r.ok ? 'ok  ' : 'FAIL'}  ${r.theme.padEnd(5)}  ${r.fg.padEnd(12)} on ${r.bg.padEnd(13)} ${got.padStart(6)}  ${need.padEnd(7)}  ${r.use}`);
  }
  const failed = rows.filter((r) => !r.ok);
  console.log(failed.length ? `contrast: ${failed.length} pairing(s) fail` : `contrast: all ${rows.length} pairings pass (${rows.filter((r) => r.min === 0).length} exempt, reported only)`);
  if (failed.length) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
