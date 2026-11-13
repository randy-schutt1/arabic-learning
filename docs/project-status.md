# Project Status — Arabic Learning

**Current phase:** live at https://arabic-learning-three.vercel.app. **The review gate is suspended (owner, 2026-11-12):** every written lesson is open to the learners, the owner and his wife, who report problems themselves. 30 lessons live: all of Foundations (F1–F4), and all six Unit 1 lessons. Review still works but is optional. **F4 (L01–L04) is live** (2026-11-12), and **the Foundations checkpoint is live** (deployed 2026-11-12): passing it opens Unit 1. **Unit 1 L01–L04 and L06 are live** (batch 6, deployed 2026-11-12), so Unit 1 has all six lessons. Next: the Qur'an Bridge 1 lesson and the Unit 1 test, then sync (M8b)
**Overall status:** plan approved 2026-11-10; building. **Course 1 upgrades** (owner's brief, 2026-11-12) under way: Milestone 1 and step 4 are live (2026-11-13)
**Last updated:** 2026-11-13

## Design system (owner's master instruction, approved 2026-11-13)
`docs/design-package.md` (audit and plan) and `docs/design-system.md` (governs). Milestones DS1–DS5 move every screen onto one component layer in `src/ui/`; each is a branch, merged and deployed only at the owner's yes.
- **Live since 2026-11-13** (owner: both phones signed in with Google on the preview, then "merge and deploy"): Course 1 M1 (resume, the new recap), step 4 (Google sign-in and sync, sign-in first), DS1 (tokens, contrast check, icons) and DS2 (twelve components in `src/ui/`, the `/design/` gallery, which production leaves out, and the style ratchet). Merged to `main` by fast-forward. Hosted tests against production: 132 pass, 2 local-only skipped. Live Principle 7 check: all 12 pass (build `mwf7x80d`).
- **Deploys now refuse anything but a clean `main`** (`scripts/ensure-clean-main.mjs`, in `npm run deploy` and `npm run updates:live`): the live check had been started from the DS3 branch with DS3 uncommitted and was stopped before it uploaded anything.
- **Match step rows stay level, live 2026-11-13** (owner spotted the columns drifting apart; one grid, a row per pair; a browser test holds it; build `mwfg2aq9`).
- **DS3 live since 2026-11-13** (owner: "Merge and deploy DS3"; hosted tests 132 pass, live update check 12 of 12, build `mwfb2kzz`): the lesson player, every step type, speaking practice, the recap and the checkpoint on `src/ui` (ChoiceTile, ActionBar, FeedbackSheet, Dialog; one Play family; dialogue sides by speaker). Style ratchet 215 → 139. Every lesson, practice and checkpoint browser test passes unchanged. Before/after screens: `docs/design-reviews/ds3/`. TextField moved to DS4. Next: DS4 (Today, Course, Notes, Progress, Settings, sign-in, Review).

## Course 1 upgrades (owner's brief, 2026-11-12)
Order: (1) lesson resume, (2) an actionable exit check, (3) the pilot phone layout on F1.L01 and F2.L01 — together **Milestone 1**; then (4) Google sign-in and individual sync, (5) finish Greetings & Introductions (the Qur'an Bridge lesson and the Unit 1 test), (6) placement and partial test-out, (7) the Library and study calendar, (8) private Friends progress. Merging, deploying, any migration on the shared Supabase project and any live provider setting each need the owner's yes at the time.

**Live state checked 2026-11-12** (the brief's audit saw build `mwdw0qz3` at commit `57b11bd`): live is build `mwdznt5a` from `20addfe`, with 30 lessons (all 24 of Foundations and all six Unit 1 lessons) and the Foundations checkpoint. The notes below were right; the audit was a day old.

**Milestone 1 (branch `course1-m1-resume-path`), built and checked locally:**
- Resume rebuilds a lesson from its saved events: same retries and same recap as an uninterrupted sitting (the audit's 9 of 9 is now 9 of 10).
- The recap says "Ready for the next lesson" or "Not ready to move on yet", names the skills and items to practise, and links to targeted practice and the check again; Today offers the same.
- Course (was Path) opens on the current unit; Today shows Start or Resume with what the lesson teaches and its time; F1.L01 and F2.L01 have the Learn → Practice → Check strip, the worked example with audio, and (F2.L01) a warm-up from F1.
- Details in the changelog; decisions (including the open one: rechecks reuse the exit questions) in the decision log.
- **Preview deployed 2026-11-12** (owner's yes; not production): https://arabic-learning-rcy26yok2-brightwaveai-7821s-projects.vercel.app, build `mwe16hng`. Hosted browser tests: 132 pass. It needs a Vercel login (Deployment Protection); its saved progress is separate from production's. **Not yet checked on a real phone.**

## Completed
- Source analysis of ABY1.1 and MAR1, with page citations (`docs/curriculum/source-notes/`)
- Level 1 curriculum architecture. Its shape was **approved by the owner on 2026-11-10**.
- Owner decisions recorded: a teacher is available; TTS drafts first; adults only; first build is Foundations + Unit 1; rename the folder to `arabic-learning`; sync in v0.1; compare cloud TTS voices
- App plan drafted and **approved by the owner on 2026-11-10**
- M0:
  - Folder renamed to `apps/arabic-learning`.
  - Private repo https://github.com/randy-schutt1/arabic-learning created and pushed.
  - `./start.sh` serves a placeholder on port 3037.
  - Forge Portal wiring is on branch `feat/register-arabic-learning`: launcher entry, Ilm card and Resource OS seed entry. It was tested with a copy of the launcher on port 4011, and the portal tests pass (46).

- M0 portal step: the wiring was committed on the live portal branch `codex/forge-resource-os` (local commit `429a62d`, not pushed, like the 6 commits before it). Only the new entries were committed; the pending Resource OS edits were left as they were. The launcher agent was reloaded after a manual test. Pressing the real portal's Launch button started the app on port 3037.

- M1 (branch `m1-scaffold`):
  - A Next.js 16.4.6 static export with Tailwind 4, self-hosted IBM Plex and Noto Naskh Arabic, and the design tokens in light and dark.
  - The app shell: Today, Path, Progress and Settings, with a bottom bar on phones and a side rail on desktop.
  - The build id with `/version.json`, and keep-current with update holds. There is no service worker, and the build fails if one appears.
  - `scripts/serve.mjs` and `vercel.json`.
  - `./start.sh` runs dev, preview or test.
  - Checks: 6 unit tests and 22 Playwright tests pass (phone WebKit, phone Chromium, desktop Chromium), covering fit, 44 px targets, axe WCAG 2.2 AA, no console errors, and the Principle 7 update test.
  - The update test was mutation-checked: reloading during a session, and reloading over typed text, each make it fail.

- M2 (branch `m2-content-pipeline`):
  - The content folder: banks, unit files for F1–F4 and U01 (English titles, draft), and schema v0.2.
  - The Tanzil text, copied from QCM with a checksum check.
  - `src/lib/arabic.mjs`: tashkil completeness, spelling and grammar lint, and comparison.
  - The validator, covering 17 error codes, plus the approved and draft bundles and the export scan, all wired into `npm run build`.
  - Checks:
    - 61 unit tests pass, including a planted fault for each of the 17 error codes against a good fixture.
    - End to end, an unvowelled word stops the real build, and draft text imported into a page stops it at the scan.

- M3 (branch `m3-domain-engine`): the learning engine in `src/domain/`. It is pure, with no clock, randomness or storage, and every number is in `params.ts` with a citation to curriculum 05. It covers:
  - grading for every step type, through `arabic.mjs`;
  - FSRS (ts-fsrs 5.4.2, fuzz off) per item and facet, rebuilt from events;
  - mastery states 0–5 for items and objectives;
  - the exit check;
  - lesson and unit states, with lock reasons;
  - the review-debt cap;
  - blueprint draws and scoring with area floors;
  - remediation triggers and packs, including the sound loop;
  - review sessions with confusables;
  - retention checks;
  - the next action on Today.

  44 scenario tests use a fake clock. A purity scan forbids clock, random, storage and network calls in `src/domain`. Mutating each of 14 rule parameters makes at least one test fail.

- A third source was analysed (2026-11-10): the adult *Durūs al-Lughah* Book 1, all 23 lessons and every page, in [curriculum 09](curriculum/09-durus-comparison.md). It confirms the grammar spine and Unit 12. **The owner approved P1, P2, P3 and P5, and they are applied and merged to `main`:** non-human plural agreement and diptotes in U12, the numbers 3–10 rule in U11, and past-tense phrases from U4. Core goes from 89 to 92 lessons, and a `diptote_tanwin` build check was added. The dual stays in Level 2.

- M4 (branch `m4-storage`):
  - Dexie database (`src/storage/db.ts`) and the `ProgressStore` service: profiles, settings, runs with resume, transactional `submitAnswer` and `recordExposure`, a live projection kept in step after each commit, `rebuild`, attempts and packs.
  - Backup export and an all-or-nothing, add-only import (`src/services/backup.ts`).
  - 15 storage tests on an in-memory IndexedDB. They cover live = rebuild = reopened app over 241 answers in 40 days, a failed save that leaves nothing behind, five kinds of bad backup file that change nothing, idempotent re-import, and settings last-writer-wins.
  - Two guarantees were mutation-checked: dropping the post-commit update, and running the import outside a transaction, each fail a test.
  - Engine change: `applyEvent` for incremental replay.

- M5 (branch `m5-lesson-player`):
  - **Three pilot lessons** written as drafts for teacher review: F1.L01 (letters ا ب ت ث), F2.L07 (ال, sun and moon letters, linking alif, pausal form) and U01.L05 (Where are you from?, nisba).
  - **New bank items:** 4 letters, 4 grammar points, 8 country and nationality words, and 1 phrase.
  - **The lesson player:** focus mode, a progress bar, Check and Continue, a feedback sheet, wrong answers repeated before the exit check, a leave dialog, an end screen, and updates held off while a lesson is open.
  - **Step components:** choice, match, tiles, fill, speak (self-rated), trace (self-checked), explain and dialogue.
  - **Draft preview routes** (`/preview/`).
  - **Two answer sinks:** preview (saves nothing) and study (through the M4 store, with resume).
  - **Tests:**
    - 7 new unit tests: every pilot step can be answered, and its own answer grades correct; the queue rules; both sinks.
    - 6 browser tests: each pilot is played end to end at phone size with layout and accessibility checks, plus a wrong-answer repeat, feedback, and the leave dialog.
  - **Findings fixed along the way:** a dependency between two rules that the validator correctly refused; three items with too little practice; word tiles narrower than 44 px.

- M6 (branch `m6-audio`):
  - **Voice comparison:** 10 words from the draft pilots, each read by 3 Google voices (Chirp 3 HD man and woman, WaveNet man). They are on a blind page in `audio-samples/index.html` (local, not committed), with the names behind "Show which voice is which".
  - **Each learner picks their voice** (owner's decision): Settings and the draft preview page list Voice A · woman, Voice B · man and Voice C · man, each with a sample. The choice applies to every clip, and Voice A plays until a learner chooses.
  - **Pilot audio:** all 47 spoken texts in the three pilots have a clip in each of the 3 voices (141 clips, about 2,000 characters, 1.4 MB). Every clip is labelled "Generated voice · not yet reviewed".
  - **`scripts/gen-audio.mjs`:** a manifest of content-hashed files, saved after every clip; it never replaces a recording, and never prints the key.
  - **Qur'an never goes to TTS.** Four layers enforce it, each tested and mutation-checked: the collector, a Tanzil guard, the `quran_tts` build check, and the player, which plays Qur'anic text only from a verified recitation.
  - **Playback chain:** the clip, then the device's Arabic voice, then "no audio". Source labels on every Play button. Prompt audio is held until Check on graded steps, a fix for a give-away found in M5.
  - **Speaking practice:** record, play mine, model then mine, then self-rate. The microphone opens only on Record; nothing is saved or uploaded.
  - **Tests:** `npm run check` passes: 161 unit tests and 46 Playwright tests (WebKit and Chromium). 14 audio rules mutation-checked.

- M7 (branch `m7-teacher-review`), built and tested; **not yet live**:
  - **Migration** for schema `arabic_learning` (`teacher_codes`, `content_reviews`, `whoami`, `submit_reviews`, `my_reviews`): tested on in-process Postgres, then **applied to Personal Projects on 2026-11-11** at the owner's yes, read back, and access-checked on the real database with nothing left behind. See `supabase/README.md`.
  - **Review screen** at `/review/`: the teacher's link opens it, and a fifth tab appears on that device. It shows the 20 pilot items (3 lessons with all their steps, and 17 bank items) and offers Approve, Approve with edit and Return.
  - **`npm run teacher:code`** makes the teacher's link without printing it.
  - **`npm run reviews:pull`** brings decisions into `content/` with your CLI login and shows the diff; nothing is committed.
  - **Tests:** `npm run check` passes: 190 unit tests and 60 Playwright tests (WebKit and Chromium). One browser test goes from the teacher approving F1.L01, through the pull, to the learner build including it. 19 guarantees mutation-checked.

- **First deploy (2026-11-11), at the owner's "Yes, merge and deploy":**
  - **Setup:** `main` (with M7) is deployed to a new Vercel project, `arabic-learning`, in the same team as Quran Class Mastery. Deploys are made from the CLI (`npm run deploy`); the project isn't connected to GitHub.
  - **Upload:** `.vercelignore` keeps the textbook PDFs, source notes, `.env*`, teacher links and local files out. The upload was 2.3 MB.
  - **Live site:** every route answers. `/version.json` is `no-store`. The security headers are present. Clips are served as `audio/mpeg` (206, in byte ranges). The PDFs, `.env.local`, `.teacher-codes/` and any `sw.js` all return 404.
  - **Hosted browser tests** (`npm run e2e:hosted`: layout, lessons, audio, updates): 46 pass, with 2 local-only update tests skipped by design. The Review tests are not run against the live database, because it is append-only.
  - **Principle 7 on the live site** (`npm run updates:live`, WebKit): a second build was published to production while two copies were open. The copy on Today took it with exactly one reload. The copy inside a lesson waited, then took it once the lesson was left. Neither copy went blank, and there was no service worker or cache. All 12 checks passed.
  - **Review on the live site:** a made-up code reached the real database and was refused. Nothing was written.

- M7b (branch `m7b-teaching-layer`): the teaching layer approved as curriculum 05 § 9 (T1–T6).
  - **Learn cards:** before its first exercise, every new word, phrase and letter now has a card, drawn from its bank entry: F1.L01 has 4 cards, U01.L05 has 9. Syria and Pakistan were previously tested before they were taught; they no longer are.
  - **"More"** under explain cards opens the full explanation, a table and *Watch out*. The 4 grammar points have these as drafts for the teacher.
  - **Lessons** end with a summary.
  - **A Notes tab** rereads letters, grammar, words and lessons. Learners see approved content only; the drafts are under the preview.
  - **The build** refuses anything tested before it is taught.
  - **Deployed 2026-11-11** at the owner's "Yes, merge and deploy". Hosted browser tests, now including teaching: 54 pass, with 2 local-only tests skipped. The Principle 7 live update check in WebKit passed all 12 checks.

- M8 "start studying" (branch `m8-start-studying`). The owner wants to start using the app with his wife, each on their own phone, so the screens planned for M10 come first.
  - **First open:** "Who's studying on this phone?" asks for a name and minutes a day, or restores from a backup.
  - **Saved lessons:** approved lessons save every answer, in one transaction, and resume where they were left.
  - **Today:** reviews that are due come first, then the next lesson, or "done for now" with the next review time and the streak.
  - **Path:** every unit, with each lesson's status and the reason it's locked.
  - **Practice:** the due reviews within the daily goal, played as steps from lessons already seen.
  - **Progress:** days, streak, lessons familiar and mastered, and items by mastery level.
  - **Settings:** daily goal, more people on a shared device, and backup (save, and restore onto a new phone, add-only).
  - **Tests:** the unit tests, `tests/e2e/study.spec.ts` (both browsers), and 5 rules mutation-checked, including "a lesson that saves nothing fails the test".
  - **Deployed 2026-11-11** at the owner's "Yes, merge and deploy". Hosted browser tests, now including the study flow: 64 pass, with 2 local-only tests skipped. The Principle 7 live update check passed all 12 checks.

## Open items
- **Known edge (keep-current):** a phone brought to the front during the few seconds of Vercel's alias switch-over can reload onto the old build. It corrects itself the next time it comes to the front. Seen once in `npm run updates:live` on 2026-11-11; the check now waits for a steady build.
- **Sync between devices** (each person's phone, and the Mac) is the next milestone. Until then progress lives on each device: save a backup now and then.
- **Content is the limit:** learners study every lesson written (review gate suspended 2026-11-12); before that, only what was approved in Review. **Batch 1 (F1.L02–L04) is drafted and live in Review** (deployed 2026-11-11): with no layout faults on the live site. **Batch 2 (F1.L05–L08) is drafted and live in Review** (deployed 2026-11-11): the last 17 letters, لا, and the alphabet order, which completes F1. 51 items now wait for review, with no layout faults on the live site. **Batch 3 (F2.L01–L06) is drafted and live in Review** (deployed 2026-11-11), so 66 items now wait: sukūn, long vowels, shadda, tanwīn, ة ى ه and hamza, which completes F2. **Batch 4 (F3.L01–L05, articulation) is drafted and live in Review** (deployed 2026-11-12), so 77 items now wait. Next: F4 and the Foundations checkpoint, then sync (M8b).
- **Review card layout fixed and deployed 2026-11-11** (the owner's screenshot): tables as learners see them, stacked Arabic rows, the right option marked. Live check: no card faults at phone or desktop width.
- **Teaching layer approved (curriculum 05 § 9, T1–T6), being built as M7b on branch `m7b-teaching-layer`.** The pilots are updated *before* the teacher's code is made, so the teacher reviews each lesson once, in its final form.
- **M7 needs, each at the owner's yes:**
  1. ~~Apply the migration, and expose `arabic_learning`~~ (both done 2026-11-11; the real API answers as tested).
  2. ~~Put the two public Supabase values in `.env.local` and Vercel~~ (done 2026-11-11).
  3. ~~Deploy~~: **live since 2026-11-11 at https://arabic-learning-three.vercel.app** (details below).
  4. ~~Make the teacher's code~~ ("Ustadh Yassin", 2026-11-11, a placeholder). **No teacher is available; the owner reviews with his own code** (`.teacher-codes/randy-…`, registered 2026-11-11). The placeholder code was retired the same day (`active = false`); its link is refused on the live site.

  M7's done-when (the teacher approves the 3 pilots on their own device, then the pull, commit and build show them approved) needs all four, and then the teacher.
- The teacher hasn't heard the generated audio yet. The pilots' review in M7 includes listening to it.
- The Qur'an translation is still open. It isn't needed until U01.QB.
- Forge Portal's `codex/forge-resource-os` branch (with this commit) is not on GitHub. Push it when that branch's own work is ready.

## Build steps (once approved)
Each milestone ends with a commit on a feature branch, plus checks. Merging to `main` and publishing happen only when the owner asks.

| # | Milestone | Done when |
|---|---|---|
| M0 | Housekeeping: rename the folder to `arabic-learning`, create the GitHub repo, write `start.sh`, add the Forge Portal launcher entry (port 3037) and card | `./start.sh` serves a placeholder; the portal card launches it |
| M1 | Scaffold: Next 16 static export, Tailwind, fonts, the keep-current module and `/version.json`, the tab shell | Phone-size layout test passes; the Principle 7 update test passes locally in WebKit |
| M2 | Content pipeline: copy the schema and validators into `scripts/`; prerequisite closure, tashkil check, grammar lint, Tanzil check, separate draft and approved bundles, bundle scan | Bad fixtures fail the build; good fixtures pass |
| M3 | Domain engine: grading through `lib/arabic.mjs`, the ts-fsrs adapter, mastery states, gating, remediation, blueprint draws | Unit tests and scenario fixtures cover each rule in curriculum 05 § 4–6 |
| M4 | Storage and services: Dexie schema, transactional `submitAnswer`, projection rebuild, export/import | Rebuild-from-events equals the live projections; an import that fails changes nothing |
| M5 | Lesson player plus the step components needed by **3 pilot lessons** (F1.L01, F2.L07, U01.L05) | The pilot lessons play end to end at phone size |
| M6 | Audio: `gen-audio.mjs` (TTS), the manifest, the playback chain, source labels, recording and self-check | Pilot audio generated; Qur'an never goes to TTS (tested) |
| M7 | Teacher review: the Review screen, the teacher code, the `content_reviews` table, `reviews-pull.mjs` | **The teacher approves the 3 pilot lessons** on their own device; the pull, commit and build show them as approved |
| M8 | **Start studying** (reordered 2026-11-11, owner): profiles, saved lessons, Today, Path, practice, Progress, backup | The owner and his wife can study approved lessons on their own phones, with progress kept |
| M8b | Sync: the passphrase profile, the `arabic_learning` migration (owner's yes), the event sync, settings documents | Phone and Mac share progress; repeated sync is idempotent |
| M9 | Content production: the remaining 28 lessons, the Foundations checkpoint and the Unit 1 test, in batches → teacher review | All 31 lessons and 2 assessments approved |
| M10 | Today, Path and Progress screens; remediation UI; review session | All of the UAT passes |
| M11 | Release: QA checklist, UAT with the owner, deploy (owner's yes), live Principle 7 check, portfolio status set to MVP | Definition of Done in the build standard is met |

**Step 4 (branch `course1-m4-google-sync`), built and checked locally:** Google sign-in, an account each, import of a chosen profile, sync with visible pending saves, reconnect, account switching and recovery on a new device; ownership enforced by row level security and tested with two users. **The accounts migration is applied** to the shared project (2026-11-12, owner's yes; read back and access-checked, see `supabase/README.md`). The redirect list now includes this app (appended 2026-11-12, owner's yes); sign-ups are allowed and Google is on. **Preview deployed 2026-11-12** (owner's yes): https://arabic-learning-57lx7qcc1-brightwaveai-7821s-projects.vercel.app, build `mwe4ljuo`; sign-in reaches Google from it. Not yet seen: a real Google sign-in completing. If Google's consent screen is in Testing mode, the wife's address must be a test user.

## Blockers
- None.

## Next action
- The accounts migration is applied and the redirect list set (2026-11-12). The sign-in screen (nothing shows before signing in) is on the preview at build `mwedilkr` (https://arabic-learning-iffx83plc-brightwaveai-7821s-projects.vercel.app), 2026-11-12; production is unchanged. Next: a real Google sign-in on both phones (save a backup in the main app first, restore it on the sign-in screen), then the owner's yes to merge and deploy to production. Then step 5: the Qur'an Bridge lesson and the Unit 1 test.
