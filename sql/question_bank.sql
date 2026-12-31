-- Shared "Important Questions" bank for Click Book AI.
-- One row per book. The study-tutor Edge Function writes rows with the service
-- role key; all visitors can read them.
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
