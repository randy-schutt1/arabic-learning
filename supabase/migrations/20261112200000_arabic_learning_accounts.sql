-- Arabic Learning: accounts and sync (Course 1, step 4; decision log 2026-11-12).
--
-- Each person signs in with Google through Supabase Auth. Their account holds one learner
-- profile, the one they chose to import from a device, and everything it did:
--  * events: answers and exposures, exactly as the app saved them. Append-only: there is no
--    update or delete, and the same event sent twice is stored once.
--  * docs: settings, lesson runs, test attempts and remediation packs. Each carries the app's
--    own version (an ISO time); a newer version replaces an older one, never the reverse.
--
-- How access works:
--  * Every row belongs to an account (user_id). Row level security, on and forced, shows and
--    accepts only the caller's own rows: user_id = auth.uid(). The anon role gets nothing.
--  * A profile can be in one account only (learners.profile_id is unique), and an account holds
--    one profile.
--  * No function runs with more rights than its caller, so the schema is safe to expose.
--  * The order of changes (seq) and the time received are the database's own.
--
-- The Supabase project is shared with the owner's other apps. This touches only arabic_learning
-- (the auth schema is only read, through auth.uid() and a foreign key to auth.users). It is
-- applied by hand, in one transaction, only when the owner says yes at the time.

grant usage on schema arabic_learning to authenticated;

create table arabic_learning.learners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The local profile's id: the same on every device that holds this person's progress.
  profile_id text not null unique check (char_length(profile_id) between 1 and 200),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);

-- One order of arrival for events and docs, so a device asks only for what is new since its last pull.
create sequence arabic_learning.change_seq;

create table arabic_learning.events (
  user_id uuid not null references arabic_learning.learners (user_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 200),
  -- The event as the app stored it (curriculum data model: AnswerEvent or ExposureEvent).
  body jsonb not null check (
    jsonb_typeof(body) = 'object'
    and body ->> 'id' = id
    and body ->> 'kind' in ('answer', 'exposure')
    and pg_column_size(body) <= 8192
  ),
  seq bigint not null default nextval('arabic_learning.change_seq'),
  received_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index events_user_seq on arabic_learning.events (user_id, seq);

create table arabic_learning.docs (
  user_id uuid not null references arabic_learning.learners (user_id) on delete cascade,
  kind text not null check (kind in ('settings', 'session', 'attempt', 'pack')),
  id text not null check (char_length(id) between 1 and 200),
  -- The app's version of the document, an ISO time: the newer one wins.
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}T[0-9:.]+Z$'),
  body jsonb not null check (jsonb_typeof(body) = 'object' and pg_column_size(body) <= 32768),
  seq bigint not null default nextval('arabic_learning.change_seq'),
  primary key (user_id, kind, id)
);
create index docs_user_seq on arabic_learning.docs (user_id, seq);

-- A changed document moves to the end of the order, so other devices pull it again.
create function arabic_learning.docs_next_seq()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.seq := nextval('arabic_learning.change_seq');
  return new;
end;
$$;
create trigger docs_next_seq before update on arabic_learning.docs
  for each row execute function arabic_learning.docs_next_seq();

alter table arabic_learning.learners enable row level security;
alter table arabic_learning.events enable row level security;
alter table arabic_learning.docs enable row level security;
alter table arabic_learning.learners force row level security;
alter table arabic_learning.events force row level security;
alter table arabic_learning.docs force row level security;

revoke all on arabic_learning.learners, arabic_learning.events, arabic_learning.docs from public, anon, authenticated;
revoke all on sequence arabic_learning.change_seq from public, anon, authenticated;
grant usage on sequence arabic_learning.change_seq to authenticated;
grant select, insert (user_id, profile_id, name) on arabic_learning.learners to authenticated;
grant update (name) on arabic_learning.learners to authenticated;
grant select, insert (user_id, id, body) on arabic_learning.events to authenticated;
grant select, insert (user_id, kind, id, version, body) on arabic_learning.docs to authenticated;
grant update (version, body) on arabic_learning.docs to authenticated;

create policy learners_own_read on arabic_learning.learners for select to authenticated using (user_id = (select auth.uid()));
create policy learners_own_add on arabic_learning.learners for insert to authenticated with check (user_id = (select auth.uid()));
create policy learners_own_rename on arabic_learning.learners for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy events_own_read on arabic_learning.events for select to authenticated using (user_id = (select auth.uid()));
create policy events_own_add on arabic_learning.events for insert to authenticated with check (user_id = (select auth.uid()));
create policy docs_own_read on arabic_learning.docs for select to authenticated using (user_id = (select auth.uid()));
create policy docs_own_add on arabic_learning.docs for insert to authenticated with check (user_id = (select auth.uid()));
create policy docs_own_change on arabic_learning.docs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The caller's learner profile: { "learner": { profile_id, name, created_at } } or { "learner": null }.
create function arabic_learning.my_learner()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('learner', (
    select jsonb_build_object('profile_id', l.profile_id, 'name', l.name, 'created_at', l.created_at)
    from arabic_learning.learners l
    where l.user_id = (select auth.uid())
  ));
$$;

-- Puts a local profile in the caller's account. Asking again for the same profile is harmless.
-- Refused: signed out (42501); the account already holds a different profile (AL409); the
-- profile is already in another account (23505, from the unique key).
create function arabic_learning.claim_learner(p_profile_id text, p_name text)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  held arabic_learning.learners;
begin
  if me is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into held from arabic_learning.learners where user_id = me;
  if found then
    if held.profile_id <> p_profile_id then
      raise exception 'this account already holds another profile' using errcode = 'AL409';
    end if;
  else
    insert into arabic_learning.learners (user_id, profile_id, name) values (me, p_profile_id, btrim(p_name))
    returning * into held;
  end if;
  return jsonb_build_object('profile_id', held.profile_id, 'name', held.name, 'created_at', held.created_at);
end;
$$;

-- Stores the caller's new events and newer documents. Events already stored are left as they are;
-- a document replaces the stored one only when its version is newer. Answers how many of each
-- were taken. At most 500 events and 500 documents a call.
create function arabic_learning.push_changes(p_events jsonb, p_docs jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  added_events integer;
  applied_docs integer;
begin
  if me is null or not exists (select 1 from arabic_learning.learners where user_id = me) then
    raise exception 'sign in and choose a profile first' using errcode = '42501';
  end if;
  if jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 500
     or jsonb_typeof(p_docs) <> 'array' or jsonb_array_length(p_docs) > 500 then
    raise exception 'events and docs must be arrays of at most 500' using errcode = '22023';
  end if;
  insert into arabic_learning.events (user_id, id, body)
  select me, e ->> 'id', e from jsonb_array_elements(p_events) e
  on conflict (user_id, id) do nothing;
  get diagnostics added_events = row_count;
  insert into arabic_learning.docs (user_id, kind, id, version, body)
  select me, d ->> 'kind', d ->> 'id', d ->> 'version', d -> 'body' from jsonb_array_elements(p_docs) d
  on conflict (user_id, kind, id) do update
    set version = excluded.version, body = excluded.body
    where arabic_learning.docs.version < excluded.version;
  get diagnostics applied_docs = row_count;
  return jsonb_build_object('events', added_events, 'docs', applied_docs);
end;
$$;

-- The caller's changes after `p_since`, in order, at most `p_limit` (1–1000):
-- { "events": [body…], "docs": [{kind, id, version, body}…], "next": <seq to ask from next>, "more": bool }.
create function arabic_learning.pull_changes(p_since bigint, p_limit integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with lim as (select greatest(1, least(coalesce(p_limit, 500), 1000)) as n),
  changes as (
    select seq, 'event' as what, body, null::text as kind, null::text as id, null::text as version
      from arabic_learning.events where user_id = (select auth.uid()) and seq > coalesce(p_since, 0)
    union all
    select seq, 'doc', body, kind, id, version
      from arabic_learning.docs where user_id = (select auth.uid()) and seq > coalesce(p_since, 0)
  ),
  page as (select * from changes order by seq limit (select n + 1 from lim))
  select jsonb_build_object(
    'events', coalesce((select jsonb_agg(p.body order by p.seq) from (select * from page order by seq limit (select n from lim)) p where p.what = 'event'), '[]'::jsonb),
    'docs', coalesce((select jsonb_agg(jsonb_build_object('kind', p.kind, 'id', p.id, 'version', p.version, 'body', p.body) order by p.seq) from (select * from page order by seq limit (select n from lim)) p where p.what = 'doc'), '[]'::jsonb),
    'next', coalesce((select max(p.seq) from (select * from page order by seq limit (select n from lim)) p), coalesce(p_since, 0)),
    'more', (select count(*) from page) > (select n from lim)
  );
$$;

revoke execute on function arabic_learning.docs_next_seq(), arabic_learning.my_learner(), arabic_learning.claim_learner(text, text),
  arabic_learning.push_changes(jsonb, jsonb), arabic_learning.pull_changes(bigint, integer) from public, anon;
grant execute on function arabic_learning.my_learner(), arabic_learning.claim_learner(text, text),
  arabic_learning.push_changes(jsonb, jsonb), arabic_learning.pull_changes(bigint, integer) to authenticated;
