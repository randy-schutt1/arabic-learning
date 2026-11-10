# Decision Log — Arabic Learning

| Date | Decision | Reason | Trade-off | Status |
|---|---|---|---|---|
| 2026-11-10 | Curriculum shape approved: Foundations F1–F4 → Units 1–12, a Qur'an Bridge in every unit, a separate Tajweed track | Owner approval of `docs/curriculum/` | — | **Decided (owner)** |
| 2026-11-10 | A qualified teacher reviews all Arabic content; the learner build shows only approved items | Owner has a teacher; protects accuracy | Content can't ship until it has been reviewed | **Decided (owner)** |
| 2026-11-10 | Audio: TTS drafts first, replaced by recordings over time; never TTS for Qur'an | Owner choice | Generated voices may mispronounce; every clip is labelled with its source | **Decided (owner)** |
| 2026-11-10 | Adults only for now; child mode deferred | Owner choice | — | **Decided (owner)** |
| 2026-11-10 | First build = Foundations + Unit 1 (31 lessons, 2 assessments) | Owner choice; proves the engine on a small content set | Units 2+ come later | **Decided (owner)** |
| 2026-11-10 | Stack: Next.js 16 static export + Dexie + ts-fsrs + Supabase, reusing Quran Class Mastery's architecture | `apps/` default stack; QCM already runs this exact pattern for the owner (sync, passphrase, keep-current, the Arabic comparison module) | Vite, as in 99 Names, would be lighter, but would deviate from the workspace default with no reason | Proposed |
| 2026-11-10 | No service worker; every opening loads from the server | Workspace Principle 7 | Needs a connection to open | Required by workspace |
| 2026-11-10 | Answer events are append-only and are the source of truth; projections can be rebuilt | Safe sync merging, import, migrations (a QCM lesson) | Slightly more storage | Proposed |
| 2026-11-10 | The learning engine is pure and deterministic, with no clock or random access | Testable rules (a 99 Names lesson) | The clock and seeds are passed in explicitly | Proposed |
| 2026-11-10 | One Arabic comparison module (`src/lib/arabic.mjs`, plain JS so scripts and app share it) | Prevents inconsistent grading (a QCM rule) | — | Proposed |
| 2026-11-10 | Teacher decisions go to Supabase, are pulled into content by script, and must be committed by the owner | Keeps content auditable in git; the teacher needs no git | One extra step per review cycle | Proposed |
| 2026-11-10 | Tracing is self-checked in v0.1 | Stroke scoring needs teacher-approved stroke data | Less objective in the Foundations script work | Proposed |
| 2026-11-10 | Speaking: record, compare and self-rate; ASR shown only as "heard: …" | Browser ASR cannot grade pronunciation | Speaking mastery is self-reported in v0.1 | Proposed |
| 2026-11-10 | Rename the folder to `apps/arabic-learning`; GitHub repo `randy-schutt1/arabic-learning` | Workspace kebab-case naming rule | Moves the folder this session works in (done at M0) | **Decided (owner)** |
| 2026-11-10 | Sync in v0.1 through a new `arabic_learning` schema in the existing Supabase project | Phone + Mac; the teacher queue needs it | Each migration still needs the owner's yes when it is applied | **Decided (owner)** |
| 2026-11-10 | TTS: generate the same 10 sample words with 2–3 cloud Arabic voices; the owner and teacher choose by ear | Owner choice | Needs one API key in `.env.local` | **Decided (owner)**; the voice itself is chosen at M6 |
| 2026-11-10 | Pin Next.js 16.4.6 rather than 16.4.0 | `npm audit` reported critical advisories for 16.0.0–16.4.0 (GHSA-2464-fhr4-w9xw, GHSA-p3m5-59mp-jv5r, GHSA-673q-mjm6-r5xr), fixed in 16.4.6. A static export doesn't use the affected server features, but there's no reason to ship them | None | Decided (M1) |
| 2026-11-10 | Pin `playwright-core` 1.64.0 alongside `@axe-core/playwright` 4.14.0 | axe pulled in a second `playwright-core` (1.65), which broke type checking in the build | Keep the three Playwright packages on one version when upgrading | Decided (M1) |
| 2026-11-10 | The reload hold is generic: `holdUpdates()` or any `data-hold-updates` element | The lesson player (M5) and tests (M1) share one mechanism | — | Decided (M1) |
| 2026-11-10 | Reuse the Tanzil Uthmani text from Quran Class Mastery, copied unchanged with the same SHA-256 | No new download; already checked there; CC BY 3.0, verbatim only | Credit and link required wherever it is shown | Decided (M2) |
| 2026-11-10 | Qur'anic text in content is referenced (`ref` + `words`) and filled from Tanzil by the build; any typed `text` must match exactly | Hand-typed āyāt drift. In testing, a copy typed from memory differed by one invisible tatweel | — | Decided (M2) |
| 2026-11-10 | The spelling conventions in curriculum 08 § 2 are build errors, not warnings (e.g. sukūn on a moon-letter lām) | Consistent spelling across hundreds of items | The teacher may want to change a convention; that is a one-line change in `arabic.mjs` | Decided (M2), teacher to confirm |
| 2026-11-10 | Draft content ships as a separate fetched file (`/content/draft.json`), never imported into app code | The scan can then prove draft text is absent from learner files | Draft text is publicly fetchable (accepted in security.md § 2) | Decided (M2) |
| — | Qur'an translation for the Qur'an Bridge | Licensing | — | **Open: owner + teacher** |
