// Loads content JSON files and the Tanzil Qur'an text. No checks here: see validate.mjs.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** All *.json files under `dir` except the schema folder, as { path, data }. Parse errors are returned, not thrown. */
export function loadContentDir(dir) {
  const files = [];
  const parseErrors = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) {
        if (name === 'schema' || name === 'quran' || name === 'audio') continue;
        walk(full);
      } else if (name.endsWith('.json')) {
        const path = relative(dir, full).split(sep).join('/');
        try {
          files.push({ path, data: JSON.parse(readFileSync(full, 'utf8')) });
        } catch (e) {
          parseErrors.push({ file: path, code: 'json_parse', message: e.message });
        }
      }
    }
  };
  walk(dir);
  return { files, parseErrors };
}

/** Reads the Tanzil text, checks it against sources.json, and indexes it as "s:a" → ayah text. */
export function loadQuran(dir) {
  const textPath = join(dir, 'quran-uthmani.txt');
  const record = JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8')).files.find((f) => f.path.endsWith('quran-uthmani.txt'));
  const raw = readFileSync(textPath);
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const ayahs = new Map();
  for (const line of raw.toString('utf8').split('\n')) {
    const m = /^(\d+)\|(\d+)\|(.*)$/.exec(line);
    if (m) ayahs.set(`${m[1]}:${m[2]}`, m[3]);
  }
  return { ayahs, sha256, expectedSha256: record?.sha256, intact: !!record && sha256 === record.sha256 && ayahs.size === record.ayahs };
}
