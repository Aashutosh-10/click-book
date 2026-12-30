# Click Book

**Free required books for students.**

Live site: <https://click-book.onrender.com>
Librarian desk: <https://click-book.onrender.com/admin.html>

Click Book gives a student their required textbook at no cost. A student enters
their name, standard, purpose and an email or phone contact (plus an optional
book title). The request is verified by Cloudflare Turnstile, saved to Supabase,
and emailed to the librarian desk.

## What the site has

- **Student request form** — name, standard, purpose, required **Email or
  phone** contact, optional book title, and Cloudflare Turnstile verification.
  Submissions go through the `request-book` Edge Function, which verifies
  Turnstile server-side, validates fields, and applies an atomic per-IP rate
  limit before saving.
- **The shelf** — books added from the librarian desk (PDF or EPUB), with
  optional **source/permission badges**, WebP cover thumbnails for PDFs, live
  search (title, subject, tags), resource-type filter chips (**All**, **Textbook**,
  **Notes**, **Practical/Lab**, **Question Bank**, **Official Link**),
  **Saved for exams** bookmarks (`localStorage`), an in-page PDF reader,
  **Ask AI**, and a **Report a concern** link on each card.
- **Your standard** — one header picker (`Standard 6` to `12`, `College — Year 1`
  to `3`) filters the shelf, request form, and Learn & play. Remembered on the
  device. Loose matching handles `Standard 10`, `Std 10`, `Class 10`, `Grade 10`,
  and `10`.
- **Four page styles** — Classic, Gen Z, Gen Alpha, and Futuristic, switched
  from the header and remembered on the device.
- **AI study drawer (`study-tutor`)** — each book has an **Ask AI** button.
  Questions go **only to Google Gemini** with the book title, subject and
  standard — **never the book text**. Math renders with KaTeX. Rate-limited
  atomically per IP (10/min for students; 60/min for signed-in librarians
  during batch tagging).
- **Offline mode (PWA)** — installable web app. `sw.js` uses network-first for
  page shell files (`click-book-shell-v2`) and a bounded cache-first store for
  opened books (`click-book-books-v2`, capped at 15 books) with a **Clear
  offline books** button and cached size display under the shelf.
- **Learn and play** — free study links and optional brain games per standard.
  Each link can be bookmarked locally, and a **Saved links** toggle shows only
  bookmarked links. Each card has a **Report broken link** action. See
  `sql/links_extra.sql` for additional curated official/free resources (MDN,
  CS50, freeCodeCamp, OpenStax, PhET, StoryWeaver, Project Gutenberg, roadmap.sh).
- **Privacy, retention & copyright** — plain-language section on the student
  page explaining collected data, access, 30-day fulfilled-request retention,
  Google Gemini AI usage, and how to report broken links, deletion requests, or
  copyright concerns.
- **Librarian desk (`admin.html`)** — Supabase Auth sign-in gated by
  `public.is_librarian()` (backed by the `public.librarians` allowlist table),
  stats bar, request fulfillment/deletion, batch book upload with duplicate
  skipping, orphan file cleanup on failed DB insert, optional source/license
  fields, paginated storage stats (1 GB on Supabase Storage, or 10 GB when the
  Cloudflare R2 Worker is set), unused file cleanup, a **Clean fulfilled > 30
  days** button for the 30-day request retention, link management,
  authenticated link health checks (`check-links` with DNS SSRF checks and
  bounded concurrency), and `.zip` backup/restore (requests, books, links, book
  files, **and** WebP cover images).

## Privacy & Backup Safety

- **Never export `public.requests` to public GitHub Actions artifacts.**
  `.github/workflows/supabase-backup.yml` exports only public catalog tables
  (`public.books` and `public.links`). Keep backups containing student requests
  private (local drive or encrypted private storage via `admin.html`).
- Local files `data/secret.txt`, `data/requests.json`, and `data/books.json`
  are ignored by `.gitignore` and untracked from Git.
- Public sign-ups in Supabase Auth should stay **disabled**, with email
  confirmation **enabled**.

## Architecture

| Part | Service |
| --- | --- |
| Static pages | Render Static Site |
| Database, Auth, Storage | Supabase Postgres + Auth + `book-files` bucket (optional Cloudflare R2 for book files) |
| Book requests | Edge Function `request-book` (Turnstile verify + atomic rate limit) |
| AI study helper | Edge Function `study-tutor` → Google Gemini |
| Link checker | Edge Function `check-links` (librarian-only, concurrency-limited, DNS SSRF guard) |
| Email notices | Database trigger `sql/mail.sql` → Resend (secrets in Supabase Vault) |
| Offline mode | Service worker `sw.js` + `manifest.json` |

### Cloudflare R2 Storage Upgrade (10× Free PDF Space)

Supabase Postgres (500 MB free) is plenty for metadata, requests and links. The
**Cloudflare R2** Worker in `workers/r2-storage/` stores book files (10 GB free,
\$0 egress, streams uploads directly with `is_librarian()` auth).

When Render has `R2_WORKER_URL` set, `admin.js` sends new uploads to the Worker
(`PUT /upload/<name>`), reads usage from `GET /usage`, and deletes with
`DELETE /files/<key>` using the signed-in librarian's Supabase token. Old
Supabase `book-files` URLs stay readable during migration, and when
`R2_WORKER_URL` is empty everything falls back to Supabase Storage. Add the
Worker origin to `ALLOWED_FILE_ORIGINS` so browsers accept its PDF and cover
URLs. The desk storage bar shows the 10 GB R2 quota when the Worker is active.
See `workers/r2-storage/README.md` for setup commands and `docs/STAGING.md` for
setting up a separate free staging Supabase project.

## Render Settings (Static Site)

- **Build Command:** `node build_config.js --require-env`
- **Publish Directory:** `.`
- **Environment Variables:**
  - `SUPABASE_URL` = your Supabase project URL
  - `SUPABASE_ANON_KEY` = your Supabase anon (public) key
  - `TURNSTILE_SITE_KEY` = optional; falls back to `config.js`
  - `ALLOWED_FILE_ORIGINS` = optional comma-separated HTTPS origins for B2/R2 PDF/cover URLs
  - `CONTACT_EMAIL` = optional shared email shown in the Privacy & Copyright section
  - `R2_WORKER_URL` = optional HTTPS URL of the Cloudflare R2 storage Worker; leave unset to use Supabase Storage

## Supabase Edge Function Secrets

- `request-book`: `TURNSTILE_SECRET_KEY` (required), plus Supabase-provided env vars
- `study-tutor`: `GEMINI_API_KEY` (required), `GEMINI_MODEL` (optional, defaults to `gemini-3.5-flash-lite` with fallback `gemini-flash-lite-latest`)
- `check-links`: no extra secret (uses Supabase-provided env vars)

## Files

```
index.html     Student page: hero, how it works, request form, shelf,
               offline bar, Learn & play, privacy notice, reader, AI drawer
admin.html     Librarian desk: sign-in, stats, requests, book upload, links
styles.css     Page styles (Classic, Gen Z, Gen Alpha, Futuristic)
admin.css      Librarian desk styles
script.js      Turnstile + request-book, shelf, bookmarks, offline bar, reader, AI drawer
admin.js       Safe DOM rendering, backup/restore (with covers), upload + orphan cleanup
config.js      Local fallback config (rewritten by build_config.js on Render)
build_config.js Writes config.js from Render Environment Variables
sw.js          Service worker (network-first shell, capped book cache)
manifest.json  Web app manifest
server.py      Small local preview server (random password unless CLICKBOOK_PASSWORD is set)
sql/schema.sql Tables, constraints, librarians allowlist, atomic rate limiter, RLS & storage
sql/links.sql  Learn & play table and starting links (RLS uses is_librarian())
sql/links_extra.sql Optional curated official/free study links
sql/mail.sql   Resend mail trigger (Vault secrets only, includes student contact)
supabase/functions/request-book/index.ts  Turnstile-verified request endpoint
supabase/functions/study-tutor/index.ts   Gemini-only AI helper with atomic rate limit
supabase/functions/check-links/index.ts   Librarian-only link health checker
.github/workflows/supabase-backup.yml     Public catalog backup only (no student requests)
workers/r2-storage/                       Cloudflare R2 storage Worker (10 GB free, $0 egress)
config.staging.example.js                 Template for a separate staging Supabase project
docs/STAGING.md                           Step-by-step staging environment setup guide
```

## Local Preview vs. Staging

```bash
python server.py
```

Open <http://127.0.0.1:5173>. **Warning:** `config.js` points to the live
Supabase project by default, so requests submitted from local preview reach the
live librarian desk. For safe testing, create a second free Supabase project as
a staging environment and point a local `config.js` (or Render preview env) to it.

If `CLICKBOOK_PASSWORD` is not set when running `server.py`, a random one-time
password is generated and printed in the terminal for local API preview.
