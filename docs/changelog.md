# Changelog — Arabic Learning

## Unreleased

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
