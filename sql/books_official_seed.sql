-- Click Book: Curated official-link-only starter books (0 MB storage used!).
-- Safe to run multiple times: skips rows matching title + standard.
-- Every entry points strictly to an official free portal (no hosted copy needed).

insert into public.books (title, standard, note, cover_color, file_url, source_name, source_url, license_note, tags)
select v.title, v.standard, v.note, v.cover_color, null, v.source_name, v.source_url, v.license_note, v.tags
from (values
  -- Standard 6
  ('NCERT Class 6 Textbooks (Official ePathshala)', 'Standard 6', 'All Subjects', 'cover-2', 'NCERT ePathshala', 'https://epathshala.ncert.gov.in/', 'Official free link', 'textbook, official link, ncert, epathshala, class 6'),
  ('StoryWeaver Open Reading Shelf', 'Standard 6', 'English', 'cover-3', 'StoryWeaver', 'https://storyweaver.org.in/', 'CC-BY / Open License', 'notes, official link, reading, english'),

  -- Standard 7
  ('NCERT Class 7 Textbooks (Official ePathshala)', 'Standard 7', 'All Subjects', 'cover-3', 'NCERT ePathshala', 'https://epathshala.ncert.gov.in/', 'Official free link', 'textbook, official link, ncert, epathshala, class 7'),
  ('CK-12 Middle School Science', 'Standard 7', 'Science', 'cover-1', 'CK-12', 'https://www.ck12.org/student/', 'Official free link', 'textbook, official link, science'),

  -- Standard 8
  ('NCERT Class 8 Textbooks (Official ePathshala)', 'Standard 8', 'All Subjects', 'cover-4', 'NCERT ePathshala', 'https://epathshala.ncert.gov.in/', 'Official free link', 'textbook, official link, ncert, epathshala, class 8'),
  ('Project Gutenberg Classic Literature', 'Standard 8', 'English', 'cover-2', 'Project Gutenberg', 'https://www.gutenberg.org/', 'Public domain', 'textbook, official link, english, classics'),

  -- Standard 9
  ('NCERT Class 9 Textbooks (Official ePathshala)', 'Standard 9', 'All Subjects', 'cover-3', 'NCERT ePathshala', 'https://epathshala.ncert.gov.in/', 'Official free link', 'textbook, official link, ncert, epathshala, class 9'),
  ('CBSE Class 9 Sample Papers & Syllabus', 'Standard 9', 'Exam Prep', 'cover-4', 'CBSE Academic', 'https://cbseacademic.nic.in/', 'Official free link', 'question bank, official link, cbse, syllabus'),

  -- Standard 10
  ('NCERT Class 10 Textbooks (Official ePathshala)', 'Standard 10', 'All Subjects', 'cover-1', 'NCERT ePathshala', 'https://epathshala.ncert.gov.in/', 'Official free link', 'textbook, official link, ncert, epathshala, class 10'),
  ('CBSE Class 10 Sample Papers & Marking Schemes', 'Standard 10', 'Board Exam Prep', 'cover-2', 'CBSE Academic', 'https://cbseacademic.nic.in/', 'Official free link', 'question bank, official link, board exam, pyq'),

  -- Standard 11
  ('NCERT Class 11 Textbooks (Official ePathshala)', 'Standard 11', 'All Subjects', 'cover-2', 'NCERT ePathshala', 'https://epathshala.ncert.gov.in/', 'Official free link', 'textbook, official link, ncert, epathshala, class 11'),
  ('OpenStax College Physics', 'Standard 11', 'Physics', 'cover-3', 'OpenStax', 'https://openstax.org/subjects/science', 'CC-BY 4.0', 'textbook, official link, physics, science'),

  -- Standard 12
  ('NCERT Class 12 Textbooks (Official ePathshala)', 'Standard 12', 'All Subjects', 'cover-4', 'NCERT ePathshala', 'https://epathshala.ncert.gov.in/', 'Official free link', 'textbook, official link, ncert, epathshala, class 12'),
  ('CBSE Class 12 Sample Papers & Marking Schemes', 'Standard 12', 'Board Exam Prep', 'cover-1', 'CBSE Academic', 'https://cbseacademic.nic.in/', 'Official free link', 'question bank, official link, board exam, pyq'),

  -- College — Year 1
  ('OpenStax Free College Textbooks', 'College — Year 1', 'Maths & Science', 'cover-3', 'OpenStax', 'https://openstax.org/', 'CC-BY 4.0', 'textbook, official link, college, degree'),
  ('CS50: Introduction to Computer Science', 'College — Year 1', 'Computer Science', 'cover-1', 'Harvard CS50', 'https://cs50.harvard.edu/x/', 'Official free link', 'notes, practical/lab, official link, cs'),
  ('MDN Web Docs — Learn Web Development', 'College — Year 1', 'Web Development', 'cover-2', 'MDN', 'https://developer.mozilla.org/en-US/docs/Learn', 'CC-BY-SA', 'notes, practical/lab, official link, html, css, js'),

  -- College — Year 2
  ('NPTEL Engineering & IT Courses', 'College — Year 2', 'Computer Science', 'cover-4', 'NPTEL', 'https://nptel.ac.in/', 'Official free link', 'notes, official link, nptel, degree'),
  ('freeCodeCamp Interactive Curriculum', 'College — Year 2', 'Programming & SQL', 'cover-1', 'freeCodeCamp', 'https://www.freecodecamp.org/learn/', 'Official free link', 'practical/lab, official link, coding, sql'),

  -- College — Year 3
  ('Google Machine Learning Crash Course', 'College — Year 3', 'AI & Machine Learning', 'cover-3', 'Google Developers', 'https://developers.google.com/machine-learning/crash-course', 'Official free link', 'notes, practical/lab, official link, ai, ml'),
  ('roadmap.sh Developer Guides', 'College — Year 3', 'Software Engineering', 'cover-2', 'roadmap.sh', 'https://roadmap.sh/', 'Official free link', 'notes, official link, career, degree')
) as v(title, standard, note, cover_color, source_name, source_url, license_note, tags)
where not exists (
  select 1 from public.books b
  where lower(b.title) = lower(v.title)
    and lower(b.standard) = lower(v.standard)
);
