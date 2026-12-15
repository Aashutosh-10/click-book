-- Click Book: Learn and play links setup and starting links.
-- Run this once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- If the links table already exists, run the "alter table" line near the top too.

create table if not exists public.links (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  url text not null,
  tag text,
  description text,
  category text not null default 'study' check (category in ('study', 'game')),
  standard text,
  created_at timestamptz not null default now()
);

-- Standard the link is for: Standard 6 .. Standard 12, College — Year 1 .. 3.
-- Null means the link shows for every standard.
alter table public.links add column if not exists standard text;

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

-- Links for all standards (added only when the link is not there yet).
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
where not exists (
  select 1 from public.links l where l.url = v.url and l.standard is null
);

-- Links for each standard: 4 study links and 2 games for every standard.
insert into public.links (title, url, tag, description, category, standard)
select v.title, v.url, v.tag, v.description, v.category, v.standard
from (values
  ('Khan Academy — Class 6 Maths', 'https://www.khanacademy.org/math/cc-sixth-grade-math', 'Maths', 'Videos and practice for Class 6 maths, free.', 'study', 'Standard 6'),
  ('National Geographic Kids', 'https://kids.nationalgeographic.com/', 'Science', 'Facts, videos and photos about animals, space and the world.', 'study', 'Standard 6'),
  ('StoryWeaver', 'https://storyweaver.org.in/', 'English', 'Free stories to read in English and many Indian languages.', 'study', 'Standard 6'),
  ('TypingClub', 'https://www.typingclub.com/', 'Computer', 'Learn to type fast with short free lessons.', 'study', 'Standard 6'),
  ('Math Playground', 'https://www.mathplayground.com/', 'Maths', 'Maths games and puzzles for Class 6.', 'game', 'Standard 6'),
  ('NASA Space Place', 'https://spaceplace.nasa.gov/', 'Space', 'Space and Earth games, facts and projects.', 'game', 'Standard 6'),
  ('Khan Academy — Class 7 Maths', 'https://www.khanacademy.org/math/cc-seventh-grade-math', 'Maths', 'Videos and practice for Class 7 maths, free.', 'study', 'Standard 7'),
  ('CK-12', 'https://www.ck12.org/student/', 'Science', 'Free lessons and practice in science and maths.', 'study', 'Standard 7'),
  ('BBC Learning English', 'https://www.bbc.co.uk/learningenglish/', 'English', 'Free English lessons, videos and grammar.', 'study', 'Standard 7'),
  ('Google Arts & Culture', 'https://artsandculture.google.com/', 'History', 'See art, monuments and history from around the world.', 'study', 'Standard 7'),
  ('World Geography Games', 'https://world-geography-games.com/', 'Geography', 'Free map and flag games to learn the world.', 'game', 'Standard 7'),
  ('Funbrain', 'https://www.funbrain.com/', 'Brain', 'Maths and reading games for school students.', 'game', 'Standard 7'),
  ('Khan Academy — Class 8 Maths', 'https://www.khanacademy.org/math/cc-eighth-grade-math', 'Maths', 'Videos and practice for Class 8 maths, free.', 'study', 'Standard 8'),
  ('NASA Kids', 'https://science.nasa.gov/kids/', 'Science', 'Games, facts and videos about Earth, space and climate.', 'study', 'Standard 8'),
  ('Project Gutenberg', 'https://www.gutenberg.org/', 'English', 'Free classic books to read online.', 'study', 'Standard 8'),
  ('CS Unplugged', 'https://www.csunplugged.org/en/', 'Computer', 'Learn computer science with games and puzzles, no computer needed.', 'study', 'Standard 8'),
  ('Transum', 'https://www.transum.org/', 'Maths', 'Maths puzzles, games and starters.', 'game', 'Standard 8'),
  ('Nitro Type', 'https://www.nitrotype.com/', 'Typing', 'Free typing race game.', 'game', 'Standard 8'),
  ('Khan Academy — Algebra 1', 'https://www.khanacademy.org/math/algebra', 'Maths', 'Equations, graphs and functions, step by step.', 'study', 'Standard 9'),
  ('PhET Simulations', 'https://phet.colorado.edu/en/simulations/browse', 'Science', 'Free interactive science and maths simulations.', 'study', 'Standard 9'),
  ('CBSE Academic', 'https://cbseacademic.nic.in/', 'Exam prep', 'Syllabus, sample papers and study material from CBSE.', 'study', 'Standard 9'),
  ('Duolingo', 'https://www.duolingo.com/', 'English', 'Fun free lessons to practise English and other languages.', 'study', 'Standard 9'),
  ('Chess.com', 'https://www.chess.com/', 'Strategy', 'Play chess free and train your brain.', 'game', 'Standard 9'),
  ('Sudoku.com', 'https://sudoku.com/', 'Logic', 'Free number puzzles in easy to hard levels.', 'game', 'Standard 9'),
  ('Khan Academy — Geometry', 'https://www.khanacademy.org/math/geometry', 'Maths', 'Shapes, angles, proofs and coordinate geometry.', 'study', 'Standard 10'),
  ('NCERT Textbooks', 'https://ncert.nic.in/', 'School books', 'Official NCERT books for Class 10 and more, free to download.', 'study', 'Standard 10'),
  ('National Geographic Education', 'https://education.nationalgeographic.org/', 'Social science', 'Lessons and maps for geography, history and science.', 'study', 'Standard 10'),
  ('Khan Academy — High School Biology', 'https://www.khanacademy.org/science/high-school-biology', 'Science', 'Cells, genetics, ecology and the human body.', 'study', 'Standard 10'),
  ('GeoGuessr', 'https://www.geoguessr.com/', 'World', 'Free map games: guess where you are in the world.', 'game', 'Standard 10'),
  ('Free Rice', 'https://freerice.com/', 'Words', 'Answer word and maths questions and help donate rice.', 'game', 'Standard 10'),
  ('Khan Academy — Physics', 'https://www.khanacademy.org/science/physics', 'Physics', 'Motion, energy, waves and electricity.', 'study', 'Standard 11'),
  ('Khan Academy — Chemistry', 'https://www.khanacademy.org/science/chemistry', 'Chemistry', 'Atoms, reactions, acids and bases.', 'study', 'Standard 11'),
  ('SWAYAM', 'https://swayam.gov.in/', 'Courses', 'Free online courses from school to college level, by Indian teachers.', 'study', 'Standard 11'),
  ('NCERT Textbooks', 'https://ncert.nic.in/', 'School books', 'Official NCERT books for Class 11, free to download.', 'study', 'Standard 11'),
  ('CheckiO', 'https://checkio.org/', 'Python', 'Learn Python by solving coding puzzles.', 'game', 'Standard 11'),
  ('GeoGebra', 'https://www.geogebra.org/', 'Maths', 'Interactive maths tools and puzzles for graphs and geometry.', 'game', 'Standard 11'),
  ('NCERT Textbooks', 'https://ncert.nic.in/', 'School books', 'Official NCERT books for Class 12, free to download.', 'study', 'Standard 12'),
  ('Khan Academy — Biology', 'https://www.khanacademy.org/science/biology', 'Biology', 'Cells, genetics, ecology and the human body.', 'study', 'Standard 12'),
  ('CBSE Academic', 'https://cbseacademic.nic.in/', 'Exam prep', 'Sample papers and marking schemes for board exams.', 'study', 'Standard 12'),
  ('Khan Academy — Calculus 1', 'https://www.khanacademy.org/math/calculus-1', 'Maths', 'Limits, derivatives and integrals for Class 12 and beyond.', 'study', 'Standard 12'),
  ('HackerRank', 'https://www.hackerrank.com/', 'Coding', 'Practice coding problems and join free contests.', 'game', 'Standard 12'),
  ('Quizlet', 'https://quizlet.com/', 'Revision', 'Free flashcards and study games to revise.', 'game', 'Standard 12'),
  ('MIT OpenCourseWare', 'https://ocw.mit.edu/', 'Courses', 'Free lecture notes and videos for college courses.', 'study', 'College — Year 1'),
  ('NPTEL', 'https://nptel.ac.in/', 'Courses', 'Free engineering and science courses from Indian institutes.', 'study', 'College — Year 1'),
  ('CS50 — Harvard', 'https://cs50.harvard.edu/x/', 'Computer', 'The free introduction to computer science from Harvard.', 'study', 'College — Year 1'),
  ('Khan Academy — Calculus 1', 'https://www.khanacademy.org/math/calculus-1', 'Maths', 'Limits, derivatives and integrals, step by step.', 'study', 'College — Year 1'),
  ('LeetCode', 'https://leetcode.com/problemset/', 'Coding', 'Solve coding puzzles and get ready for interviews.', 'game', 'College — Year 1'),
  ('Lichess', 'https://lichess.org/', 'Strategy', 'Free and open chess for all levels.', 'game', 'College — Year 1'),
  ('GeeksforGeeks', 'https://www.geeksforgeeks.org/', 'Computer', 'Notes and examples for coding subjects, from data structures to databases.', 'study', 'College — Year 2'),
  ('Khan Academy — Linear Algebra', 'https://www.khanacademy.org/math/linear-algebra', 'Maths', 'Vectors, matrices and transformations.', 'study', 'College — Year 2'),
  ('Kaggle Learn', 'https://www.kaggle.com/learn', 'Data', 'Free short courses in Python, data and machine learning.', 'study', 'College — Year 2'),
  ('MIT OpenCourseWare', 'https://ocw.mit.edu/', 'Courses', 'Free lecture notes and videos for college courses.', 'study', 'College — Year 2'),
  ('CodeChef', 'https://www.codechef.com/', 'Coding', 'Free coding practice and contests.', 'game', 'College — Year 2'),
  ('Lichess', 'https://lichess.org/', 'Strategy', 'Free and open chess for all levels.', 'game', 'College — Year 2'),
  ('NPTEL', 'https://nptel.ac.in/', 'Courses', 'Free engineering and science courses from Indian institutes.', 'study', 'College — Year 3'),
  ('roadmap.sh', 'https://roadmap.sh/', 'Career', 'Free step-by-step roadmaps for developer skills.', 'study', 'College — Year 3'),
  ('Google Machine Learning Crash Course', 'https://developers.google.com/machine-learning/crash-course', 'AI', 'Free lessons in machine learning from Google.', 'study', 'College — Year 3'),
  ('SWAYAM', 'https://swayam.gov.in/', 'Courses', 'Free online courses from school to college level, by Indian teachers.', 'study', 'College — Year 3'),
  ('Project Euler', 'https://projecteuler.net/', 'Maths', 'Maths and coding puzzles that get harder as you go.', 'game', 'College — Year 3'),
  ('LeetCode', 'https://leetcode.com/problemset/', 'Coding', 'Solve coding puzzles and get ready for interviews.', 'game', 'College — Year 3')
) as v(title, url, tag, description, category, standard)
where not exists (
  select 1 from public.links l
  where l.url = v.url and l.standard is not distinct from v.standard
);
