# 08 — Curriculum Quality Assurance Report (Phase 5)

**Status:** first pass complete; shape approved 2026-11-10; awaiting a qualified teacher's review · **Date:** 2026-11-10

**Scope:** documents [01](01-textbook-comparison.md)–[07](07-lesson-schema.md), plus the schema and the example files.

This report covers six things:
1. What was checked automatically
2. What was checked by reading
3. What is still open
4. What a qualified Arabic teacher must sign off
5. How Tajweed is kept separate
6. Whether the content is original

---

## 1. Automated checks (deterministic, repeatable)

| Check | Tool | Result |
|---|---|---|
| Every "Also requires" prerequisite in [04](04-lesson-objectives.md) points to a lesson that exists and comes **earlier** | Python parse of 04 | **116 lessons, 0 problems**; re-run after the D11 revision: **119 entries, 0 problems** |
| Lesson counts agree between [03](03-level1-syllabus.md) and [04](04-lesson-objectives.md) | Python count | Fixed during QA. Units 4 and 9 have 8 lessons each, so Core = **89** lessons |
| Coverage-matrix totals match the table rows | Python count of [02](02-coverage-matrix.md) | Fixed during QA. The totals were recounted from the table |
| The schema is valid JSON Schema (2020-12), and both example files validate against it | `jsonschema` in an isolated venv | **Pass**: [`examples/L1.U03.L02.lesson.json`](examples/L1.U03.L02.lesson.json), [`examples/vocab.sample.json`](examples/vocab.sample.json) |
| Diacritic completeness of every Arabic string in the example files (NFC, no tatweel, a ḥaraka on every consonant except long-vowel letters, ال and ى) | [`schema/tashkil_check.py`](schema/tashkil_check.py) | **0 flags.** A sanity test confirmed that it catches bare words |
| Grammar dependency graph has no cycles and every edge points forward | Manual trace of [06 § 2.2](06-progression-maps.md#22-prerequisite-graph-dependson) | Pass. The build must re-check this automatically (07 § 5, rule 4) |

**Limits of the automated checks.**
- The diacritics checker confirms that marks are *present*, not that they are *correct*. It would pass الْبَيْتٌ (ال together with tanwīn), which is wrong.
- **Recommendation:** add a grammar lint to the build that flags ال + tanwīn, and a word ending in tanwīn directly after a preposition with no case match. These rules are exempt only on a step option marked with an `errorTag`.

---

## 2. Manual review of Arabic, English and diacritics

**What I reviewed.**
- Every Arabic word in 03, 04, 06 and the example files.
- Every Qur'anic phrase cited (§ 4.2) against my knowledge of the text.
- English glosses for meaning and for the gender and number they imply.

**Corrections made during this pass.**

| Item | Change |
|---|---|
| Minimal pairs in F3 | Replaced a non-word pair (آم) and a rare-word pair (هَال) with transparent pairs |
| `vocalize` example in 07 | Corrected to الْبَيْت (sukūn on the moon-letter lām) |
| Unit 10 note on the past tense | Corrected: ABY1.1's index claims it for Unit 7, but it first appears in Unit 8 (pp.207, 213) |

**Spelling conventions to fix in a style guide before content production.** These are choices, not errors, but they must be consistent.

| Issue | Proposed convention |
|---|---|
| Accusative tanwīn with alif | Mark on the consonant: شُكْرًا (not شُكْراً) |
| Dagger alif in demonstratives and in اللّٰه | Use it: هٰذَا، ذٰلِكَ، لٰكِنْ، اللّٰه. Mention the plain spelling هَذَا as a common alternative |
| Hamzat al-waṣl at the start of a word, in isolation | Write a plain alif with its vowel for learners (اِبْنٌ، اِسْمٌ، اُكْتُبْ). Inside a phrase, write alif with no vowel (بِاسْمِ) |
| Lām of ال before a moon letter | Sukūn: الْقَمَرُ |
| Lām of ال before a sun letter | No mark, and shadda on the next letter: الشَّمْسُ |
| Pausal form | Store it separately in `pausalForm` and never overwrite the full form |
| Qur'anic text | Shown **exactly** as in the bundled muṣḥaf (Uthmani script), never re-spelled to MSA conventions |

**English translations.**
- Glosses in 03 and 04 are short labels for planning. They are not final learner-facing translations.
- Final glosses go through `review.flags: ["translation"]`.

---

## 3. Gaps that remain in the unified curriculum

| # | Gap | Severity | Proposed handling |
|---|---|---|---|
| G1 | **No audio exists yet.** Both ABY1.1's listening and the whole listening strand here need recordings, and ABY's audio can't be reused | High | Record original audio with a native MSA speaker (ideally one male and one female voice), or use high-quality TTS for drafts only. TTS must never be used for Qur'anic text |
| G2 | Speaking can't be graded reliably by machine | Medium | Already designed around this: self-review plus a parent/teacher queue ([05 § 7](05-exercise-assessment-framework.md#7-speaking-practice-honest-limits)) |
| G3 | Number–noun agreement is only covered as fixed phrases | Medium | Deferred to Level 2 on purpose ([06 § 2.3](06-progression-maps.md#23-deliberate-deferrals-to-level-2)) |
| G4 | The dual is absent | Low (L1) | Level 2. It is flagged for the Qur'an Bridge in Level 2 |
| G5 | Handwriting on a phone screen is imprecise | Medium | `trace_letter` uses stroke similarity. Offer printable worksheets as an optional extra (open decision) |
| G6 | No exposure to spoken dialects | By design | Level 1 is MSA only, matching ABY's own principle (ABY p.و). A short "what you'll hear in the street" note could come in Level 2 |
| G7 | Child and adult content share one path | Medium | Child mode changes the presentation ([05 § 2](05-exercise-assessment-framework.md#2-exercise-catalogue)). Some example sentences may need child-safe variants; tag them `audience` in v0.2 of the schema |
| G8 | Cultural frame | Low | ABY is Gulf-centred. Our dialogues should use a mix of names and places, with an Islamic frame where natural |
| G9 | Qur'anic frequency bands are not yet computed | Medium | Compute from a recognised corpus before approving any `quran.rootFrequencyBand` ([06 § 1.3](06-progression-maps.md#13-quran-bridge-vocabulary)) |
| G10 | Level 2 is not designed | — | Out of scope. Level 1 ends with ABY1.1 Unit 8 and MAR1 Lesson 10 covered, plus the Unit 12 gap-fill |

---

## 4. Items requiring review by a qualified Arabic teacher

### 4.1 Language and pedagogy
1. **Foundations F1–F3:** letter grouping, articulation descriptions, and every minimal pair.
2. **Grammar explanations**, especially:
   - case endings and naming them early (U4)
   - the imperative waṣl-vowel rule (U9)
   - السَّاعَةُ + feminine ordinal (U7)
   - the contrast between عِنْدَ / لِـ / مَعَ (U5)
   - presenting تَفْعَلِينَ alongside تَفْعَلُ (U7)
   - root and pattern awareness (U11)
3. **Sequencing decisions D1–D10** in [03 § 1](03-level1-syllabus.md#1-design-decisions-and-the-evidence-for-them), especially D3 (verbs held back as chunks until U7) and D6 (adding plurals in U12).
4. **Pausal-form conventions** taught in F2.L07.
5. **Every dialogue, sentence and gloss** written during content production. This happens per lesson, through the `review` workflow.

### 4.2 Qur'anic citations (all flagged `quranic_citation`)

| Ref | Text (as cited) | Used for |
|---|---|---|
| 1:2 | الحَمْدُ لِلّٰهِ رَبِّ العَالَمِينَ | U5 iḍāfa, لِـ |
| 1:4 | مَالِكِ يَوْمِ الدِّينِ | U5 iḍāfa chain |
| 1:5 | إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ | U12 plural present |
| 1:7 | (contains الَّذِينَ) | U12 |
| 2:2 | ذٰلِكَ الكِتَابُ … | U2 and U6 demonstratives |
| 7:31 | (contains وَكُلُوا وَاشْرَبُوا) | U8 recognition |
| 96:1 | اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ | U6 and U10 capstone |
| 97:1 | (contains فِي لَيْلَةِ القَدْرِ) | U4 preposition + genitive |
| 103:1 | وَالعَصْرِ | U9 |
| 106:3 | (contains رَبَّ هٰذَا البَيْتِ) | vocabulary sample |
| 109:2 | لَا أَعْبُدُ مَا تَعْبُدُونَ | U7 لَا + present |

**How these were checked.**
- The references were checked against my knowledge of the text, and I believe all are correct.
- They have **not** been checked character by character against a muṣḥaf file. The build will do that (07 § 5, rule 6).
- In the docs they are written in MSA learner spelling. In the app they must be shown in the muṣḥaf's own script.

**Decisions a teacher should make.**
- Which translation to license for display.
- Whether the context of any verse makes it unsuitable for its grammar use. For example, 7:31 is quoted only for its imperatives, out of its full context.

### 4.3 Religious content
- Unit 9 teaches **language about** prayer. The optional adhan-recognition lesson, and any wording of supplications, need teacher approval for accuracy and presentation.
- Formulas used as everyday language (إِنْ شَاءَ اللّٰهُ، مَا شَاءَ اللّٰهُ، ﷺ) need a teacher's check on their glosses and on when each is used.

### 4.4 The Tajweed track
All of T1–T10 needs sign-off by a teacher with Tajweed qualification (ideally an *ijāzah* holder), including any recitation audio.

---

## 5. Tajweed vs. general pronunciation: confirmation of separation

| | General Arabic pronunciation (Core, graded) | Tajweed (Track T, optional, not graded for language mastery) |
|---|---|---|
| Where | F2 reading mechanics, F3 articulation, sound moments in each unit | T1–T10 |
| What | Phonemes and makhārij at the level needed to be understood; short vs long vowels; shadda; sun/moon assimilation; hamzat al-waṣl; pausal form (these are spelling and reading conventions of the language) | Nūn and mīm sākinah rules, ghunnah, qalqalah, extended madd types, tafkhīm/tarqīq rules, waqf signs, applied recitation |
| Assessment | Listening discrimination plus self or parent-checked speaking | Teacher only. Never auto-graded |
| Gating | Gates Unit 1 (Foundations checkpoint) | Gates nothing |

**Confirmed:** no Tajweed rule appears in any Core objective in 04. The Core strand uses "pausal form" and "sun/moon letters" only as rules of the language, which ABY1.1 and MAR1 also teach as reading (ABY p.ل; MAR pp.24–27).

---

## 6. Originality and suitability

| Question | Finding |
|---|---|
| Is any textbook passage, dialogue, exercise, reading text or audio reproduced? | **No.** The source notes summarise dialogues and exercises in English. Every example sentence in the notes and in these documents is original. |
| What *is* taken from the books? | (a) The **sequence and scope of concepts**: facts about the curriculum, cited by page. (b) **Individual vocabulary words and grammar terms**, which are the common stock of the language. (c) Page citations. |
| Are any lists close to the books' own? | Some vocabulary sets overlap heavily with a book's set for the same theme (e.g. ABY U3 furniture, MAR L1 objects), because these are the basic words for those themes. **Recommendation:** when content is produced, build each unit's word list from frequency and need, not by copying a book's list. Also avoid matching any book's picture-and-word layouts or drill order. |
| Source notes in the repo | [`source-notes/`](source-notes/) holds analytic notes for private planning. They list words as printed (with harakat) and summarise structure. Keep them out of the learner-facing app bundle. |
| Qur'anic text | The text itself is public. Translations and recitation audio carry their own licences; choose openly licensed ones (e.g. Tanzil text, under its terms) and record the attribution. |
| Images | None exist yet. Use original or properly licensed illustrations, and never the textbooks' photos or drawings. |
| Suitable for a private family app? | **Yes, subject to the reviews in § 4.** All content to be produced is original. The textbooks remain references that you own. |

---

## 7. Decisions (recorded 2026-11-10)

| # | Decision | Answer |
|---|---|---|
| 1 | Overall shape: Foundations → Units 1–12, a Qur'an Bridge lesson in every unit, an optional Tajweed track, the Unit 12 gap-fill, and verbs held back as fixed phrases until Unit 7 | **Approved** |
| 2 | Teacher review | **A qualified teacher is available.** The app needs a review queue so the teacher can move content from `draft` to `approved` |
| 3 | Audio | **TTS drafts first, replaced with real recordings over time.** TTS is never used for Qur'anic text. Each audio asset records whether it is `tts` or `recorded`, and whether it is verified |
| 4 | Learners | **Adults only for now.** Child mode is designed but can wait. The defaults are typing, full grammar notes, and 15-minute sessions |
| 5 | First build | **Foundations + Core Unit 1** (about 31 lessons), to prove the engine: lessons, spaced repetition, mastery, profiles, and the review queue |

**Still open:**
- **Qur'an translation:** which one to license for the Qur'an Bridge displays. This isn't needed until Unit 1's QB lesson.
- **Printable handwriting worksheets:** yes or no.
