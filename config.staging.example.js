/* Click Book STAGING backend settings template.
   Copy this file to `config.staging.js` (gitignored) for local testing against
   a second free Supabase project (`click-book-staging`). Never put live production
   service_role keys or private secrets in any browser config file. */
window.CLICK_BOOK_CONFIG = {
  supabaseUrl: "https://YOUR_STAGING_PROJECT_REF.supabase.co",
  supabaseAnonKey: "YOUR_STAGING_SUPABASE_ANON_KEY",
  /* Use Cloudflare Turnstile's official always-pass test key in staging:
     1x00000000000000000000AA (site key) + 1x0000000000000000000000000000000AA (secret). */
  turnstileSiteKey: "1x00000000000000000000AA",
  /* Optional HTTPS origin for a staging Cloudflare R2 Worker */
  allowedFileOrigins: [],
  /* Shared contact email shown in the Privacy & Copyright section */
  contactEmail: "",
  /* Optional staging Cloudflare R2 Worker URL (https://...). Leave "" to use Supabase Storage. */
  r2WorkerUrl: "",
};
