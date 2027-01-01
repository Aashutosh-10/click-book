-- Click Book: PDF chapter TOC & file metadata columns on public.books.
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run multiple times (uses IF NOT EXISTS). All columns are nullable/optional.

alter table public.books add column if not exists page_count integer;
alter table public.books add column if not exists file_size_bytes bigint;
alter table public.books add column if not exists has_text_layer boolean;
alter table public.books add column if not exists chapters jsonb default '[]'::jsonb;
