# Arabic Learning: Curriculum Architecture (Level 1)

**Status:** SHAPE APPROVED (2026-11-10). The structure, sequence, and framework are approved. Individual Arabic content still needs teacher review before any of it reaches learners (see 08 § 4).
**Prepared:** 2026-11-10
**Goal:** proficiency in Modern Standard Arabic, plus the grammar and vocabulary base needed for Qur'anic Arabic. The app is private and mobile-first, for you and your family.

## Sources analysed

The textbook PDFs are in the project root.

| Code | Book | Notes |
|---|---|---|
| ABY1.1 | *Al-ʿArabiyyah Bayna Yadayk*, Student Book 1, Part 1 (2nd ed., 2014) | Units 1–8; 282-page scan |
| MAR1 | *Madinah Arabic Reader*, Book 1 (Abdur Rahim, Goodword) | The children's 8-part series, **not** the adult *Durūs al-Lughah* Madinah books; 84-page scan |

## Deliverables

| # | Deliverable | File |
|---|---|---|
| 1 | Detailed textbook comparison | [01-textbook-comparison.md](01-textbook-comparison.md) |
| 2 | Curriculum coverage matrix | [02-coverage-matrix.md](02-coverage-matrix.md) |
| 3 | Unified Level 1 syllabus, with unit specifications (Phase 3) | [03-level1-syllabus.md](03-level1-syllabus.md) |
| 4 | Lesson-by-lesson learning objectives (119 lessons and assessments) | [04-lesson-objectives.md](04-lesson-objectives.md) |
| 5 | Exercise and assessment framework (spaced repetition, mastery, remediation). **§ 9 proposes a teaching layer (T1–T6), awaiting approval** | [05-exercise-assessment-framework.md](05-exercise-assessment-framework.md) |
| 6 | Vocabulary and grammar progression maps | [06-progression-maps.md](06-progression-maps.md) |
| 7 | Proposed JSON lesson schema | [07-lesson-schema.md](07-lesson-schema.md), [schema/lesson.schema.json](schema/lesson.schema.json), [examples/](examples/) |
| 8 | Curriculum quality assurance report | [08-qa-report.md](08-qa-report.md) |
| 9 | Third source: the adult *Durūs al-Lughah* Book 1, compared, with proposed changes (not yet applied) | [09-durus-comparison.md](09-durus-comparison.md) |
| — | Cited page-by-page source notes (planning only; not for the app bundle) | [source-notes/](source-notes/) |

## The shape in one paragraph

Four **Foundations** units teach the script, the harakat, articulation and reading fluency. Both books assume the learner can already read, so this layer comes first. Twelve **Core Units** follow. They use MAR1's explained noun-phrase grammar as the spine, and they carry ABY1.1's themed four-skill situations. Verbs are held back as memorised phrases until the explicit present-tense table in Unit 7, with the past tense in Unit 10. Unit 12 fills a gap neither book covers: the plural persons, plural suffixes and plural verbs. Every unit ends with a **Qur'an Bridge** lesson, which uses only grammar the learner has mastered, and the last one is Al-Fātiḥah read word by word. **Tajweed** is a separate, optional, teacher-gated track. Progress is **mastery-based**: FSRS spaced repetition runs on each facet of each item, lessons have exit checks, a unit test follows every unit, a checkpoint follows every two units, and there is a midterm and a final. Speaking is checked by a person, never auto-graded.

## How to review

1. Read **03 § 1**: the ten design decisions and the evidence for each.
2. Look over the **03 § 2** table, then **04** for the lesson detail.
3. Decide the six open questions at the end of **08**.
4. Reply with your approval or changes. After approval the next step is planning the app itself (stack, data model, Forge Portal wiring), following the workspace standards.
