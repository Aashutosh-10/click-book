/* Click Book backend settings.
   These are the local fallback values for "python server.py".
   On Render, build_config.js rewrites this file with SUPABASE_URL and
   SUPABASE_ANON_KEY from Render Environment Variables during deployment. */
window.CLICK_BOOK_CONFIG = {
  supabaseUrl: "https://qklexaaqenpwniysorpp.supabase.co",
  supabaseAnonKey:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFrbGV4YWFxZW5wd25peXNvcnBwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNTk2NzgsImV4cCI6MjExMjgzNTY3OH0.XuaHvGQm2scm8SXtPyB4idbg9vp_CvSCgJ3c3OgwJWw",
  /* Cloudflare Turnstile site key (public). Get it at https://dash.cloudflare.com -> Turnstile. */
  turnstileSiteKey: "0x4AAAAAAGyzpWh3j6Gq_5F_",
  /* Optional extra HTTPS origins allowed for PDF/cover files (e.g. Backblaze B2 or Cloudflare R2 CDN URL). */
  allowedFileOrigins: [],
  /* Shared contact email shown in the Privacy & Copyright section. */
  contactEmail: "aashutoshmishra2008@gmail.com",
  /* Optional Cloudflare R2 Worker URL (https://...). Leave "" to keep using Supabase Storage. */
  r2WorkerUrl: "",
};
