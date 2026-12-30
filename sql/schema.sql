-- Click Book database setup.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Before applying to an existing live database, inspect active policies with:
--   select schemaname, tablename, policyname, cmd, roles, qual, with_check
--   from pg_policies where schemaname in ('public', 'storage') order by tablename, policyname;

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  standard text not null,
  purpose text not null,
  contact text,
  book_title text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

-- Length limits on requests. These keep out huge or empty junk.
alter table public.requests drop constraint if exists requests_name_len;
alter table public.requests add constraint requests_name_len
  check (char_length(btrim(name)) between 2 and 100);

alter table public.requests drop constraint if exists requests_standard_len;
alter table public.requests add constraint requests_standard_len
  check (char_length(standard) between 1 and 40);

alter table public.requests drop constraint if exists requests_purpose_len;
alter table public.requests add constraint requests_purpose_len
  check (char_length(btrim(purpose)) between 2 and 200);

alter table public.requests add column if not exists contact text;
alter table public.requests drop constraint if exists requests_contact_len;
alter table public.requests add constraint requests_contact_len
  check (contact is null or char_length(btrim(contact)) between 5 and 120);

alter table public.requests drop constraint if exists requests_book_title_len;
alter table public.requests add constraint requests_book_title_len
  check (book_title is null or char_length(btrim(book_title)) between 1 and 200);

alter table public.requests drop constraint if exists requests_status_check;
alter table public.requests add constraint requests_status_check
  check (char_length(status) between 1 and 20);

-- Extra cap against oversized spam payloads.
alter table public.requests drop constraint if exists chk_request_lengths;
alter table public.requests add constraint chk_request_lengths
  check (
    char_length(name) <= 100
    and char_length(coalesce(purpose, '')) <= 200
    and char_length(coalesce(contact, '')) <= 120
    and char_length(coalesce(book_title, '')) <= 200
  );

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  standard text not null,
  note text,
  cover_color text not null default 'cover-1',
  file_url text,
  -- Small WebP image from page 1 of a PDF book. Null for EPUB books.
  cover_url text,
  -- Comma-separated topic tags, used by the shelf search.
  tags text,
  -- Optional source, permission and license metadata shown on book cards.
  source_name text,
  source_url text,
  license_note text,
  created_at timestamptz not null default now()
);

alter table public.books add column if not exists cover_url text;
alter table public.books add column if not exists tags text default '';
alter table public.books add column if not exists source_name text;
alter table public.books add column if not exists source_url text;
alter table public.books add column if not exists license_note text;

-- Full-text index used for topic search over title, note and tags.
create index if not exists idx_books_tags_gin
  on public.books using gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(note, '') || ' ' || coalesce(tags, '')));

-- Usage log for atomic rate limiting in Edge Functions (study-tutor, request-book).
-- Only service_role (Edge Functions) can insert or read rows.
create table if not exists public.ai_usage_logs (
  id uuid default gen_random_uuid() primary key,
  bucket text not null default 'study-tutor',
  client_ip text not null,
  created_at timestamptz default now()
);

alter table public.ai_usage_logs add column if not exists bucket text not null default 'study-tutor';

create index if not exists idx_ai_usage_ip_time
  on public.ai_usage_logs (client_ip, created_at desc);

create index if not exists idx_ai_usage_bucket_ip_time
  on public.ai_usage_logs (bucket, client_ip, created_at desc);

alter table public.ai_usage_logs enable row level security;

-- Atomic rate-limit check + log insert using a per-(bucket, ip) transaction advisory lock.
-- Returns true when allowed and recorded, false when the caller hit p_max within p_window_seconds.
create or replace function public.rate_limit_check_and_log(
  p_bucket text,
  p_ip text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bucket text := left(coalesce(nullif(btrim(p_bucket), ''), 'default'), 60);
  v_ip text := left(coalesce(nullif(btrim(p_ip), ''), 'unknown'), 100);
  v_max integer := greatest(1, coalesce(p_max, 1));
  v_window integer := greatest(1, coalesce(p_window_seconds, 60));
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(v_bucket || '|' || v_ip));

  select count(*) into v_count
  from public.ai_usage_logs
  where bucket = v_bucket
    and client_ip = v_ip
    and created_at >= now() - make_interval(secs => v_window);

  if v_count >= v_max then
    return false;
  end if;

  insert into public.ai_usage_logs (bucket, client_ip)
  values (v_bucket, v_ip);

  return true;
end;
$$;

revoke all on function public.rate_limit_check_and_log(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_check_and_log(text, text, integer, integer) to service_role;

-- Learn and play links: study sources and games shown on the site.
create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  tag text,
  description text,
  category text not null default 'study' check (category in ('study', 'game')),
  -- Old single standard column. Kept for older backups and readers.
  standard text,
  -- Standards the link covers. Empty array means every standard.
  standards text[] default '{}',
  created_at timestamptz not null default now()
);

-- Allow a link to cover multiple standards in one row.
alter table public.links add column if not exists standards text[] default '{}';
update public.links
set standards = array[standard]
where (standards is null or array_length(standards, 1) is null)
  and standard is not null;

-- Librarians allowlist. Manage accounts in Supabase Dashboard -> SQL Editor (never from the browser).
-- Keep public sign-ups DISABLED and email confirmation ENABLED in Authentication settings.
create table if not exists public.librarians (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.librarians enable row level security;
revoke all on public.librarians from public, anon, authenticated;

insert into public.librarians (email)
values
  ('mishraaashu505@gmail.com'),
  ('clipsstarbusiness@gmail.com')
on conflict (email) do nothing;

-- Note: keep public sign-ups DISABLED and email confirmation ENABLED in Supabase Auth.
-- Create the matching user accounts in Authentication -> Users.

-- Public counts for the hero stats. Returns numbers only, never row data.
create or replace function public.public_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'book_count', (select count(*) from public.books),
    'request_count', (select count(*) from public.requests)
  );
$$;
revoke all on function public.public_stats() from public;
grant execute on function public.public_stats() to anon, authenticated;

-- Only emails in public.librarians can read or change desk data.
create or replace function public.is_librarian()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.librarians l
    where lower(l.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_librarian() from public;
grant execute on function public.is_librarian() to authenticated;

alter table public.requests enable row level security;
alter table public.books enable row level security;
alter table public.links enable row level security;

-- Students should submit through the `request-book` Edge Function (which verifies Turnstile
-- server-side and rate-limits requests). This legacy anon policy is kept temporarily until
-- `request-book` is deployed and tested — see the cutover block at the bottom of this file.
drop policy if exists "requests_insert_anyone" on public.requests;
create policy "requests_insert_anyone"
  on public.requests for insert
  to anon
  with check (
    char_length(btrim(name)) between 2 and 100
    and char_length(standard) between 1 and 40
    and char_length(btrim(purpose)) between 2 and 200
    and contact is not null and char_length(btrim(contact)) between 5 and 120
    and (book_title is null or char_length(btrim(book_title)) between 1 and 200)
    and status = 'new'
    and created_at > now() - interval '1 minute'
    and created_at < now() + interval '1 minute'
  );

-- The signed-in librarian can also insert a request (used by backup restore).
drop policy if exists "requests_insert_librarian" on public.requests;
create policy "requests_insert_librarian"
  on public.requests for insert
  to authenticated
  with check (
    public.is_librarian()
    and char_length(btrim(name)) between 2 and 100
    and char_length(standard) between 1 and 40
    and char_length(btrim(purpose)) between 2 and 200
    and (contact is null or char_length(btrim(contact)) between 5 and 120)
    and (book_title is null or char_length(btrim(book_title)) between 1 and 200)
  );

-- Anonymous users have no read/update/delete rights on requests.
revoke all on public.requests from anon;
grant insert on public.requests to anon;

-- Only librarian accounts can read or change requests.
drop policy if exists "requests_read_librarian" on public.requests;
create policy "requests_read_librarian"
  on public.requests for select
  to authenticated
  using (public.is_librarian());

drop policy if exists "requests_update_librarian" on public.requests;
create policy "requests_update_librarian"
  on public.requests for update
  to authenticated
  using (public.is_librarian())
  with check (public.is_librarian());

-- The librarian can delete old or finished requests.
drop policy if exists "requests_delete_librarian" on public.requests;
create policy "requests_delete_librarian"
  on public.requests for delete
  to authenticated
  using (public.is_librarian());

-- Everyone can see the shelf.
drop policy if exists "books_read_all" on public.books;
create policy "books_read_all"
  on public.books for select
  to anon, authenticated
  using (true);

-- Only the signed-in librarian can add or remove books.
drop policy if exists "books_write_librarian" on public.books;
create policy "books_write_librarian"
  on public.books for all
  to authenticated
  using (public.is_librarian())
  with check (public.is_librarian());

-- Everyone can see the learn and play links.
drop policy if exists "links_read_all" on public.links;
create policy "links_read_all"
  on public.links for select
  to anon, authenticated
  using (true);

-- Only the signed-in librarian can add or remove links.
drop policy if exists "links_write_librarian" on public.links;
create policy "links_write_librarian"
  on public.links for all
  to authenticated
  using (public.is_librarian())
  with check (public.is_librarian());

-- Storage bucket for book files (PDF, EPUB) and PDF cover images (WebP).
-- Limits: 50 MB per file, PDF, EPUB or WebP only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-files', 'book-files', true, 52428800, array['application/pdf', 'application/epub+zip', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "book_files_public_read" on storage.objects;
create policy "book_files_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'book-files');

drop policy if exists "book_files_librarian_write" on storage.objects;
create policy "book_files_librarian_write"
  on storage.objects for insert
  to authenticated
  with check (
    public.is_librarian()
    and bucket_id = 'book-files'
    and (metadata->>'mimetype') in ('application/pdf', 'application/epub+zip', 'image/webp')
    and coalesce((metadata->>'size')::bigint, 0) <= 52428800
  );

drop policy if exists "book_files_librarian_delete" on storage.objects;
create policy "book_files_librarian_delete"
  on storage.objects for delete
  to authenticated
  using (public.is_librarian() and bucket_id = 'book-files');

-- ---------------------------------------------------------------------------
-- POST-DEPLOYMENT CUTOVER (run ONLY after deploying & verifying `request-book`)
-- ---------------------------------------------------------------------------
-- Once the `request-book` Edge Function (with TURNSTILE_SECRET_KEY) is live
-- and you have verified that submitting the form on the live site works:
--
--   drop policy if exists "requests_insert_anyone" on public.requests;
--   revoke insert on public.requests from anon;
--
-- After that, direct anon inserts bypassing Turnstile are blocked completely.

-- ---------------------------------------------------------------------------
-- OPTIONAL: auto-delete fulfilled requests after 30 days (pg_cron)
-- ---------------------------------------------------------------------------
-- The librarian desk also has a "Clean fulfilled > 30 days" button that does
-- the same by hand. To run it automatically every day, enable pg_cron in
-- Supabase (Dashboard -> Database -> Extensions -> pg_cron), then run this once
-- in the SQL Editor:
--
-- select cron.schedule(
--   'click-book-clean-fulfilled',
--   '30 0 * * *',
--   $job$delete from public.requests where status = 'fulfilled' and created_at < now() - interval '30 days';$job$
-- );
