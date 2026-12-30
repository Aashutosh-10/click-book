# Click Book — Cloudflare R2 Storage Worker

Moves PDF, EPUB, and WebP cover storage from Supabase's 1 GB bucket to **Cloudflare R2 (10 GB free, \$0 egress)** while keeping Postgres, Auth, and Edge Functions in Supabase.

## Setup

1. **Create the R2 bucket** (requires a Cloudflare account with R2 enabled — card on file, first 10 GB-month free):
   ```bash
   npx wrangler login
   npx wrangler r2 bucket create click-book-files
   ```

2. **Configure `wrangler.jsonc`**:
   - Set `vars.SUPABASE_URL` to your Supabase project URL.
   - Set `vars.ALLOWED_ORIGINS` to your live Render origin (and staging/local origins if needed).
   - Generate up-to-date Worker types whenever bindings change:
     ```bash
     cd workers/r2-storage
     npx wrangler types
     ```

3. **Set the secret** (never commit secrets):
   ```bash
   npx wrangler secret put SUPABASE_ANON_KEY
   ```

4. **Deploy the Worker**:
   ```bash
   npx wrangler deploy
   ```
   Copy the deployed Worker URL (for example `https://click-book-r2.<subdomain>.workers.dev`).

5. **Allow the Worker origin on Render**:
   Add to Render → Environment Variables:
   ```
   ALLOWED_FILE_ORIGINS=https://click-book-r2.<subdomain>.workers.dev
   ```
   Both `script.js` and `admin.js` will immediately trust PDFs and WebP covers served from that HTTPS origin.

6. **Wire `admin.js` to R2**:
   Set `R2_WORKER_URL` on Render (Environment Variables) to the deployed Worker URL. `admin.js` then uses `PUT /upload/<name>`, `GET /usage`, and `DELETE /files/<key>` with the signed-in librarian's Supabase access token. Existing Supabase `book-files` URLs stay readable during migration, and leaving `R2_WORKER_URL` empty falls back to Supabase Storage. The desk storage bar shows the 10 GB R2 quota when the Worker is active.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` / `HEAD` | `/files/:key` | Public | Streams PDF/EPUB/WebP from R2 with `ETag` & caching |
| `PUT` | `/upload/:name` | Librarian JWT | Streams upload (max 50 MB) directly to R2 |
| `DELETE` | `/files/:key` | Librarian JWT | Deletes an object from R2 |
| `GET` | `/usage` | Librarian JWT | Paginated usage stats and file keys |
| `GET` | `/health` | Public | Liveness probe |
