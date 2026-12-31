# Click Book — Zero-Card Backblaze B2 + Cloudflare Worker

Optional **10 GB free, \$0 egress, ZERO credit card** PDF storage upgrade for when Supabase's 1 GB `book-files` bucket fills up.

- **Backblaze B2 (private bucket):** 10 GB free with **no credit card required** (keep the bucket **private** — public buckets may prompt for card verification).
- **Cloudflare Workers Free:** 100,000 requests/day with **no credit card** (`*.workers.dev`).
- **Cloudflare Bandwidth Alliance:** **\$0 egress** from Backblaze B2 through Cloudflare.
- **Presigned PUT uploads:** browsers upload PDFs straight to private B2 using short-lived 10-minute URLs, avoiding Worker request-body limits.

## Setup (only when ready to upgrade past 1 GB)

1. Create a **private** Backblaze B2 bucket (e.g. `click-book-private`) and note its **S3 Endpoint** (`s3.<region>.backblazeb2.com`) and **Region**.
2. Create a bucket-scoped **Application Key** (`readFiles`, `writeFiles`, `deleteFiles`, `listFiles`).
3. Update `vars` in [wrangler.jsonc](./wrangler.jsonc) (`B2_ENDPOINT`, `B2_REGION`, `B2_BUCKET_NAME`).
4. Set secrets (never commit keys):
   ```bash
   cd workers/b2-storage
   npx wrangler login
   npx wrangler secret put B2_KEY_ID
   npx wrangler secret put B2_APP_KEY
   npx wrangler secret put SUPABASE_ANON_KEY
   npx wrangler types
   npx wrangler deploy
   ```
5. `sw.js` already caches `/files/*.pdf` and `/files/*.epub` responses offline automatically (up to 15 books).
