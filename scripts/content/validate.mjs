// Deterministic content checks (Workspace Principle 1; docs/curriculum/07-lesson-schema.md § 5).
//
//   validateContent(files, quran, schema) → errors[]   (empty = valid)
//
// Each error: { file, code, message, at? }. Codes are stable so tests can assert them:
//   json_parse, quran_text_changed, schema, duplicate_id, missing_ref, unit_mismatch,
//   introduced_twice, introduced_in_mismatch, used_before_taught, grammar_cycle,
//   grammar_dependency_later, tashkil, grammar_lint, ar_bare_mismatch,
//   quran_ref, quran_text_mismatch, quran_flag_missing, diptote_tanwin, taught_before_tested
// (The audio manifest has four more: scripts/content/audio-check.mjs.)

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { arabicWords, DAMMATAN, FATHATAN, grammarLintProblems, KASRATAN, quranWords, stripHarakat, tashkilProblems } from '../../src/lib/arabic.mjs';

const BANK_ID = /^(v|g|s|p)\.[A-Za-z0-9.-]+$/;

export function compileSchema(schema) {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return ajv.compile(schema);
}

/** Index every object by id and kind. */
function index(files) {
  const byId = new Map(); // id → { kind, obj, file }
  const dupes = [];
  const add = (id, kind, obj, file) => {
    if (!id) return;
    if (byId.has(id)) dupes.push({ file, code: 'duplicate_id', message: `id "${id}" is also defined in ${byId.get(id).file}` });
    else byId.set(id, { kind, obj, file });
  };
  const lessons = [];
  const units = [];
  const assessments = [];
  for (const { path, data } of files) {
    switch (data?.kind) {
      case 'lesson':
        add(data.id, 'lesson', data, path);
        lessons.push({ data, path });
        for (const o of data.objectives ?? []) add(o.id, 'objective', o, path);
        for (const s of data.steps ?? []) add(s.id, 'step', s, path);
        break;
      case 'unit':
        add(data.id, 'unit', data, path);
        units.push({ data, path });
        break;
      case 'assessment':
        add(data.id, 'assessment', data, path);
        assessments.push({ data, path });
        break;
      case 'vocab_bank':
        for (const it of data.items ?? []) add(it.id, it.pos === 'phrase' ? 'phrase' : 'vocab', it, path);
        break;
      case 'grammar_bank':
        for (const it of data.items ?? []) add(it.id, 'grammar', it, path);
        break;
      case 'sound_bank':
        for (const it of data.items ?? []) add(it.id, 'sound', it, path);
        break;
      default:
        break;
    }
  }
  return { byId, dupes, lessons, units, assessments };
}

/** All strings in a value that look like bank ids (v./g./s./p.). */
function bankIdsIn(value, out = new Set()) {
  if (typeof value === 'string') {
    if (BANK_ID.test(value)) out.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => bankIdsIn(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => bankIdsIn(v, out));
  return out;
}

/**
 * Every Arabic string to check, with whether grammar lint applies.
 * Exempt from lint (not from tashkil): options carrying an errorTag, and tiles listed as distractors.
 * Exempt from both: Qur'anic text (quran_spot payload) and strings marked diacritics other than "full".
 */
function arabicStrings(value, ctx = { lint: true, quran: false, distractors: new Set() }, out = []) {
  if (Array.isArray(value)) {
    value.forEach((v) => arabicStrings(v, ctx, out));
    return out;
  }
  if (!value || typeof value !== 'object') return out;
  const here = { ...ctx };
  if ('errorTag' in value) here.lint = false;
  if (value.type === 'quran_spot' && value.payload) {
    const rest = { ...value };
    delete rest.payload; // Qur'anic text: checked against Tanzil in step 9, never linted
    arabicStrings(rest, here, out);
    return out;
  }
  if (Array.isArray(value.distractors)) here.distractors = new Set(value.distractors);
  for (const [key, v] of Object.entries(value)) {
    if (key === 'ar' && typeof v === 'string' && value.diacritics !== undefined && value.diacritics !== 'full') continue;
    if ((key === 'ar' || key === 'pausalForm' || key === 'template') && typeof v === 'string') out.push({ text: v, lint: here.lint && key !== 'pausalForm', obj: value });
    else if (key === 'tiles' && Array.isArray(v)) v.forEach((t) => typeof t === 'string' && out.push({ text: t, lint: here.lint && !here.distractors.has(t) }));
    else if (key === 'answer' && (typeof v === 'string' || Array.isArray(v))) [v].flat().forEach((t) => typeof t === 'string' && /[ء-ي]/u.test(t) && out.push({ text: t, lint: here.lint }));
    else if (key === 'arBare' || key === 'sources' || key === 'review') continue;
    else if (v && typeof v === 'object') arabicStrings(v, here, out);
  }
  return out;
}

export function validateContent(files, quran, validateSchema) {
  const errors = [];
  const err = (file, code, message, at) => errors.push(at ? { file, code, message, at } : { file, code, message });

  // 1. Qur'an text intact.
  if (!quran.intact) err('content/quran/quran-uthmani.txt', 'quran_text_changed', `SHA-256 ${quran.sha256} differs from sources.json (${quran.expectedSha256}). The Tanzil text must never be edited.`);

  // 2. Schema.
  for (const { path, data } of files) {
    if (!validateSchema(data)) {
      for (const e of validateSchema.errors.slice(0, 5)) err(path, 'schema', `${e.instancePath || '/'} ${e.message}`);
    }
  }

  // 3. Ids.
  const { byId, dupes, lessons, units, assessments } = index(files);
  errors.push(...dupes);
  const kindOf = (id) => byId.get(id)?.kind;
  const need = (file, id, kinds, where) => {
    const k = kindOf(id);
    if (!k) err(file, 'missing_ref', `${where}: "${id}" does not exist`);
    else if (kinds && !kinds.includes(k)) err(file, 'missing_ref', `${where}: "${id}" is a ${k}, expected ${kinds.join(' or ')}`);
  };
  const BANK = ['vocab', 'phrase', 'grammar', 'sound'];

  // 4. References.
  const unitOfLesson = new Map();
  for (const { data: u, path } of units) {
    (u.lessons ?? []).forEach((id) => {
      need(path, id, ['lesson'], `unit ${u.id} lessons`);
      if (unitOfLesson.has(id)) err(path, 'unit_mismatch', `lesson ${id} is listed in two units`);
      unitOfLesson.set(id, u);
    });
    (u.assessments ?? []).forEach((id) => need(path, id, ['assessment'], `unit ${u.id} assessments`));
    (u.prerequisites?.hard ?? []).forEach((id) => need(path, id, ['unit'], `unit ${u.id} prerequisites`));
  }
  for (const { data: l, path } of lessons) {
    need(path, l.unit, ['unit'], 'lesson unit');
    const u = unitOfLesson.get(l.id);
    if (!u) err(path, 'unit_mismatch', `lesson ${l.id} is not listed in any unit's lessons`);
    else if (u.id !== l.unit) err(path, 'unit_mismatch', `lesson ${l.id} says unit ${l.unit} but is listed in ${u.id}`);
    else if (u.lessons.indexOf(l.id) + 1 !== l.order) err(path, 'unit_mismatch', `lesson ${l.id} has order ${l.order} but is position ${u.lessons.indexOf(l.id) + 1} in ${u.id}`);
    for (const id of [...(l.prerequisites?.hard ?? []), ...(l.prerequisites?.soft ?? [])]) need(path, id, ['lesson', 'unit', 'assessment'], 'prerequisite');
    const intro = l.introduces ?? {};
    (intro.vocab ?? []).forEach((id) => need(path, id, ['vocab'], 'introduces.vocab'));
    (intro.phrases ?? []).forEach((id) => need(path, id, ['phrase', 'vocab'], 'introduces.phrases'));
    (intro.grammar ?? []).forEach((id) => need(path, id, ['grammar'], 'introduces.grammar'));
    (intro.sounds ?? []).forEach((id) => need(path, id, ['sound'], 'introduces.sounds'));
    (l.recycles ?? []).forEach((id) => need(path, id, BANK, 'recycles'));
    const objectives = new Set((l.objectives ?? []).map((o) => o.id));
    for (const s of l.steps ?? []) {
      (s.targets ?? []).forEach((id) => need(path, id, BANK, `step ${s.id} targets`));
      if (s.objective && !objectives.has(s.objective)) err(path, 'missing_ref', `step ${s.id}: objective "${s.objective}" is not one of this lesson's objectives`);
      for (const id of bankIdsIn([s.payload, s.answer])) need(path, id, BANK, `step ${s.id} payload`);
    }
  }
  for (const [id, { kind, obj, file }] of byId) {
    if (kind === 'grammar') (obj.dependsOn ?? []).forEach((d) => need(file, d, ['grammar'], `grammar ${id} dependsOn`));
    if (kind === 'vocab' || kind === 'phrase') {
      if (obj.introducedIn) need(file, obj.introducedIn, ['lesson'], `vocab ${id} introducedIn`);
      (obj.confusables ?? []).forEach((c) => need(file, c, ['vocab', 'phrase'], `vocab ${id} confusables`));
    }
    if (kind === 'sound') (obj.contrasts ?? []).forEach((c) => need(file, c, ['sound'], `sound ${id} contrasts`));
  }
  for (const { data: a, path } of assessments) {
    (a.scope ?? []).forEach((id) => need(path, id, ['lesson', 'unit'], 'assessment scope'));
    for (const row of a.blueprint ?? []) (row.targets ?? []).forEach((id) => need(path, id, BANK, 'assessment blueprint targets'));
  }

  // 4b. Nothing is tested before it is taught (curriculum 05 § 1 rule 1 and § 9, T5). Every item a
  // lesson introduces is presented in that lesson before its first graded step: a word, phrase
  // or letter by a `learn` card, a grammar point by an `explain` card. A `learn` card presents
  // exactly one word, phrase or letter.
  const TEACHING = new Set(['learn', 'explain', 'dialogue']);
  for (const { data: l, path } of lessons) {
    const steps = l.steps ?? [];
    for (const s of steps) {
      if (s.type !== 'learn') continue;
      const t = s.targets ?? [];
      if (t.length !== 1 || !['vocab', 'phrase', 'sound'].includes(byId.get(t[0])?.kind)) {
        err(path, 'taught_before_tested', `step ${s.id}: a learn card presents exactly one word, phrase or letter (it has ${t.length ? t.join(', ') : 'none'})`);
      }
    }
    for (const id of Object.values(l.introduces ?? {}).flat()) {
      const kind = byId.get(id)?.kind;
      if (!kind) continue;
      const card = kind === 'grammar' ? 'explain' : 'learn';
      const taught = steps.findIndex((s) => s.type === card && (s.targets ?? []).includes(id));
      const tested = steps.findIndex((s) => !TEACHING.has(s.type) && (s.targets ?? []).includes(id));
      if (taught < 0) err(path, 'taught_before_tested', `${l.id} introduces ${id} but has no ${card} card for it`);
      else if (tested >= 0 && tested < taught) err(path, 'taught_before_tested', `${l.id} tests ${id} in step ${steps[tested].id} before its ${card} card (${steps[taught].id})`);
    }
  }

  // 5. Each bank item is introduced by exactly one lesson, matching introducedIn.
  const introducedBy = new Map();
  for (const { data: l, path } of lessons) {
    const all = Object.values(l.introduces ?? {}).flat();
    for (const id of all) {
      if (introducedBy.has(id)) err(path, 'introduced_twice', `${id} is introduced by both ${introducedBy.get(id)} and ${l.id}`);
      else introducedBy.set(id, l.id);
    }
  }
  for (const [id, { kind, obj, file }] of byId) {
    if ((kind === 'vocab' || kind === 'phrase') && obj.introducedIn && introducedBy.has(id) && introducedBy.get(id) !== obj.introducedIn) {
      err(file, 'introduced_in_mismatch', `${id} says introducedIn ${obj.introducedIn} but is introduced by ${introducedBy.get(id)}`);
    }
  }

  // 6. Prerequisite closure: nothing used before it is taught.
  const lessonById = new Map(lessons.map(({ data }) => [data.id, data]));
  const unitById = new Map(units.map(({ data }) => [data.id, data]));
  const directAncestors = (l) => {
    const out = new Set();
    const u = unitById.get(l.unit);
    if (u) {
      const i = u.lessons.indexOf(l.id);
      if (i > 0) out.add(u.lessons[i - 1]);
      for (const pu of u.prerequisites?.hard ?? []) (unitById.get(pu)?.lessons ?? []).forEach((x) => out.add(x));
    }
    for (const p of l.prerequisites?.hard ?? []) {
      if (lessonById.has(p)) out.add(p);
      else if (unitById.has(p)) unitById.get(p).lessons.forEach((x) => out.add(x));
    }
    return out;
  };
  const ancestorsMemo = new Map();
  const ancestors = (id, seen = new Set()) => {
    if (ancestorsMemo.has(id)) return ancestorsMemo.get(id);
    if (seen.has(id)) return new Set();
    seen.add(id);
    const l = lessonById.get(id);
    const out = new Set();
    if (l) for (const a of directAncestors(l)) {
      out.add(a);
      ancestors(a, seen).forEach((x) => out.add(x));
    }
    ancestorsMemo.set(id, out);
    return out;
  };
  const introducesOf = (id) => Object.values(lessonById.get(id)?.introduces ?? {}).flat();
  const knownBefore = (id) => new Set([...ancestors(id)].flatMap(introducesOf));
  for (const { data: l, path } of lessons) {
    const before = knownBefore(l.id);
    const known = new Set([...before, ...introducesOf(l.id)]);
    const used = new Set([...(l.recycles ?? [])]);
    for (const s of l.steps ?? []) {
      (s.targets ?? []).forEach((t) => used.add(t));
      bankIdsIn([s.payload, s.answer]).forEach((t) => used.add(t));
    }
    for (const id of used) {
      if (byId.has(id) && !known.has(id)) {
        const where = introducedBy.has(id) ? `it is introduced later, in ${introducedBy.get(id)}` : 'no lesson introduces it';
        err(path, 'used_before_taught', `${l.id} uses ${id}, but ${where}`);
      }
    }
    // 7b. A grammar point's dependencies are taught strictly before it.
    for (const g of l.introduces?.grammar ?? []) {
      for (const dep of byId.get(g)?.obj?.dependsOn ?? []) {
        if (!before.has(dep)) err(path, 'grammar_dependency_later', `${l.id} introduces ${g}, which depends on ${dep}, not taught in an earlier lesson`);
      }
    }
  }

  // 7a. Grammar dependency graph has no cycles.
  const state = new Map();
  const visit = (id, trail) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      err(byId.get(id)?.file ?? '?', 'grammar_cycle', `grammar dependency cycle: ${[...trail, id].join(' → ')}`);
      return;
    }
    state.set(id, 1);
    for (const d of byId.get(id)?.obj?.dependsOn ?? []) if (kindOf(d) === 'grammar') visit(d, [...trail, id]);
    state.set(id, 2);
  };
  for (const [id, { kind }] of byId) if (kind === 'grammar') visit(id, []);

  // 8. Arabic spelling: harakat completeness, grammar lint, arBare, and no tanwīn on a known diptote.
  const diptotes = new Set();
  for (const [, { kind, obj }] of byId) {
    if (kind !== 'vocab' && kind !== 'phrase') continue;
    if (obj.declension === 'diptote' && obj.lemma?.ar) diptotes.add(stripHarakat(obj.lemma.ar));
    if (obj.pluralDeclension === 'diptote' && obj.plural?.ar) diptotes.add(stripHarakat(obj.plural.ar));
  }
  const tanwin = new RegExp(`[${FATHATAN}${DAMMATAN}${KASRATAN}]`, 'u');
  const isDiptote = (w) => {
    const bare = stripHarakat(w);
    return diptotes.has(bare) || ('وفبلك'.includes(bare[0]) && diptotes.has(bare.slice(1)));
  };
  for (const { path, data } of files) {
    for (const { text, lint, obj } of arabicStrings(data)) {
      for (const w of arabicWords(text.replace(/_+/g, ' '))) {
        for (const p of tashkilProblems(w)) err(path, 'tashkil', `"${w}": ${p}`);
        if (lint) for (const p of grammarLintProblems(w)) err(path, 'grammar_lint', `"${w}": ${p}`);
        if (lint && tanwin.test(w) && isDiptote(w)) err(path, 'diptote_tanwin', `"${w}": a diptote (المَمْنُوعُ مِنَ الصَّرْفِ) never takes tanwīn`);
      }
      if (obj && typeof obj.arBare === 'string' && obj.ar === text && obj.arBare !== stripHarakat(text)) {
        err(path, 'ar_bare_mismatch', `arBare "${obj.arBare}" is not "${text}" without harakat`);
      }
    }
  }

  // 9. Qur'an: references exist, text matches Tanzil exactly, and citations are flagged for teacher approval.
  const checkRef = (path, ref, where) => {
    if (!quran.ayahs.has(ref)) {
      err(path, 'quran_ref', `${where}: ${ref} is not an ayah in the Tanzil text`);
      return null;
    }
    return quran.ayahs.get(ref);
  };
  for (const { data: l, path } of lessons) {
    for (const s of l.steps ?? []) {
      if (s.type !== 'quran_spot') continue;
      const p = s.payload ?? {};
      const ayah = p.ref ? checkRef(path, p.ref, `step ${s.id}`) : null;
      if (!p.ref) err(path, 'quran_ref', `step ${s.id}: quran_spot needs payload.ref ("surah:ayah")`);
      if (ayah) {
        const words = quranWords(ayah);
        const [from, to] = p.words ?? [1, words.length];
        if (!(Number.isInteger(from) && Number.isInteger(to) && from >= 1 && to >= from && to <= words.length)) {
          err(path, 'quran_ref', `step ${s.id}: words [${from}, ${to}] is outside ${p.ref}, which has ${words.length} words`);
        } else {
          const expected = words.slice(from - 1, to).join(' ');
          const given = typeof p.text === 'string' ? p.text : p.text?.ar;
          if (given !== undefined && given !== expected) err(path, 'quran_text_mismatch', `step ${s.id}: text differs from Tanzil ${p.ref} words ${from}–${to}`);
        }
      }
      const flags = s.review?.flags ?? l.review?.flags ?? [];
      if (!flags.includes('quranic_citation')) err(path, 'quran_flag_missing', `step ${s.id}: Qur'anic content must carry review flag "quranic_citation"`);
    }
  }
  for (const [id, { kind, obj, file }] of byId) {
    if (kind !== 'vocab' && kind !== 'phrase') continue;
    for (const ref of obj.quran?.exampleRefs ?? []) checkRef(file, ref, `vocab ${id} exampleRefs`);
    if ((obj.quran?.exampleRefs ?? []).length && !(obj.review?.flags ?? []).includes('quranic_citation')) {
      err(file, 'quran_flag_missing', `vocab ${id}: Qur'an example references must carry review flag "quranic_citation"`);
    }
  }

  return errors;
}
