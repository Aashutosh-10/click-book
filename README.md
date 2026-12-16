# Click Book

**Free required books for students.**

Live site: <https://click-book.onrender.com>
Librarian desk: <https://click-book.onrender.com/admin.html>

Click Book gives a student their required textbook at no cost. A student writes
their name, standard and purpose. The request is saved and the librarian gets a
mail. The librarian then adds the book to the shelf.

## What the site has

- **Student request form** — name, standard, purpose, and the book title (optional).
  The form checks the fields and saves each request to the database.
- **The shelf** — books the librarian uploaded. They appear on the site at once.
- **Librarian desk** — creator sign-in, the list of student requests, a Delete
  button for old or finished requests, a form to upload a book (PDF or EPUB),
  one **Your standard** picker in the header sets the whole page: the shelf shows
  only books for that standard, the request form uses it, and Learn & play shows
  only links for it. The choice is remembered on the device. Sample books exist
  for Standards 6–12, so smaller classes see class content too. Every Learn & play link belongs to one standard (6 study links and 4 short
  games per standard), matched to that class, course and age. Standard 11, 12
  and the college years include links for degree courses such as Java, coding
  practice and data. The page shows only the links for the selected standard
  and marks games as optional. The librarian desk has a Remove button for each book (it deletes the book file too, to save space), a
  storage line that shows how much of the free 1 GB is used, a **Clean unused
  files** button that deletes book files no book uses, a form to add or delete
  links and games, and
  a **Download full backup (.zip)** button and a **Restore from backup** button.
  The backup is one `.zip` file with a `backup.json` (requests, books and links)
  and a `book-files/` folder that holds the real PDF and EPUB files. You can
  keep it in Google Drive. If the ZIP tool from the internet does not load, the
  desk saves a `.json` file with the data only.
- **Restore** — pick a backup `.zip` (or a `.json` data backup) in the desk and
  press **Restore from backup**. The desk adds back the missing requests, books,
  links and book files. It skips rows that are already there: a request is a
  match when it has the same id or the same name, standard, purpose, book title
  and time; a book is a match when it has the same id or the same title and
  standard; a link is a match when it has the same id, or the same web address
  and the same standard.
  Restore never deletes anything. Old restored requests keep their old time,
  and the mail trigger ignores rows older than 2 minutes, so restore does not
  send old mails again.
- **Learn and play** — free links for study and games that train the brain.
  The student picks a standard (Standard 6 to 12, or College Year 1 to 3) from
  a picker and sees the links for that standard, plus the links for all
  standards. Each standard has study links for its subjects (maths, science,
  English, social science, computer, exam prep) and two games. The librarian can
  add a link or game for one standard or for all standards, and remove old ones,
  from the desk. They appear on the site at once.
- **Three page styles** — Classic, Gen Z and Gen Alpha, switched from the header.
  Gen Z and Gen Alpha use their own words, emojis, stickers and page edges.
- **Mail notice** — a new request sends a mail to the creator.

## How it works

| Part | Service |
| --- | --- |
| Pages | Static files on Render |
| Requests, books, links, files | Supabase (database, storage bucket `book-files`, sign-in) |
| Mail on each request | Supabase database trigger → Resend |

The pages talk to Supabase directly with the public anon key in `config.js`.
On Render, the build command `node build_config.js --require-env` writes
`config.js` from the `SUPABASE_URL` and `SUPABASE_ANON_KEY` Environment
Variables. Locally, `config.js` keeps its fallback values so `python server.py`
works with no build step.
Row-level security keeps the student data: anyone can add a request, only the
signed-in librarian can read requests and add books.

## Render settings (Static Site)

- **Build Command:** `node build_config.js --require-env`
- **Publish Directory:** `.`
- **Environment Variables:**
  - `SUPABASE_URL` = your Supabase project URL
  - `SUPABASE_ANON_KEY` = your Supabase anon (public) key
  - `TURNSTILE_SITE_KEY` = optional; if not set, the key in `config.js` is kept

The build fails with a clear message if the two Supabase variables are missing.

## Files

```
index.html     Student page: hero, how it works, request form, shelf
admin.html     Librarian desk: sign-in, requests, book upload, links
styles.css     All page styles, including the three page styles
admin.css      Styles for the desk
script.js      Form save, shelf load, page style switch
admin.js       Sign-in, requests, delete request, upload, remove, add/delete links,
               backup ZIP download and restore
config.js      Supabase URL and anon key (local fallback; rewritten on Render)
build_config.js Writes config.js from Render Environment Variables at deploy time
server.py      Small local server for preview (static files only)
sql/schema.sql Database tables, rules and storage, for reference
sql/links.sql  Learn and play table and starting links, for reference
sql/mail.sql   The mail trigger, for reference
```

## Run it on your computer

```bash
python server.py
```

Then open <http://127.0.0.1:5173>. The site keeps using the live Supabase
project, so requests you send from your computer also arrive at the desk.

## Send a request

1. Open <https://click-book.onrender.com>.
2. Fill in the name, standard and purpose.
3. Press **Submit request**. The librarian desk shows the new row and the mail
   goes out.
