#!/usr/bin/env node
/*
 * Writes config.js for deployment.
 *
 * On Render the static site build command is:
 *   node build_config.js --require-env
 * It reads SUPABASE_URL and SUPABASE_ANON_KEY from Render Environment Variables
 * and writes them into config.js.
 * Optional env vars:
 *   TURNSTILE_SITE_KEY   -> public Cloudflare Turnstile site key
 *   ALLOWED_FILE_ORIGINS -> comma-separated extra HTTPS origins for B2/R2 files
 *   CONTACT_EMAIL        -> shared contact email for privacy/copyright requests
 *   R2_WORKER_URL        -> HTTPS URL of the Cloudflare R2 storage Worker (book files)
 *
 * On your computer, with no env vars set, config.js keeps its local fallback
 * values, so "python server.py" works without any build step.
 */
const fs = require("node:fs");
const path = require("node:path");

const CONFIG_FILE = path.join(__dirname, "config.js");
const requireEnv = process.argv.includes("--require-env");

/* Read one string value from the current config.js (used as the local fallback). */
function readExisting(name) {
  if (!fs.existsSync(CONFIG_FILE)) return "";
  const text = fs.readFileSync(CONFIG_FILE, "utf8");
  const match = text.match(new RegExp(`${name}\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
  if (!match) return "";
  try {
    return JSON.parse(`"${match[1]}"`);
  } catch {
    return "";
  }
}

function readExistingArray(name) {
  if (!fs.existsSync(CONFIG_FILE)) return [];
  const text = fs.readFileSync(CONFIG_FILE, "utf8");
  const match = text.match(new RegExp(`${name}\\s*:\\s*(\\[[\\s\\S]*?\\])`));
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1]);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function js(value) {
  return JSON.stringify(value);
}

const url = (process.env.SUPABASE_URL || "").trim();
const key = (process.env.SUPABASE_ANON_KEY || "").trim();
const envTurnstile = (process.env.TURNSTILE_SITE_KEY || "").trim();
const envOrigins = (process.env.ALLOWED_FILE_ORIGINS || "").trim();
const envContact = (process.env.CONTACT_EMAIL || "").trim();
const envR2 = (process.env.R2_WORKER_URL || "").trim();

if (Boolean(url) !== Boolean(key)) {
  console.error("Set both SUPABASE_URL and SUPABASE_ANON_KEY, or neither.");
  process.exit(1);
}

if (requireEnv && !(url && key)) {
  console.error(
    "Missing SUPABASE_URL or SUPABASE_ANON_KEY. " +
      "Add both in Render -> your service -> Environment, then deploy again."
  );
  process.exit(1);
}

if (!url || !key) {
  console.log(
    "SUPABASE_URL and SUPABASE_ANON_KEY are not set. " +
      "config.js keeps its local fallback values."
  );
  process.exit(0);
}

const turnstile = envTurnstile || readExisting("turnstileSiteKey");
const allowedFileOrigins = envOrigins
  ? envOrigins
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^https:\/\//i.test(s))
  : readExistingArray("allowedFileOrigins");
const contactEmail = envContact || readExisting("contactEmail");

/* R2 Worker URL must be HTTPS. An invalid value falls back to the existing value. */
let r2WorkerUrl = readExisting("r2WorkerUrl");
if (envR2) {
  if (/^https:\/\//i.test(envR2)) {
    r2WorkerUrl = envR2.replace(/\/+$/, "");
  } else {
    console.warn("R2_WORKER_URL is not an https:// URL. Keeping the old value.");
  }
}

const content = `/* Click Book backend settings.
   Written by build_config.js during deployment. Do not edit by hand on the server.
   On Render the Supabase URL and anon key come from Environment Variables. */
window.CLICK_BOOK_CONFIG = {
  supabaseUrl: ${js(url)},
  supabaseAnonKey: ${js(key)},
  /* Cloudflare Turnstile site key (public). Get it at https://dash.cloudflare.com -> Turnstile. */
  turnstileSiteKey: ${js(turnstile)},
  /* Optional extra HTTPS origins allowed for PDF/cover files (e.g. Backblaze B2 or Cloudflare R2 CDN URL). */
  allowedFileOrigins: ${js(allowedFileOrigins)},
  /* Optional shared contact email shown in the Privacy & Copyright section. */
  contactEmail: ${js(contactEmail)},
  /* Optional Cloudflare R2 Worker URL (https://...). Leave "" to keep using Supabase Storage. */
  r2WorkerUrl: ${js(r2WorkerUrl)},
};
`;

fs.writeFileSync(CONFIG_FILE, content, "utf8");
console.log("Wrote config.js from SUPABASE_URL and SUPABASE_ANON_KEY.");
