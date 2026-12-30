# Click Book — Staging Environment Setup

Testing directly against production Supabase risks sending real emails, polluting student requests, or locking out the live desk. Supabase's free plan allows **2 active projects**, so you can keep a dedicated staging project.

## 1. Create the staging Supabase project
1. In the Supabase Dashboard, create a new project named `click-book-staging`.
2. Under **Authentication → Providers / Signups**:
   - Disable public sign-ups.
   - Enable email confirmation.
3. Under **Authentication → Users**, create test librarian account(s) for staging.

## 2. Apply SQL in order
In the staging **SQL Editor**, run:
1. [sql/schema.sql](../sql/schema.sql) (add your test librarian email to `public.librarians`)
2. [sql/links.sql](../sql/links.sql)
3. [sql/links_extra.sql](../sql/links_extra.sql) (optional)
4. [sql/mail.sql](../sql/mail.sql) (leave Vault secrets unset in staging so test requests do **not** send emails)

## 3. Deploy Edge Functions & secrets to staging
```bash
supabase link --project-ref YOUR_STAGING_PROJECT_REF
supabase secrets set TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
supabase secrets set GEMINI_API_KEY=your_test_or_shared_gemini_key
supabase functions deploy request-book
supabase functions deploy study-tutor
supabase functions deploy check-links
```
*(The Turnstile key above is Cloudflare's official always-pass test secret for development/staging only — never use it in production.)*

## 4. Test locally against staging
1. Copy [config.staging.example.js](../config.staging.example.js) to `config.staging.js` (gitignored) and fill in your staging URL and anon key.
2. Temporarily copy `config.staging.js` over `config.js` locally **without committing it**, or run a preview site on Render with staging Environment Variables:
   - `SUPABASE_URL` = staging URL
   - `SUPABASE_ANON_KEY` = staging anon key
   - `TURNSTILE_SITE_KEY` = `1x00000000000000000000AA`
   - `CONTACT_EMAIL` = your shared contact email

## 5. Run the cutover check in staging first
1. Submit a test request on the staging page.
2. Confirm it arrives in staging `public.requests`.
3. Run the commented cutover SQL from the bottom of `sql/schema.sql` (`drop policy "requests_insert_anyone"` + `revoke insert on public.requests from anon`), then verify form submission still works via `request-book` while direct `anon` insert is blocked.
