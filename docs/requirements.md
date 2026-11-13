# Requirements — Arabic Learning (first build: Foundations + Core Unit 1)

**Status:** draft plan, awaiting owner approval · **Date:** 2026-11-10 · **Version target:** v0.1.0
**Curriculum baseline (approved 2026-11-10):** [`docs/curriculum/`](curriculum/00-README.md). This document governs the *app*; the curriculum governs *what is taught*. Where they disagree, the curriculum wins and this file is fixed.

---

## 1. App summary

| | |
|---|---|
| **Working name** | Arabic Learning (repo `arabic-learning`, pending the folder-rename decision in [§ 9](#9-open-questions-for-the-owner)) |
| **One line** | A private, mobile-first, mastery-based course in Modern Standard Arabic that also builds toward Qur'anic Arabic. It is structured like Duolingo but is honest about mastery. |
| **Problem** | The two textbooks the owner has are classroom books. ABY1.1 needs a teacher and audio, and explains no grammar. MAR1 has no audio or speaking, and assumes the reader can already read Arabic. Self-study from them stalls. Nothing schedules review, and nothing tells the learner what they have actually retained. |
| **Target users** | The owner and other adult family members. Each person has their own profile. A qualified Arabic teacher reviews content but is not a learner. |
| **Primary use** | A daily 10–20 minute session on the phone: due reviews first, then the next lesson. |
| **Secondary uses** | Practising on the Mac; the teacher approving lesson content; checking progress; exporting a backup. |
| **Expected outcome of v0.1** | An adult can go from zero to reading vowelled Arabic (Foundations) and holding a basic introduction exchange (Unit 1). Progress is earned and synced between devices. Every Arabic item they see has been approved by the teacher. |
| **Success signal** | The owner completes the Foundations checkpoint and the Unit 1 mastery test inside the app. Their review backlog stays manageable. The teacher can approve content without the owner relaying edits by hand. |

### Purpose statement
- **Why it exists:** to turn two approved textbooks into a daily, self-correcting study habit with review and honest mastery tracking.
- **What it replaces:** reading the PDFs with no audio, no schedule, and no feedback.
- **What it supports:** deciding what to study today, and knowing whether something is truly learned.

---

## 2. Scope

### 2.1 MVP (v0.1): build now
- **Content:**
  - Foundations F1–F4 and the Foundations checkpoint: 24 lessons and 1 checkpoint.
  - Core Unit 1 (7 lessons, including the Qur'an Bridge) and the Unit 1 mastery test.
  - In all, **31 lessons and 2 assessments**, as specified in [curriculum 04](curriculum/04-lesson-objectives.md).
- The learning engine:
  - FSRS spaced repetition for each item and facet;
  - mastery states 0–5;
  - gating;
  - exit checks;
  - remediation packs.
- Profiles, local storage, sync between devices, and backup export and import.
- Audio: pre-generated TTS files with a device-voice fallback. Speaking practice is recorded and self-checked.
- A teacher review queue. The learner build shows only approved content.
- A content build pipeline: schema validation, prerequisite closure, diacritics checks, grammar lint, and a Qur'an text check.
- An always-current deployment (Workspace Principle 7).
- Forge Portal wiring and `./start.sh`.

### 2.2 V2: next, after v0.1 is in use
- Core Units 2–6 and the midterm, added unit by unit through the same pipeline.
- A human review queue for speaking recordings, used for level exams.
- Handwriting scoring (stroke similarity) to replace self-checked tracing.
- Placement test.
- Skill radar and the Qur'an Bridge meter on the progress screen.
- Replacing TTS with recorded audio for each item as recordings arrive. The pipeline supports this from v0.1.

### 2.3 Future
- Units 7–12 and the final exam; Level 2.
- The optional Tajweed track (T1–T10), gated by the teacher.
- Child mode (designed in [curriculum 05 § 2](curriculum/05-exercise-assessment-framework.md#2-exercise-catalogue); not wanted yet).
- A parent/teacher dashboard covering several profiles.
- Printable handwriting worksheets (an open decision).

### 2.4 Out of scope
- Accounts with email, social features, leaderboards, streak shaming, ads, and analytics.
- AI-generated content at runtime, and any AI grading of answers.
- Offline use (Principle 7: the app loads from the server on each opening).
- Spoken dialects.
- Bundling or displaying textbook PDFs, pages, audio, or images.

---

## 3. User stories

| ID | Story |
|---|---|
| US-01 | As a **learner**, I want to open the app and land straight on today's session, so that I study instead of navigating. |
| US-02 | As a **learner who cannot read Arabic**, I want letters, harakat and sounds taught before any dialogue, so that I am never asked to read what I haven't learned. |
| US-03 | As a **learner**, I want to hear every Arabic word and line, so that I learn its pronunciation along with its spelling. |
| US-04 | As a **learner**, I want words I keep missing to come back sooner and words I know to come back later, so that review time goes where it is needed. |
| US-05 | As a **learner**, I want to see whether a lesson is *mastered* rather than just *done*, so that I trust my progress. |
| US-06 | As a **learner**, I want a short targeted lesson when I repeat the same mistake, so that I fix the cause rather than just retrying. |
| US-07 | As a **learner**, I want to record myself and compare my voice with the model, so that I can practise speaking without a teacher present. |
| US-08 | As a **learner**, I want my progress on both my phone and my Mac, so that I can study wherever I am. |
| US-09 | As a **family member**, I want my own profile, so that my progress is separate from everyone else's. |
| US-10 | As the **teacher**, I want to see each draft item (Arabic, gloss, audio, flags) and approve it or return it with a note, so that only checked Arabic reaches learners. |
| US-11 | As the **owner**, I want the build to refuse broken content (unvowelled Arabic, use before teaching, a misquoted āyah), so that errors are caught by tools, not by learners. |
| US-12 | As the **owner**, I want a backup file of my progress, so that nothing depends on a single service. |
| US-13 | As a **learner**, I want the app to update by itself, so that I never study an old build. |

---

## 4. Functional requirements

### 4.1 Profiles and identity
- **FR-001** A device can hold several profiles. Each profile has a display name and keeps its own progress, settings and review schedule.
- **FR-002** Creating a profile asks for a name and a daily goal (5, 10, 15 or 20 minutes; default 15). Transliteration is shown according to the curriculum rule and can be changed in Settings.
- **FR-003** *(Revised 2026-11-12, owner: Google sign-in supersedes the passphrase.)* Syncing a profile requires **signing in with Google** (Supabase Auth). Each person has their own account, which holds one profile: they choose which profile on the device goes into it, or bring the account's profile to a new device. A profile that is never put in an account stays local only. *(Revised 2026-11-12, owner: sign in like a regular app.)* When the build has the account service, **nothing but the sign-in screen shows until the person has signed in** and their profile is in their account: no tabs, no profile form. A copy with no account service opens straight into the app. A sign-in that ends by itself during a lesson, practice or test waits until the person leaves it.
- **FR-004** Switching profile takes at most two taps from Settings. The active profile's name is always visible on the Today screen.

### 4.2 Today screen and navigation
- **FR-010** Opening the app shows **Today**. It lists due reviews (count and estimated minutes), the next lesson, and any active remediation pack, with one primary "Start" button that follows the order in [curriculum 05 § 6](curriculum/05-exercise-assessment-framework.md#6-personalised-remediation): overdue review, then remediation, then the next lesson.
- **FR-011** The app has four destinations: **Today, Path, Progress, Settings**. A fifth, **Review**, is visible only with a teacher code (FR-070).
- **FR-012** **Path** shows the units and their lessons with their states: locked, available, in progress, familiar, mastered. A locked item names the prerequisite that is missing.

### 4.3 Lesson player
- **FR-020** The player runs a lesson's `steps` in order. It supports these step types in v0.1:
  - explanation and input: `learn` (a new word, phrase or letter), `explain` (with **More**), `dialogue` (curriculum 05 § 9);
  - listening: `listen_choose`, `listen_transcribe`, `minimal_pair`;
  - speaking: `read_aloud`, `shadow`, `speak_respond`;
  - recognition and practice: `flashcard`, `match`, `multiple_choice`, `fill_blank`;
  - sentences: `sentence_build`, `word_order`, `transform`, `translate_ar_en`, `translate_en_ar`;
  - script: `trace_letter`, `write_letter_form`, `dictation`, `vocalize`;
  - Qur'an Bridge: `quran_spot`.

  `image_choose` and `error_spot` are deferred because no v0.1 lesson needs them.
- **FR-021** Every graded step gives immediate feedback. A wrong answer shows the `byError` message for the error tag it triggered and the correct answer, with audio.
- **FR-022** A wrong answer is queued to come back once later in the same lesson.
- **FR-023** Every answer is saved **at the moment it is graded**, as an append-only answer event (see [data-model](data-model.md)). Leaving mid-lesson and returning resumes at the same step.
- **FR-024** Arabic is always shown with full harakat in v0.1. Transliteration appears per the curriculum rule: shown in F1–F2, on tap in F3–F4, and off from Unit 1, unless overridden in Settings.
- **FR-025** Typed Arabic answers use an on-screen Arabic letter keyboard inside the app, with harakat keys where a step needs them. They are graded through **one** Arabic comparison module, whose modes are `exact`, `ignore_harakat` and `ignore_case_endings` (reusing the approach in `apps/quran-class-mastery/src/lib/arabic-forms.mjs`).
- **FR-026** `trace_letter` in v0.1 shows the letter's stroke guide and lets the learner trace it with a finger. The learner then marks it as good or retry (self-check). It is not scored automatically; scoring is V2.

### 4.4 Learning engine
- **FR-030** Each vocabulary item, phrase, letter, sound and grammar point has an FSRS memory state for each facet (`recognize`, `recall`, `listen`, `spell`, `produce_spoken`). Target retention is 0.90. The engine uses the pinned `ts-fsrs` library.
- **FR-031** The engine computes mastery states 0–5 exactly as defined in [curriculum 05 § 4.2](curriculum/05-exercise-assessment-framework.md#42-mastery-states-per-item-and-per-objective), from the answer events. No screen computes a state or a due date.
- **FR-032** Gating follows [curriculum 05 § 4.3](curriculum/05-exercise-assessment-framework.md#43-gating):
  - hard prerequisites must be at state ≥ 3;
  - Unit 1 opens only after the Foundations checkpoint is passed;
  - new lessons pause when more than 60 reviews are overdue.
- **FR-033** The engine is a pure, deterministic module: no clock access, no random source, no storage access. It has unit tests and scenario fixtures (the pattern from the 99 Names app).
- **FR-034** A **daily review session** draws due items, interleaving confusable letters and sounds. It is capped at the profile's daily goal.
- **FR-035** **Remediation:** the same error tag 3 times in 7 days creates a remediation pack (one re-teach `explain` step, 6–10 targeted items, one exit item). It is drawn from steps that carry that error tag's targets.

### 4.5 Assessments
- **FR-040** Every lesson ends with an exit check of 3–5 unseen items on the lesson's targets.
- **FR-041** The **Foundations checkpoint** applies these thresholds: letters ≥ 95%, forms ≥ 90%, vowelled-word reading ≥ 90%, long/short vowel discrimination ≥ 85%. Its items are drawn by blueprint, so a retake is different. Failing it starts targeted remediation, and a retake is allowed after 24 hours.
- **FR-042** The **Unit 1 mastery test** follows the blueprint in [curriculum 05 § 5](curriculum/05-exercise-assessment-framework.md#5-assessments). To pass, the learner needs ≥ 80% overall and ≥ 70% in each skill. Speaking items are self-checked in v0.1.
- **FR-043** **Spaced retention checks** run inside daily review at 7, 21 and 60 days after an item is mastered. A miss demotes the item to state 3.

### 4.6 Audio and speaking
- **FR-050** Every `ArabicText` with an `audio` id plays from a pre-generated file listed in `audio.manifest.json`. If the file is missing, the device's Arabic voice (`speechSynthesis`) is used. Each clip is labelled **"Generated voice · not yet reviewed"**, **"Device voice"** or **"Recorded · reviewed"**, depending on its source.
- **FR-051** Qur'anic text is **never** spoken by TTS or a device voice. It plays only from a verified recitation file. If there is none, it has no audio.
- **FR-052** Arabic is never spoken by a non-Arabic voice. When no Arabic voice exists, the app says so (the 99 Names rule).
- **FR-053** Speaking steps record with the microphone, then play the model audio and the learner's recording one after the other. The learner rates their attempt. Where the browser offers Arabic speech recognition, its result is shown only as "heard: …", with a keyword match. **It is never called pronunciation grading.** Recordings stay in the page and are not saved or sent in v0.1.

### 4.7 Content review (teacher)
- **FR-060** Content is authored as JSON files following [`curriculum/schema/lesson.schema.json`](curriculum/schema/lesson.schema.json) and lives in the repo under `content/`.
- **FR-061** *(Suspended by the owner on 2026-11-12: there is no teacher, so every lesson that passes the build checks reaches learners. `REVIEW_GATE` in `src/lib/review-rules.mjs` brings it back.)* The **learner build includes only items with `review.status = "approved"`**. A lesson that refers to any unapproved item is shown on the Path as "awaiting teacher review" and cannot be started.
- **FR-062** A **draft preview** setting (owner and teacher only) lets unapproved lessons be played. Draft content is marked clearly as draft, and answers given in preview mode are kept apart from real progress.

### 4.8 Teacher review queue
- **FR-070** Opening the app with a **teacher code** shows **Review**: a queue of every `draft` or `teacher_review` item grouped by lesson. For each item it shows the Arabic (large), English, transliteration, audio playback, flags, source alignment, and where the item is used.
- **FR-071** For each item the teacher chooses **Approve**, **Approve with edit** (typing the corrected Arabic or English), or **Return** (with a required note). Each decision is stored with the time and the reviewer's name.
- **FR-072** A script, `npm run reviews:pull`, writes the decisions into the content JSON and shows a diff. The owner commits it, which triggers a rebuild. **Decisions are never applied to content without that commit.**
- **FR-073** Qur'anic citations and anything flagged `religious_content` or `tajweed` need an explicit approval. A blanket "approve all" never covers them.

### 4.9 Sync and backup
- **FR-080** A synced profile's answer events, settings and teacher decisions are synced to a dedicated schema `arabic_learning` in the owner's existing Supabase project. Events are append-only, and merging is by event id, so the same event arriving twice is harmless.
- **FR-081** **Export** writes one JSON file with the profile, settings and all answer events. **Import** validates the file fully before applying it, and applies it whole or not at all. A file that cannot be read never overwrites existing data.
- **FR-082** Sync status (last synced time, pending count, any error) is shown in Settings. A failed sync never blocks studying.

### 4.10 Always current
- **FR-090** The app has no service worker and no Cache Storage. Every build carries a build id. `/version.json` is served without caching. The app checks it whenever it comes to the front and reloads once, but **never during a lesson, a test, or unsaved typed input**. This reuses `apps/quran-class-mastery/src/lib/keep-current.ts`.

### 4.11 Settings
- **FR-100** Settings covers:
  - profile: switch, rename, delete with confirmation;
  - daily goal;
  - transliteration override;
  - audio: speed (0.75× / 1×), and choice of device voice;
  - account: sign in with Google, the profile it keeps, saves waiting to sync, Sync now, sign out;
  - export and import;
  - draft preview (owner only);
  - app version and build id.

---

## 5. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-001 | Built for a phone at 375 px wide first. Usable on a tablet and a desktop. No horizontal scroll. Tap targets ≥ 44 px. |
| NFR-002 | Arabic renders correctly with full harakat: the Arabic font is self-hosted, `dir="rtl"` and `lang="ar"` are set on every Arabic run, and diacritics are never clipped (line-height ≥ 1.9 for Arabic). |
| NFR-003 | Today is interactive within 2 s on a mid-range phone on 4G. A lesson starts within 1 s of tapping Start. |
| NFR-004 | No secret is in the client bundle except the Supabase publishable key, which is public by design. TTS provider keys are used only by local build scripts and kept in `.env.local`. |
| NFR-005 | Accessibility: WCAG 2.2 AA contrast; every control has a label; feedback is not shown by colour alone; motion is reduced under `prefers-reduced-motion`. |
| NFR-006 | The learning engine and the Arabic comparison module each have unit tests covering at least their specified rules. Changing a rule fails a test first. |
| NFR-007 | Progress is never lost silently. Storage errors are shown to the learner and fake saves are never made, following the Quran Class Mastery IndexedDB rules. |
| NFR-008 | Principle 7 is proved in WebKit: a script publishes a new build while the app is open and shows that it arrives after one reload, never during a session, and never as a blank page. It is checked on the live site after every deploy. |
| NFR-009 | No textbook text, image or audio appears in the repo's app code, the content files, or the hosted build. `source-notes/` and the PDFs never reach the bundle (a build scan enforces this). |
| NFR-010 | Every Qur'anic string matches the bundled Tanzil text exactly and is credited to Tanzil with a link. |

---

## 6. Data requirements (summary)
See [data-model.md](data-model.md). The data falls into three groups:
1. **Content** (static, versioned, built into the app): lessons, banks and the audio manifest.
2. **Learner data** (per profile, in IndexedDB, synced): the profile, settings, answer events, and derived memory and mastery projections that can be rebuilt from the events.
3. **Review data** (teacher decisions, in Supabase): pulled into content by script.

## 7. Security requirements (summary)
See [security.md](security.md). In short:
- Google sign-in through Supabase Auth (PKCE); every synced row tied to the account by row level security;
- a separate teacher code, hashed in the database;
- the shared Supabase project limited to the `arabic_learning` schema only;
- no migration without the owner saying yes;
- TTS keys kept to local scripts.

## 8. Acceptance criteria for v0.1

| # | Criterion |
|---|---|
| 1 | A new adult profile can complete F1.L01 with audio on an iPhone in Safari added to the Home Screen. Progress survives closing the app and appears on the Mac after sync. |
| 2 | Unit 1 stays locked until the Foundations checkpoint is passed. The checkpoint thresholds are enforced exactly as specified. |
| 3 | A lesson reaches "mastered" only with delayed recall ≥ 48 h. This is shown by a scenario test with a fake clock. |
| 4 | Three repeats of one error tag within 7 days create a remediation pack, and passing it clears the pack. |
| 5 | The teacher approves an item on their own device. After `reviews:pull`, a commit and a deploy, the item appears in the learner build. An unapproved item never appears there (this is tested). |
| 6 | The build fails on: an unvowelled Arabic string; a word used before the lesson that introduces it; a misquoted āyah; ال with tanwīn outside an error option. |
| 7 | All 31 lessons and both assessments are approved by the teacher and playable end to end. |
| 8 | The Principle 7 update test passes in WebKit, locally and against the live site. |
| 9 | The app is reachable from its Forge Portal card, and `./start.sh` launches it locally. |

---

## 9. Owner decisions on the open questions (2026-11-10)

| # | Question | Answer |
|---|---|---|
| 1 | Folder and repo name | **Rename to `apps/arabic-learning`; repo `randy-schutt1/arabic-learning`.** Done at M0. |
| 2 | Sync in v0.1 | **Yes.** It uses a new `arabic_learning` schema in the existing Supabase project. Each migration still needs the owner's yes when it is applied. |
| 3 | TTS provider | **Compare 2–3 cloud Arabic voices on the same 10 sample words.** Decided at M6: Google Cloud, with all 3 voices offered, and **each learner chooses their own voice** in Settings. This needs one key in `.env.local`. |
| 4 | Qur'an translation | **Still open.** It is not needed until U01.QB. Choose it with the teacher. |
| 5 | Teacher access | **Assumed:** the teacher uses their own code on the hosted app. Confirm this with the teacher at M7. A printable packet is the fallback. |
