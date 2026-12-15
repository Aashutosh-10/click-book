-- Click Book: Learn and play links setup and starting links.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  tag text,
  description text,
  category text not null default 'study' check (category in ('study', 'game')),
  created_at timestamptz not null default now()
);

alter table public.links enable row level security;

drop policy if exists "links_read_all" on public.links;
create policy "links_read_all"
  on public.links for select
  to anon, authenticated
  using (true);

drop policy if exists "links_write_librarian" on public.links;
create policy "links_write_librarian"
  on public.links for all
  to authenticated
  using (true)
  with check (true);

-- Starting links (added only when the link is not there yet).
insert into public.links (title, url, tag, description, category)
select v.title, v.url, v.tag, v.description, v.category
from (values
  ('Oracle Java Tutorials', 'https://docs.oracle.com/javase/tutorial/', 'Java', 'The official Java lessons. Start with the basics and go step by step.', 'study'),
  ('W3Schools Java', 'https://www.w3schools.com/java/', 'Java', 'Short Java lessons with examples you can run on the page.', 'study'),
  ('freeCodeCamp', 'https://www.freecodecamp.org/learn/', 'Coding', 'Free courses in coding, maths and computer science.', 'study'),
  ('Code.org', 'https://code.org/learn', 'Coding', 'One-hour coding tasks made for school students.', 'study'),
  ('Khan Academy', 'https://www.khanacademy.org/', 'School', 'Free lessons and practice for school subjects.', 'study'),
  ('OpenStax', 'https://openstax.org/', 'Books', 'Free textbooks for college subjects, from maths to science.', 'study'),
  ('Scratch', 'https://scratch.mit.edu/projects/editor/', 'Make', 'Make your own games and stories with blocks of code.', 'game'),
  ('Blockly Games', 'https://blockly.games/', 'Puzzles', 'Puzzle games that teach coding ideas.', 'game'),
  ('Quick, Draw!', 'https://quickdraw.withgoogle.com/', 'AI', 'A drawing game where a Google AI guesses your picture.', 'game'),
  ('Tinkercad', 'https://www.tinkercad.com/', '3D design', 'Design 3D models and simple circuits in your browser.', 'game'),
  ('Little Alchemy 2', 'https://littlealchemy2.com/', 'Creative', 'Mix things and build new ideas, one step at a time.', 'game'),
  ('CodinGame', 'https://www.codingame.com/start', 'Coding', 'Solve puzzles with code and climb the levels.', 'game')
) as v(title, url, tag, description, category)
where not exists (select 1 from public.links l where l.url = v.url);
