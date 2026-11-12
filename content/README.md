# content/: lesson content (source of truth)

All lesson content is JSON, validated against [`schema/content.schema.json`](schema/content.schema.json) (v0.2; the design record for v0.1 is in `docs/curriculum/schema/`). Nothing here reaches learners until the teacher approves it.

```
banks/            vocab.L1.json (words + phrases), grammar.L1.json, sounds.json (letters)
levels/L1/units/  one file per unit: order, prerequisites, ordered lesson ids, assessments
levels/L1/lessons/   one file per lesson (L1.U01.L03.lesson.json), from milestone M5
levels/L1/assessments/
quran/            Tanzil Uthmani text + its checksum record. Never edit: see quran/README.md
audio/            audio.manifest.json (which clip plays for which text) and samples.json (the voice comparison words)
schema/           the JSON Schema
```

## Commands

| Command | What it does |
|---|---|
| `npm run content:check` | Validate only |
| `npm run content` | Validate, then write `src/content/approved.generated.json` (the learner bundle) and `public/content/draft.json` (everything, for preview and review) |
| `npm run build` | Content first, then the app, then a scan of the export |

## What the validator refuses (`scripts/content/validate.mjs`)

| Code | Meaning |
|---|---|
| `schema` | The file doesn't match the schema |
| `duplicate_id`, `missing_ref` | An id is defined twice, or something refers to an id that doesn't exist |
| `unit_mismatch` | A lesson's `unit` or `order` disagrees with the unit's lesson list |
| `introduced_twice`, `introduced_in_mismatch` | Every bank item is introduced by exactly one lesson, matching its `introducedIn` |
| `used_before_taught` | A lesson uses (in `recycles`, a step's `targets`, payload or answer) a bank item that no earlier lesson on its prerequisite path introduces. "Earlier" means the previous lesson in the unit, the lessons of prerequisite units, and explicit hard prerequisites, followed transitively |
| `grammar_cycle`, `grammar_dependency_later` | Grammar `dependsOn` has no cycles, and every dependency is taught in an earlier lesson |
| `tashkil` | A word in a fully vowelled string is missing harakat (allowed bare: ا ى آ ٱ, long و/ي, and the lām of ال before a sun letter), contains tatweel, or isn't NFC-normalised |
| `grammar_lint` | Harakat present but wrong: ال with tanwīn; tanwīn mid-word; two vowels on one letter; a sun letter after ال without shadda, or a marked lām before it; a moon-letter lām without sukūn, or a shadda on the moon letter. Error-tagged options and listed distractors are exempt, because they are wrong on purpose |
| `ar_bare_mismatch` | `arBare` isn't the vowelled text with its harakat removed |
| `diptote_tanwin` | Tanwīn on a word that a vocabulary item marks as a diptote (`declension: "diptote"`, or `pluralDeclension: "diptote"` for its plural), with or without a one-letter proclitic (وَ فَ بِ لِ كَ). Error-tagged options and distractors are exempt |
| `quran_ref`, `quran_text_mismatch`, `quran_flag_missing`, `quran_text_changed` | An ayah or word range doesn't exist; `text` differs from Tanzil by even one character; a Qur'anic item isn't flagged `quranic_citation` for teacher approval; the Tanzil file was changed |
| `taught_before_tested` | A lesson tests an item it introduces before teaching it, or never teaches it: a word, phrase or letter needs a `learn` card, a grammar point an `explain` card, before its first graded step. A `learn` card presents exactly one word, phrase or letter (curriculum 05 § 9, T5) |

The audio manifest has four checks of its own (`scripts/content/audio-check.mjs`, M6), for 23 codes in all with `taught_before_tested`:

| Code | Meaning |
|---|---|
| `audio_manifest` | A clip or recitation entry is malformed: an unknown source, no text, `verified` not true/false, or filed under a key that isn't the hash of its text |
| `audio_file_missing` | An entry names a file that isn't in `public/audio/` |
| `audio_file_hash` | A file's name isn't the hash of its bytes: it was changed or swapped |
| `quran_tts` | A clip that isn't a verified recitation holds Qur'anic text (requirements FR-051) |

**Writing Qur'anic text:** don't type it. Give `payload.ref` and `payload.words` and the build fills in the exact Tanzil text. A hand-typed copy of 2:2 failed this check because it lacked one invisible tatweel.

## Teaching (curriculum 05 § 9, approved 2026-11-11)
- **Every new word, phrase or letter gets a Learn card** before its first exercise: `{ "id": "ex.…", "type": "learn", "targets": ["v.misr"] }`. The card is drawn from the bank item (lemma, feminine and plural, gender; for a letter, its forms, articulation and contrasts), so there is nothing else to write. Fill in those bank fields well: they *are* the lesson.
- **Every new grammar point gets an `explain` card** (≤ 40 words) before its first exercise. Its bank entry also needs `explanation.full` (≤ 150 words; a blank line starts a paragraph), a `table` where one helps (`{ "head": [...], "rows": [[text or ArabicText]] }`), and `commonErrors`, whose tags match the lesson's error tags. These open under **More**, appear in **Notes**, and the right *Watch out* opens first in a re-teach.
- Prefer table Arabic that the lessons already use; any new Arabic is a draft for the teacher, like everything else.

## Authoring conventions (from the M5 pilots)
- **Listening steps** put what is spoken in `payload.say` (an `ArabicText`), so it is checked like any other Arabic. The prompt carries only the English instruction.
- **Isolated letters** are written with `"diacritics": "none"`: a bare letter has no haraka by nature.
- **Every item a lesson introduces gets at least 3 graded steps**, so the lesson can reach Familiar in one sitting (decision log, M3).
- **Exit-check steps** (`"role": "exit"`) come last.
- **Wrong options** carry an `errorTag`. **Tile distractors** map to tags in `payload.distractorTags`.

## Audio (M6)
- **Nothing to write in lesson files.** A clip belongs to the text, not to a step: every vowelled `ArabicText` the app can play (prompts, `payload.say`, examples, dialogue lines, right answers, bank forms) gets the clips filed under the hash of its text: one per voice offered, plus a recording if there is one. The content build attaches them as `clips`, and the app plays the learner's chosen voice. Change the text and it has no clip until `gen-audio` makes a new one; until then the device's Arabic voice plays it, labelled "Device voice".
- **Not spoken:** bare letters (`"diacritics": "none"`), sentences with a gap (`___` or `…`), error-tagged options and distractors, and all Qur'anic text.
- **Qur'anic text plays only from a verified recitation**, listed under `recitations` in the manifest by `"surah:ayah:from-to"`, with `reciter` and `credit`. Never TTS, never a device voice.
- **A recording replaces a generated clip** by setting the entry's `source` to `"recorded"` and its `file` to the new file (named by its hash). `gen-audio` never overwrites a recorded clip.
- **Commands:** `node scripts/gen-audio.mjs --dry-run` shows what would be made; without a flag it makes what is missing (needs the key in `.env.local`). See the header of `scripts/gen-audio.mjs`.

## Teacher review (M7)
- The teacher decides in the app's **Review** screen; decisions are stored in Supabase. `npm run reviews:pull` writes them into these files: `review.status`, `reviewedBy`, `reviewedAt`, `decisionId`, any corrected text, and a returned item's note in `review.notes`. Read the diff, run the check, and commit.
- **A lesson's approval covers its steps**, unless a step has a review record of its own. Changing any step after the teacher approved the lesson makes that approval stale: the pull won't apply it, and Review shows the lesson again.
- Flag an item `quranic_citation`, `religious_content` or `tajweed` when it needs the teacher's own decision. 'Approve the rest of this lesson' never covers it.

## What reaches learners
**The review gate is suspended (owner, 2026-11-12; `REVIEW_GATE` in `src/lib/review-rules.mjs`):** every lesson that passes the build checks is playable, approved or not, unless it is `retired`. With the gate on, a lesson is playable only when the lesson, each of its steps, and every bank item it introduces, recycles or targets are `approved`; otherwise its unit lists it as `awaiting_review`. Either way the build report lists what isn't approved, for Review. The learner bundle leaves out source citations and reviewer notes. After `next build`, `scripts/content/scan-bundle.mjs` fails the build if any draft-only id or Arabic text, textbook material, or the full Qur'an file appears in the learner files. Only `out/content/draft.json` may hold draft content.
