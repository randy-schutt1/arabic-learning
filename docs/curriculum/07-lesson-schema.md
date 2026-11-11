# 07 — Lesson Data Schema (proposed v0.1)

**Status:** shape approved 2026-11-10 · content pending teacher review · **Machine-readable schema:** [`schema/lesson.schema.json`](schema/lesson.schema.json) · **Worked example:** [`examples/L1.U03.L02.lesson.json`](examples/L1.U03.L02.lesson.json)

> **Implemented (M2, 2026-11-10).** The canonical schema is now [`content/schema/content.schema.json`](../../content/schema/content.schema.json) (v0.2, which adds the `unit` and `sound_bank` kinds). The checks in § 5 are implemented in `scripts/content/validate.mjs`; see [`content/README.md`](../../content/README.md). The file in `schema/` here is kept as the v0.1 design record.

## 1. Why the content is shaped this way

* **Content banks are separate from lessons.** Vocabulary, grammar points, sounds, and audio each live once, in a bank file. Lessons only *reference* them by id. One word is then one memory state, whichever lesson it appears in, and a teacher's correction to a diacritic fixes it everywhere.
* **Ids are stable and dotted.** `L1.U03.L02` is Level 1, Unit 3, Lesson 2. Bank ids are prefixed by type: `v.` vocabulary, `g.` grammar, `s.` sound, `p.` phrase, `a.` audio, `ex.` exercise step, `obj.` objective, `as.` assessment. An id is never reused. Retired content keeps its id with `review.status = "retired"`.
* **Editorial state is part of the data.** Every object has a `review` block. The app build refuses to ship anything not `approved`. Flags such as `diacritics`, `tajweed`, or `quranic_citation` create the teacher review queue (see [08 QA report](08-qa-report.md)).
* **Textbook links are alignment, not copies.** `sources` records *which textbook section a concept matches* (`ABY1.1`, `MAR1`), so the coverage matrix can be generated automatically. No textbook sentence, dialogue, exercise, or audio is stored.
* **Evidence-driven.** Each `Step` declares `targets` and `facet`, so every answer updates the right spaced-repetition record (see [05 § 4](05-exercise-assessment-framework.md#4-learner-model)).

## 2. File layout (when implemented)

```
content/
  banks/
    vocab.L1.json          # VocabBank
    grammar.L1.json        # GrammarBank
    sounds.json            # letters, articulation notes, minimal pairs
    phrases.L1.json        # fixed expressions (greetings, du'a formulas)
    audio.manifest.json    # id → file, speaker, rate, verified flag
  levels/L1/
    unit.F1.json … unit.U12.json   # unit metadata, lesson order, test ids
    lessons/L1.U03.L02.lesson.json
    assessments/as.L1.U03.mastery.json
  tracks/
    tajweed/               # separate, optional, teacher-gated
```

## 3. Core objects

| Object | Key fields | Notes |
|---|---|---|
| `ArabicText` | `ar` (fully vowelled), `arBare`, `translit?`, `en`, `literal?`, `audio?`, `diacritics`, `pausalForm?` | `arBare` is generated, never hand-typed. Text is stored NFC-normalised. Tatweel (ـ) is forbidden. |
| `Lesson` | `id`, `unit`, `order`, `track`, `objectives[]`, `prerequisites{hard,soft}`, `introduces{vocab,grammar,sounds,phrases}`, `recycles[]`, `steps[]`, `mastery`, `sources[]`, `review` | `introduces` and `recycles` drive the progression maps and the prerequisite checker. |
| `Step` | `id`, `type`, `objective`, `targets[]`, `facet`, `difficulty 1–5`, `scaffold`, `prompt`, `payload`, `answer`, `grading`, `feedback.byError` | `payload` shape depends on `type` (§ 4). |
| `MasteryRule` | `minAccuracy` (0.85), `minFacets` (2), `requireDelayedRecall`, `requireSpeaking`, `checkpoint?` | Defaults match the mastery states in 05 § 4.2. |
| `VocabItem` | `lemma`, `pos`, `gloss[]`, `root`, `pattern`, `gender`, `plural`, `pluralType`, `verb{past,present,imperative,masdar,form}`, `register`, `quran{rootFrequencyBand, exampleRefs}`, `confusables`, `introducedIn` | `root` and `pattern` power the Qur'an Bridge and root-family review. |
| `GrammarPoint` | `name{en,ar}`, `level` (notice/use/explain), `explanation{short,full,table}`, `pattern`, `examples≥2`, `commonErrors[]`, `dependsOn[]`, `quranBridge` | `dependsOn` forms the grammar prerequisite graph. `short` ≤ 40 words is the card; `full` ≤ 150 words and `table` (`{head: [text], rows: [[text or ArabicText]]}`) open under **More**; `commonErrors` become *Watch out* (05 § 9, T2). |
| `Assessment` | `type`, `scope[]`, `blueprint[]`, `passRule{overall, perSkillFloor, retakeAfterHours, onFail}` | Items are drawn per blueprint row, so a retake is never the same test. |

## 4. `payload` shapes by step type

```jsonc
// learn (05 § 9, T1): no payload. Its one target is the bank item it presents; the card is drawn from that item.
{ "type": "learn", "targets": ["v.misr"] }
```


```jsonc
// dialogue
{ "lines": [ { "speaker": "Ahmad", "text": ArabicText } ], "image": "img.id?" }

// listen_choose / image_choose / multiple_choice
{ "audio": "a.id?", "options": [ { "id": "o1", "text": ArabicText?, "image": "?", "errorTag": "demonstrative_gender?" } ] }
// answer: "o2"

// minimal_pair
{ "pair": ["v.qalb", "v.kalb"], "played": "v.kalb", "contrast": "s.qaf-vs-kaf" }

// match
{ "left": [ { "id": "l1", "text": ArabicText } ], "right": [ { "id": "r1", "text": ArabicText } ] }
// answer: { "l1": "r3", ... }

// sentence_build / word_order / translate_en_ar
{ "tiles": [ "هٰذَا", "بَيْتٌ", "هٰذِهِ" ], "distractors": [ "هٰذِهِ" ] }
// answer: ["هٰذَا بَيْتٌ"]   (array = all accepted orderings)

// fill_blank
{ "template": "هٰذَا ___ كَبِيرٌ", "bank": ["بَيْتٌ","سَيَّارَةٌ"] }

// vocalize
{ "text": "بَابُ الْبَيْت_", "slot": "final", "choices": ["ُ","ِ","َ","ٌ","ٍ"] }   // answer: "ِ" (genitive after iḍāfa)

// transform
{ "from": ArabicText, "operation": "m_to_f | sg_to_pl | statement_to_question | near_to_far" }

// trace_letter / write_letter_form
{ "letter": "ع", "form": "isolated|initial|medial|final", "strokes": "svg-path-ref" }

// speak_respond / read_aloud / shadow
{ "modelAudio": "a.id", "acceptKeywords": ["مِصْر","مِصْرِيّ"], "allowSelfReport": true }

// quran_spot
{ "ref": "1:2", "text": ArabicText, "task": "tap_known_word | identify_structure", "targetIds": ["v.rabb","g.idafa.basic"] }
```

## 5. Validation the build must run (deterministic, not AI)

1. Every file validates against `lesson.schema.json`.
2. Every referenced id exists in a bank.
3. **Prerequisite closure.** For each lesson, every vocab or grammar id used in any step's `prompt`, `payload`, or `answer` is either in the lesson's `introduces` or was introduced in an earlier lesson on the hard-prerequisite path. This check is what stops "used before taught" errors.
4. The grammar `dependsOn` graph has no cycles, and every dependency is introduced earlier.
5. All `ar` strings are NFC-normalised with no tatweel. Every fully vowelled word has a haraka or sukūn on every consonant except a word-final consonant in pausal form, long-vowel letters, and alif al-waṣl, which are allowed exceptions.
6. Every `quran.exampleRefs` and `quran_spot.ref` is checked against a bundled muṣḥaf text (Tanzil Uthmani or Simple-clean) and must match character for character.
7. Nothing with `review.status ≠ "approved"` is included in a learner build.
