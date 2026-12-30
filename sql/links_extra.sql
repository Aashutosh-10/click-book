-- Optional curated official & free study links (zero storage used).
-- Safe to run multiple times: inserts only links that do not already exist.

insert into public.links (title, url, tag, description, category, standard, standards)
select v.title, v.url, v.tag, v.description, v.category, v.standard, v.standards
from (values
  ('MDN Web Docs', 'https://developer.mozilla.org/en-US/docs/Learn', 'Web Dev', 'Free HTML, CSS and JavaScript guides from Mozilla.', 'study', 'College — Year 1', array['College — Year 1', 'College — Year 2', 'College — Year 3']),
  ('MDN Web Docs — JavaScript', 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide', 'JavaScript', 'Complete, official JavaScript guide and reference.', 'study', 'College — Year 2', array['College — Year 2', 'College — Year 3']),
  ('freeCodeCamp', 'https://www.freecodecamp.org/learn/', 'Coding', 'Free interactive courses in web dev, Python, SQL and data.', 'study', 'College — Year 1', array['College — Year 1', 'College — Year 2']),
  ('CS50 — Harvard', 'https://cs50.harvard.edu/x/', 'Computer', 'Harvard''s free introduction to computer science.', 'study', 'College — Year 2', array['College — Year 2', 'College — Year 3']),
  ('OpenStax', 'https://openstax.org/', 'Books', 'Peer-reviewed, openly licensed textbooks for free.', 'study', 'Standard 11', array['Standard 11', 'Standard 12', 'College — Year 3']),
  ('PhET Simulations', 'https://phet.colorado.edu/en/simulations/browse', 'Science', 'Free interactive physics, chemistry, maths and biology simulations.', 'study', 'Standard 10', array['Standard 10', 'Standard 11', 'Standard 12']),
  ('StoryWeaver', 'https://storyweaver.org.in/', 'Reading', 'Openly licensed stories in English and Indian languages.', 'study', 'Standard 7', array['Standard 7', 'Standard 8']),
  ('Project Gutenberg', 'https://www.gutenberg.org/', 'Classics', 'Over 70,000 free public-domain classic books.', 'study', 'Standard 9', array['Standard 9', 'Standard 10', 'Standard 11', 'Standard 12']),
  ('roadmap.sh', 'https://roadmap.sh/', 'Career', 'Community-curated step-by-step developer roadmaps.', 'study', 'College — Year 1', array['College — Year 1', 'College — Year 2'])
) as v(title, url, tag, description, category, standard, standards)
where not exists (
  select 1 from public.links l
  where lower(l.url) = lower(v.url)
    and lower(coalesce(l.standard, '')) = lower(coalesce(v.standard, ''))
);
