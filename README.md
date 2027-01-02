# Click Book

**Free required books for students — read PDFs right inside the site.**

- Live site: <https://click-book.onrender.com>
- Librarian desk: <https://click-book.onrender.com/admin.html>
- Privacy / copyright / takedown contact: `clickonbook@gmail.com`

Click Book gives students their required textbooks at no cost, with a **Library-First** layout (`#shelf` → `#explore` → `#how` → `#request` → `#privacy`). Pick your standard once, read PDFs directly inside the site, revise with **Click Book AI**, and only submit a request if a book is missing.

## What the site has

- **The shelf (uploaded PDF/EPUB files only)** — `public.books` holds real, readable/downloadable uploaded PDFs and EPUBs (**no external link clutter on the Books shelf**). Includes:
  - WebP page-1 cover thumbnails, PDF metadata (**page count**, **file size**, **chapter count**, **scanned-PDF notice**), and source/permission badges.
  - Live search (title, subject, tags), **Subject dropdown**, **Sort** (`Newest`, `Title A–Z`, `By standard`), resource-type chips (**All**, **Textbook**, **Notes**, **Practical/Lab**, **Question Bank**, **Official Link**), and **Saved for exams** bookmarks (`localStorage`).
  - **In-page PDF reader** (`#reader-modal`) with a collapsible **Chapters TOC panel** (auto-extracted from PDF bookmarks; tap any chapter to jump to `#page=N` or open **Ask AI** for that chapter), mobile fallback (**Open PDF directly ↗**), EPUB card view, and next-step cross-links (**Important Qs**, **Revision Sheet**, **Past Papers**).
  - Shareable direct links (`🔗 Share`), **↓ Save offline**, and **⚑ Report a concern** on every card.
- **Your standard** — one header picker (`Standard 6`–`12`, `College — Year 1`–`3`) filters the shelf, request form, and Learn & play. Remembered locally with loose matching (`Std 10`, `Class 10`, `Grade 10`, `10`).
- **Four distinct app shells (mode switcher)** — persisted in `localStorage`:
  1. **Classic** — archival broadsheet masthead + catalog table toggle
  2. **Gen Z** — fresh-drops carousel + floating bottom pill dock
  3. **Gen Alpha** — XP / Level / Streak / Badges quest hub + launcher tiles
  4. **Futuristic** — left OS sidebar rail (`CLICK BOOK OS`) + 3-card Bento HUD
- **Command Palette (`Ctrl+K` / `Cmd+K`)** — keyboard-navigable (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`) search across **books, Learn & play links, actions, AND saved AI Question Banks** (`❓` question results jump straight to the matching book's AI drawer).
- **Click Book AI (`study-tutor`)** — questions go **only to Google Gemini** using the book title, subject, standard, language, and optional chapter — **never the book text** and **never any copied third-party solution bank**. Features:
  - **Book picker dropdown** (`#aiBookSelect`) so global **Launch AI Tutor** buttons let students pick any book (or stay in General study mode).
  - **Language toggle** (`English`, `Hinglish`, `हिन्दी (Hindi)`, `मराठी (Marathi)`), cached independently per language.
  - **Board- & subject-aware tutor brain** — detects Maharashtra SSC/HSC titles (`Kumarbharati`, `Aksharbharati`, `Lokbharati`, `Science Part I/II`, `Mathematics Part I/II`) and strictly separates **non-numerical humanities** (`🗺️ Key Concepts & Maps`, `⚖️ Distinguish / Compare`), **languages** (`✍️ Grammar & Writing`, `📄 Writing Format`), and **STEM** (`📐 Key Formulas`, `🧮 Solved Example`) so Geography/History/Languages never get unwanted formulas or numericals.
  - **Shared cached study banks (`public.question_banks`):**
    - **⭐ Important Questions** — 15–20 original exam-style questions per book with **answers hidden first** (`Show answer` toggle with `aria-expanded`), **Show all / Hide all**, **🎯 Practice quiz (5 Qs)** with `localStorage` best scores, and **🔁 Missed (N)** retry queue.
    - **⚡ Quick Revision** — cached 1-page revision sheet (`rev|` key): summary, definitions, formulas, common mistakes, memory tips.
    - **📄 Past Papers** — verified free official links (CBSE Academic / CBSE Previous Years / NDLI / MIT OCW / NPTEL — zero DIKSHA/NCERT link redirects) + one cached original AI practice sample paper (`papers|` key). Still returns verified links even if Gemini hits a transient `503`.
  - **One-tap follow-ups** under every bot reply (**Copy**, **Simplify**, **Example**, **Practice Q**), **✅ Check my answer** draft grader, **Clear chat** (`🗑️`), **🖨️ Print / Save PDF** (`@media print` clean study sheet), KaTeX math rendering, `1400`-token replies, automatic retry on transient `429`/`503`, and atomic per-IP rate limiting (10/min students; 60/min librarians).
  - Required disclaimer on every generated bank/paper: *"AI practice questions. Check answers with your textbook."*
- **Student request form (`request-book`)** — name, standard, purpose, required **Email or phone** contact, optional book title, and server-verified Cloudflare Turnstile with atomic rate limiting. Direct anonymous table inserts are blocked (HTTP 401).
- **Learn and play** — curated free study sites and optional brain games per standard, with local bookmarks (**Saved links** toggle) and **Report broken link** actions. *(No DIKSHA/NCERT redirect links.)*
- **Realtime live updates** — announcement banner and featured book update open tabs instantly via Supabase Realtime (`sql/site_settings.sql`).
- **Offline mode (PWA)** — `sw.js` uses network-first for page shell files (`click-book-shell-v8`) and a bounded cache-first store for opened books (`click-book-books-v2`, capped at 15 books) with **Clear offline books** and cache size display.
- **Privacy, retention & copyright** — plain-language notice explaining collected data, Google Gemini usage, **30-day fulfilled-request retention** (`pg_cron` daily cleanup + manual desk button), and contact email `clickonbook@gmail.com`.
- **Librarian desk (`admin.html`)** — Supabase Auth sign-in gated by `public.is_librarian()` (`public.librarians` allowlist):
  - Live stats bar, request fulfillment/deletion, **Clean fulfilled > 30 days**, `.zip` backup/restore (requests, books, links, book files, WebP covers).
  - **Live site banner & featured book** controls (`site_settings`).
  - Batch book upload with duplicate skipping, orphan storage cleanup, **auto PDF inspection** (page count, file size, selectable-text check, TOC bookmarks), and **Scan TOC** button to backfill existing uploaded PDFs.
  - **In-page Edit Modal** for books, links, and saved AI banks (no `window.prompt()`).
  - **AI Question Banks & Sample Papers Manager** — search, filter (`Bank` / `Rev` / `Paper`), edit JSON, **Regen** (librarian-only cache bypass), **Delete**, and **Create banks for all books** batch runner.
  - Paginated storage usage (`1 GB` free Supabase Storage), unused file cleanup, link management, and SSRF-guarded **Check Links** (`check-links`).

## Privacy, Legal & Backup Safety

- **Zero copyrighted third-party content:** no scraped or copied books, questions, answers, papers, or layouts. All AI questions/answers/revision sheets are original, labeled clearly as AI practice material.
- **Never export `public.requests` to public GitHub Actions artifacts.** `.github/workflows/supabase-backup.yml` covers public catalog tables only (`books`, `links`). Keep backups containing student requests private via `admin.html`.
- Local private files `data/secret.txt`, `data/requests.json`, and `data/books.json` are git-ignored and untracked.
- Keep **public sign-ups disabled** and **email confirmation enabled** in Supabase Auth (both production and staging). Rotate any exposed Resend or Gemini API key immediately in their respective dashboards (never paste keys in chat).

## Architecture

| Part | Service |
| --- | --- |
| Static site / optional SSR | Render Static Site (live) or Render Free Web Service via `server.mjs` + `render.yaml` |
| Database, Auth, Storage, Realtime | Supabase Postgres + Auth + `book-files` bucket (**1 GB free**, no card) |
| Book requests | Edge Function `request-book` (Turnstile verify + atomic rate limit) |
| AI tutor & shared banks | Edge Function `study-tutor` → Google Gemini only |
| Link checker | Edge Function `check-links` (librarian-only, concurrency-limited, DNS SSRF guard) |
| Email notices | Database trigger `sql/mail.sql` → Resend (secrets in Supabase Vault) |
| Optional future scaling | `workers/b2-storage/` — zero-card Backblaze B2 private bucket + Cloudflare Worker scaffold |
| Offline mode | Service worker `sw.js` (`click-book-shell-v8`) + `manifest.json` |

## Render Settings (Static Site)

- **Build Command:** `node build_config.js --require-env`
- **Publish Directory:** `.`
- **Environment Variables:**
  - `SUPABASE_URL` = your Supabase project URL
  - `SUPABASE_ANON_KEY` = your Supabase anon (public) key
  - `TURNSTILE_SITE_KEY` = optional; falls back to `config.js`
  - `CONTACT_EMAIL` = optional; overrides `config.js` (default: `clickonbook@gmail.com`)
- **Security Headers:** configure the header rules from `_headers` in **Render → Static Site → Headers** (including `wss://*.supabase.co` in `connect-src`).

## Supabase SQL & Edge Function Secrets

Run once in **Supabase → SQL Editor** when setting up a fresh project:
1. `sql/schema.sql` — tables, constraints, `librarians` allowlist, atomic rate limiter, RLS, `book-files` storage policies, `pg_cron` 30-day fulfilled cleanup
2. `sql/links.sql` (and optionally `sql/links_extra.sql`) — Learn & play links
3. `sql/mail.sql` — Resend email notification trigger (uses Vault secrets `clickbook_resend_key` and `clickbook_mail_to`)
4. `sql/site_settings.sql` — live announcement banner, featured book, Realtime publication
5. `sql/question_bank.sql` — shared `public.question_banks` table + librarian edit/delete policy
6. `sql/books_chapters_meta.sql` — optional `page_count`, `file_size_bytes`, `has_text_layer`, `chapters` columns on `public.books`

Edge Function secrets:
- `request-book`: `TURNSTILE_SECRET_KEY` (required)
- `study-tutor`: `GEMINI_API_KEY` (required), `GEMINI_MODEL` (optional, defaults to `gemini-3.5-flash-lite` with fallback `gemini-flash-lite-latest`)
- `check-links`: no extra secret required

## Files

```
index.html                         Student page (Library-First flow, reader + TOC, AI drawer, Ctrl+K)
admin.html                         Librarian desk (requests, live controls, upload/TOC, banks, links)
styles.css                         Core styles across 4 themes + AI/reader/@media print styles
shells.css                         4 distinct app shells, banner, toast, Command Palette
admin.css                          Librarian desk & in-page Edit Modal styles
script.js                          Requests/Turnstile, shelf, filters, reader TOC, AI drawer, quiz, print
app-dynamic.js                     4 app shells, Realtime, XP/streak, share URLs, Ctrl+K Q&A search
admin.js                           Safe DOM rendering (no innerHTML), PDF TOC scan, bank manager, backup
config.js                          Local fallback config (rewritten by build_config.js on Render)
config.staging.example.js          Template for a separate staging Supabase project
build_config.js                    Writes config.js from Render Environment Variables
sw.js                              Service worker (click-book-shell-v8, bounded 15-book cache)
manifest.json                      Web app manifest
server.mjs                         Zero-dependency Node.js SSR + REST API server
server.py                          Small local Python preview server
package.json / render.yaml         Node SSR scripts & Render Free Web Service blueprint
_headers / robots.txt / sitemap.xml Security headers & SEO defaults
sql/schema.sql                     Core schema, RLS, librarians, rate limit RPC, pg_cron
sql/links.sql / links_extra.sql    Learn & play table & curated links (no DIKSHA/NCERT)
sql/mail.sql                       Resend email trigger (Vault secrets)
sql/site_settings.sql              Live banner, featured book, Realtime publication
sql/question_bank.sql              Shared AI banks & librarian edit/delete RLS policy
sql/books_chapters_meta.sql        PDF page count, size, text-layer check & chapters JSONB
sql/books_official_seed.sql        Deprecated no-op (Books shelf is uploaded files only)
sql/books_papers_and_cleanup.sql   Safe preview/cleanup helpers & Geography note fix
supabase/functions/request-book/   Turnstile-verified request endpoint
supabase/functions/study-tutor/    Gemini-only AI tutor, banks, revision sheets & past papers
supabase/functions/check-links/    Librarian-only SSRF-guarded link checker
workers/b2-storage/                Optional zero-card Backblaze B2 + Cloudflare Worker scaffold
.github/workflows/ci.yml           Static JS/CSS/manifest syntax checks
.github/workflows/supabase-backup.yml Public catalog backup workflow (no student requests)
docs/STAGING.md                    Step-by-step staging environment setup guide
```

## Full Dynamic SSR Server (`server.mjs`)

Click Book includes a zero-dependency **Node.js SSR + REST API server** (`Node >= 20`):
- `GET /` — server-rendered homepage with live stats, announcement banner & hydration
- `GET /std/:slug` — class pages (`/std/10`, `/std/12`, `/std/college-1`, etc.) with custom SEO/OG metadata
- `GET /book/:id` — per-book pages with **cover `og:image`**, visible **breadcrumbs**, **`BreadcrumbList` + `LearningResource` JSON-LD**, metadata, clickable `#page=N` chapters, inline PDF reader, and **"More books for Standard X"** cross-links
- `GET /sitemap.xml` & `/robots.txt` — dynamically generated from live Supabase `books`
- `GET /api/health`, `/api/stats`, `/api/books`, `/api/books/:id`, `/api/links`, `/api/settings`
- Strict static allowlist blocking `.env`, `data/*.json`, `data/secret.txt`, `sql/*`, `supabase/*`, `server.mjs`, plus all 5 security headers.

Run locally:
```bash
npm start
```

## Local Preview vs. Staging

```bash
python server.py
# or
npm start
```

Open <http://127.0.0.1:5173>. **Warning:** `config.js` points to the live Supabase project by default, so requests submitted from local preview reach the live librarian desk. See [docs/STAGING.md](docs/STAGING.md) for setting up a separate free staging Supabase project.
