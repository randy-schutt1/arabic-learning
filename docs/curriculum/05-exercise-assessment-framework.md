# 05 — Exercise and Assessment Framework

**Status:** shape approved 2026-11-10 · content pending teacher review · **Applies to:** Level 1 (Foundations + Core Units 1–12)

This file sets out how learners practise, how the app decides that something is learned, and what happens when it isn't. Each exercise type listed here is a `Step.type` in [`schema/lesson.schema.json`](schema/lesson.schema.json).

---

## 1. Design rules

1. **Hear it before reading it, and read it before writing it.** New words and sentences always come with audio first. Learners don't have to read a word unaided until Foundations is mastered.
2. **One new thing per step.** A step introduces either new vocabulary or a new structure, never both. Sentence-building steps use only vocabulary the learner already knows.
3. **Every answer counts as evidence.** Each step names its `targets` and `facet`, so each answer updates the learner model. Nothing is "completed" just because it was seen.
4. **Mistakes get a diagnosis.** Every wrong-answer option and every common typed error has an error tag (`byError`). The tag decides which remediation the learner gets.
5. **Harakat are a scaffold that fades.** Full vowels throughout Level 1. Case-ending vowels may be hidden in late review steps only (`diacritics: "case_endings_omitted"`) and only after grammar unit G-ending is mastered. Bare text is a Level 2 goal.
6. **Transliteration is training wheels.** It is shown in Foundations F1–F2, available on tap in F3–F4, and off from Core Unit 1 onward (a per-profile setting can override this for young children).

---

## 2. Exercise catalogue

| Step type | Skill | Facet | What the learner does | Grading | Typical lesson position |
|---|---|---|---|---|---|
| `explain` | grammar / script | — | Reads a short (≤ 40-word) explanation with 2+ examples and taps through | none | Start of new structure |
| `dialogue` | listening / reading | listen | Listens to an original 4–8 line dialogue line by line, with tap-to-translate | none, followed by comprehension items | Lesson opener |
| `listen_choose` | listening | listen | Hears audio and picks the meaning, picture, or written form | exact | Throughout |
| `listen_transcribe` | listening / writing | spell | Hears a word and types or assembles it from letter tiles | ignore_harakat (F) / exact (later) | Foundations, review |
| `minimal_pair` | pronunciation | listen | Hears one of two contrasting words (e.g. قَلْب / كَلْب) and picks which | exact | Sound lessons |
| `read_aloud` | pronunciation / reading | produce_spoken | Reads displayed text aloud; ASR compares the result with the target | asr_similarity ≥ 0.8, or self-report | After a word is known |
| `shadow` | speaking | produce_spoken | Repeats model audio straight away; plays back own recording beside the model | self_report + asr | Dialogue follow-up |
| `speak_respond` | speaking | produce_spoken | Answers a spoken question (e.g. "مِنْ أَيْنَ أَنْتَ؟") with own information | asr keyword match | End of lesson |
| `flashcard` | vocabulary | recognize / recall | SRS card: Arabic→meaning (recognize) or English/picture→Arabic (recall) | self-grade 4-point | Daily review |
| `match` | vocabulary | recognize | Matches pairs (word–picture, word–meaning, singular–plural, letter–form) | set_match | Introduction |
| `multiple_choice` | any | recognize / analyze | Single best answer; every distractor carries an error tag | exact | Throughout |
| `image_choose` | vocabulary | recognize | Sees an Arabic word and picks one of 4 images | exact | Introduction, child mode |
| `sentence_build` | grammar / writing | produce_written | Builds a sentence from word tiles for an English prompt or picture; tiles include 1–2 distractors (e.g. هٰذَا vs هٰذِهِ) | order_match | Core practice |
| `word_order` | grammar | analyze | Puts a scrambled Arabic sentence in order (no English prompt) | order_match | Core practice |
| `fill_blank` | grammar / vocabulary | recall | Completes a sentence from a word bank or by typing | exact / ignore_harakat | Core practice |
| `vocalize` | grammar | analyze | Adds the correct final vowel to a word in context (case ending, tanwīn vs. ال) | exact on final haraka | Grammar lessons (Madinah-style) |
| `transform` | grammar | produce_written | Changes a sentence (m→f, singular→plural, statement→question, هٰذَا→ذٰلِكَ) | exact | Grammar lessons |
| `translate_ar_en` | reading | recognize | Picks or assembles the English for an Arabic sentence | order_match | Review |
| `translate_en_ar` | writing | produce_written | Builds the Arabic for an English sentence | order_match / ignore_harakat | Late in lesson |
| `trace_letter` | script | spell | Traces a letter on screen following stroke order and direction | stroke similarity | Foundations |
| `write_letter_form` | script | spell | Picks or draws the correct isolated, initial, medial, or final form | exact | Foundations |
| `dictation` | writing / listening | spell | Hears a word or short sentence and types it | ignore_harakat → exact | Foundations F4 onward |
| `error_spot` | grammar | analyze | Taps the incorrect word in a sentence | exact | Review, checkpoints |
| `quran_spot` | quran_bridge | recognize | Sees a short verified Qur'anic phrase and taps a known word, or identifies a structure (e.g. an iḍāfa) | exact | Qur'an Bridge strand |

**Child mode** (per profile): image-heavy steps (`image_choose`, `match`, `listen_choose`) are preferred, `explain` text is shortened, sessions are capped at about 8 minutes, typed answers are replaced by tiles, and celebratory feedback is louder.

---

## 3. Lesson anatomy (default template)

A core lesson takes about 10–15 minutes. Steps run in this order, and lesson files may drop any phase:

1. **Warm-up review (2–3 min):** 4–6 SRS items that are due, weighted toward this lesson's prerequisites.
2. **Input (3 min):** an original `dialogue` or picture set with audio, then 2–3 `listen_choose` comprehension checks.
3. **Notice (1–2 min):** an `explain` card for the single new structure, with a contrast example.
4. **Controlled practice (4–5 min):** `match` → `fill_blank` / `vocalize` / `transform` → `sentence_build`.
5. **Pronunciation moment (1 min):** a `minimal_pair` or `read_aloud` on the unit's target sound.
6. **Produce (2 min):** `speak_respond` plus one `translate_en_ar`.
7. **Exit check (1 min):** 3 unseen items on today's targets. These feed the mastery rule.

---

## 4. Learner model

### 4.1 Item memory: spaced repetition per facet

* Every vocabulary item, phrase, letter, and grammar point has a separate memory state for each **facet**: `recognize`, `recall`, `listen`, `spell`, `produce_spoken`.
* Scheduling uses **FSRS** (Free Spaced Repetition Scheduler) with a target retention of 0.90. Each facet has its own stability and difficulty values.
* Each answer maps to an FSRS grade: correct and fast = *Easy*; correct = *Good*; correct after a hint or retry = *Hard*; wrong = *Again*.
* Facets unlock in order: `listen`/`recognize` first, then `recall` and `spell`, then `produce_spoken`. Learners aren't asked to produce a word they have never recognised.
* Related items are linked so that reviewing one counts lightly toward the others. For example, reviewing the plural بُيُوت gives partial credit to بَيْت.

### 4.2 Mastery states (per item and per objective)

| State | Meaning | Evidence required |
|---|---|---|
| 0 New | Not yet introduced | — |
| 1 Introduced | Seen in a lesson | exposure |
| 2 Learning | Answered correctly at least once | ≥ 1 correct |
| 3 Familiar | Reliable in the short term | ≥ 85% over last 6 attempts, ≥ 2 facets |
| 4 Mastered | Reliable after a delay | Familiar + ≥ 1 correct recall ≥ 48 h after first exposure + passed lesson exit check |
| 5 Retained | Durable | Mastered + correct at a review interval ≥ 21 days |

**Lesson mastered** = every `introduces` target is at state ≥ 3 and every objective is at state ≥ 4.
**Unit mastered** = all lessons mastered + unit mastery test passed.

### 4.3 Gating

* **Hard gates:** a lesson's `prerequisites.hard` must be at state ≥ 3. A unit's mastery test needs all of its lessons at state ≥ 3.
* **Foundations gate:** Core Unit 1 unlocks only when all of these hold: letter-name/sound recognition ≥ 95%, form recognition (initial/medial/final) ≥ 90%, and vowelled-syllable reading ≥ 90% in the F4 checkpoint.
* **Soft flow:** the learner can start the next lesson while the current one is at state 3. They don't have to wait out the 48-hour delay to keep going. The delayed-recall evidence is collected later through review.
* **Review debt cap:** if more than 60 items are overdue, new lessons are paused in favour of a review session. Children's profiles use a cap of 30.

---

## 5. Assessments

| Assessment | When | Scope | Format | Pass rule |
|---|---|---|---|---|
| **Placement** (optional) | Profile creation | Foundations F1–F4, Units 1–3 | Adaptive, ≤ 25 items, stops after 3 consecutive misses at a level | Places at the first unit not passed at 80% |
| **Lesson exit check** | End of every lesson | Lesson targets | 3–5 unseen items | Feeds mastery; not pass/fail |
| **Unit mastery test** | After all unit lessons reach state 3 | One unit | 15–25 items drawn from a blueprint: listening 25%, reading 20%, grammar 25%, vocabulary 20%, speaking 10% | ≥ 80% overall, and ≥ 70% in every skill |
| **Checkpoint** | After every 2 units (as ABY does) | 2 units + spaced sample of earlier units | 25–30 items, 30% from older units | Same as above; failing it triggers remediation, not a full repeat |
| **Level exams** | After Unit 6 (midterm) and Unit 12 (final) | Cumulative | 40–50 items + 2 speaking prompts + 1 dictation | ≥ 80%; speaking prompts are also queued for human (parent/teacher) review |
| **Spaced retention checks** | Silently, at 7 / 21 / 60 days after unit mastery | Mastered items | 5-item micro-quiz inside daily review | A miss demotes the item to state 3 and reschedules it |

Test items are **drawn from pools by blueprint** each time, so a retake is never identical. Speaking items always have a fallback: the learner records the answer and marks it themselves, then a parent or teacher can confirm it from the review queue.

---

## 6. Personalised remediation

1. **Error tags** come from the wrong answer the learner picked or from typed-answer diffing. Examples: `gender_agreement`, `demonstrative_gender`, `al_with_idafa`, `sun_letter_assimilation`, `ha_vs_kha`, `long_vs_short_vowel`, `taa_marbuta_vs_haa`, `missing_tanwin`.
2. **Trigger rule:** the same error tag 3 times in 7 days, or a failed checkpoint skill, creates a **remediation pack**. A pack is a 5-minute micro-lesson with one `explain` re-teach (worded differently from the original), 6–10 targeted items, and 1 exit item.
3. **Weakness surfacing:** the dashboard shows the three weakest objectives and recommends one next action (review, remediation, or new lesson) using this order: overdue review debt → active remediation → next lesson.
4. **Sound remediation** loops `minimal_pair` → `shadow` → `read_aloud` on the confused pair, and adds an articulation note (for example, "ع: tighten the throat, don't close it") from the sound bank.

---

## 7. Speaking practice: honest limits

* Browser speech recognition (Arabic locale) is good enough to confirm that a learner said *a recognisable word*. It is **not** good enough to grade fine pronunciation such as ح/هـ, ص/س, or vowel length. So:
  * ASR scores are used only for "recognised / not recognised" and keyword matching.
  * Fine-grained pronunciation is taught with model audio, `minimal_pair` listening, shadowing with side-by-side playback, and a **human review queue** (parent or teacher listens to flagged recordings).
* Speaking never blocks progress on its own except in Level exams, where recordings are reviewed by a person.

---

## 8. Progress tracking (what each profile sees)

* Streak and daily goal in minutes, set per profile. Children's goals default to 5–10 minutes.
* A map showing mastery state per unit, lesson, and objective.
* Skill radar: listening / speaking / reading / writing / grammar / vocabulary.
* Vocabulary counts by state (Learning / Familiar / Mastered / Retained). Here "known words" means state ≥ 4.
* A **Qur'an Bridge meter**: how many of the Level 1 high-frequency Qur'anic words and roots the learner has mastered (§ 06 progression maps).
* Parent view: every family profile's state, review debt, and the recordings waiting for review.
