-- Click Book dynamic site controls (announcement banner + featured book of the week)
-- and Supabase Realtime publication setup.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "site_settings_read_all" on public.site_settings;
create policy "site_settings_read_all"
  on public.site_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "site_settings_write_librarian" on public.site_settings;
create policy "site_settings_write_librarian"
  on public.site_settings for all
  to authenticated
  using (public.is_librarian())
  with check (public.is_librarian());

insert into public.site_settings (key, value)
values
  ('announcement', '{"enabled": false, "text": "", "url": ""}'::jsonb),
  ('featured_book', '{"book_id": null}'::jsonb)
on conflict (key) do nothing;

-- Enable Supabase Realtime on public catalog tables so open student tabs update
-- instantaneously whenever a librarian adds/edits a book, link, or announcement.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'books'
    ) then
      alter publication supabase_realtime add table public.books;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'links'
    ) then
      alter publication supabase_realtime add table public.links;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'site_settings'
    ) then
      alter publication supabase_realtime add table public.site_settings;
    end if;
  end if;
end $$;
