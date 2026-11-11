#!/usr/bin/env node
// Makes a teacher code (M7). The code is a password: it is written only to a file on this Mac
// (.teacher-codes/, gitignored), never printed. What is printed is the SQL that registers its
// SHA-256 with the reviewer's name, to run in the Supabase SQL editor or with
// `supabase db query --linked` once the owner says yes.
//
//   npm run teacher:code -- --name "Ustadh Ahmad" --site https://<the hosted app>
//
// Send the teacher the link in the file. The code sits after "#" in it, which browsers never
// send to a server. To retire a code: update arabic_learning.teacher_codes set active = false
// where reviewer_name = '…'; (security.md § 7: rotate at the end of each review cycle).

import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const value = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const name = value('--name')?.trim();
const site = (value('--site') ?? 'http://localhost:3037').replace(/\/+$/, '');
if (!name || name.length > 80) {
  console.error('Usage: npm run teacher:code -- --name "Reviewer name" [--site https://…]');
  process.exit(2);
}

const code = randomBytes(32).toString('base64url'); // 43 characters
const hash = createHash('sha256').update(code, 'utf8').digest('hex');
const dir = join(ROOT, '.teacher-codes');
mkdirSync(dir, { recursive: true });
const file = join(dir, `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'teacher'}-${hash.slice(0, 6)}.txt`);
if (existsSync(file)) throw new Error(`${file} exists`);
writeFileSync(file, `Review link for ${name}:\n${site}/review/#teacher=${code}\n\nCode (if typed by hand): ${code}\n`);
chmodSync(file, 0o600);

const sqlName = name.replace(/'/g, "''");
console.log(`Wrote the link for ${name} to ${file.replace(`${ROOT}/`, '')} (only you can read it; never commit it).`);
console.log('\nTo register the code (its hash only), run this once the arabic_learning migration is applied:\n');
console.log(`insert into arabic_learning.teacher_codes (code_hash, reviewer_name) values ('${hash}', '${sqlName}');`);
