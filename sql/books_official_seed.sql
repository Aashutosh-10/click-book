-- Click Book: Official-link-only starter books seed (DEPRECATED by owner decision, 2027-01-01).
-- Policy update: the Books shelf (`public.books`) now holds uploaded PDF/EPUB files ONLY.
-- Curated free external portals (NCERT/DIKSHA, CBSE Sample Papers, OpenStax, CK-12, NPTEL, etc.)
-- live in `public.links` ("Learn and play") and inside Ask AI -> "Past Papers".
--
-- This file intentionally inserts no rows so re-running it will not re-add external link cards to Books.
select 'No rows inserted: Click Book Books shelf is uploaded PDF/EPUB files only.' as notice;
