# Changelog — Arabic Learning

## Unreleased

### Match step rows stay level (deployed 2026-11-13)
- **Deployed** at the owner's "Merge and deploy it". Hosted browser tests against production: 134 pass (the new match test included), 2 local-only skipped. Live Principle 7 check: all 12 pass (build `mwfg2aq9`).
- The match step was two separate columns, so a name with its transliteration made a shorter tile than the letter beside it and the rows drifted apart (owner, 2026-11-13). It is now one grid with a row per pair: both tiles in a row share its height. New browser test: in every row the two tiles' tops and heights agree to within 1 px. Before and after: `docs/design-reviews/ds3/match-rows.png`.

### Design system DS3: the lesson player and its steps (deployed 2026-11-13)
- **Deployed** at the owner's "Merge and deploy DS3": `main` fast-forwarded to `design-ds3-lesson-player`. Hosted browser tests against production: 132 pass, 2 local-only skipped. Live Principle 7 check: all 12 pass (build `mwfb2kzz`).
- **Four new components in `src/ui/`**, shown at `/design/`: ChoiceTile (answer and word sizes; idle, selected, and after Check correct, wrong and revealed, each with a ✓ or ✕ as well as the colour), ActionBar and FeedbackSheet (the lesson's bottom bar; after Check it takes the tone, slides up and is the one raised layer), Dialog (a native modal; Stay first, Escape closes).
- **The lesson player, every step type, speaking practice, the recap, the checkpoint and the route notices now use `src/ui`**: no one-off text sizes, radii, opacity-disabled looks or hand-built buttons are left in them. Style ratchet: 215 → 139 one-off styles, 19 → 10 files.
- **One Play family**: `lg` for the item a step is about, `sm` (44 px round) beside Arabic in a row, and one source wording ("Generated voice · not yet reviewed") under both; the short wording is gone. A playing clip's button says Stop and stops it.
- **Dialogue**: each speaker keeps one side (the first on the right), and the small Play sits beside each line on the inner side with its source under it.
- **Self-rated steps** (speaking, tracing) get a neutral "Noted." sheet, and their two answers weigh the same.
- **Tokens**: `ar-hero-wide`, `ar-large-wide`, `ar-medium-wide` (the 640 px step-up, used by `ArabicText` and `Ar`), and `ar-trace` for the tracing guide.
### Deployed 2026-11-13: Course 1 M1, step 4 (Google sign-in and sync), DS1, DS2
- At the owner's "merge and deploy", after both phones signed in with Google on the preview. `main` fast-forwarded to `design-ds2-components`; the course spec joins the hosted run.
- Hosted browser tests against production: 132 pass, 2 local-only skipped. `/design/` returns 404 in production. Live Principle 7 check: all 12 pass (build `mwf7x80d`).
- **Deploy guard:** `npm run deploy` and `npm run updates:live` refuse unless the folder is a clean `main` equal to `origin/main` (`scripts/ensure-clean-main.mjs`). Vercel uploads the working folder, and the live check had been started from the DS3 branch with DS3 uncommitted; it was stopped before the upload, and production never had it.

### Design system DS2: core components and the gallery (branch `design-ds2-components`, on DS1; not deployed)
- **Twelve components in `src/ui/`** (import from `@/ui`): Button and ButtonLink (primary, secondary, quiet, danger; 48 and 56 px; one disabled look; busy keeps its colour and refuses presses), IconButton (44 px, label required), AudioButton and SourceLabel (idle, loading, playing, unavailable, held until Check; the label on one line), ArabicText (letter to small, inline, copybook baseline, transliteration; owns its line height), Card (plain, inset, interactive), PageHeader (with an optional way back), StatusPill (nine states; Mastered in gold on its tint), ProgressBar (lesson and meter, mastery tone), Banner (info, warning, error; no toasts), EmptyState and Skeleton (still, one "Loading" for screen readers). Seven icons added to `src/ui/icons.tsx`.
- **The gallery at `/design/`**: every component in every state, in the device's light or dark setting, with Arabic samples taken from the course bank. No tab bar, no sign-in. **Production builds leave it out** (`VERCEL_ENV=production`); checked: the production export has no `/design/` files.
- **`Card` and `PageTitle` in every screen now come from `src/ui`.** Same markup: 14 screenshots of existing screens (WebKit, light and dark, lesson feedback included) are pixel-identical to DS1.
- **The style ratchet** (`npm run style`, in the build): one-off styles outside `src/ui` (arbitrary text sizes, retired radii, opacity-disabled, hand-built filled buttons, inline SVG) are counted per file against `scripts/design/style-baseline.json`. They can only fall: 215 in 19 files today.
- **Tokens:** dark `surface-sunk` raised from #110F0C to #2C2822 (the first was 1.03:1 against the page, so tracks and skeletons vanished); English type-scale line heights are now unitless (an absolute one made the Notes title 3 px taller around its Draft badge, caught by the screenshot comparison). Five contrast pairings added for the new components; 74 checked, all pass.
- **Tests:** `tests/e2e/design.spec.ts` (WebKit and Chromium, light and dark: sections present, fits, 44 px targets, axe, console; 56 section screenshots and 4 desktop focus/hover screenshots against committed baselines; the busy button); `tests/unit/design-ratchet.test.ts` (5: each rule, the design system's own classes ignored, a rise, a fall, the baseline matches the source).
- **Preview deployed 2026-11-13** at the owner's "merge and deploy", taken as preview first because merging also ships the unproven sign-in (owner chose "Preview first"): the whole stack (Course 1 M1, step 4 sign-in and sync, DS1, DS2) at https://arabic-learning-3m0gn6lfy-brightwaveai-7821s-projects.vercel.app (Vercel login). Production unchanged (`mwdznt5a`). Hosted browser tests (`layout lessons audio teaching study updates checkpoint course design`): 146 pass (68 WebKit, 78 Chromium), 6 skipped by design; a first Chromium run was lost to the machine's connection dropping (`ERR_INTERNET_DISCONNECTED`) and was run again. In WebKit: the sign-in screen shows first with no tabs, Continue with Google reaches accounts.google.com (no sign-in made), and `/design/` is there (a preview, not production).
### Design system DS1: foundations (branch `design-ds1-foundations`, on top of Course 1 step 4; not deployed)
- **The design package is approved** (owner, 2026-11-13). `docs/design-system.md` now governs tokens and components; `docs/design-package.md` keeps the audit and the plan (DS1–DS5); `design-brief.md` points to it and was corrected (five tabs, Course, the Arabic sizes in use, Amiri Quran not yet loaded).
- **New colour tokens:** `surface-sunk`, `accent-wash`, `mastery-wash`, `disabled-ink`, `correct-ink`, `wrong-ink`, in light and dark. Nothing uses the first four yet; components will (DS2).
- **Type scales as theme values:** `text-display`, `title`, `heading`, `body`, `small`, `caption` for English, and `text-ar-letter`, `ar-hero`, `ar-large`, `ar-medium`, `ar-small`, `quran` for Arabic. Defined only; screens move onto them in DS3–DS4.
- **A contrast check in the build** (`scripts/design/contrast.mjs`, `npm run contrast`): the 29 pairings in use, in both themes, against WCAG 2.2 AA, plus 3 exempt ones it reports but never fails. `tests/unit/design-contrast.test.ts` (8) shows it fails a too-light text, a missing token and the dark-mode bug below, and never fails an exempt pairing.
- **Fix (dark mode):** the check mark and cross in the feedback badge, the recap's readiness badge, the Stop recording button and the Review "Return" button drew white on a light colour (2.2:1 to 3.0:1). They now use `correct-ink`, `wrong-ink` and `accent-ink`. Light mode is unchanged.
- **One icon set:** the tab and rail icons, Play, Close, the clock, the lock and the Course chevron moved from inline SVG into `src/ui/icons.tsx`, with the same shapes and strokes.
### Course 1 step 4: Google sign-in and each person's own account (branch `course1-m4-google-sync`; not applied, not deployed)
- **The sign-in comes first, like a regular app** (owner, 2026-11-12). With the account service on, opening the app shows only "Sign in to Arabic Learning" and Continue with Google: no tabs, no profile form, on every address. Then, once: which profile on this phone is yours (or start a new one by name and minutes a day), with "Have a backup file? Restore it first"; or, on a new phone, Welcome back → Bring my progress here. Then Today. Settings keeps the signed-in account, Sync now and Sign out; signing out returns to the sign-in screen. If a sign-in can't be renewed during a lesson, the lesson carries on and the sign-in screen waits until the person leaves it ("Your sign-in ended…"). Tests not about accounts switch the screen off with a local-storage key.
- **Sign in with Google**. Supabase Auth's PKCE flow, written with `fetch` (`src/services/auth.ts`): no new dependency. The sign-in comes back to `/settings/`; the session refreshes itself, and a refused refresh signs the device out without touching study data.
- **Each account holds one profile.** Signed in, you choose which profile on this phone goes in, or start one by name; on a new phone the account's profile is **brought here** under the same id with all of its answers, settings, lesson runs and test attempts, and the next lesson (or the unfinished one) carries on.
- **Sync** (`src/services/sync.ts`): events go up in batches and leave the device's outbox only once the account holds them; documents go by version, newer wins; pulls come in order and are applied a page at a time. It runs on open, on coming back, when the connection returns, on each change of screen, every 5 minutes, and on Sync now; one at a time; a failure never stops studying.
- **Pending saves are visible:** "N saves waiting to go to your account" on Today and in Settings, with "they go when you're back online" while offline; "Everything is in your account · synced …" otherwise.
- **Two people on one phone:** signing in as another Google account puts that account's profile in front; each account syncs only its own profile, and a profile kept in one account can't be put in another.
- **An edit is always newer than what it edits** (`editVersion` for settings and lesson runs), so a phone whose clock is behind still finishes a run that another device started. Found by the two-device test.
- **Database** (`supabase/migrations/20261112200000_arabic_learning_accounts.sql`, **not applied**): learners, events, docs; row level security on every row by `auth.uid()`; see `supabase/README.md` for what a live test needs.
- **Local database version 2:** `links` (which profile is in which account, and where its sync stands) and `outbox`; the unused `syncQueue` is removed. Backups are unchanged (links are not in them); restoring a backup into a linked profile queues what it added.
- **Preview deployed 2026-11-12** at the owner's "Yes, preview deploy" (not production): build `mwe4ljuo` at https://arabic-learning-57lx7qcc1-brightwaveai-7821s-projects.vercel.app (Vercel login or share link). The two public Supabase values were added to Vercel's Preview environment. Hosted browser tests: 132 pass, 14 local-only skipped. In WebKit, its Account card shows "signed out" and Sign in with Google reaches `accounts.google.com`, returning through `brriajiqqbzyqjkxtotq.supabase.co/auth/v1/callback`; no real sign-in was made.
- **Sign-in screen preview deployed 2026-11-12** at the owner's "Yes, preview deploy" (not production; production stays `mwdznt5a`): build `mwedilkr` at https://arabic-learning-iffx83plc-brightwaveai-7821s-projects.vercel.app (Vercel login or share link). Hosted browser tests: 132 pass, 20 local-only skipped (the account tests among them). In WebKit, `/`, `/progress/` and `/path/` each show only the sign-in screen (no navigation), and Continue with Google reaches `accounts.google.com`, returning through the Supabase callback; no real sign-in was made.
- **Tests:** `cloud-accounts` (10, two users), `sync` (7: the import with history, settings and attempts; repeat and retry; offline then reconnect; recovery on a new device equal to the old one; two devices; two accounts on one device; backups), `account.spec` (9 × WebKit and Chromium: nothing before sign-in on any address, two people (one with a profile from before accounts), a backup restored on the sign-in screen, a new phone, offline then reconnect, an expired sign-in renewed, a sign-in that ends during a lesson, switching accounts, a cancelled sign-in). Mutation-checked: 4 schema weakenings, events not queued, and the outbox cleared before the account answered each fail tests.

### Course 1, Milestone 1: lesson resume, an actionable exit check, and the pilot phone layout (branch `course1-m1-resume-path`, not deployed)
- **Fix: a lesson left or reloaded part way keeps its retries and its score.** Before, a reopened lesson started from a saved position in content order, so a missed question still waiting to come back was dropped, and the recap counted only answers given since the reload (the audit saw 9 of 9 instead of 9 of 10). Now the player rebuilds the sitting by replaying the run's saved events through the same queue rules (`replayQueue`), and counts the recap over the whole run (`firstTryScore`). Exposures now save their step id. A run saved the old way still resumes: its teaching steps are filled in from `stepIndex`, and a retry the old player had already lost stays lost. A run whose last answer was saved but never finished is finished on reopening.
- **The end of a lesson says whether you're ready to move on.** "Ready for the next lesson", or "Not ready to move on yet", with what to practise: the skills (by their "I can…" objective) and the letters or words still short of Familiar. Two routes: **Practise these** (targeted practice, `&part=practice`) and **Take the check again** (the exit check alone, `&part=recheck`, a lesson run of its own, resumable). Readiness is the next lesson's own gate (`lessonReadiness`, `src/domain/readiness.ts`); no rule changed.
- **Targeted practice** (`targetedPractice`): steps for the items still short and the targets of missed exit questions, from this lesson (never its exit questions) and lessons already seen, as many per item as the Familiar rule still needs (at least two; at most 12 steps), never the same step twice in a row. Saved as practice; it counts as evidence like any review.
- **Today:** the lesson card shows Start or **Resume**, the unit and lesson number, what the lesson teaches (its "I can…" lines) and about how long it takes. A lesson that has been through its check but isn't ready shows what to practise, with Practise these / Take the check again, instead of the whole lesson again.
- **Course** (was Path; still `/path/`): the current unit opens at the top as a path of lessons ("You are here", "Up next"), with a progress bar; finished units and later units are folded into one line each ("8 of 8 lessons familiar", "7 lessons · opens after …"). Only the first locked lesson explains why.
- **Pilot layout on F1.L01 and F2.L01** (`PILOT_LESSONS`, `src/features/lesson/parts.tsx`): a Learn → Practice → Check strip under the progress bar; explanations with the rule in larger type, the Arabic as a **worked example** on the copybook line with a large "Hear it" button, and each example on its own card; and a **warm-up**: up to two steps from earlier lessons for what the lesson recycles, only for items the learner has already answered, placed where Practice begins and labelled "Warm-up from …". F1.L01 has none (nothing comes before it).
- **A missed question shows "Once more: you missed this one earlier"** when it comes back.
- **Arabic inside English lines** (lesson titles, "I can…" lines) is set right to left in the Arabic font, a size up (`components/Mixed.tsx`), so "ن ي, kasra and ḍamma" keeps its comma in place and بَ تَ ثَ keeps readable harakat.
- **Lint ignores `.preview/`**, the copy `./start.sh preview` makes; before, any check run after a preview failed on it.
- **Data:** `ExposureEvent.stepId?`, `SessionRow.part?` ('recheck') and `SessionRow.warmup?`; backups accept them, and older backups still restore. No database version change.
- **Tests:** `tests/unit/lesson-resume.test.ts` (12): the audit sequence, replay equal to an uninterrupted sitting after every saved step, the same through IndexedDB with a reload, an old-format run, backups old and new, a missed exit check → targeted practice → recheck → next lesson open, a missed practice question → practice alone opens it, and warm-ups. Mutation-checked: a replay that forgets wrong answers fails 5 of them. `tests/e2e/course.spec.ts` (4, WebKit and Chromium, phone size): the reload sequence ending at 9 of 10, the missed-exit route through Today, practice and recheck to the next lesson, and both pilot lessons with layout and accessibility checks. `study`, `layout` and `checkpoint` specs updated for the new recap, Resume and Course.
- Checks (`npm run check`): 228 unit and 148 browser tests pass.
- **Preview deployed 2026-11-12** at the owner's "Yes, preview deploy" (not production; production stays `mwdznt5a`): build `mwe16hng` at https://arabic-learning-rcy26yok2-brightwaveai-7821s-projects.vercel.app, behind Vercel Authentication. Hosted browser tests against it (`layout lessons audio teaching study updates checkpoint course`, through the Trusted Sources header): 132 pass, 2 local-only skipped. `playwright.config.ts` sends that header when `E2E_BASE_URL` and `VERCEL_OIDC_TOKEN` are set. The live Principle 7 check was not run: it publishes to production. Not yet tried on a physical phone.

### M9 content, batch 6: Unit 1 lessons L01–L04 and L06 (deployed 2026-11-12)
- **U01.L01**, greeting and reply: وَعَلَيْكُمُ السَّلَامُ, كَيْفَ حَالُكَ / حَالُكِ؟, بِخَيْرٍ, أَهْلًا وَسَهْلًا and أَهْلًا بِكَ / بِكِ, with two short dialogues: 25 steps.
- **U01.L02**, my name is…: اسْمٌ, اسْمِي, مَا اسْمُكَ / اسْمُكِ؟, وَأَنْتَ / وَأَنْتِ؟, تَشَرَّفْنَا, and noticing the endings -ī, -ka, -ki: 24 steps.
- **U01.L03**, pronouns and sentences with no “is”: أَنَا, أَنْتَ / أَنْتِ, هُوَ / هِيَ, هُنَا: 22 steps.
- **U01.L04**, professions for a man and a woman (طَالِبٌ, مُدَرِّسٌ, طَبِيبٌ, مُهَنْدِسٌ), the feminine with ة, and tanwīn meaning “a”: 23 steps.
- **U01.L06**, yes/no questions with هَلْ, نَعَمْ and لَا, and the numbers 1–5, with the unit's six-turn introduction dialogue: 30 steps.
- **Unit 1 now runs L01 to L06**; the pilot L05 (countries) moved to fifth place and recycles the L03 pronouns.
- **Banks:** 26 new items (12 words, 9 phrases, 5 numbers) and 5 grammar points (`g.possessive.notice`, `g.verbless`, `g.feminine`, `g.indefinite`, `g.hal`). Every new item has a Learn or explain card before it is tested, and at least 3 graded steps.
- **Audio:** 288 new clips (96 texts in 3 voices). The Qur'an guard refused هُوَ خَالِدٌ (a run of Qur'anic words); the exit question that used it now asks for أَنَا هُنَا. No new refusals remain.
- **Tests:** the checkpoint browser tests now expect U01.L01, not L05, to open when the checkpoint is passed.
- Checks (`npm run check`): 216 unit and 140 browser tests pass.
- **Deployed 2026-11-12** at the owner's "Yes, merge and deploy": 30 lessons live, all six of Unit 1. Hosted browser tests 123 pass (2 local-only skipped); the live Principle 7 update check passed all 12 checks.

### The checkpoint screen: the Foundations checkpoint can be taken, and passing it opens Unit 1 (deployed 2026-11-12)
- **`/checkpoint/?id=L1.F4.CP`:** what the test covers and the pass marks, then the questions, then the result by area (letters and their sounds, letters inside words, reading with all the marks, long and short vowels) with what to practise for any area short of its mark.
- **The test runs in the player's new test mode:** no feedback until the end, no repeats, "Next" instead of Check, "Question n of 47", and the tab bar hidden (focus mode). Leaving keeps the attempt; it carries on from the next question.
- **47 questions**, drawn fresh each attempt from F1–F4 (avoiding the last attempt's questions where it can), so every area allows one slip. A fail waits 24 hours; a pass is final.
- **Today** offers the checkpoint after reviews, before the next lesson ("Ready for the test"), and names the retake time after a fail, whatever it offers next. **Path** shows the checkpoint under F4: locked, open, in progress, not yet (with the score and retake time) or passed.
- **The checkpoint is attached to F4**, so Unit 1 opens only after it is passed (the Foundations gate, curriculum 05 § 4.3).
- **Engine:** `assessmentState` (locked, open, in progress, wait, passed) and `passedAssessmentIds`; Today's next step gains "assessment". **Service:** `prepareAttempt` and `finishAttempt` (`src/services/assessment.ts`). Attempts were already in the database and in backups.
- **Content schema:** a test can have a `title` and an `intro`.
- **Fix (found by the new browser test):** the tab bar covered the player's button on the checkpoint page; `/checkpoint` now runs in focus mode like lessons.
- **Tests:** 3 engine tests (written first; each failed before the code), 3 service tests on an in-memory database, and 2 browser tests in both browsers. The browser tests restore a full Foundations history from a backup, take the checkpoint (leave and resume, one slip and still pass), and fail it (what to practise, the retake time, Unit 1 still locked). Mutation-checked: a pass not being final, the test after the next lesson, and re-scoring a finished attempt each fail a test.
- Checks (`npm run check`): 216 unit and 130 browser tests pass.
- **Deployed 2026-11-12** at the owner's "Yes, merge and deploy". The checkpoint spec is now in the hosted run (`e2e:hosted`): hosted browser tests 114 pass (2 local-only skipped), including both checkpoint tests in WebKit and Chromium against the live site; the live Principle 7 update check passed all 12 checks.

### M9 content, batch 5: Foundations F4.L01–L04 and the checkpoint content (deployed 2026-11-12)
- **F4.L01**, reading whole words: the three kinds of syllable (short, long, closed), then words of two to four syllables read whole: 15 steps.
- **F4.L02**, everyday phrases I: السَّلَامُ عَلَيْكُمْ, بِسْمِ اللّٰهِ, الْحَمْدُ لِلّٰهِ, شُكْرًا, عَفْوًا, with what each means and when to say it: 5 Learn cards, 19 steps.
- **F4.L03**, everyday phrases II (إِنْ شَاءَ اللّٰهُ, مِنْ فَضْلِكَ / مِنْ فَضْلِكِ, مَعَ السَّلَامَةِ) and the digits ٠–٩: 3 Learn cards, 22 steps.
- **F4.L04**, reading 3–4-word phrases in one breath: al- after another word, a final long vowel said short before al- (فِي الْبَيْتِ = fil-bayti), and stopping in pausal form. Requires F2.L07: 16 steps.
- **Banks:** 8 phrases (the first since U01.L05) and 3 points (syllables, the digits, linking and stopping).
- **The Foundations checkpoint (`L1.F4.CP`) is written but not attached to F4.** The app can draw and score it, but has no screen to take it. Attached, it would lock Unit 1 for everyone. It draws 28 items fresh each time from F1–F4, in the four areas of the Foundations gate (letters ≥ 95%, forms ≥ 90%, reading ≥ 90%, vowel length ≥ 85%); every row fills from its pool.
- **`arabic.mjs`:** the grammar lint read لِلّٰهِ (lillāh) as li- plus ال before ه and asked for a sukūn. The name of Allah after li- is now exempt; li- plus the article still needs its sukūn (لِلبَيْتِ is still flagged). The new test failed first.
- **Audio:** 99 new clips. بِسْمِ اللّٰهِ, الْحَمْدُ لِلّٰهِ and إِنْ شَاءَ اللّٰهُ match runs of Qur'anic words, so the guard gives them no generated voice; the phone's own Arabic voice reads them unless a recording is added. A practice phrase that matched 17:1 (إِلَى الْمَسْجِدِ) was swapped for إِلَى الْمَدْرَسَةِ.
- **Tests:** the audio tests name the three formulas as expected refusals, so any other Qur'anic run in content still fails (the unit test would have caught إِلَى الْمَسْجِدِ). The Review tests found F2.L07 by a heading containing "Reading", which two F4 titles now share; they use "sun and moon letters".
- Checks (`npm run check`): 212 unit tests pass. Browser tests: 118 pass in the full run; the 8 that failed (the tests above) pass after the fix, 26 of 26 on the same build.
- **Deployed 2026-11-12** at the owner's "Yes, merge and deploy": 25 lessons live. Hosted browser tests 110 pass (2 local-only skipped); the live Principle 7 update check passed all 12 checks.

### The review gate is suspended: every lesson is open (owner, 2026-11-12; deployed the same day)
- **All 21 lessons are in the learner build:** F1, F2, F3 and U01.L05, with 31 letters, 21 points and 9 words. Lessons still open one after another as each becomes familiar.
- `REVIEW_GATE` in `src/lib/review-rules.mjs` (false) is the one switch. The build passes it to the bundler; with it off, any lesson that isn't `retired` is playable. The build report still lists what isn't approved, so Review keeps working if wanted.
- The app no longer mentions a teacher's approval while the gate is off: the Path heading, the "not open yet" notice, and the draft preview card in Settings (the preview page itself stays). The voice samples now play in Settings.
- **Fix (found by the accessibility check):** locked lessons on the Path were drawn faded, which failed the contrast check (38 elements) now that many are listed. They keep their dashed border, without the fading.
- **Tests:** the bundler's gate tests still run with the gate on; two new unit tests cover the gate off and the shipped setting (each mutation-checked: turning the gate back on, or breaking the gate-off rule, fails a test). New browser test: after a perfect F1.L01, Today offers F1.L02 and it plays. The Notes test now expects every letter, point, word and lesson for learners.
- Checks (`npm run check`): 209 unit and 118 browser tests pass.
- **Deployed 2026-11-12** at the owner's request ("Let's start bringing it out on the front end"): hosted browser tests 102 pass (2 local-only skipped), including F1.L02 opening after a perfect F1.L01 on the live site; the live Principle 7 update check passed all 12 checks.

### M9 content, batch 4: Foundations F3.L01–L05, articulation (drafts for review; deployed 2026-11-12)
- **F3.L01**, the six throat letters in three pairs (ء ه · ع ح · غ خ), heard in real word pairs such as حَالٌ / خَالٌ and عَيْنٌ / أَيْنَ: 17 steps.
- **F3.L02**, heavy and light (ص/س · ض/د · ط/ت · ظ/ذ), and how a heavy letter darkens its vowel (سَارَ / صَارَ): 17 steps.
- **F3.L03**, ق from ك (قَلْبٌ / كَلْبٌ) and from غ, and ث ذ ظ with the tongue between the teeth: 18 steps.
- **F3.L04**, the tapped ر, a clear ل, and holding doubled letters (حَمَامٌ / حَمَّامٌ). Requires F2.L03: 16 steps.
- **F3.L05**, keeping vowel length at speed (عَلَمٌ / عَالَمٌ), up to two-word phrases. Requires F2.L02: 16 steps.
- The first `minimal_pair` and `shadow` steps in the course, so the sound remediation loop (minimal pair, then shadow, then read aloud) now has material for the F1 error tags it reuses.
- **Banks:** 6 articulation points, each with a full explanation, a table and *Watch out*. All drafts. Two Arabic names are left for the reviewer (vowel length) or flagged as possibly unfamiliar (اللثوية).
- Each lesson's note lists every pair with its glosses. The pairs are real words; the models are generated voices, so the notes ask the reviewer to listen that each voice keeps them apart. Pronunciation only, no Tajweed rules. The articulation diagrams the syllabus mentions are not drawn.
- **Audio:** 234 new clips (78 texts × 3 voices); all 356 spoken texts have all 3 voices.
- Checks (`npm run check`): 207 unit and 116 browser tests pass; all 21 lessons play end to end in both browsers.
- **Deployed 2026-11-12** at the owner's "Yes, merge and deploy": hosted browser tests 100 pass (2 local-only skipped); the live Principle 7 update check passed all 12 checks; Review on the live site (read-only, WebKit) shows 77 of 77 items to decide, with no card faults at phone or desktop width and no decision sent.

### M9 content, batch 3: Foundations F2.L01–L06 (drafts for review; deployed 2026-11-11)
- **F2.L01**, sukūn and closed syllables, with the glides ay and aw (مِنْ، بَيْنَ، فَوْقَ): 16 steps.
- **F2.L02**, long vowels ā ī ū, short against long by ear, and wāw/yā' as vowel or consonant: 19 steps.
- **F2.L03**, shadda, through pairs that differ only by it (دَرَسَ / دَرَّسَ، كَسَرَ / كَسَّرَ): 16 steps.
- **F2.L04**, tanwīn -un -an -in, and the extra alif of -an: 15 steps.
- **F2.L05**, ة ى and final ه: reading ة as -at, and -ah at a stop; 2 Learn cards, 19 steps.
- **F2.L06**, hamza on its seats (أ إ ؤ ئ ء) and آ, read only (seat spelling comes later): 1 Learn card, 19 steps.
- **Banks:** 6 points (sukūn, long vowels, shadda, tanwīn, tā' marbūṭa, hamza), each with a full explanation, a table and *Watch out*; 3 letters (ة ى ء). All drafts. F2.L07's sun-letter point now builds on shadda, and its pausal point on tanwīn and ة. F2.L07's `order` corrected to 7.
- Words come with no new vocabulary targets; each lesson's note lists them with glosses for review.
- **Audio:** 300 new clips (100 texts × 3 voices); all 278 spoken texts have all 3 voices.
- **Fix (found by the check):** in WebKit at phone width, an explain example with a long word (سَيَّارَةٌ) pushed its audio label 12 px off-screen. The Arabic and its audio no longer shrink; the English beside them wraps instead (explain examples, and a word's plural on its Learn card). The lesson test failed before the fix.
- **Review test:** it opens every item's sections at once instead of clicking ~270 one by one, and allows time in proportion to the queue (66 items now). It had timed out at 60 s.
- Checks (`npm run check`): 207 unit and 106 browser tests pass; all 16 lessons play end to end in both browsers.
- **Deployed 2026-11-11** at the owner's "Yes, merge and deploy". The first hosted run was cut short when the Mac lost its connection (20 failures, all `ERR_INTERNET_DISCONNECTED` or DNS). The rerun: 89 of 90 pass (2 local-only skipped). The one failure was a race in the backup test: it opened Settings while "Done" was still on its way to Today. The test now waits for Today; the study tests then passed 30 of 30 against the live site and 10 of 10 locally. The live Principle 7 update check passed all 12 checks. Review on the live site (read-only, WebKit): 66 of 66 items to decide, no card faults at phone or desktop width, no decision sent.

### M9 content, batch 2: Foundations F1.L05–L08 (drafts for the teacher; deployed 2026-11-11)
- **F1.L05**, ج ح خ and س ش, told apart by their dots, with ḥā'/khā' listening: 5 Learn cards, 26 steps.
- **F1.L06**, ص ض ط ظ, the heavy letters, each heard beside its light partner (س د ت ذ): 4 Learn cards, 27 steps.
- **F1.L07**, ع غ ف ق at the start, middle and end of a word, and the shape لا: 4 Learn cards, 30 steps.
- **F1.L08**, ك ل م ه, the alphabet order, and a mixed review of look-alike letters: 4 Learn cards, 31 steps. Requires F1.L01–L07 (curriculum 04).
- **Banks:** the last 17 letters, so all 28 are in, each with forms, articulation and contrasts. 2 script points: lām-alif (لا) and the alphabet order, each with a full explanation, a table and *Watch out*. All drafts.
- Reading words are short-vowel past-tense verbs using only letters already taught. Each lesson's note lists them with their glosses for the teacher; the lām-alif point's Arabic name is left blank for him to supply, and the L07 note offers to move لا after ل.
- **Audio:** 285 new clips (95 texts × 3 voices); all 178 spoken texts have all 3 voices.
- Checks (`npm run check`): 207 unit and 94 browser tests pass; every lesson plays end to end in both browsers. A lesson with a missing Learn card was planted and refused (`taught_before_tested`).
- **Deployed 2026-11-11** at the owner's "Yes, merge and deploy": hosted browser tests 78 pass (2 local-only skipped); the live Principle 7 update check passed all 12 checks; Review on the live site (read-only, WebKit) shows 51 of 51 items to decide, with no card faults at phone or desktop width and no decision sent.

### M9 content, batch 1: Foundations F1.L02–L04 (drafts for the teacher; deployed 2026-11-11)
- **F1.L02**, ن ي with kasra and ḍamma: 2 Learn cards, short-vowel explanation, 14 steps.
- **F1.L03**, joining (start, middle and end forms of ب ت ث ن ي): read through real short-vowel words (نَبَتَ، ثَبَتَ، يَثِبُ), 12 steps.
- **F1.L04**, د ذ ر ز و (the letters that never join forward): 5 Learn cards, 17 steps.
- **Banks:** 7 letters (ن ي د ذ ر ز و) with forms, articulation and contrasts. 3 grammar points (short vowels, letter forms, non-connectors), each with a full explanation, a table and *Watch out*. All drafts.
- **Audio:** 105 new clips (35 texts × 3 voices); every spoken text now has all 3.
- Removed transliteration from 7 graded reading prompts, where it gave the answer away.
- **Review** shows an item's notes. The first is a note on دَبَرَ (no gloss given; for the teacher to check).
- Tests now follow the content: every lesson plays end to end in both browsers; the Review queue size is computed.
- `npm run updates:live` waits until the live build has been steady for 5 reads before testing, and prints the build each copy shows. One run had raced Vercel's alias switch-over.

### M8: start studying (deployed 2026-11-11)
- Pulled Ustadh Yassin's approval of L1.F1.L01, the first learner lesson (`npm run reviews:pull`: review records only).
- **Profiles:** "Who's studying on this phone?" on first open (a name and minutes a day), or restore from a backup. The current profile is kept on the device; Settings switches profiles or adds one.
- **Study mode:** approved lessons save every answer through the M4 store and resume where they were left. Locked lessons say why.
- **Today:** due reviews first, then the next lesson, then "done for now" with the next review time, plus days in a row.
- **Path:** units and lessons with status and lock reasons. Lessons awaiting review are counted per unit.
- **Practice** (`/practice/`): the due reviews within the daily goal, built by the engine, played in the lesson player in focus mode, saved as a review run.
- **Progress:** days of study, days in a row, lessons familiar and mastered, items by mastery level.
- **Settings:** your name, daily goal, other people on the device, and Backup (save a file; restore, add-only, also on first run).
- `src/features/learner/view.ts`: the pure view behind these screens, with the learner's local day.
- Tests (`npm run check`: 207 unit, 80 browser): 5 learner-view unit tests; 5 study browser tests in both browsers (first run, saved lesson, resume, practice ten days later, backup restored onto a new phone, unapproved lesson refused). 5 rules mutation-checked. The Review and Notes tests now follow the approval state.

### Fix: the Review card layout (2026-11-11, owner's screenshot; deployed the same day)
- A grammar point's table was drawn field by field: a stray "rows" label, letter groups run together, Play buttons spilling out of the card, and English and Arabic overlapping. Review now shows the table and the full explanation exactly as learners see them under "More".
- Each Arabic line in Review stacks: the Arabic, then its meaning and the voices, wrapping as needed. Long tags break.
- An English note that names an Arabic letter ("ش is a sun letter…") is shown as English, not right to left.
- Arabic-letter table cells use the Arabic font, right to left, spaced out (for learners too).
- **Steps in Review mark the right option** ("✓ This is the right answer"), and the answer is shown as that option's text, not its hidden id.
- New check in the Review browser test, at phone and desktop width: nothing may stick out of an item's card, and no Arabic may overlap other text. It fails on the old card.

### M7b: the teaching layer (curriculum 05 § 9, T1–T6, approved 2026-11-11; deployed 2026-11-11)
- **Learn cards** (`learn` step): a new word, phrase or letter is met before its first exercise, drawn from its bank item. Letters show their four forms, how the sound is made, and the letters they're confused with. Words show gender and the feminine form. Each card has audio in the learner's voice.
- **"More"** under explain cards: the full explanation, a table with audio, and *Watch out*. `GrammarMore` with `reteachTag` opens straight to the matching *Watch out* for re-teaching (T6; wired into remediation screens in M10).
- **Lesson summary** on the end screen: "You can now…" and the lesson's new items.
- **Notes** (`/notes/`, a new tab): letters, grammar, words and lesson summaries. Learners see approved content only; `?mode=preview` shows the drafts, linked from the draft preview page.
- **Build check `taught_before_tested`** (23 codes in all).
- **The engine:** teaching steps are one shared set (explain, dialogue, learn), never graded and never in an exit check.
- **Pilots:** F1.L01 gains 4 Learn cards and U01.L05 gains 9, which fixes Syria and Pakistan, previously tested before they were taught. The 4 grammar points gain full explanations (about 100 words each), tables made of Arabic the lessons already use, and *Watch out* notes, all drafts for the teacher. One new clip, the pausal كِتَابْ, in 3 voices.
- **Schema:** `learn` step type; `explanation.table` is now `{head, rows}` with text or ArabicText cells.
- **Tests:** 11 teaching unit tests (8 rules mutation-checked); `npm run check`: 201 unit tests, 70 browser tests. 5 new browser tests (Learn cards, More, summary, Notes), with layout and accessibility checks. Found and fixed: the draft Notes page scrolled sideways on a phone.

### Hosting (2026-11-11)
- First deploy: https://arabic-learning-three.vercel.app (Vercel project `arabic-learning`, deployed from the CLI).
- `.vercelignore` (never upload textbooks, secrets or local files); `npm run deploy`, `npm run e2e:hosted`, and `npm run updates:live` (the Principle 7 check with a real second deploy, in WebKit).
- The `arabic_learning` migration is applied and exposed on Personal Projects.
- The audio tests accept 206 (Vercel serves media in byte ranges).

### M7 (branch `m7-teacher-review`)
- Migration `supabase/migrations/20261110230000_arabic_learning_reviews.sql` (written and tested, **not applied**): schema `arabic_learning`, `teacher_codes` (hash only), and `content_reviews`, which is append-only. The functions are `whoami`, `submit_reviews` and `my_reviews`. Row level security is forced, and no function runs as definer. `supabase/README.md` has the apply steps.
- **Review screen** (`/review/`, plus a fifth tab on a device holding a teacher code):
  - items grouped by lesson, with large Arabic, the English, transliteration, the 3 voices, flags, sources and where each item is used;
  - every step of a lesson;
  - Approve, Approve with edit, or Return (a note is required); 'approve the rest of this lesson' leaves flagged items out;
  - a decision shows as saved only after the database answers.
- **Teacher link** `/review/#teacher=<code>`: the code is kept on that device and removed from the address bar.
- `npm run teacher:code` writes the link to `.teacher-codes/` (gitignored) and prints only the SQL that registers the code's hash.
- `npm run reviews:pull` reads decisions with the owner's CLI login and applies them:
  - the newest decision per item counts;
  - only to items unchanged since review (`reviewHash`);
  - bulk approvals never cover flagged items;
  - the content is checked after each decision;
  - it is idempotent through `review.decisionId`.

  It shows the diff and never commits.
- `src/lib/review-rules.mjs`: the blocker and editable-field rules, shared by the bundler, the pull and the app.
- The draft bundle carries a `reviewHash` per lesson, step and bank item. A lesson's hash covers its steps.
- `vercel.json`: `connect-src` allows the Supabase project.
- Tests: 12 schema tests on PGlite; 13 pull tests; 4 queue tests; 7 Review browser tests in WebKit and Chromium, against a stand-in API running the real migration, including the full loop from browser to pull to learner build. 19 guarantees mutation-checked.

### M6 (branch `m6-audio`)
- `scripts/gen-audio.mjs` with a Google Cloud Text-to-Speech adapter:
  - `--voices` lists the voices.
  - `--samples` builds a blind comparison of 10 words in 3 voices (`audio-samples/`, not committed).
  - `--offer-voices` offers the 3 sample voices to learners, in the blind order A, B, C.
  - `--dry-run` shows what a run would make.
  - With no flag it makes every missing clip in every voice; `--prune` removes unused files.
  - The manifest is saved after every clip.
- `content/audio/audio.manifest.json` (schema 2) and `public/audio/` hold 141 pilot clips: 47 texts in each of 3 voices (1.4 MB). A schema-1 manifest is read as schema 2.
- **Each learner chooses their voice** in Settings and on the draft preview page, with a sample of each voice. Voice A plays until they choose.
- Build checks `audio_manifest`, `audio_file_missing`, `audio_file_hash` and `quran_tts` (22 codes in all). Clips are attached to the bundles by text hash, one per voice, along with the list of voices.
- Qur'an guard (`scripts/audio/quran-guard.mjs`) and `foldForQuranMatch` in `arabic.mjs`.
- Playback chain (`src/features/audio/playback.ts`) and a source label under every Play button.
- Play buttons on explain examples and on the right answer in feedback.
- On graded steps, the prompt's audio now plays only after Check.
- Speaking practice (`SpeakPractice.tsx`, `recorder.ts`): record, play mine, model then mine, then self-rate. Nothing is uploaded.
- Tests: 33 unit tests (14 rules mutation-checked), 161 in all; `tests/e2e/audio.spec.ts` (46 browser tests in all); Chromium runs with a fake microphone.

### M5 (branch `m5-lesson-player`)
- Three draft pilot lessons (F1.L01, F2.L07, U01.L05) and their letter, grammar and vocabulary items.
- The lesson player (`src/features/lesson/`) and step components (`src/features/steps/`), with the copybook baseline under Arabic.
- `/preview/` and `/lesson/?id=…&mode=preview`; Settings links to the draft preview.
- `PreviewSink` and `StoreSink`.
- Device-voice playback as a stopgap until M6.
- Tests: lesson playability unit tests; end-to-end lesson tests in WebKit and Chromium at phone size.

### M4 (branch `m4-storage`)
- Storage: Dexie database (profiles, settings, events, sessions, attempts, packs, sync queue) with typed storage errors.
- `ProgressStore`: profiles and settings, runs with resume, transactional answers and exposures (idempotent by event id), live projection kept equal to a full rebuild.
- Backup: versioned export; validated, add-only, single-transaction import.
- Engine: `applyEvent` (incremental replay).
- Tests: 15 storage tests (121 unit tests in all).

### Curriculum: third source (2026-11-10)
- Analysed *Durūs al-Lughah al-ʿArabiyyah* Book 1 (adult Madinah course, 23 lessons). Added cited notes `source-notes/DUR1_*.md` and `curriculum/09-durus-comparison.md`. Proposed changes P1–P6.
- Applied P1, P2, P3 and P5 (owner approved): syllabus Units 4, 11 and 12; lesson rows (core 92); progression maps; coverage matrix (90 rows); schema `DUR1`, `declension` and `pluralDeclension`; validator code `diptote_tanwin` with a test.

### M3 (branch `m3-domain-engine`)
- Learning engine `src/domain/`: grading, the FSRS adapter, memory replay from events, mastery states 0–5, exit check, gating with lock reasons, review-debt cap, assessments (blueprint draw and scoring, area floors, retakes), remediation packs, review sessions, retention checks, the next action, weakest objectives.
- `src/lib/random.ts`: seeded randomness (the engine never calls `Math.random`).
- Schema: `Step.role: "exit"`, `blueprint[].area`, `passRule.areaFloors`.
- Tests: 44 scenario tests (105 unit tests in all); parameter mutation check.

### M2 (branch `m2-content-pipeline`)
- Content pipeline:
  - `content/` with schema v0.2, banks and unit files.
  - `scripts/content/` with the validator, the bundles and the export scan.
  - `npm run content`, `npm run content:check`; `npm run build` now runs content, then the app, then the scan.
- `src/lib/arabic.mjs`: the one Arabic module (harakat completeness, spelling lint, grading comparison, Qur'an word splitting).
- Tanzil Uthmani text added, unchanged and checksummed.
- Tests: 61 unit tests (Arabic rules; a planted fault for each of the 17 validator error codes; bundles; scan).

### v0.0.1 (M1, branch `m1-scaffold`)
- App shell: a Next.js 16.4.6 static export with four tabs (Today, Path, Progress, Settings), design tokens, and self-hosted fonts.
- Always current: the build id, an uncached `/version.json`, a reload once on return to the front, held during a session or typed input, and no service worker.
- Tests: Vitest unit tests; Playwright layout, accessibility and update tests in WebKit and Chromium.
- `./start.sh` modes: run, preview, test.

### Planning

- 2026-11-10: Level 1 curriculum architecture written; owner approved its shape.
- 2026-11-10: Recorded owner decisions on teacher review, TTS audio, adult learners, and the first build's scope.
- 2026-11-10: Drafted the app plan: requirements, architecture, data model, security, design brief, decision log, risk register, QA checklist, UAT plan, backlog, project status. No application code yet.
- 2026-11-10: M0. Owner approved the plan; folder renamed to `arabic-learning`; private GitHub repo created; `start.sh` + placeholder on port 3037; Forge Portal wiring on branch `feat/register-arabic-learning` (awaiting live reload).
- 2026-11-10: M0 complete. Wiring applied to the live portal, launcher agent reloaded, and the app launched from the real portal card.
