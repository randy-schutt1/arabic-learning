# Architecture — Arabic Learning v0.1

**Status:** draft plan, awaiting owner approval · **Date:** 2026-11-10

## 1. Summary

This is a **Next.js 16 static export** written in TypeScript with Tailwind 4. All lesson content is built into the app. Learner data lives in **IndexedDB** through Dexie. Synced profiles also go to the owner's existing **Supabase** project, under a dedicated `arabic_learning` schema. The app is hosted on **Vercel**. It has no service worker: every opening loads the app from the server (Principle 7).

The layering and most of the libraries come from **Quran Class Mastery** (`apps/quran-class-mastery`), which already runs this pattern in production for the owner. Reusing it lowers risk. [decision-log](decision-log.md) records the choice and the alternative that was rejected (Vite, as in 99 Names).

| Concern | Choice | Pinned version (at plan time) | Reused from |
|---|---|---|---|
| Framework | Next.js App Router, `output: "export"` | 16.4.6 (16.4.0 had critical advisories; see the decision log) | QCM |
| UI | React 19, Tailwind 4, shadcn-style accessible primitives | — | QCM |
| Local storage | Dexie (IndexedDB) | 4.4.x | QCM |
| Scheduler | `ts-fsrs` | 5.4.x | QCM |
| Validation | `zod` at runtime; `ajv` for JSON Schema in the build | zod 4.6.x | QCM (zod) |
| Sync | Supabase Auth (Google, PKCE) and the schema's functions, called with `fetch` (`services/auth.ts`, `services/cloud.ts`, `services/sync.ts`) | — | QCM's sync pattern; the passphrase plan was replaced 2026-11-12 |
| Staying current | `keep-current.ts` + `build-app.mjs` + `/version.json` | — | QCM |
| Unit tests | Vitest | 5.x | QCM |
| Browser tests | Playwright (WebKit + Chromium) | — | QCM, 99 Names `e2e/update.mjs` |
| Speech | `speechSynthesis` fallback, `MediaRecorder`, optional `webkitSpeechRecognition` | — | 99 Names `ui/speech.ts` |

Versions are pinned exactly in `package.json`, as QCM does.

## 2. Layers

```
src/app/            Next.js routes (thin): /, /path, /lesson/[id], /review-session, /progress, /settings, /teacher
src/features/       Screens and step components (one component per Step.type)
src/services/       Application commands: startLesson, submitAnswer, buildDailyReview, runSync, exportBackup…
src/domain/         PURE rules: scheduler adapter, mastery, gating, remediation, assessment blueprint draw, grading
src/lib/            arabic.mjs (THE single Arabic comparison + normalisation module, shared with scripts), keep-current.ts, passphrase.ts, time.ts, random.ts
src/storage/        Dexie database, repositories, migrations
src/content/        Generated at build: content index (approved items only) + typed accessors
content/            SOURCE content (JSON, per schema): banks/, levels/L1/, audio manifest
scripts/            build-content.mjs, validate-content.mjs, gen-audio.mjs, reviews-pull.mjs, scan-bundle.mjs, build-app.mjs
supabase/           migrations for the arabic_learning schema + README (apply only on owner's yes)
tests/unit/         domain + lib tests, scenario fixtures
tests/e2e/          Playwright: walkthrough, layout (phone), update (Principle 7), sync, teacher-review
public/audio/       generated/recorded clips (content-hashed filenames)
public/fonts/       self-hosted Arabic + Latin fonts
```

**Rules:**
- Components never call the scheduler or Dexie directly. They call a service, or read through a live view.
- `src/domain` imports nothing from the browser, storage, or the clock. The time and any randomness (a seed for blueprint draws and option shuffles) are passed in as arguments. This keeps every rule testable and deterministic.
- All Arabic comparison and normalisation goes through `src/lib/arabic.mjs`. No other file compares Arabic strings.

## 3. Content pipeline (deterministic; Workspace Principle 1)

```
content/*.json ──validate-content──▶ errors? fail build
        │                 (schema · ids exist · prereq closure · grammar dependsOn acyclic
        │                  · tashkil completeness · grammar lint · Qur'an text = Tanzil · audio present)
        ├──build-content──▶ src/content/index.generated.ts   (approved items only; draft bundle separate)
        └──gen-audio (local, needs TTS key)──▶ public/audio/*.mp3 + audio.manifest.json
teacher decisions (Supabase) ──reviews-pull──▶ diff to content/*.json ──owner commits──▶ CI build
```

- **Prerequisite closure** is the key correctness check. Every bank id used anywhere in a lesson's steps must be in that lesson's `introduces`, or in something introduced earlier on its hard-prerequisite path. See [curriculum 07 § 5](curriculum/07-lesson-schema.md#5-validation-the-build-must-run-deterministic-not-ai).
- The **draft bundle** is a separate generated module. It loads only in draft preview or teacher mode, so the learner bundle cannot include draft content even by accident. `scan-bundle.mjs` checks this after every build.
- The **Qur'an text** comes from Tanzil's Uthmani text, committed unedited with a checksum, as QCM does. Qur'anic strings in content refer to `surah:ayah` plus a word range. The displayed text is taken from Tanzil, never typed in by hand.

## 4. Data flow: answering a step

1. The step component collects the answer and calls `services.submitAnswer(stepId, response)`.
2. The service gets the step and its grading rule from content. It calls `domain.grade()` (through `lib/arabic.mjs` for Arabic), then gets `{correct, errorTag, facet, targets}`.
3. Inside **one Dexie transaction**, the service appends the `AnswerEvent` (a repeated event id is recognised and saved once) and moves the session's resume point. *After* the transaction commits, the in-memory projection folds the event in (`domain.applyEvent`), or replays in full if the event is out of order. Projections are not stored (M4 decision).
4. The event is queued for sync, and the UI gets the feedback to show.
5. If the transaction fails, nothing is shown as saved. The learner sees an error, and the answer can be retried.

The projections (item memory, mastery, lesson states) are **always rebuilt** from the events by replaying them through the domain, on load and after an import or sync merge. `ProgressStore.rebuild` does exactly this, and a test holds the live projection equal to it. A refusal by the rules (wrong run, unknown or ungraded step) is a `ProgressError`. A storage problem is a `StorageError` (`unavailable`, `quota` or `failed`), and the UI explains it without claiming a save.

## 5. Sync

- **Model:** append-only events plus last-writer-wins settings documents. This is the model QCM proved.
- **Identity (revised 2026-11-12):** each person signs in with Google through Supabase Auth, using the PKCE flow (`src/services/auth.ts`, plain `fetch`, no client library). The account holds one learner profile (`arabic_learning.learners`, one per account, each profile in one account). Row level security ties every row to `auth.uid()`; no function runs with more rights than its caller (`supabase/migrations/20261112200000_arabic_learning_accounts.sql`). **Sign-in screen (2026-11-12):** `features/account/AccountGate.tsx` wraps the app shell. While the account isn't linked it shows only the sign-in, then (once) which profile is theirs or bringing the account's profile here, with restoring a backup inside it; once linked, the app goes to Today. It also runs keep-current (`useLatestBuild`), so the sign-in screen gets new builds. Browser tests that aren't about accounts set `arabic-learning:test-without-accounts` in local storage (`accountsEnabled()`, `src/services/cloud.ts`; `playwright.config.ts`, `scripts/check-live-update.mjs`).
- **What syncs:** answer and exposure events (append-only, stored once per id) and documents (settings, lesson runs, test attempts, packs) by version: the newer copy wins, and an edit is always given a version after the one it edits (`editVersion`), so a device whose clock is behind still moves a run forward.
- **The outbox:** while a profile is linked, each event is also written to the device's `outbox` in the same transaction as the event. It leaves the outbox only after the account answers that it holds it, so a dropped connection loses nothing and the "waiting to sync" count is honest. Restoring a backup into a linked profile queues what it added.
- **Pulling:** changes come in order of a server sequence; each page is applied in one transaction, then the place is saved, and the projections are rebuilt from the events.
- **Schedule:** sync runs on open, on returning to the front, when the connection returns, on each change of screen (so after each lesson), every 5 minutes while the app is open, and on Sync now. One runs at a time. A failure leaves the work queued and never blocks studying.
- **Teacher decisions** (M7) live in `arabic_learning.content_reviews`. The Review screen writes them with the teacher's code, via `submit_reviews`; the database keeps only the code's hash. The `reviews-pull` script reads them with the owner's CLI login. It applies a decision only to an item unchanged since the teacher saw it (`reviewHash`), never lets 'approve the rest' cover Qur'anic, religious or Tajweed items, and checks the content after each decision. It writes `content/` and never commits; the owner's commit is what reaches learners. The rules shared by the build, the pull and the Review screen are in `src/lib/review-rules.mjs`. See `supabase/README.md`.

## 6. Staying current (Principle 7)

`build-app.mjs` stamps a build id into the bundle and into `/version.json`, which is served with `Cache-Control: no-store` through `vercel.json`. `keep-current.ts` checks `/version.json` on `visibilitychange` and `pageshow` and reloads once when the id has changed. It is **held off** while a lesson, test or typed input is open, and applies the update on the next safe screen. The app has never shipped a service worker, so no retire script is needed. A test asserts that none is ever registered.

## 7. Audio

Built in M6. The files are `scripts/gen-audio.mjs` and `scripts/audio/` (making clips), `scripts/content/audio-check.mjs` (checking them and attaching them to the bundles), and `src/features/audio/` (playing and recording).

- **The manifest** is `content/audio/audio.manifest.json`, which is committed (schema 2). `voices` lists the generated voices a learner can choose from, in blind order A, B, C. `clips` files each text under a hash of the text as spoken, as `{text, tts: {voice → {file, verified}}, recorded?: {file, speaker, verified}}`. `recitations` holds Qur'anic audio. Each recitation is filed under `"surah:ayah:from-to"`, and holds `{file, source: recitation, reciter, credit, verified}`. Content files name no audio: a clip belongs to its text.
- **Files** are in `public/audio/` and are committed. Each is named after a hash of its own bytes, so a clip can't be stale or swapped unnoticed, and the build checks the hash.
- **`gen-audio.mjs`** collects every spoken text from the draft bundle and makes the missing clip of each text in each voice offered. A text with a recording gets no generated clips, and a recording is never replaced. It saves the file and rewrites the manifest after every clip (Workspace Principle 6), so a stopped run carries on where it left off. The key is read from `.env.local` and sent in a request header, and is never printed.
- **The content build** checks the manifest (codes `audio_manifest`, `audio_file_missing`, `audio_file_hash` and `quran_tts`). It then attaches each text's clips to the matching `ArabicText` in both bundles, as `clips: {recorded?, tts: [one per voice, in the order offered]}`. It also adds `voices` (id, label, and a sample clip) to each bundle. The learner bundle gets clips only for approved text, so the draft scan works as before.
- **Each learner chooses a voice by ear** in Settings or on the draft preview page (`VoicePicker.tsx`), with a sample of each. The choice is kept on the device (`voice-choice.ts`) until profile settings exist (M10). Until a learner chooses, Voice A plays.
- **Playback** (`playback.ts`, pure) goes in this order: the clip file (a recording, else the chosen voice's clip, else the first voice's), then the device's Arabic voice, then "No Arabic voice on this device". If a file fails to play, the next link is used. The label under each Play button names the source actually heard: "Generated voice · not yet reviewed", "Recorded · reviewed", "Device voice" or "Recitation · …".
- **Graded steps hold the prompt's audio until after Check**, so hearing it can't give away a reading question.
- **Qur'anic text never reaches a generated voice or a device voice.** Four layers enforce this, each tested on its own:
  1. The collector never visits a `quran_spot` step.
  2. A guard refuses any text that is a Tanzil ayah or fragment, or that contains four consecutive words of one, or that holds Qur'anic text shown in a lesson. It compares letter skeletons (`foldForQuranMatch`), so Uthmani and standard spelling match. `gen-audio` runs it both when planning and just before each request.
  3. The build fails on a non-recitation clip of Qur'anic text.
  4. The player plays Qur'anic text only from a verified recitation, and otherwise shows "No recitation audio yet".
- **Speaking steps** (`SpeakPractice.tsx`, `recorder.ts`, adapted from 99 Names) show the model, Record and Stop, then Play mine and "Model, then mine", and then the step's self-rating. The microphone is asked for only when Record is pressed, and closed when recording stops or the step is left. The recording is a blob address in the page, released when it is replaced or the step is left. It is never saved or sent. ASR ("heard: …") is deferred (backlog).

## 7b. Teaching (curriculum 05 § 9)

- **Teaching steps** are one set in the engine (`TEACHING_STEPS` in `src/domain/content-index.ts`: `explain`, `dialogue`, `learn`). They're never graded and never in an exit check. The player records them as exposures.
- **A `learn` step holds no content of its own.** Its one target is a bank item, and `LearnCard` draws the card from it (`src/features/teaching/`). The bundle's bank reaches the player through `BankProvider`. So a teacher's correction to a word fixes its card, its exercises, its audio and Notes at once.
- **"More"** (`GrammarMore`) shows the grammar point's `explanation.full`, its `table` and its `commonErrors`. With `reteachTag` it opens already, with that mistake's note first (T6).
- **Notes** (`/notes/`) is built from the bundle on screen: approved for learners, draft with `?mode=preview`. So nothing unapproved reaches a learner there either, and the draft scan still holds.
- **`taught_before_tested`** in the validator enforces the order. Every new word, phrase or letter needs a `learn` card, and every new grammar point an `explain` card, before its first graded step.

## 8. Hosting and environments

| Environment | Where | Data |
|---|---|---|
| Local dev | `./start.sh` → `next dev` on **port 3037** | IndexedDB in the dev browser; sync off unless `.env.local` has keys |
| Local preview | `./start.sh preview` → static `out/` served | Same |
| Hosted | Vercel, built from `main`; preview deploys for branches | Synced profiles use Supabase `arabic_learning` |

## 9. Future backend path

The app already has a real backend (Supabase), but only for sync and teacher decisions. Content stays static in the build. Adding units means adding JSON files: no schema change and no new service. If a person-reviewed speaking queue is added in V2, recordings will go to a private Supabase storage bucket gated by the profile key, the same pattern as QCM's private files. That needs the owner's yes.

## 10. Known trade-offs

| Trade-off | Accepted because |
|---|---|
| The app needs a connection to open (no offline shell) | Principle 7. Study data is still local, so an answer is never lost if the connection drops mid-lesson. |
| Static content means a deploy for every content change | It keeps content reviewable in git. Teacher approval → commit → deploy is an auditable path. |
| No automatic pronunciation grading | Browser ASR can't grade fine phonemes ([curriculum 05 § 7](curriculum/05-exercise-assessment-framework.md#7-speaking-practice-honest-limits)). |
| Tracing is self-checked in v0.1 | Stroke scoring needs stroke data per letter form. That is deferred to V2, after the stroke guides are teacher-approved. |
