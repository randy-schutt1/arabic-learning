# The review database: schema `arabic_learning`

Holds the teacher's review decisions (M7). Profiles and sync arrive in M8, in the same schema. It lives in the owner's shared Supabase project, "Personal Projects" (`brriajiqqbzyqjkxtotq`), which Quran Class Mastery and the owner's other apps also use. Nothing here touches another schema.

## State

| Piece | State |
|---|---|
| `migrations/20261110230000_arabic_learning_reviews.sql` | **Applied on 2026-11-11 at the owner's "Yes, apply it"**, in one transaction, and recorded in the migration history as `20261110230000` (57 versions before, 58 after) |
| `arabic_learning` in the API's exposed schemas | **Appended on 2026-11-11 at the owner's "Yes, expose it"**, to the list in force on the `authenticator` role. The list read just before was unchanged since the morning; nothing was removed. **The dashboard's project setting (Data API) was not changed**: see "How this project lists exposed schemas" |
| A teacher code | **Ustadh Yassin**, registered 2026-11-11 at the owner's yes (hash starting `1f4a7d`, active). His link is in `.teacher-codes/ustadh-yassin-1f4a7d.txt` on the owner's Mac only. Checked through the live API (`whoami` names him; `my_reviews` is empty), and his link opened Review on the live site with 20 items, writing nothing |
| The app's database address | **Set on 2026-11-11**: the two public values are in `.env.local` and in the Vercel project's production variables (copied from Quran Class Mastery's, the same project) |
| The hosted app | **Live since 2026-11-11** at https://arabic-learning-three.vercel.app. A made-up teacher code opened there reached `whoami` and was refused, with nothing blocked by the security policy |

## Accounts and sync (Course 1 step 4): `migrations/20261112200000_arabic_learning_accounts.sql`

**Applied on 2026-11-12 at the owner's "Yes, set it up"**, in one transaction, and recorded in the migration history as `20261112200000` (58 versions before, 59 after). Built and tested first on branch `course1-m4-google-sync`.

- **Before:** `arabic_learning` held only `content_reviews` and `teacher_codes`; `postgres` may reference `auth.users`. A dry run on the real database inside a transaction that rolled back made 5 tables and 10 functions, then left 2 tables.
- **Read back after:** five tables, each with row level security on and forced; ten functions, none a security definer; the three new tables empty; the schema still in the exposed list. `notify pgrst, 'reload schema'` was sent.
- **Access on the real database, in a transaction that rolled back** (no user was added to `auth.users`): a signed-in user with no profile got `{"learner": null}`, pulled nothing, saw 0 learners and 0 events, and was refused (42501) pushing before claiming and updating events; the `anon` role was refused (42501) calling `my_learner` and reading events.
- **Through the real API, with the public key:** `my_learner` 401 (42501); the review function `whoami` still 200 `{"teacher": null}`.
- **Google provider:** on. The authorize endpoint sends the browser to `accounts.google.com` with Supabase's own callback (`…supabase.co/auth/v1/callback`), so nothing changes in Google Cloud.
- **Redirect list, 2026-11-12 (owner's yes):** the dashboard's sign-in doesn't work in the app's browser pane, so it was changed through the Management API (`PATCH /v1/projects/brriajiqqbzyqjkxtotq/config/auth`) with the Supabase CLI's own login, read from the Keychain and never printed. Read first: 4 entries (`https://1maktabah.org/**`, `https://www.1maktabah.org/**`, `http://localhost:4400/**`, `https://hifdh-seven.vercel.app/auth/callback`). The three addresses of step 2 were **appended**; read back: the same 4, then the 3, nothing else changed.
- **Read, not changed:** new sign-ups allowed (`disable_signup: false`); Google enabled; Site URL `http://localhost:3000` (where Supabase falls back when a return address isn't listed).
- **Not checked:** whether the Google consent screen is in Testing mode (Google Cloud, outside Supabase). Not yet seen: a real Google sign-in reaching the app, which needs this branch deployed.

- **What it adds:** `learners` (one profile per Google account, each profile in one account), `events` (append-only, stored once per id), `docs` (settings, lesson runs, test attempts and packs, by version), a change sequence, and four functions: `my_learner`, `claim_learner`, `push_changes`, `pull_changes`. Row level security on and forced; every row is `user_id = auth.uid()`; the `anon` role gets nothing; no function is a security definer. It reads the `auth` schema (a foreign key to `auth.users`, so deleting an Auth user deletes its rows here) and changes nothing outside `arabic_learning`.
- **How it was checked:** `tests/unit/cloud-accounts.test.ts` (10 tests, two users and a signed-out caller, on in-process Postgres with Supabase's `auth.uid()` stubbed) and `tests/unit/cloud-schema.test.ts` (the whole schema's tables, functions and column grants). Four weakened versions (another user's events readable, events updatable, a stale document accepted, events insertable for anyone) each fail a test. `tests/unit/sync.test.ts` (7) runs the app's sync service against it; `tests/e2e/account.spec.ts` (6, WebKit and Chromium) runs the real browser sign-in redirect against a stand-in for Supabase Auth.

### What a live test needs (each at the owner's yes)

1. ~~**Apply the migration**~~ (done 2026-11-12, above), in one transaction, as for the first one: `{ echo 'begin;'; cat supabase/migrations/20261112200000_arabic_learning_accounts.sql; echo 'commit;'; } > /tmp/apply.sql`, then `supabase db query --linked -f /tmp/apply.sql` and `supabase migration repair --status applied 20261112200000 --linked`. Read back: five tables with RLS forced, ten functions, none a definer, the new tables empty. Then `notify pgrst, 'reload schema'` (the schema is already exposed).
2. ~~**Supabase → Authentication → URL Configuration → Redirect URLs: append**~~ (done 2026-11-12, above) (never replace; the other apps use this list):
   - `https://arabic-learning-three.vercel.app/settings/`
   - `https://arabic-learning-*-brightwaveai-7821s-projects.vercel.app/settings/` (previews)
   - `http://localhost:3037/settings/` (local dev)

   Without this, Supabase sends the browser to the project's Site URL (another app) instead of back here.
3. **Google provider:** amanah-ledger already signs in with Google on this project, so it is probably on. Check it is enabled; nothing changes in Google Cloud (Supabase's own callback is the redirect Google knows).
4. **Google consent screen:** if its publishing status is "Testing", only listed test users can sign in. Add the owner's wife's Google address as a test user, or publish it. The consent screen shows the name of that Google client (shared by every app in this project).
5. **New sign-ups allowed** (Authentication → Sign In / Providers): the wife's first sign-in creates her user; if sign-ups are off, it is refused.
6. **Vercel:** production already has the two public values. A preview deployment needs them in the Preview environment too, or the Account card stays hidden there.

## What was seen when it was applied (2026-11-11)

- **Before:** no `arabic_learning` schema. The exposed list in force (on the `authenticator` role) was `public, graphql_public, amanah_ledger, quran_ht, amanah, brightwave, tcthh, hifdh, quran_mastery, names99`.
- **Read back after:**
  - two tables, `content_reviews` and `teacher_codes`, each with row level security on and forced;
  - five functions, none a security definer, executable only by `anon` (and the owner);
  - the API role's table rights are SELECT on both, plus INSERT on the listed columns of `content_reviews` (not `seq` or `decided_at`);
  - both tables empty.
- **Access, as the API's `anon` role, in one transaction that rolled itself back:**
  - a stranger's code: `whoami` gave `{"teacher": null}`; it saw 0 code rows; `my_reviews` gave `[]`; `submit_reviews` was refused (42501);
  - a temporary teacher registered inside that transaction: `whoami` named it; one decision was stored, and sending it again stored 0; `my_reviews` showed it under the code's name; update and delete were both refused (42501).
- **After the rollback:** 0 codes and 0 decisions, and the exposed-schema list exactly as before. No other schema was touched.
- **Exposing it:**
  - Appended `, arabic_learning` to `pgrst.db_schemas` on `authenticator`, then `notify pgrst, 'reload config'`.
  - The API then accepted the schema but could not find its functions, until `notify pgrst, 'reload schema'` as well. **Both notifications are needed.**
- **Through the real API, from outside, with the public key:**
  - `whoami` with no code, and with a stranger's code: 200 `{"teacher": null}`;
  - `submit_reviews` with a stranger's code, and with none: 401, code 42501;
  - `my_reviews` with a stranger's code: 200 `[]`;
  - a browser preflight from another origin allows the `x-al-teacher` header;
  - each of the ten schemas exposed before still answers as exposed, and `quran_mastery.summary` still answers;
  - 0 codes and 0 decisions are left.
- **Not yet seen on the real service:** a real teacher code opening Review in the hosted app. That comes once a code exists and the app is deployed.

## How access works

- The teacher holds a long random code (43 characters). The app sends it in the `x-al-teacher` header. The database stores only its SHA-256, with the reviewer's name, in `teacher_codes`. A code is added or retired only by the project owner, in SQL.
- `whoami()` names the teacher for a valid code. `submit_reviews(decisions)` adds decisions under that name. `my_reviews()` gives back the teacher's own decisions.
- **The reviewer's name comes from the code and can't be written as anyone else.** The time is the database's own: `decided_at` can't be written through the API.
- **Decisions are append-only.** There is no update or delete through the API. A later decision on an item replaces an earlier one when they are pulled.
- Without a valid code, a caller sees nothing and can add nothing. A caller sees a code's row only when it holds that code.
- No function runs with more rights than its caller. Row level security is on and forced for both tables.
- `npm run reviews:pull` reads the decisions with the project owner's own login (`supabase db query --linked`). No service-role key is kept on disk. It writes nothing to the database.

## How it was checked (before applying)

- `tests/unit/cloud-schema.test.ts` (12 tests) runs the migration unchanged on an in-process Postgres 17 (PGlite 0.5.8) with Supabase's roles stubbed, the harness from Quran Class Mastery. It covers RLS, grants, no definer functions, the teacher check, retired codes, name spoofing, the database's time, append-only, and well-formed decisions.
- I weakened the migration 8 ways (each policy opened up, retired codes accepted, update allowed, time writable, a return without a note, a function running as definer); each made the suite fail. Accepting retired codes is checked in two places, the function and the row policy, so only removing both makes it fail.
- `tests/e2e/review.spec.ts` (7 tests, WebKit and Chromium) runs the browser against a stand-in API on that same database (`tests/e2e/global-setup.ts`). The stand-in's translation from HTTP to SQL is this project's approximation of Supabase's API.

## Applying it (each step needs the owner's yes at the time)

```bash
npm test                                                   # the schema tests must pass

# 1. Link this folder to the project (local setting only), then apply the migration in one transaction, and record it.
supabase link --project-ref brriajiqqbzyqjkxtotq
{ echo 'begin;'; cat supabase/migrations/20261110230000_arabic_learning_reviews.sql; echo 'commit;'; } > /tmp/apply.sql
supabase db query --linked -f /tmp/apply.sql
supabase migration repair --status applied 20261110230000 --linked

# 2. Read back: two tables with RLS forced, five functions, none a definer, both tables empty.
supabase db query --linked "select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'arabic_learning' and c.relkind = 'r' order by 1"
supabase db query --linked "select count(*) filter (where p.prosecdef) as definers, count(*) as functions from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'arabic_learning'"

# 3. Expose the schema by APPENDING to the list in force (never replacing it). Read it first:
supabase db query --linked "select rolconfig from pg_roles where rolname = 'authenticator'"
#    then set pgrst.db_schemas to that same list plus ", arabic_learning", and append it in the dashboard
#    (Data API → exposed schemas) too, as Quran Class Mastery's supabase/README.md describes. Then:
supabase db query --linked "notify pgrst, 'reload config'"
supabase db query --linked "notify pgrst, 'reload schema'"   # without this the functions aren't found (PGRST202)

# 4. A teacher code: writes the link to .teacher-codes/ (never printed) and prints one insert to run.
npm run teacher:code -- --name "<teacher's name>" --site https://<the hosted app>
```

Then put the two public values in `.env.local` and in the Vercel project, deploy (owner's yes), and send the teacher the link from `.teacher-codes/`.

`supabase db push` is never used: the project is shared, and its migration history holds other apps' versions.

## How this project lists exposed schemas

The list in force is the setting on the database role `authenticator` (`select rolconfig from pg_roles where rolname = 'authenticator';`). As of 2026-11-11 it is `public, graphql_public, amanah_ledger, quran_ht, amanah, brightwave, tcthh, hifdh, quran_mastery, names99, arabic_learning`. The dashboard's Data API setting is a second, shorter list (Quran Class Mastery's `supabase/README.md`), and it was **not** touched here. **Before saving anything in the dashboard's Data API page, compare its list with the one above.** Saving a shorter list could stop the other apps' schemas from answering.

## Bringing decisions into the course

```bash
npm run reviews:pull -- --dry-run      # what would change
npm run reviews:pull                   # writes content/ and shows git diff --stat
git diff content/                      # read every change
npm run check                          # then commit; only the commit changes what learners see
```

## Resetting

- **Retire a code** (the end of a review cycle, or if it leaked): `update arabic_learning.teacher_codes set active = false where reviewer_name = '…';`. The code stops at once, and the decisions made with it stay.
- **Remove everything this app added:** `drop schema arabic_learning cascade;`, delete its version from the migration history, and remove `arabic_learning` from both exposed-schema lists. No other app refers to it.
