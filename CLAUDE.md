# CLAUDE.md — Arabic Learning

These are the operating rules for AI-assisted work in this project. The workspace and `apps/` rules in the parent `CLAUDE.md` files still apply.

## Mission
This is a private, mobile-first, mastery-based MSA course for adult family members, building toward Qur'anic Arabic. **What is taught** is governed by `docs/curriculum/` (shape approved by the owner on 2026-11-10). **How the app works** is governed by `docs/requirements.md` and `docs/architecture.md`.

## Priority order
1. Accuracy of Arabic and Islamic content
2. Learning effectiveness (honest mastery, spaced review)
3. Simplicity
4. Reliability (no lost progress)
5. Speed of use
6. Visual polish

## Content rules (highest priority)
- **Never write Arabic, a Qur'anic citation, a translation or a gloss from memory and present it as approved.** New content stays `review.status: "draft"` unless someone approves it in Review; never mark it approved yourself. **The review gate is suspended (owner, 2026-11-12):** every lesson that passes the build checks reaches the learners, approved or not (`REVIEW_GATE` in `src/lib/review-rules.mjs`). There is no teacher; the owner and his wife report problems themselves, so accuracy rests on the build checks and on writing carefully, and uncertain Arabic still gets a `review.notes`. The learner build includes only approved items.
- Qur'anic text is taken **only** from the committed Tanzil file, never typed by hand, never spoken by TTS, and always credited.
- Harakat are part of the spelling. Do not strip, normalise or re-encode Arabic except through `src/lib/arabic.mjs`, the **only** Arabic comparison module (plain JS so build scripts and the app share it).
- Do not reproduce textbook passages, dialogues, exercises, images or audio. `docs/curriculum/source-notes/` and the PDFs never reach the app bundle.
- Tajweed is a separate optional track. Never put Tajweed rules into core objectives or core grading.

## Engineering rules
- The learning rules in `src/domain` are pure and deterministic: no clock, no random source, no storage. Change the curriculum doc (05) and the code together, and a test must fail first.
- Answer events are append-only and are the source of truth. Projections must stay rebuildable from them.
- Save each answer at the moment it is graded, in one transaction. Never fake a save.
- **No service worker and no offline cache** (Workspace Principle 7). Keep-current must never reload during a lesson, a test or typed input. After any change to it, run the WebKit update test, locally and against the live site.
- The Supabase project is shared with the owner's other apps. Touch only the `arabic_learning` schema, only **append** to the exposed-schemas list, never run `supabase db push`, and apply each migration only when the owner says yes at the time.
- Keys and codes never appear in command output. Pass headers as separate arguments.
- Feature work goes on a branch. Merging to `main` and deploying happen only when the owner asks.
- **Deploys upload the working folder, not a commit.** `npm run deploy` and `npm run updates:live` (which publishes a second production build) refuse to run unless this folder is a clean `main` equal to `origin/main` (`scripts/ensure-clean-main.mjs`). Never call `vercel deploy --prod` directly. (On 2026-11-13 the live update check was started on the DS3 branch with DS3 uncommitted; it was stopped before the upload.)
- **One build at a time, and previews never serve `out/`.** The browser tests serve `out/` and rewrite `out/version.json`. `./start.sh preview` serves a copy in `.preview/`. `scripts/build-app.mjs` refuses to start while another build holds `.build.lock`. (On 2026-11-10 a preview started during `npm run check` mixed two builds in `out/`: the pages came from one build and `version.json` from the other, so the open app kept reloading itself.)

## Reading order for a new session
1. `docs/project-status.md`: phase, blockers, next action
2. `docs/requirements.md`, `docs/architecture.md`
3. `docs/curriculum/00-README.md`, then the curriculum file for the area being worked on
4. `docs/decision-log.md`

## Reference projects (reuse, don't copy blindly)
- `apps/quran-class-mastery`: stack, layering, `keep-current.ts`, `passphrase.ts`, the sync pattern, `arabic-forms.mjs`, the Tanzil handling
- `apps/99-names-memorization`: `ui/speech.ts` voice handling rules, `e2e/update.mjs`, the deterministic engine and scenario fixtures
