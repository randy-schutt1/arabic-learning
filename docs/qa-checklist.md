# QA Checklist — Arabic Learning v0.1

Run this before every release. "Script" means an automated check exists and must pass. "Manual" means a person looks.

## Launch
- [ ] `./start.sh` starts the dev server on port 3037 (script)
- [ ] The Forge Portal card launches the app (manual)
- [ ] The README launch instructions are accurate (manual)
- [ ] The hosted site loads, and `/version.json` matches the deployed build id (script)

## Always current (Principle 7)
- [ ] No service worker is registered, and Cache Storage is empty (script, WebKit and Chromium)
- [ ] A new build published while the app is open arrives after one reload, on the next safe screen (script, WebKit, local **and live**)
- [ ] There is no reload during a lesson, a test, or typed input (script)
- [ ] The app never shows a blank page during an update (script)

## Content integrity
- [ ] Schema validation, id existence and prerequisite closure pass (script)
- [ ] Every Arabic string is fully vowelled (`tashkil_check`) (script)
- [ ] Grammar lint: no ال + tanwīn outside error options (script)
- [ ] Every Qur'anic string equals the Tanzil text, and the credit is visible (script)
- [ ] The learner bundle contains only approved items; the draft chunk is separate (script)
- [ ] The bundle scan finds no source-notes, PDF text, or draft content in the learner chunk (script)
- [ ] Every audio id in the content has a manifest entry or a deliberate fallback (script)

## Learning engine
- [ ] All domain unit tests and scenario fixtures pass (script)
- [ ] Rebuilding the projections from events matches the live projections (script)
- [ ] Mastery needs delayed recall of ≥ 48 h (scenario with a fake clock) (script)
- [ ] The Foundations gate thresholds are applied exactly (script)
- [ ] Remediation triggers after 3 occurrences of an error tag within 7 days (script)
- [ ] Preview answers never affect mastery (script)

## UI (phone 375 px, tablet, desktop)
- [ ] No horizontal scroll; tap targets ≥ 44 px; harakat never clipped (script: layout spec, WebKit)
- [ ] Every step type renders and can be answered with touch and with a keyboard (script and manual)
- [ ] Empty, loading, error, locked, awaiting-teacher and success states are present (manual)
- [ ] Dark mode contrast passes AA (script: axe)
- [ ] Reduced motion is respected (manual)

## Data
- [ ] An answer is saved when it is graded and survives a forced reload mid-lesson (script)
- [ ] Export, then import into a fresh profile, gives identical progress (script)
- [ ] A corrupt import file is rejected and existing data is untouched (script)
- [ ] Sync from phone to Mac and back is idempotent; repeated sync makes no duplicates (script against a local Postgres or a Supabase branch)

## Security
- [ ] No secrets in the repo or the bundle (script: secret scan)
- [ ] `.env*` is ignored; `.env.example` has placeholders only (manual)
- [ ] There is no RPC that lists profiles or deletes events (script)
- [ ] TTS and service-role keys are absent from the client bundle (script)

## Browser
- [ ] No console errors on any screen (script)
- [ ] No missing fonts or audio files (script)
