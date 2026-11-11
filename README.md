# Arabic Learning

A private, mobile-first, mastery-based course in Modern Standard Arabic for the owner and adult family members. It also builds toward Qur'anic Arabic. The course structure follows an approved curriculum aligned with *Al-ʿArabiyyah Bayna Yadayk* 1.1 and the *Madinah Arabic Reader* 1, but all lesson content is original.

**Status:** building. The curriculum and app plan were approved on 2026-11-10. M1, the app shell, is done. No lessons exist yet.

## Purpose
To turn two classroom textbooks into a daily, self-correcting study habit, with audio, spaced review, honest mastery tracking, and teacher-approved content.

## Planned features (v0.1: Foundations + Unit 1)
- Script, harakat, pronunciation and reading fluency (Foundations F1–F4), then Unit 1, Greetings & introductions
- About 20 interactive exercise types, with audio on every Arabic item
- FSRS spaced repetition for each word and skill; mastery earned only through delayed recall
- Remediation when the same mistake repeats; checkpoint and unit tests
- Profiles, sync between phone and Mac via a passphrase, export and import
- A teacher review queue, so learners see only approved content

Details: [docs/requirements.md](docs/requirements.md).

## Folder structure
```
docs/curriculum/   Approved curriculum architecture (deliverables 01–08, schema, examples, source notes)
docs/              App plan: requirements, architecture, data model, security, design, QA, UAT, …
content/           Lesson content (JSON) + schema + Tanzil Qur'an text; see content/README.md
src/app/           Routes: Today, Path, Progress, Settings (static export)
src/components/    App shell and tab navigation; the keep-current hook
src/lib/           arabic.mjs (the one Arabic module), keep-current.ts, update-hold.ts
scripts/           build-app.mjs (content → app → scan → version.json), serve.mjs, content/ (validate, bundle, scan),
                   gen-audio.mjs + audio/ (generated clips, voice comparison, the Qur'an guard)
public/audio/      Clips, named by the hash of their bytes (listed in content/audio/audio.manifest.json)
tests/             unit/ (Vitest), e2e/ (Playwright: layout, accessibility, Principle 7 updates)
start.sh           Local launcher (also used by the Forge Portal card)
```
`supabase/` arrives at milestone M8. See [docs/architecture.md](docs/architecture.md).

## Live
https://arabic-learning-three.vercel.app (private use; not indexed). Deploy with `npm run deploy`, only when the owner asks.

## How to run locally
1. `./start.sh`
2. Open http://localhost:3037

`./start.sh` installs dependencies on the first run and starts the dev server. Other modes:

- `./start.sh preview` builds the production export and serves it the way Vercel does, on the same port.
- `./start.sh test` runs everything: typecheck, lint, unit tests, the build, and the browser tests in WebKit and Chromium at phone and desktop sizes.

Node 22 or later is required. The browser tests need Playwright's WebKit and Chromium (`npx playwright install webkit chromium`).

### Audio
Clips are made locally with Google Cloud Text-to-Speech and committed; the app never calls a voice service. It needs `TTS_PROVIDER=google` and `TTS_API_KEY` in `.env.local`.

- `node scripts/gen-audio.mjs --dry-run`: what is missing (no key needed)
- `node scripts/gen-audio.mjs --samples`: the same 10 words in 3 voices, in `audio-samples/index.html`, for choosing by ear
- `node scripts/gen-audio.mjs --offer-voices`, then `node scripts/gen-audio.mjs`: offer those 3 voices to learners and make every text's clip in each

Each learner chooses their voice in Settings (or on the draft preview page), by ear.

Qur'anic text is never sent to the voice service; it plays only from a verified recitation.

## Required setup (planned)
- Node 22 or later
- `.env.local`, copied from `.env.example`. Sync and audio generation are optional for local study.

## Security notes
No secrets go in code or commits. TTS and service-role keys are used only by local scripts. Learner passphrases are never stored. See [docs/security.md](docs/security.md).

## Known limitations (planned v0.1)
- Needs a connection to open (no offline mode, by workspace rule)
- Speaking and tracing are self-checked, not machine-graded
- Generated audio is labelled until it is replaced by recordings

## Source textbooks
The two textbook PDFs are kept in this folder for reference only. They are gitignored, and they are never read by the build or shipped.
