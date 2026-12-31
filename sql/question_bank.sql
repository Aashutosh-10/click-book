-- Shared "Important Questions" and "Past Papers" banks for Click Book AI.
-- One row per book (or per book sample paper with key prefix "papers|").
-- The study-tutor Edge Function writes rows with the service role key;
-- all visitors can read them, and signed-in librarians can edit/delete them.
create table if not exists public.question_banks (
  book_key text primary key,
  book_title text not null,
  subject text not null default '',
  standard text not null default '',
  bank jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.question_banks enable row level security;

drop policy if exists "Public read question banks" on public.question_banks;
create policy "Public read question banks"
  on public.question_banks for select
  to anon, authenticated
  using (true);

drop policy if exists "Librarian manage question banks" on public.question_banks;
create policy "Librarian manage question banks"
  on public.question_banks for all
  to authenticated
  using (public.is_librarian())
  with check (public.is_librarian());
