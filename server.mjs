#!/usr/bin/env node
/**
 * Click Book — Full Dynamic Server (Node.js SSR + REST API + Static Assets).
 * Zero external dependencies (Node >= 20 built-ins only).
 *
 * Dynamic SSR Routes:
 *   GET /              -> Server-rendered homepage with live stats, banner & initial catalog
 *   GET /std/:slug     -> Server-rendered standard page (custom SEO/OG + pre-selected class)
 *   GET /book/:id      -> Server-rendered book page with per-book cover/title OG preview & PDF reader
 *   GET /sitemap.xml   -> Dynamic XML sitemap including every live book from Supabase
 *   GET /robots.txt    -> Dynamic robots.txt
 *
 * JSON API Endpoints:
 *   GET /api/health    -> Health check (for uptime monitoring)
 *   GET /api/stats     -> Live public_stats() counts
 *   GET /api/books     -> Filtered live books (?standard=...&q=...)
 *   GET /api/books/:id -> Single live book JSON
 *   GET /api/links     -> Filtered live Learn & play links (?standard=...&category=...)
 *   GET /api/settings  -> Live public site_settings (announcement + featured book)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || process.env.CLICKBOOK_PORT || 5173);
const HOST = process.env.HOST || "0.0.0.0";
const CACHE_TTL_MS = 30 * 1000;

/* Load Supabase config from env vars, falling back to config.js for local dev. */
function loadConfig() {
  let url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  let anonKey = (process.env.SUPABASE_ANON_KEY || "").trim();
  const siteUrl = (process.env.PUBLIC_SITE_URL || "https://click-book.onrender.com").replace(/\/+$/, "");

  if (!url || !anonKey) {
    try {
      const text = fs.readFileSync(path.join(__dirname, "config.js"), "utf8");
      const urlMatch = text.match(/supabaseUrl\s*:\s*"([^"]+)"/);
      const keyMatch = text.match(/supabaseAnonKey\s*:\s*"([^"]+)"/);
      if (!url && urlMatch) url = urlMatch[1].trim().replace(/\/+$/, "");
      if (!anonKey && keyMatch) anonKey = keyMatch[1].trim();
    } catch {
      /* ignore missing config.js */
    }
  }
  return { url, anonKey, siteUrl };
}

const CFG = loadConfig();

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://challenges.cloudflare.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; " +
    "font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net data:; " +
    "img-src 'self' https://*.supabase.co data: blob:; " +
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://cdn.jsdelivr.net; " +
    "frame-src 'self' https://challenges.cloudflare.com https://*.supabase.co; " +
    "worker-src 'self' blob: https://cdn.jsdelivr.net; " +
    "object-src 'none'; " +
    "base-uri 'self';",
};

const STANDARDS = [
  { slug: "6", label: "Standard 6" },
  { slug: "7", label: "Standard 7" },
  { slug: "8", label: "Standard 8" },
  { slug: "9", label: "Standard 9" },
  { slug: "10", label: "Standard 10" },
  { slug: "11", label: "Standard 11" },
  { slug: "12", label: "Standard 12" },
  { slug: "college-1", label: "College — Year 1" },
  { slug: "college-2", label: "College — Year 2" },
  { slug: "college-3", label: "College — Year 3" },
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

/* Explicitly block sensitive/server files from static file serving. */
const ALLOWED_STATIC = new Set([
  "/admin.html",
  "/admin.css",
  "/admin.js",
  "/styles.css",
  "/shells.css",
  "/script.js",
  "/app-dynamic.js",
  "/config.js",
  "/sw.js",
  "/manifest.json",
  "/data/icon-192.png",
  "/data/icon-512.png",
]);

/* ---------- Escaping & URL safety ---------- */
function escHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeJsonForScript(obj) {
  return JSON.stringify(obj)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

function safeUrl(value) {
  try {
    const u = new URL(String(value || "").trim());
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function safeBookUrl(value) {
  const href = safeUrl(value);
  if (!href || !CFG.url) return null;
  try {
    return new URL(href).origin.toLowerCase() === new URL(CFG.url).origin.toLowerCase()
      ? href
      : null;
  } catch {
    return null;
  }
}

function normalizeStandard(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\u2014\u2013-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(standard|std\.?|class|grade)\s*/, "")
    .trim();
}

function findStandardBySlug(slug) {
  const s = String(slug || "").toLowerCase().trim();
  return STANDARDS.find((item) => item.slug === s) || null;
}

/* ---------- Lightweight cached Supabase REST fetcher ---------- */
const cache = {
  books: { at: 0, data: [] },
  links: { at: 0, data: [] },
  stats: { at: 0, data: { book_count: null, request_count: null } },
  settings: { at: 0, data: {} },
};

async function sbFetch(apiPath, options = {}) {
  if (!CFG.url || !CFG.anonKey) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${CFG.url}${apiPath}`, {
      ...options,
      headers: {
        apikey: CFG.anonKey,
        Authorization: `Bearer ${CFG.anonKey}`,
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getBooksCached() {
  if (Date.now() - cache.books.at < CACHE_TTL_MS && cache.books.at > 0) {
    return cache.books.data;
  }
  const cols =
    "id,title,standard,note,cover_color,file_url,cover_url,tags,source_name,source_url,license_note,page_count,file_size_bytes,has_text_layer,chapters,created_at";
  let data = await sbFetch(`/rest/v1/books?select=${cols}&order=created_at.desc`);
  if (!Array.isArray(data)) {
    data = await sbFetch(
      `/rest/v1/books?select=id,title,standard,note,cover_color,file_url,cover_url,tags,source_name,source_url,license_note,created_at&order=created_at.desc`
    );
  }
  if (!Array.isArray(data)) {
    data = await sbFetch(
      `/rest/v1/books?select=id,title,standard,note,cover_color,file_url,cover_url,tags,created_at&order=created_at.desc`
    );
  }
  if (Array.isArray(data)) {
    cache.books = { at: Date.now(), data };
    return data;
  }
  return cache.books.data;
}

async function getLinksCached() {
  if (Date.now() - cache.links.at < CACHE_TTL_MS && cache.links.at > 0) {
    return cache.links.data;
  }
  const data = await sbFetch(
    "/rest/v1/links?select=id,title,url,tag,description,category,standard,standards&order=created_at.asc"
  );
  if (Array.isArray(data)) {
    cache.links = { at: Date.now(), data };
    return data;
  }
  return cache.links.data;
}

async function getStatsCached() {
  if (Date.now() - cache.stats.at < CACHE_TTL_MS && cache.stats.at > 0) {
    return cache.stats.data;
  }
  const data = await sbFetch("/rest/v1/rpc/public_stats", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (data && typeof data === "object") {
    cache.stats = { at: Date.now(), data };
    return data;
  }
  return cache.stats.data;
}

async function getSettingsCached() {
  if (Date.now() - cache.settings.at < CACHE_TTL_MS && cache.settings.at > 0) {
    return cache.settings.data;
  }
  const rows = await sbFetch("/rest/v1/site_settings?select=key,value");
  if (Array.isArray(rows)) {
    const map = {};
    rows.forEach((row) => {
      if (row && row.key) map[row.key] = row.value || {};
    });
    cache.settings = { at: Date.now(), data: map };
    return map;
  }
  return cache.settings.data;
}

/* ---------- HTML Helpers ---------- */
let indexTemplate = "";
try {
  indexTemplate = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
} catch {
  indexTemplate = "";
}

function send(res, status, body, contentType = "text/html; charset=utf-8", extra = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), "utf8");
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": contentType,
    "Content-Length": String(buf.length),
    ...extra,
  });
  res.end(buf);
}

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), "application/json; charset=utf-8", {
    "Cache-Control": "public, max-age=15",
  });
}

function renderIndexSsr({ title, description, canonicalUrl, preselectedStandard, books, stats, settings }) {
  let html = indexTemplate;
  if (!html) return "<h1>Click Book</h1><p>index.html not found.</p>";

  if (title) {
    html = html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escHtml(title)}</title>`)
      .replace(
        /<meta property="og:title" content="[^"]*"\s*\/?>/i,
        `<meta property="og:title" content="${escHtml(title)}" />`
      )
      .replace(
        /<meta name="twitter:title" content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:title" content="${escHtml(title)}" />`
      );
  }
  if (description) {
    html = html
      .replace(
        /<meta name="description" content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${escHtml(description)}" />`
      )
      .replace(
        /<meta property="og:description" content="[^"]*"\s*\/?>/i,
        `<meta property="og:description" content="${escHtml(description)}" />`
      )
      .replace(
        /<meta name="twitter:description" content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:description" content="${escHtml(description)}" />`
      );
  }
  if (canonicalUrl) {
    html = html
      .replace(
        /<link rel="canonical" href="[^"]*"\s*\/?>/i,
        `<link rel="canonical" href="${escHtml(canonicalUrl)}" />`
      )
      .replace(
        /<meta property="og:url" content="[^"]*"\s*\/?>/i,
        `<meta property="og:url" content="${escHtml(canonicalUrl)}" />`
      );
  }

  /* Inject live stats immediately (zero "—" flash on first paint). */
  if (stats && stats.book_count !== null && stats.book_count !== undefined) {
    html = html.replace(
      /<dt id="stat-books-count">[\s\S]*?<\/dt>/,
      `<dt id="stat-books-count">${escHtml(stats.book_count)}</dt>`
    );
  }
  if (stats && stats.request_count !== null && stats.request_count !== undefined) {
    const reqText = stats.request_count > 0 ? `${stats.request_count}+` : "0";
    html = html.replace(
      /<dt id="stat-requests-count">[\s\S]*?<\/dt>/,
      `<dt id="stat-requests-count">${escHtml(reqText)}</dt>`
    );
  }

  /* Inject live announcement banner straight into HTML when enabled. */
  const ann = settings && settings.announcement;
  if (ann && ann.enabled && ann.text) {
    const linkHref = ann.url ? safeUrl(ann.url) : null;
    const linkHtml = linkHref
      ? ` <a href="${escHtml(linkHref)}" target="_blank" rel="noopener noreferrer">Learn more ↗</a>`
      : "";
    html = html.replace(
      /<div id="liveBanner" class="live-banner"[^>]*><\/div>/,
      `<div id="liveBanner" class="live-banner" role="region" aria-label="Library announcement"><span>📣 ${escHtml(ann.text)}</span>${linkHtml}</div>`
    );
  }

  /* Hydrate initial server payload into window so client renders instantaneously. */
  const initPayload = {
    ssr: true,
    preselectedStandard: preselectedStandard || "",
    stats: stats || null,
    settings: settings || {},
    booksCount: Array.isArray(books) ? books.length : 0,
  };
  html = html.replace(
    "</head>",
    `<script>window.__CLICKBOOK_INITIAL__=${safeJsonForScript(initPayload)};</script>\n</head>`
  );

  return html;
}

function renderBookPage(book, origin, allBooks = []) {
  const title = `${book.title} (${book.standard}) — Click Book`;
  const desc = [
    `Free book on Click Book for ${book.standard}.`,
    book.note || "",
    book.source_name ? `Source: ${book.source_name}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const canonical = `${origin}/book/${encodeURIComponent(book.id)}`;
  const coverUrl = book.cover_url ? safeBookUrl(book.cover_url) : null;
  const ogImage = coverUrl || `${origin}/data/icon-512.png`;
  const fileUrl = book.file_url ? safeBookUrl(book.file_url) : null;
  const sourceUrl = book.source_url ? safeUrl(book.source_url) : null;
  const isPdf = Boolean(fileUrl && /\.pdf(?:[?#]|$)/i.test(fileUrl));
  const openHref = fileUrl || sourceUrl || "";
  const badges = [book.source_name, book.license_note].filter(Boolean).join(" · ");
  const stdObj = STANDARDS.find((s) => normalizeStandard(s.label) === normalizeStandard(book.standard));
  const stdHref = stdObj ? `/std/${stdObj.slug}` : "/";
  const chapters = Array.isArray(book.chapters)
    ? book.chapters.filter((ch) => ch && ch.title && Number(ch.page) >= 1)
    : [];
  const metaParts = [];
  if (book.page_count) metaParts.push(`${book.page_count} pages`);
  if (book.file_size_bytes) {
    const mb = book.file_size_bytes / (1024 * 1024);
    metaParts.push(mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(book.file_size_bytes / 1024))} KB`);
  }
  if (book.has_text_layer === false) metaParts.push("Scanned PDF");
  const related = (Array.isArray(allBooks) ? allBooks : [])
    .filter((b) => b && b.id !== book.id && normalizeStandard(b.standard) === normalizeStandard(book.standard))
    .slice(0, 6);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
          { "@type": "ListItem", position: 2, name: book.standard, item: `${origin}${stdHref}` },
          { "@type": "ListItem", position: 3, name: book.title, item: canonical },
        ],
      },
      {
        "@type": "LearningResource",
        name: book.title,
        description: desc,
        url: canonical,
        educationalLevel: book.standard,
        learningResourceType: isPdf ? "Textbook PDF" : "Study Resource",
        isAccessibleForFree: true,
        ...(book.note ? { about: book.note } : {}),
        ...(coverUrl ? { image: coverUrl } : {}),
        ...(book.page_count ? { numberOfPages: book.page_count } : {}),
      },
    ],
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(desc)}" />
  <link rel="canonical" href="${escHtml(canonical)}" />
  <link rel="icon" type="image/png" sizes="192x192" href="/data/icon-192.png" />
  <meta property="og:type" content="book" />
  <meta property="og:title" content="${escHtml(title)}" />
  <meta property="og:description" content="${escHtml(desc)}" />
  <meta property="og:url" content="${escHtml(canonical)}" />
  <meta property="og:image" content="${escHtml(ogImage)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escHtml(title)}" />
  <meta name="twitter:description" content="${escHtml(desc)}" />
  <meta name="twitter:image" content="${escHtml(ogImage)}" />
  <script type="application/ld+json">${safeJsonForScript(jsonLd)}</script>
  <link rel="stylesheet" href="/styles.css" />
  <style>
    .book-ssr-wrap { max-width: 980px; margin: 0 auto; padding: 2rem 1.2rem 4rem; }
    .book-ssr-crumb { display: flex; flex-wrap: wrap; gap: 0.4rem; font-size: 0.8rem; color: #94a3b8; margin: 0 0 1.1rem; }
    .book-ssr-crumb a { color: #38bdf8; text-decoration: none; }
    .book-ssr-card { display: grid; grid-template-columns: 240px 1fr; gap: 2rem; align-items: start; padding: 1.6rem; border: 1px solid rgba(148,163,184,0.28); border-radius: 18px; background: rgba(15,23,42,0.72); color: #f8fafc; backdrop-filter: blur(18px); }
    .book-ssr-cover { width: 100%; border-radius: 12px; border: 1px solid rgba(148,163,184,0.25); background: #1e293b; }
    .book-ssr-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-top: 1.2rem; }
    .book-ssr-section { margin-top: 1.6rem; padding: 1.2rem 1.4rem; border: 1px solid rgba(148,163,184,0.24); border-radius: 14px; background: rgba(15,23,42,0.55); color: #e2e8f0; }
    .book-ssr-chapters { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.5rem; margin: 0.8rem 0 0; padding: 0; list-style: none; }
    .book-ssr-chapters a { display: flex; justify-content: space-between; gap: 0.5rem; padding: 0.45rem 0.65rem; border: 1px solid rgba(148,163,184,0.2); border-radius: 8px; color: #e2e8f0; text-decoration: none; font-size: 0.82rem; }
    .book-ssr-chapters a:hover { border-color: #38bdf8; }
    .book-ssr-frame { width: 100%; height: 78vh; margin-top: 1.6rem; border: 1px solid rgba(148,163,184,0.28); border-radius: 14px; background: #0f172a; }
    @media (max-width: 720px) { .book-ssr-card { grid-template-columns: 1fr; } .book-ssr-cover { max-width: 210px; } }
  </style>
</head>
<body class="theme-futuristic">
  <main class="book-ssr-wrap">
    <nav class="book-ssr-crumb" aria-label="Breadcrumb">
      <a href="/">Home</a><span>›</span>
      <a href="${escHtml(stdHref)}">${escHtml(book.standard)}</a><span>›</span>
      <span aria-current="page">${escHtml(book.title)}</span>
    </nav>
    <article class="book-ssr-card">
      ${
        coverUrl
          ? `<img class="book-ssr-cover" src="${escHtml(coverUrl)}" alt="Cover of ${escHtml(book.title)}" />`
          : `<div class="book-cover cover-3" style="height:300px;border-radius:12px;"><span>${escHtml(book.title)}</span><small>${escHtml(book.standard)}</small></div>`
      }
      <div>
        <p class="eyebrow">${escHtml(book.standard)}${book.note ? " · " + escHtml(book.note) : ""}</p>
        <h1 style="margin:0.2rem 0 0.6rem;font-size:clamp(1.7rem,4vw,2.6rem);">${escHtml(book.title)}</h1>
        ${metaParts.length ? `<p style="color:#cbd5e1;font-size:0.86rem;">${escHtml(metaParts.join(" · "))}</p>` : ""}
        ${badges ? `<p><span class="book-source-badge">${escHtml(badges)}</span></p>` : ""}
        ${book.tags ? `<p style="color:#94a3b8;font-size:0.86rem;">Topics: ${escHtml(book.tags)}</p>` : ""}
        <div class="book-ssr-actions">
          ${
            openHref
              ? `<a class="btn btn-primary" href="${escHtml(openHref)}" target="_blank" rel="noopener noreferrer">${fileUrl ? "Open / Download book ↗" : "Open official source ↗"}</a>`
              : ""
          }
          <a class="btn btn-ghost" href="/?book=${encodeURIComponent(book.id)}">Open with Ask AI ✨</a>
        </div>
      </div>
    </article>
    ${
      isPdf && chapters.length
        ? `<section class="book-ssr-section"><h2 style="margin:0;font-size:1.1rem;">Chapters</h2><ul class="book-ssr-chapters">${chapters
            .map((ch) => `<li><a href="${escHtml(`${fileUrl}#page=${Number(ch.page)}`)}" target="_blank" rel="noopener noreferrer"><span>${escHtml(ch.title)}</span><small>p. ${Number(ch.page)}</small></a></li>`)
            .join("")}</ul></section>`
        : ""
    }
    ${
      isPdf
        ? `<iframe class="book-ssr-frame" src="${escHtml(fileUrl)}" title="${escHtml(book.title)} PDF Reader"></iframe>`
        : ""
    }
    ${
      related.length
        ? `<section class="book-ssr-section"><h2 style="margin:0;font-size:1.1rem;">More books for ${escHtml(book.standard)}</h2><ul class="book-ssr-chapters">${related
            .map((b) => `<li><a href="/book/${encodeURIComponent(b.id)}"><span>${escHtml(b.title)}</span><small>${escHtml(b.note || "Open")}</small></a></li>`)
            .join("")}</ul></section>`
        : ""
    }
  </main>
</body>
</html>`;
}

/* ---------- Request handler ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  const pathname = url.pathname;
  const origin =
    req.headers["x-forwarded-proto"] && req.headers.host
      ? `${req.headers["x-forwarded-proto"]}://${req.headers.host}`
      : CFG.siteUrl;

  if (req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  /* ---------- Dynamic JSON APIs ---------- */
  if (pathname === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      mode: "dynamic-ssr",
      uptimeSeconds: Math.round(process.uptime()),
      supabaseConfigured: Boolean(CFG.url && CFG.anonKey),
    });
    return;
  }

  if (pathname === "/api/stats") {
    sendJson(res, 200, await getStatsCached());
    return;
  }

  if (pathname === "/api/settings") {
    sendJson(res, 200, await getSettingsCached());
    return;
  }

  if (pathname === "/api/books") {
    const books = await getBooksCached();
    const stdParam = url.searchParams.get("standard") || "";
    const qParam = (url.searchParams.get("q") || "").trim().toLowerCase();
    const target = normalizeStandard(stdParam);
    const filtered = books.filter((b) => {
      if (target && normalizeStandard(b.standard) !== target) return false;
      if (!qParam) return true;
      return `${b.title} ${b.note || ""} ${b.tags || ""} ${b.source_name || ""}`
        .toLowerCase()
        .includes(qParam);
    });
    sendJson(res, 200, { count: filtered.length, books: filtered });
    return;
  }

  if (pathname.startsWith("/api/books/")) {
    const id = decodeURIComponent(pathname.slice("/api/books/".length));
    const books = await getBooksCached();
    const found = books.find((b) => String(b.id) === id);
    if (!found) sendJson(res, 404, { error: "Book not found" });
    else sendJson(res, 200, { book: found });
    return;
  }

  if (pathname === "/api/links") {
    const links = await getLinksCached();
    const stdParam = url.searchParams.get("standard") || "";
    const catParam = (url.searchParams.get("category") || "").toLowerCase();
    const target = normalizeStandard(stdParam);
    const filtered = links.filter((l) => {
      if (catParam && l.category !== catParam) return false;
      if (!target) return true;
      const list = Array.isArray(l.standards) && l.standards.length
        ? l.standards
        : l.standard
          ? [l.standard]
          : [];
      return !list.length || list.some((s) => normalizeStandard(s) === target);
    });
    sendJson(res, 200, { count: filtered.length, links: filtered });
    return;
  }

  /* ---------- Dynamic SEO Files ---------- */
  if (pathname === "/robots.txt") {
    send(
      res,
      200,
      `User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`,
      "text/plain; charset=utf-8"
    );
    return;
  }

  if (pathname === "/sitemap.xml") {
    const books = await getBooksCached();
    const urls = [
      `${origin}/`,
      ...STANDARDS.map((s) => `${origin}/std/${s.slug}`),
      ...books.filter((b) => b && b.id).map((b) => `${origin}/book/${encodeURIComponent(b.id)}`),
    ];
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls
        .map(
          (loc) => `  <url><loc>${escHtml(loc)}</loc><changefreq>weekly</changefreq></url>`
        )
        .join("\n") +
      "\n</urlset>\n";
    send(res, 200, xml, "application/xml; charset=utf-8", {
      "Cache-Control": "public, max-age=300",
    });
    return;
  }

  /* ---------- Dynamic SSR Pages ---------- */
  if (pathname === "/" || pathname === "/index.html") {
    const [books, stats, settings] = await Promise.all([
      getBooksCached(),
      getStatsCached(),
      getSettingsCached(),
    ]);
    const html = renderIndexSsr({
      canonicalUrl: `${origin}/`,
      books,
      stats,
      settings,
    });
    send(res, 200, html, "text/html; charset=utf-8", { "Cache-Control": "no-cache" });
    return;
  }

  if (pathname.startsWith("/std/")) {
    const slug = decodeURIComponent(pathname.slice("/std/".length)).replace(/\/+$/, "");
    const std = findStandardBySlug(slug);
    if (!std) {
      send(res, 404, "<h1>Standard not found</h1><p><a href='/'>Back to Click Book</a></p>");
      return;
    }
    const [books, stats, settings] = await Promise.all([
      getBooksCached(),
      getStatsCached(),
      getSettingsCached(),
    ]);
    const html = renderIndexSsr({
      title: `${std.label} Free Books & Study Links — Click Book`,
      description: `Free textbooks, notes, practice links and AI study help for ${std.label} students on Click Book.`,
      canonicalUrl: `${origin}/std/${std.slug}`,
      preselectedStandard: std.label,
      books,
      stats,
      settings,
    });
    send(res, 200, html, "text/html; charset=utf-8", { "Cache-Control": "no-cache" });
    return;
  }

  if (pathname.startsWith("/book/")) {
    const id = decodeURIComponent(pathname.slice("/book/".length)).replace(/\/+$/, "");
    const books = await getBooksCached();
    const book = books.find((b) => String(b.id) === id);
    if (!book) {
      send(res, 404, "<h1>Book not found</h1><p><a href='/'>Back to Click Book</a></p>");
      return;
    }
    send(res, 200, renderBookPage(book, origin, books), "text/html; charset=utf-8", {
      "Cache-Control": "public, max-age=60",
    });
    return;
  }

  /* ---------- Strict Allowlisted Static Assets ---------- */
  if (ALLOWED_STATIC.has(pathname)) {
    const fullPath = path.resolve(__dirname, `.${pathname}`);
    if (fullPath.startsWith(__dirname) && fs.existsSync(fullPath)) {
      const ext = path.extname(fullPath).toLowerCase();
      const body = fs.readFileSync(fullPath);
      send(res, 200, body, MIME_TYPES[ext] || "application/octet-stream", {
        "Cache-Control": pathname.endsWith(".png") ? "public, max-age=86400" : "no-cache",
      });
      return;
    }
  }

  send(res, 404, "<h1>Not found</h1><p><a href='/'>Back to Click Book</a></p>");
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(PORT, HOST, () => {
    console.log(`Click Book dynamic SSR server listening on http://${HOST}:${PORT}`);
  });
}

export { escHtml, safeJsonForScript, safeUrl, normalizeStandard, findStandardBySlug };
