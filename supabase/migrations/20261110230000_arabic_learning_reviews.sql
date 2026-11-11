-- Arabic Learning: the teacher's review decisions (milestone M7, requirements FR-070–FR-073).
--
-- The Supabase project is shared with the owner's other apps. This migration touches only the
-- new schema arabic_learning. It is applied by hand, in one transaction, only when the owner
-- says yes at the time (CLAUDE.md); never with `supabase db push`.
--
-- How access works:
--  * The teacher holds a long random code (from scripts/teacher-code.mjs) and the app sends it
--    in the request header "x-al-teacher". Only a SHA-256 of the code is stored, in
--    teacher_codes, with the reviewer's name. Codes are added and retired by the project owner
--    in SQL; nothing in the API can add one.
--  * A caller whose code matches an active row is that teacher. Without one, a caller can see
--    and add nothing.
--  * A decision's reviewer is the name that belongs to the code. It can't be written as anyone
--    else, and its time is the database's own (decided_at is not writable through the API).
--  * Decisions are append-only: there is no update or delete. A later decision on the same item
--    supersedes an earlier one when the owner pulls them (scripts/reviews-pull.mjs).
--  * The pull script reads with the project owner's own login (supabase db query --linked). It
--    writes nothing here.
--  * No function runs with more rights than its caller, so the schema is safe to expose.
--
-- What is stored: item ids, the hash of the item as the teacher saw it, the decision, any
-- corrected text the teacher typed, their note, their name and the time. No learner data.

create schema arabic_learning;
grant usage on schema arabic_learning to anon;

-- The hash of the teacher code the caller presented, or null if none was sent or it is not
-- shaped like one.
create function arabic_learning.caller_teacher_hash()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when h.k ~ '^[A-Za-z0-9_-]{40,128}$' then encode(sha256(convert_to(h.k, 'UTF8')), 'hex')
  end
  from (
    select nullif(current_setting('request.headers', true), '')::json ->> 'x-al-teacher' as k
  ) h;
$$;

create table arabic_learning.teacher_codes (
  code_hash text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  reviewer_name text not null check (char_length(btrim(reviewer_name)) between 1 and 80),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- The reviewer's name for the caller's code, or null when the caller is not an active teacher.
create function arabic_learning.teacher_name()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select t.reviewer_name
  from arabic_learning.teacher_codes t
  where t.active and t.code_hash = (select arabic_learning.caller_teacher_hash());
$$;

create table arabic_learning.content_reviews (
  -- Order of arrival.
  seq bigint generated always as identity unique,
  -- Made by the app before sending, so a retried send is stored once.
  id text primary key check (id ~ '^[A-Za-z0-9_-]{8,80}$'),
  item_id text not null check (item_id ~ '^[A-Za-z0-9._-]{1,120}$'),
  item_kind text not null check (item_kind in ('lesson', 'step', 'vocab', 'grammar', 'sound')),
  -- The item exactly as the teacher saw it. The pull applies nothing to an item that changed since.
  item_hash text not null check (item_hash ~ '^[0-9a-f]{16,64}$'),
  content_version text not null check (char_length(content_version) between 1 and 64),
  decision text not null check (decision in ('approve', 'approve_edit', 'return')),
  edit jsonb check (edit is null or (jsonb_typeof(edit) = 'object' and pg_column_size(edit) <= 8192)),
  note text check (note is null or char_length(note) <= 2000),
  -- Made by "approve the rest of this lesson". Never valid for Qur'anic, religious or Tajweed
  -- items (FR-073): the pull refuses those, and the app never sends them.
  bulk boolean not null default false,
  reviewer text not null,
  decided_at timestamptz not null default now(),
  constraint edit_only_with_approve_edit check ((decision = 'approve_edit') = (edit is not null and edit <> '{}'::jsonb)),
  constraint return_needs_note check (decision <> 'return' or char_length(btrim(coalesce(note, ''))) > 0),
  constraint bulk_only_approves check (not bulk or decision = 'approve')
);

alter table arabic_learning.teacher_codes enable row level security;
alter table arabic_learning.content_reviews enable row level security;
alter table arabic_learning.teacher_codes force row level security;
alter table arabic_learning.content_reviews force row level security;

revoke all on all tables in schema arabic_learning from public, anon, authenticated;
grant select on arabic_learning.teacher_codes to anon;
grant select on arabic_learning.content_reviews to anon;
grant insert (id, item_id, item_kind, item_hash, content_version, decision, edit, note, bulk, reviewer)
  on arabic_learning.content_reviews to anon;

-- A caller sees a code's row only when it is the code they presented.
create policy teacher_codes_read_own on arabic_learning.teacher_codes
  for select to anon
  using (active and code_hash = (select arabic_learning.caller_teacher_hash()));

-- A teacher sees their own decisions and adds decisions only under their own name.
create policy reviews_read_own on arabic_learning.content_reviews
  for select to anon
  using (reviewer = (select arabic_learning.teacher_name()));

create policy reviews_add_own on arabic_learning.content_reviews
  for insert to anon
  with check (reviewer = (select arabic_learning.teacher_name()));

-- Who the caller is: { "teacher": "<name>" } or { "teacher": null }.
create function arabic_learning.whoami()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('teacher', (select arabic_learning.teacher_name()));
$$;

-- Adds decisions under the caller's own name. A decision already stored (same id) is left as
-- it is. Answers how many were new. Refused (42501) for a caller who is not a teacher.
create function arabic_learning.submit_reviews(decisions jsonb)
returns integer
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  me text := (select arabic_learning.teacher_name());
  added integer;
begin
  if me is null then
    raise exception 'not a teacher' using errcode = '42501';
  end if;
  if jsonb_typeof(decisions) <> 'array' or jsonb_array_length(decisions) > 200 then
    raise exception 'decisions must be an array of at most 200' using errcode = '22023';
  end if;
  insert into arabic_learning.content_reviews (id, item_id, item_kind, item_hash, content_version, decision, edit, note, bulk, reviewer)
  select d.id, d.item_id, d.item_kind, d.item_hash, d.content_version, d.decision, d.edit, nullif(btrim(d.note), ''), coalesce(d.bulk, false), me
  from jsonb_to_recordset(decisions) as d(id text, item_id text, item_kind text, item_hash text, content_version text, decision text, edit jsonb, note text, bulk boolean)
  on conflict (id) do nothing;
  get diagnostics added = row_count;
  return added;
end;
$$;

-- The caller's own decisions, oldest first, so the Review screen shows what is already decided.
create function arabic_learning.my_reviews()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'item_id', r.item_id, 'item_kind', r.item_kind, 'item_hash', r.item_hash,
    'content_version', r.content_version, 'decision', r.decision, 'edit', r.edit, 'note', r.note,
    'bulk', r.bulk, 'reviewer', r.reviewer, 'decided_at', r.decided_at
  ) order by r.seq), '[]'::jsonb)
  from arabic_learning.content_reviews r;
$$;

revoke all on function arabic_learning.caller_teacher_hash() from public;
revoke all on function arabic_learning.teacher_name() from public;
revoke all on function arabic_learning.whoami() from public;
revoke all on function arabic_learning.submit_reviews(jsonb) from public;
revoke all on function arabic_learning.my_reviews() from public;
grant execute on function arabic_learning.caller_teacher_hash() to anon;
grant execute on function arabic_learning.teacher_name() to anon;
grant execute on function arabic_learning.whoami() to anon;
grant execute on function arabic_learning.submit_reviews(jsonb) to anon;
grant execute on function arabic_learning.my_reviews() to anon;
