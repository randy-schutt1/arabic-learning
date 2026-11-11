// The voice comparison (decision log: "compare 2–3 cloud Arabic voices on the same 10 words").
// Every voice says the same words. The page names the voices A, B, C; which is which is in
// key.json and behind "Show which voice is which", so the choice is made by ear first.

import { createHash } from 'node:crypto';

/** A fixed but not obvious order of the voices, so A is not simply the "best" tier. */
export function blindOrder(voices) {
  const h = (v) => createHash('sha256').update(`m6-blind:${v.name}`).digest('hex');
  return [...voices].sort((a, b) => h(a).localeCompare(h(b)));
}

export const LETTERS = ['A', 'B', 'C', 'D'];
export const sampleFile = (letter, i) => `voice-${letter}-${String(i + 1).padStart(2, '0')}.mp3`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function samplePage({ samples, voices }) {
  const cols = voices.map((_, i) => LETTERS[i]);
  const rows = samples
    .map(
      (s, i) => `
      <tr>
        <th scope="row"><span class="ar" lang="ar" dir="rtl">${esc(s.ar)}</span><span class="en">${esc(s.en)}</span><span class="why">${esc(s.why)}</span></th>
        ${cols.map((L) => `<td><audio controls preload="none" src="${sampleFile(L, i)}" aria-label="Voice ${L}: ${esc(s.en)}"></audio></td>`).join('')}
      </tr>`,
    )
    .join('');
  const key = voices.map((v, i) => `<li><b>Voice ${LETTERS[i]}</b>: ${esc(v.name)} (${esc(v.tier)}, ${esc(String(v.gender).toLowerCase())})</li>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Arabic voice comparison</title>
<style>
  :root { --paper:#f7f4ec; --ink:#1d2321; --muted:#5f6b67; --line:#d9d3c4; --accent:#0f5e5a; color-scheme: light dark; }
  @media (prefers-color-scheme: dark) { :root { --paper:#151a19; --ink:#ece7da; --muted:#a3ada9; --line:#33403c; --accent:#6cc3b9; } }
  body { margin:0; background:var(--paper); color:var(--ink); font: 16px/1.5 system-ui, -apple-system, sans-serif; }
  main { max-width: 980px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 26px; margin: 0 0 4px; }
  p { color: var(--muted); max-width: 62ch; }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; margin-top: 16px; }
  th, td { border-bottom: 1px solid var(--line); padding: 12px 8px; text-align: left; vertical-align: middle; }
  thead th { font-size: 14px; color: var(--muted); font-weight: 600; }
  tbody th { min-width: 200px; }
  .ar { display:block; font-family: "Noto Naskh Arabic", "Geeza Pro", "Times New Roman", serif; font-size: 30px; line-height: 1.9; text-align: right; }
  .en { display:block; font-size: 14px; }
  .why { display:block; font-size: 12px; color: var(--muted); }
  audio { width: 190px; height: 36px; }
  details { margin-top: 28px; }
  summary { cursor: pointer; color: var(--accent); }
</style>
</head>
<body>
<main>
  <h1>Which voice should the course use?</h1>
  <p>Each voice reads the same ${samples.length} words and phrases from the draft pilot lessons. Listen for clear harakat, the hard letters (ق ص ح ع), the doubled letters, and the endings (-un, -iyyun, -atun). Note your order of preference, A, B or C, before you look at the names. These words are drafts, still awaiting the teacher's review.</p>
  <div class="wrap">
  <table>
    <thead><tr><th scope="col">Word</th>${cols.map((L) => `<th scope="col">Voice ${L}</th>`).join('')}</tr></thead>
    <tbody>${rows}
    </tbody>
  </table>
  </div>
  <details><summary>Show which voice is which</summary><ul>${key}</ul></details>
</main>
</body>
</html>
`;
}
