# Security — Arabic Learning v0.1

**Status:** draft plan · **Date:** 2026-11-10

## 1. Secrets

| Secret | Where it lives | Reaches the client? |
|---|---|---|
| Supabase URL + **publishable** key | `.env.local`, Vercel env vars | Yes. Public by design; access is enforced by RLS and RPC |
| Supabase service-role key | **Not used.** `reviews-pull.mjs` reads with the owner's own Supabase CLI login (`supabase db query --linked`), so no such key is kept on disk (M7) | — |
| TTS provider key | `.env.local` only, used by `gen-audio.mjs` | **Never** |
| Learner sign-in (Google, through Supabase Auth) | The device's localStorage (`arabic-learning:auth`): an access token (about an hour) and a refresh token | Never logged, shown or put in backups. Signing out removes it. The PKCE verifier stays on the device that started the sign-in |
| Teacher code | Given to the teacher as a link (`/review/#teacher=…`; the part after `#` is never sent to a server). Made by `npm run teacher:code`, which writes it only to `.teacher-codes/` (gitignored) and never prints it | Only its SHA-256 is in `teacher_codes`. The teacher's device keeps the code in local storage until 'Sign out of Review' |

- `.env*` is gitignored. `.env.example` lists the variable names with placeholders only.
- Commands print counts and error codes, never replies that could echo a key. Headers are passed as separate arguments. This is the QCM incident rule of 2026-10-11.

## 2. Boundaries

- The hosted site has **no login**. Anything built into it can be read by anyone who has the address. That is acceptable, because the content is original lesson material. Draft content is built into a separate chunk, but it is **still public in the hosted build**. Draft text is not secret; it only must not be *studied* as if it were approved.
- Progress is private through the profile key: there are no listing RPCs, and every RPC requires the key hash.
- `answer_events` is **append-only**: there is no update or delete RPC, so a leaked key could add noise but not erase history. Export/import is the recovery path.
- The `arabic_learning` schema is isolated inside the shared Supabase project. No migration touches another schema. `supabase db push` is never run against the shared project. Every migration needs the owner's yes at the time it is applied.

## 3. Content integrity

- Qur'anic text is taken only from the committed, checksummed Tanzil file. A build check fails on any mismatch. Tanzil's terms are followed: credit by name and a link.
- A build scan (`scan-bundle.mjs`) fails if anything from `docs/curriculum/source-notes/`, a PDF, or draft content shows up in the learner bundle.
- The textbook PDFs are gitignored and never read by the build.

## 4. Browser storage risks

- IndexedDB can be evicted. Mitigations:
  - sync for synced profiles;
  - export and import;
  - `navigator.storage.persist()` requested at profile creation;
  - a visible warning when a profile is local-only and has not been backed up for more than 14 days.
- A storage failure (quota, private mode, unavailable) is detected and shown to the learner. The app never pretends a save happened.

## 5. Microphone

- The app asks for microphone permission only when the learner taps a speaking step's record button.
- Recordings stay in memory for that step and are discarded when the learner leaves the step. Nothing is uploaded in v0.1.

## 6. Known limitations

- Anyone signed in to a learner's Google account on a device can read and add to that learner's progress. Each account sees only its own rows (row level security, tested with two users).
- The Supabase project is shared: a Google sign-in here creates a user in that project's Auth, which the owner's other apps use too. What any other app lets that user see is decided by that app's own rules, not this one's.
- Draft content is publicly fetchable on the hosted site.
- Device TTS voices are third-party and are not reviewed.

## 7. Future recommendations

- If recordings are ever uploaded (V2 speaking review), store them in a private bucket gated by the profile key and give them an expiry.
- Rotate teacher codes at the end of each review cycle.
