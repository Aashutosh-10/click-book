-- Click Book database setup.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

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

-- Length limits on requests. These keep out huge or empty junk sent by anonymous users.
alter table public.requests drop constraint if exists requests_name_len;
alter table public.requests add constraint requests_name_len
  check (char_length(btrim(name)) between 2 and 100);

alter table public.requests drop constraint if exists requests_standard_len;
alter table public.requests add constraint requests_standard_len
  check (char_length(standard) between 1 and 40);

alter table public.requests drop constraint if exists requests_purpose_len;
alter table public.requests add constraint requests_purpose_len
  check (char_length(btrim(purpose)) between 2 and 500);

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
    and     char_length(coalesce(purpose, '')) <= 200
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
  created_at timestamptz not null default now()
);

alter table public.books add column if not exists cover_url text;
alter table public.books add column if not exists tags text default '';

-- Full-text index used for topic search over title, note and tags.
create index if not exists idx_books_tags_gin
  on public.books using gin (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(note, '') || ' ' || coalesce(tags, '')));

-- AI usage log for simple rate limiting in the study-tutor Edge Function.
-- Only service_role (Edge Function) can insert or read rows.
create table if not exists public.ai_usage_logs (
  id uuid default gen_random_uuid() primary key,
  client_ip text not null,
  created_at timestamptz default now()
);

create index if not exists idx_ai_usage_ip_time
  on public.ai_usage_logs (client_ip, created_at desc);

alter table public.ai_usage_logs enable row level security;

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

-- Only the librarian email can read or change data. Other signed-in accounts get nothing.
create or replace function public.is_librarian()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'mishraaashu505@gmail.com';
$$;
revoke all on function public.is_librarian() from public;
grant execute on function public.is_librarian() to authenticated;

alter table public.requests enable row level security;
alter table public.books enable row level security;
alter table public.links enable row level security;

-- Students may send a request, but never read other students' requests.
-- Anonymous users can only INSERT, with short text and a fresh status/date.
drop policy if exists "requests_insert_anyone" on public.requests;
create policy "requests_insert_anyone"
  on public.requests for insert
  to anon
  with check (
    char_length(btrim(name)) between 2 and 100
    and char_length(standard) between 1 and 40
    and char_length(btrim(purpose)) between 2 and 500
    and contact is not null and char_length(btrim(contact)) between 5 and 120
    and (book_title is null or char_length(btrim(book_title)) between 1 and 200)
    and status = 'new'
    and created_at > now() - interval '1 minute'
    and created_at < now() + interval '1 minute'
  );

-- The signed-in librarian can also send a request (used by backup restore).
drop policy if exists "requests_insert_librarian" on public.requests;
create policy "requests_insert_librarian"
  on public.requests for insert
  to authenticated
  with check (
    public.is_librarian()
    and char_length(btrim(name)) between 2 and 100
    and char_length(standard) between 1 and 40
    and char_length(btrim(purpose)) between 2 and 500
    and (contact is null or char_length(btrim(contact)) between 5 and 120)
    and (book_title is null or char_length(btrim(book_title)) between 1 and 200)
  );

-- Anonymous users have no other rights on requests.
revoke all on public.requests from anon;
grant insert on public.requests to anon;

-- Only the librarian account can read or change requests.
-- Other signed-in accounts get nothing, even if Supabase sign-ups are open.
drop policy if exists "requests_read_librarian" on public.requests;
create policy "requests_read_librarian"
  on public.requests for select
  to authenticated
  using (public.is_librarian());

drop policy if exists "requests_update_librarian" on public.requests;
create policy "requests_update_librarian"
  on public.requests for update
  to authenticated
  using (public.is_librarian());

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
