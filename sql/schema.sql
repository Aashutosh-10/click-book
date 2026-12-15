-- Click Book database setup.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  standard text not null,
  purpose text not null,
  book_title text,
  status text not null default 'new',
  created_at timestamptz not null default now()
);

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  standard text not null,
  note text,
  cover_color text not null default 'cover-1',
  file_url text,
  created_at timestamptz not null default now()
);

-- Learn and play links: study sources and games shown on the site.
create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  tag text,
  description text,
  category text not null default 'study' check (category in ('study', 'game')),
  -- Standard the link is for. Null means every standard.
  standard text,
  created_at timestamptz not null default now()
);

alter table public.requests enable row level security;
alter table public.books enable row level security;
alter table public.links enable row level security;

-- Students may send a request, but never read other students' requests.
drop policy if exists "requests_insert_anyone" on public.requests;
create policy "requests_insert_anyone"
  on public.requests for insert
  to anon, authenticated
  with check (true);

-- Only the signed-in librarian (creator) can read requests.
drop policy if exists "requests_read_librarian" on public.requests;
create policy "requests_read_librarian"
  on public.requests for select
  to authenticated
  using (true);

drop policy if exists "requests_update_librarian" on public.requests;
create policy "requests_update_librarian"
  on public.requests for update
  to authenticated
  using (true);

-- The librarian can delete old or finished requests.
drop policy if exists "requests_delete_librarian" on public.requests;
create policy "requests_delete_librarian"
  on public.requests for delete
  to authenticated
  using (true);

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
  using (true)
  with check (true);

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
  using (true)
  with check (true);

-- Storage bucket for book files (PDF, EPUB).
insert into storage.buckets (id, name, public)
values ('book-files', 'book-files', true)
on conflict (id) do nothing;

drop policy if exists "book_files_public_read" on storage.objects;
create policy "book_files_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'book-files');

drop policy if exists "book_files_librarian_write" on storage.objects;
create policy "book_files_librarian_write"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'book-files');

drop policy if exists "book_files_librarian_delete" on storage.objects;
create policy "book_files_librarian_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'book-files');
