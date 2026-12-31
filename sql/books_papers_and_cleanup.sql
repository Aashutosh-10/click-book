-- Click Book: Official Free Sample Papers & Question Banks + Safe Cleanup Helpers
-- Run this in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Every URL below was verified HTTP 200 over valid HTTPS on 2027-01-01.
-- No copyrighted Shaalaa content is included.

-- 1. Add verified official free sample-paper / question-bank books (0 MB storage used).
--    Skips any row that already matches (title, standard).
insert into public.books (title, standard, note, cover_color, file_url, source_name, source_url, license_note, tags)
select v.title, v.standard, v.note, v.cover_color, null, v.source_name, v.source_url, v.license_note, v.tags
from (values
  ('CBSE Previous Years Question Papers', 'Standard 10', 'Board Exam Prep', 'cover-3', 'CBSE Official', 'https://www.cbse.gov.in/cbsenew/question-paper.html', 'Official free link', 'question bank, past paper, official link, cbse, pyq, class 10'),
  ('CBSE Class 10 Sample Papers (2026-27)', 'Standard 10', 'Board Exam Prep', 'cover-1', 'CBSE Academic', 'https://cbseacademic.nic.in/SQP_CLASSX_2026-27.html', 'Official free link', 'question bank, sample paper, official link, cbse, sqp, class 10'),
  ('CBSE Class 10 Official Question Bank', 'Standard 10', 'Board Exam Prep', 'cover-4', 'CBSE Academic', 'https://cbseacademic.nic.in/qbclass10.html', 'Official free link', 'question bank, official link, cbse, class 10'),
  ('CBSE Previous Years Question Papers', 'Standard 12', 'Board Exam Prep', 'cover-3', 'CBSE Official', 'https://www.cbse.gov.in/cbsenew/question-paper.html', 'Official free link', 'question bank, past paper, official link, cbse, pyq, class 12'),
  ('CBSE Class 12 Sample Papers (2026-27)', 'Standard 12', 'Board Exam Prep', 'cover-2', 'CBSE Academic', 'https://cbseacademic.nic.in/SQP_CLASSXII_2026-27.html', 'Official free link', 'question bank, sample paper, official link, cbse, sqp, class 12'),
  ('CBSE Class 12 Official Question Bank', 'Standard 12', 'Board Exam Prep', 'cover-4', 'CBSE Academic', 'https://cbseacademic.nic.in/qbclass12.html', 'Official free link', 'question bank, official link, cbse, class 12'),
  ('CBSE Curriculum & Syllabus (2026-27)', 'Standard 9', 'Exam Prep', 'cover-2', 'CBSE Academic', 'https://cbseacademic.nic.in/curriculum_2027.html', 'Official free link', 'notes, syllabus, official link, cbse, class 9'),
  ('CBSE Curriculum & Syllabus (2026-27)', 'Standard 11', 'Exam Prep', 'cover-2', 'CBSE Academic', 'https://cbseacademic.nic.in/curriculum_2027.html', 'Official free link', 'notes, syllabus, official link, cbse, class 11'),
  ('NDLI Free Digital Library & Past Papers', 'College — Year 1', 'All Subjects', 'cover-4', 'NDLI (IIT Kharagpur)', 'https://ndl.iitkgp.ac.in/', 'Official free link', 'textbook, question bank, official link, ndli, degree')
) as v(title, standard, note, cover_color, source_name, source_url, license_note, tags)
where not exists (
  select 1 from public.books b
  where lower(b.title) = lower(v.title)
    and lower(b.standard) = lower(v.standard)
);

-- 2. Non-destructive fix: fill missing subject line on Standard 9 & 10 "GEOGRAPHY" books.
update public.books
set note = 'Geography'
where lower(btrim(standard)) in ('standard 9', 'standard 10')
  and upper(btrim(title)) like '%GEOGRAPHY%'
  and (note is null or btrim(note) = '');

-- 3. PREVIEW duplicate NCERT books (read-only — review before deleting!).
--    Keep one row per standard (preferring the DIKSHA URL, then the oldest row).
/*
with ranked as (
  select
    id, title, standard, source_url, created_at,
    row_number() over (
      partition by lower(btrim(standard))
      order by
        case when source_url = 'https://diksha.gov.in/ncert/' then 0 else 1 end,
        created_at asc
    ) as rn
  from public.books
  where lower(title) like 'ncert %textbooks%'
    and file_url is null
)
select id, title, standard, source_url, rn
from ranked
where rn > 1
order by standard, rn;
*/

-- 4. DELETE duplicate link-only NCERT books (DESTRUCTIVE — run only AFTER checking preview above!).
/*
with ranked as (
  select
    id,
    row_number() over (
      partition by lower(btrim(standard))
      order by
        case when source_url = 'https://diksha.gov.in/ncert/' then 0 else 1 end,
        created_at asc
    ) as rn
  from public.books
  where lower(title) like 'ncert %textbooks%'
    and file_url is null
)
delete from public.books
where id in (select id from ranked where rn > 1);
*/
