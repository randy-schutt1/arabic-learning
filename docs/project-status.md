# Project Status — Arabic Learning

**Current phase:** app planning (pre-code)
**Overall status:** plan drafted, awaiting owner approval
**Last updated:** 2026-11-10

## Completed
- Source analysis of ABY1.1 and MAR1, with page citations (`docs/curriculum/source-notes/`)
- Level 1 curriculum architecture. Its shape was **approved by the owner on 2026-11-10**.
- Owner decisions recorded: a teacher is available; TTS drafts first; adults only; first build is Foundations + Unit 1; rename the folder to `arabic-learning`; sync in v0.1; compare cloud TTS voices
- App plan drafted: requirements, architecture, data model, security, design brief, decision log, risks, QA, UAT, backlog

## Open items (blocking build start)
- Owner approval of this plan
- Open decisions are mostly answered ([requirements § 9](requirements.md#9-owner-decisions-on-the-open-questions-2026-11-10)). The Qur'an translation is still open, but it is not needed until U01.QB.

## Build steps (once approved)
Each milestone ends with a commit on a feature branch, plus checks. Merging to `main` and publishing happen only when the owner asks.

| # | Milestone | Done when |
|---|---|---|
| M0 | Housekeeping: rename the folder (if approved), create the GitHub repo, write `start.sh`, add the Forge Portal launcher entry (port 3037) and card | `./start.sh` serves a placeholder; the portal card launches it |
| M1 | Scaffold: Next 16 static export, Tailwind, fonts, the keep-current module and `/version.json`, the tab shell | Phone-size layout test passes; the Principle 7 update test passes locally in WebKit |
| M2 | Content pipeline: copy the schema and validators into `scripts/`; prerequisite closure, tashkil check, grammar lint, Tanzil check, separate draft and approved bundles, bundle scan | Bad fixtures fail the build; good fixtures pass |
| M3 | Domain engine: grading through `lib/arabic.ts`, the ts-fsrs adapter, mastery states, gating, remediation, blueprint draws | Unit tests and scenario fixtures cover each rule in curriculum 05 § 4–6 |
| M4 | Storage and services: Dexie schema, transactional `submitAnswer`, projection rebuild, export/import | Rebuild-from-events equals the live projections; an import that fails changes nothing |
| M5 | Lesson player plus the step components needed by **3 pilot lessons** (F1.L01, F2.L07, U01.L05) | The pilot lessons play end to end at phone size |
| M6 | Audio: `gen-audio.mjs` (TTS), the manifest, the playback chain, source labels, recording and self-check | Pilot audio generated; Qur'an never goes to TTS (tested) |
| M7 | Teacher review: the Review screen, the teacher code, the `content_reviews` table, `reviews-pull.mjs` | **The teacher approves the 3 pilot lessons** on their own device; the pull, commit and build show them as approved |
| M8 | Sync: the passphrase profile, the `arabic_learning` migration (owner's yes), the event sync, settings documents | Phone and Mac share progress; repeated sync is idempotent |
| M9 | Content production: the remaining 28 lessons, the Foundations checkpoint and the Unit 1 test, in batches → teacher review | All 31 lessons and 2 assessments approved |
| M10 | Today, Path and Progress screens; remediation UI; review session | All of the UAT passes |
| M11 | Release: QA checklist, UAT with the owner, deploy (owner's yes), live Principle 7 check, portfolio status set to MVP | Definition of Done in the build standard is met |

## Blockers
- None technical. Waiting on the owner's approval and the open decisions.

## Next action
- The owner approves the plan, which starts M0 (rename, repo, `start.sh`, Forge wiring).
