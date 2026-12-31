-- Click Book: Books shelf cleanup (uploaded PDF/EPUB files only) + Geography subject fix.
-- Run in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Policy (2027-01-01): `public.books` holds real uploaded PDF/EPUB files ONLY (`file_url IS NOT NULL`).
-- External free study portals belong in `public.links` ("Learn and play") and Ask AI -> "Past Papers".

-- 1. Non-destructive fix: fill missing subject line on Standard 9 & 10 "GEOGRAPHY" books.
update public.books
set note = 'Geography'
where lower(btrim(standard)) in ('standard 9', 'standard 10')
  and upper(btrim(title)) like '%GEOGRAPHY%'
  and (note is null or btrim(note) = '');

-- 2. PREVIEW all link-only rows in public.books (read-only — review before deleting!).
--    Only matches `file_url IS NULL`, so uploaded PDF/EPUB books are NEVER touched.
select id, title, standard, source_url
from public.books
where file_url is null
order by standard, title;

-- 3. DELETE all link-only rows from public.books (DESTRUCTIVE — run only after reviewing step 2).
/*
delete from public.books
where file_url is null;
*/

-- 4. OPTIONAL: Remove the cached NCERT link-only question bank row (review first).
/*
delete from public.question_banks
where book_key = 'standard 10|all subjects|ncert class 10 textbooks official diksha';
*/
