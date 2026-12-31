-- Click Book: Learn and play links setup and starting links.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- If the links table already exists, run the "alter table" line near the top too.
--
-- Every link belongs to one standard (Standard 6 .. Standard 12, College — Year 1 .. 3).
-- Each standard has 6 study links and 4 short games, picked for its subjects and age.
-- The page shows only the links for the selected standard, so no site is forced on a student.
-- To replace the starting links with this list on an existing database:
--   delete from public.links;  then run the insert below.

create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  tag text,
  description text,
  category text not null default 'study' check (category in ('study', 'game')),
  standard text,
  -- Standards the link covers. Empty array means every standard.
  standards text[] default '{}',
  created_at timestamptz not null default now()
);

-- Standard the link is for: Standard 6 .. Standard 12, College — Year 1 .. 3.
alter table public.links add column if not exists standard text;

-- Allow a link to cover multiple standards in one row.
alter table public.links add column if not exists standards text[] default '{}';
update public.links
set standards = array[standard]
where (standards is null or array_length(standards, 1) is null)
  and standard is not null;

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
  using (public.is_librarian())
  with check (public.is_librarian());

-- Links for each standard: 6 study links and 4 short games per standard.
insert into public.links (title, url, tag, description, category, standard)
select v.title, v.url, v.tag, v.description, v.category, v.standard
from (values
  -- Standard 6
  ('Khan Academy — Class 6 Maths', 'https://www.khanacademy.org/math/cc-sixth-grade-math', 'Maths', 'Short videos and practice for Class 6 maths.', 'study', 'Standard 6'),
  ('CK-12', 'https://www.ck12.org/student/', 'Science', 'Free lessons and practice for science and maths.', 'study', 'Standard 6'),
  ('StoryWeaver', 'https://storyweaver.org.in/', 'English', 'Free stories to read in English and Indian languages.', 'study', 'Standard 6'),
  ('National Geographic Kids', 'https://kids.nationalgeographic.com/', 'Social Science', 'Facts, videos and photos about animals, space and the world.', 'study', 'Standard 6'),
  ('TypingClub', 'https://www.typingclub.com/', 'Computer', 'Learn to type with short, free lessons.', 'study', 'Standard 6'),
  ('NCERT Textbooks — Class 6', 'https://diksha.gov.in/ncert/', 'School books', 'Class 6 NCERT books, free to download.', 'study', 'Standard 6'),
  ('Math Playground', 'https://www.mathplayground.com/', 'Maths', 'Short maths games and puzzles for Class 6.', 'game', 'Standard 6'),
  ('NASA Space Place', 'https://spaceplace.nasa.gov/', 'Space', 'Space and Earth games, facts and easy projects.', 'game', 'Standard 6'),
  ('Quick, Draw!', 'https://quickdraw.withgoogle.com/', 'Drawing', 'Draw a thing and see if the computer can guess it.', 'game', 'Standard 6'),
  ('Scratch', 'https://scratch.mit.edu/projects/editor/', 'Make', 'Make your own small games and stories with blocks.', 'game', 'Standard 6'),

  -- Standard 7
  ('Khan Academy — Class 7 Maths', 'https://www.khanacademy.org/math/cc-seventh-grade-math', 'Maths', 'Videos and practice for Class 7 maths.', 'study', 'Standard 7'),
  ('PhET Simulations', 'https://phet.colorado.edu/en/simulations/browse', 'Science', 'Try free science simulations for Class 7 topics.', 'study', 'Standard 7'),
  ('BBC Learning English', 'https://www.bbc.co.uk/learningenglish/', 'English', 'Free English lessons, videos and grammar.', 'study', 'Standard 7'),
  ('National Geographic Education', 'https://education.nationalgeographic.org/', 'Social Science', 'Lessons and maps for geography and history.', 'study', 'Standard 7'),
  ('CS Unplugged', 'https://www.csunplugged.org/en/', 'Computer', 'Learn computing ideas with puzzles, no computer needed.', 'study', 'Standard 7'),
  ('NCERT Textbooks — Class 7', 'https://diksha.gov.in/ncert/', 'School books', 'Class 7 NCERT books, free to download.', 'study', 'Standard 7'),
  ('Funbrain', 'https://www.funbrain.com/', 'Brain', 'Short maths and reading games.', 'game', 'Standard 7'),
  ('World Geography Games', 'https://world-geography-games.com/', 'Geography', 'Map and flag games to learn the world.', 'game', 'Standard 7'),
  ('Blockly Games', 'https://blockly.games/', 'Puzzles', 'Puzzle games that teach easy coding ideas.', 'game', 'Standard 7'),
  ('Little Alchemy 2', 'https://littlealchemy2.com/', 'Creative', 'Mix things and build new ideas, one step at a time.', 'game', 'Standard 7'),

  -- Standard 8
  ('Khan Academy — Class 8 Maths', 'https://www.khanacademy.org/math/cc-eighth-grade-math', 'Maths', 'Videos and practice for Class 8 maths.', 'study', 'Standard 8'),
  ('CK-12', 'https://www.ck12.org/student/', 'Science', 'Free lessons and practice for science and maths.', 'study', 'Standard 8'),
  ('Project Gutenberg', 'https://www.gutenberg.org/', 'English', 'Free classic books to read online.', 'study', 'Standard 8'),
  ('Google Arts & Culture', 'https://artsandculture.google.com/', 'History', 'See art, monuments and history from around the world.', 'study', 'Standard 8'),
  ('Code.org', 'https://code.org/learn', 'Computer', 'Short coding tasks made for school students.', 'study', 'Standard 8'),
  ('NCERT Textbooks — Class 8', 'https://diksha.gov.in/ncert/', 'School books', 'Class 8 NCERT books, free to download.', 'study', 'Standard 8'),
  ('Transum', 'https://www.transum.org/', 'Maths', 'Maths puzzles, games and quick starters.', 'game', 'Standard 8'),
  ('Tinkercad', 'https://www.tinkercad.com/', '3D design', 'Design 3D models and simple circuits in the browser.', 'game', 'Standard 8'),
  ('Nitro Type', 'https://www.nitrotype.com/', 'Typing', 'A free typing race game.', 'game', 'Standard 8'),
  ('Free Rice', 'https://freerice.com/', 'Words', 'Answer word and maths questions and help donate rice.', 'game', 'Standard 8'),

  -- Standard 9
  ('Khan Academy — Algebra 1', 'https://www.khanacademy.org/math/algebra', 'Maths', 'Equations, graphs and functions, step by step.', 'study', 'Standard 9'),
  ('NCERT Textbooks — Class 9', 'https://diksha.gov.in/ncert/', 'School books', 'Class 9 NCERT books, free to download.', 'study', 'Standard 9'),
  ('PhET Simulations', 'https://phet.colorado.edu/en/simulations/browse', 'Science', 'Free interactive simulations for physics, chemistry and biology.', 'study', 'Standard 9'),
  ('BBC Learning English', 'https://www.bbc.co.uk/learningenglish/', 'English', 'Free English lessons, videos and grammar.', 'study', 'Standard 9'),
  ('CBSE Academic', 'https://cbseacademic.nic.in/', 'Exam prep', 'Syllabus, sample papers and study material from CBSE.', 'study', 'Standard 9'),
  ('Khan Academy — Grammar', 'https://www.khanacademy.org/humanities/grammar', 'English', 'Grammar lessons and practice for clear writing.', 'study', 'Standard 9'),
  ('Chess.com', 'https://www.chess.com/', 'Strategy', 'Play chess free and train your brain.', 'game', 'Standard 9'),
  ('Sudoku.com', 'https://sudoku.com/', 'Logic', 'Number puzzles in easy to hard levels.', 'game', 'Standard 9'),
  ('GeoGuessr', 'https://www.geoguessr.com/', 'World', 'Map games: guess where you are in the world.', 'game', 'Standard 9'),
  ('Blockly Games', 'https://blockly.games/', 'Puzzles', 'Puzzle games that teach easy coding ideas.', 'game', 'Standard 9'),

  -- Standard 10
  ('Khan Academy — Geometry', 'https://www.khanacademy.org/math/geometry', 'Maths', 'Shapes, angles and coordinate geometry.', 'study', 'Standard 10'),
  ('NCERT Textbooks — Class 10', 'https://diksha.gov.in/ncert/', 'School books', 'Class 10 NCERT books, free to download.', 'study', 'Standard 10'),
  ('CBSE Academic', 'https://cbseacademic.nic.in/', 'Exam prep', 'Sample papers and marking schemes for board exams.', 'study', 'Standard 10'),
  ('Khan Academy — High School Biology', 'https://www.khanacademy.org/science/high-school-biology', 'Science', 'Cells, genetics, ecology and the human body.', 'study', 'Standard 10'),
  ('National Geographic Education', 'https://education.nationalgeographic.org/', 'Geography', 'Maps and lessons for geography and the environment.', 'study', 'Standard 10'),
  ('Khan Academy — Chemistry', 'https://www.khanacademy.org/science/chemistry', 'Science', 'Atoms, reactions, acids and bases for Class 10.', 'study', 'Standard 10'),
  ('GeoGuessr', 'https://www.geoguessr.com/', 'World', 'Map games: guess where you are in the world.', 'game', 'Standard 10'),
  ('Quizlet', 'https://quizlet.com/', 'Revision', 'Free flashcards and study games to revise.', 'game', 'Standard 10'),
  ('GeoGebra', 'https://www.geogebra.org/', 'Maths', 'Interactive maths tools and puzzles for graphs and shapes.', 'game', 'Standard 10'),
  ('Free Rice', 'https://freerice.com/', 'Words', 'Answer word and maths questions and help donate rice.', 'game', 'Standard 10'),

  -- Standard 11
  ('Khan Academy — Physics', 'https://www.khanacademy.org/science/physics', 'Physics', 'Motion, energy, waves and electricity.', 'study', 'Standard 11'),
  ('Khan Academy — Chemistry', 'https://www.khanacademy.org/science/chemistry', 'Chemistry', 'Atoms, reactions, acids and bases.', 'study', 'Standard 11'),
  ('Khan Academy — Calculus 1', 'https://www.khanacademy.org/math/calculus-1', 'Maths', 'Limits and derivatives for Class 11 and beyond.', 'study', 'Standard 11'),
  ('NCERT Textbooks — Class 11', 'https://diksha.gov.in/ncert/', 'School books', 'Class 11 NCERT books, free to download.', 'study', 'Standard 11'),
  ('SWAYAM', 'https://swayam.gov.in/', 'Courses', 'Free courses from school to college level, by Indian teachers.', 'study', 'Standard 11'),
  ('freeCodeCamp', 'https://www.freecodecamp.org/learn/', 'Coding', 'Free courses in coding, maths and computer science.', 'study', 'Standard 11'),
  ('CheckiO', 'https://checkio.org/', 'Python', 'Learn Python by solving puzzles.', 'game', 'Standard 11'),
  ('CodinGame', 'https://www.codingame.com/start', 'Coding', 'Solve small puzzles with code and climb levels.', 'game', 'Standard 11'),
  ('GeoGebra', 'https://www.geogebra.org/', 'Maths', 'Interactive maths tools and puzzles for graphs and shapes.', 'game', 'Standard 11'),
  ('Chess.com', 'https://www.chess.com/', 'Strategy', 'Play chess free and train your brain.', 'game', 'Standard 11'),

  -- Standard 12
  ('NCERT Textbooks — Class 12', 'https://diksha.gov.in/ncert/', 'School books', 'Class 12 NCERT books, free to download.', 'study', 'Standard 12'),
  ('CBSE Academic', 'https://cbseacademic.nic.in/', 'Exam prep', 'Sample papers and marking schemes for board exams.', 'study', 'Standard 12'),
  ('Khan Academy — Biology', 'https://www.khanacademy.org/science/biology', 'Biology', 'Cells, genetics, ecology and the human body.', 'study', 'Standard 12'),
  ('Khan Academy — Calculus 2', 'https://www.khanacademy.org/math/calculus-2', 'Maths', 'Integrals and series for Class 12 and beyond.', 'study', 'Standard 12'),
  ('Khan Academy — Physics', 'https://www.khanacademy.org/science/physics', 'Physics', 'Motion, energy, waves and electricity.', 'study', 'Standard 12'),
  ('W3Schools Java', 'https://www.w3schools.com/java/', 'Java', 'Short Java lessons with examples you can run on the page.', 'study', 'Standard 12'),
  ('HackerRank', 'https://www.hackerrank.com/', 'Coding', 'Practice coding problems and join free contests.', 'game', 'Standard 12'),
  ('Quizlet', 'https://quizlet.com/', 'Revision', 'Free flashcards and study games to revise.', 'game', 'Standard 12'),
  ('CodinGame', 'https://www.codingame.com/start', 'Coding', 'Solve small puzzles with code and climb levels.', 'game', 'Standard 12'),
  ('GeoGebra', 'https://www.geogebra.org/', 'Maths', 'Interactive maths tools and puzzles for graphs and shapes.', 'game', 'Standard 12'),

  -- College — Year 1
  ('MIT OpenCourseWare', 'https://ocw.mit.edu/', 'Courses', 'Free lecture notes and videos for college courses.', 'study', 'College — Year 1'),
  ('NPTEL', 'https://nptel.ac.in/', 'Courses', 'Free engineering and science courses from Indian institutes.', 'study', 'College — Year 1'),
  ('CS50 — Harvard', 'https://cs50.harvard.edu/x/', 'Computer', 'The free introduction to computer science from Harvard.', 'study', 'College — Year 1'),
  ('OpenStax', 'https://openstax.org/', 'Books', 'Free textbooks for college subjects.', 'study', 'College — Year 1'),
  ('Khan Academy — Calculus 1', 'https://www.khanacademy.org/math/calculus-1', 'Maths', 'Limits and derivatives, step by step.', 'study', 'College — Year 1'),
  ('Oracle Java Tutorials', 'https://docs.oracle.com/javase/tutorial/', 'Java', 'The official Java lessons. Start with the basics and go step by step.', 'study', 'College — Year 1'),
  ('LeetCode', 'https://leetcode.com/problemset/', 'Coding', 'Coding puzzles with easy to hard levels.', 'game', 'College — Year 1'),
  ('Lichess', 'https://lichess.org/', 'Strategy', 'Free and open chess for all levels.', 'game', 'College — Year 1'),
  ('Codewars', 'https://www.codewars.com/', 'Coding', 'Short coding puzzles that get harder as you rank up.', 'game', 'College — Year 1'),
  ('CodinGame', 'https://www.codingame.com/start', 'Coding', 'Solve small puzzles with code and climb levels.', 'game', 'College — Year 1'),

  -- College — Year 2
  ('GeeksforGeeks', 'https://www.geeksforgeeks.org/', 'Computer', 'Notes and examples for coding subjects, from data structures to databases.', 'study', 'College — Year 2'),
  ('Khan Academy — Linear Algebra', 'https://www.khanacademy.org/math/linear-algebra', 'Maths', 'Vectors, matrices and transformations.', 'study', 'College — Year 2'),
  ('Kaggle Learn', 'https://www.kaggle.com/learn', 'Data', 'Free short courses in Python, data and machine learning.', 'study', 'College — Year 2'),
  ('MIT OpenCourseWare', 'https://ocw.mit.edu/', 'Courses', 'Free lecture notes and videos for college courses.', 'study', 'College — Year 2'),
  ('OpenStax', 'https://openstax.org/', 'Books', 'Free textbooks for college subjects.', 'study', 'College — Year 2'),
  ('Khan Academy — Statistics and Probability', 'https://www.khanacademy.org/math/statistics-probability', 'Maths', 'Data, chance, probability and statistics for degree courses.', 'study', 'College — Year 2'),
  ('CodeChef', 'https://www.codechef.com/', 'Coding', 'Free coding practice and contests.', 'game', 'College — Year 2'),
  ('Kaggle Competitions', 'https://www.kaggle.com/competitions', 'Data', 'Try real data challenges and learn from other people''s answers.', 'game', 'College — Year 2'),
  ('Lichess', 'https://lichess.org/', 'Strategy', 'Free and open chess for all levels.', 'game', 'College — Year 2'),
  ('Codewars', 'https://www.codewars.com/', 'Coding', 'Short coding puzzles that get harder as you rank up.', 'game', 'College — Year 2'),

  -- College — Year 3
  ('NPTEL', 'https://nptel.ac.in/', 'Courses', 'Free engineering and science courses from Indian institutes.', 'study', 'College — Year 3'),
  ('roadmap.sh', 'https://roadmap.sh/', 'Career', 'Free step-by-step roadmaps for developer skills.', 'study', 'College — Year 3'),
  ('Google Machine Learning Crash Course', 'https://developers.google.com/machine-learning/crash-course', 'AI', 'Free lessons in machine learning from Google.', 'study', 'College — Year 3'),
  ('SWAYAM', 'https://swayam.gov.in/', 'Courses', 'Free courses from school to college level, by Indian teachers.', 'study', 'College — Year 3'),
  ('GeeksforGeeks', 'https://www.geeksforgeeks.org/', 'Computer', 'Notes and examples for coding subjects, from data structures to databases.', 'study', 'College — Year 3'),
  ('freeCodeCamp', 'https://www.freecodecamp.org/learn/', 'Coding', 'Free courses and projects in coding, maths and computer science.', 'study', 'College — Year 3'),
  ('Project Euler', 'https://projecteuler.net/', 'Maths', 'Maths and coding puzzles that get harder as you go.', 'game', 'College — Year 3'),
  ('LeetCode', 'https://leetcode.com/problemset/', 'Coding', 'Coding puzzles with easy to hard levels.', 'game', 'College — Year 3'),
  ('Kaggle Competitions', 'https://www.kaggle.com/competitions', 'Data', 'Try real data challenges and learn from other people''s answers.', 'game', 'College — Year 3'),
  ('Lichess', 'https://lichess.org/', 'Strategy', 'Free and open chess for all levels.', 'game', 'College — Year 3')
) as v(title, url, tag, description, category, standard)
where not exists (
  select 1 from public.links l
  where l.url = v.url and l.standard is not distinct from v.standard
);
