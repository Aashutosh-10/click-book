/**
 * Click Book — Zero-Card Backblaze B2 (Private Bucket) + Cloudflare Worker.
 *
 * Uses pure Web Crypto AWS Signature V4 (S3-compatible API) with zero external
 * npm packages, zero credit card required (private B2 bucket = 10 GB free;
 * Cloudflare Workers Free = 100k req/day; Bandwidth Alliance = $0 egress).
 *
 * Routes:
 *   GET/HEAD /files/:key     -> Public inline read (streams directly from private B2)
 *   POST     /sign-upload    -> Librarian-only: returns a 10-min presigned PUT URL
 *                               so PDFs upload directly to B2 (no Worker body limit)
 *   DELETE   /files/:key     -> Librarian-only: deletes object from private B2
 *   GET      /usage          -> Librarian-only: lists objects & total bytes used
 *   GET      /health         -> Liveness probe
 *
 * Wrangler secrets (NEVER put in wrangler.jsonc or browser code):
 *   B2_KEY_ID                -> Backblaze B2 Application Key ID (scoped to bucket)
 *   B2_APP_KEY               -> Backblaze B2 Application Key secret
 *   SUPABASE_ANON_KEY        -> Supabase public anon key (for is_librarian() check)
 */

interface Env {
  B2_ENDPOINT: string;
  B2_REGION: string;
  B2_BUCKET_NAME: string;
  B2_KEY_ID: string;
  B2_APP_KEY: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  ALLOWED_ORIGINS: string;
  MAX_UPLOAD_BYTES: string;
}

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "application/epub+zip",
  "image/webp",
]);

const B2_FREE_LIMIT_BYTES = 10 * 1024 * 1024 * 1024;
const enc = new TextEncoder();

function logEvent(level: "info" | "warn" | "error", event: string, meta: Record<string, unknown>) {
  const line = JSON.stringify({ level, event, ...meta });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

function allowedOrigin(request: Request, env: Env): string {
  const origin = request.headers.get("Origin") || "";
  const list = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (origin && list.includes(origin)) return origin;
  return list[0] || "*";
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": allowedOrigin(request, env),
    "Access-Control-Allow-Headers": "authorization, content-type, if-none-match",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, DELETE, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonRes(body: Record<string, unknown>, status: number, request: Request, env: Env): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(request, env),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function sanitizeKey(raw: string): string {
  const base = raw.split("/").pop() || "";
  return base.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^\.+/, "").slice(0, 120);
}

/* ---------- Pure Web Crypto AWS SigV4 helpers ---------- */
function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(input: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(input)));
}

async function hmacRaw(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, enc.encode(data));
}

async function signingKey(secret: string, dateStamp: string, region: string): Promise<ArrayBuffer> {
  const kDate = await hmacRaw(enc.encode(`AWS4${secret}`), dateStamp);
  const kRegion = await hmacRaw(kDate, region);
  const kService = await hmacRaw(kRegion, "s3");
  return hmacRaw(kService, "aws4_request");
}

function amzTimestamps(now = new Date()) {
  const iso = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate: iso, dateStamp: iso.slice(0, 8) };
}

function encodeS3Path(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

async function signB2Request(
  env: Env,
  method: string,
  canonicalPath: string,
  query = "",
  extraHeaders: Record<string, string> = {}
): Promise<{ url: string; headers: Record<string, string> }> {
  const endpoint = new URL(env.B2_ENDPOINT);
  const host = endpoint.host;
  const { amzDate, dateStamp } = amzTimestamps();
  const payloadHash = "UNSIGNED-PAYLOAD";

  const headersToSign: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...Object.fromEntries(Object.entries(extraHeaders).map(([k, v]) => [k.toLowerCase(), v])),
  };

  const sortedKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k]}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalPath,
    query,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const scope = `${dateStamp}/${env.B2_REGION}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kSign = await signingKey(env.B2_APP_KEY, dateStamp, env.B2_REGION);
  const signature = toHex(await hmacRaw(kSign, stringToSign));

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${env.B2_KEY_ID}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fullUrl = `${endpoint.origin}${canonicalPath}${query ? `?${query}` : ""}`;
  return {
    url: fullUrl,
    headers: {
      ...headersToSign,
      Authorization: authorization,
    },
  };
}

async function presignPutUrl(env: Env, key: string, contentType: string, expiresSeconds = 600): Promise<string> {
  const endpoint = new URL(env.B2_ENDPOINT);
  const host = endpoint.host;
  const { amzDate, dateStamp } = amzTimestamps();
  const scope = `${dateStamp}/${env.B2_REGION}/s3/aws4_request`;
  const canonicalPath = `/${encodeURIComponent(env.B2_BUCKET_NAME)}/${encodeS3Path(key)}`;

  const queryParams = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${env.B2_KEY_ID}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresSeconds),
    "X-Amz-SignedHeaders": "content-type;host",
  });
  queryParams.sort();
  const canonicalQuery = queryParams.toString();

  const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
  const canonicalRequest = [
    "PUT",
    canonicalPath,
    canonicalQuery,
    canonicalHeaders,
    "content-type;host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");

  const kSign = await signingKey(env.B2_APP_KEY, dateStamp, env.B2_REGION);
  const signature = toHex(await hmacRaw(kSign, stringToSign));
  return `${endpoint.origin}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/* ---------- Auth helper ---------- */
async function requireLibrarian(request: Request, env: Env): Promise<Response | null> {
  const auth = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(auth)) {
    return jsonRes({ error: "Librarian sign-in required." }, 401, request, env);
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return jsonRes({ error: "Worker auth is not configured." }, 503, request, env);
  }
  try {
    const res = await fetch(`${env.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/rpc/is_librarian`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: auth,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (res.status === 401) return jsonRes({ error: "Invalid or expired session." }, 401, request, env);
    if (!res.ok) return jsonRes({ error: "Could not verify librarian access." }, 403, request, env);
    if ((await res.json()) !== true) return jsonRes({ error: "Librarian access required." }, 403, request, env);
    return null;
  } catch (err) {
    logEvent("error", "librarian_check_error", { message: String(err) });
    return jsonRes({ error: "Could not verify librarian access." }, 503, request, env);
  }
}

function b2Configured(env: Env): boolean {
  return Boolean(env.B2_ENDPOINT && env.B2_REGION && env.B2_BUCKET_NAME && env.B2_KEY_ID && env.B2_APP_KEY);
}

/* ---------- Handlers ---------- */
async function handleGetFile(request: Request, env: Env, rawKey: string, headOnly: boolean): Promise<Response> {
  const key = sanitizeKey(decodeURIComponent(rawKey));
  if (!key) return jsonRes({ error: "Invalid file key." }, 400, request, env);

  const canonicalPath = `/${encodeURIComponent(env.B2_BUCKET_NAME)}/${encodeS3Path(key)}`;
  const signed = await signB2Request(env, headOnly ? "HEAD" : "GET", canonicalPath);
  const upstream = await fetch(signed.url, { method: headOnly ? "HEAD" : "GET", headers: signed.headers });

  if (upstream.status === 404) return jsonRes({ error: "File not found." }, 404, request, env);
  if (!upstream.ok) {
    logEvent("warn", "b2_get_failed", { status: upstream.status, key });
    return jsonRes({ error: "Storage could not serve this file." }, 502, request, env);
  }

  const headers = new Headers(corsHeaders(request, env));
  const ct = upstream.headers.get("Content-Type") || (key.endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
  headers.set("Content-Type", ct);
  headers.set("Content-Disposition", `inline; filename="${key}"`);
  headers.set("Cache-Control", "public, max-age=86400, immutable");
  const etag = upstream.headers.get("ETag");
  if (etag) headers.set("ETag", etag);
  const cl = upstream.headers.get("Content-Length");
  if (cl) headers.set("Content-Length", cl);

  return new Response(headOnly ? null : upstream.body, { status: 200, headers });
}

async function handleSignUpload(request: Request, env: Env): Promise<Response> {
  const authError = await requireLibrarian(request, env);
  if (authError) return authError;

  let body: { filename?: string; contentType?: string; size?: number };
  try {
    body = await request.json();
  } catch {
    return jsonRes({ error: "Invalid JSON body." }, 400, request, env);
  }

  const contentType = String(body.contentType || "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(contentType)) {
    return jsonRes({ error: "Only application/pdf, application/epub+zip, and image/webp allowed." }, 415, request, env);
  }
  const maxBytes = Number(env.MAX_UPLOAD_BYTES) || 52428800;
  const size = Number(body.size || 0);
  if (size <= 0 || size > maxBytes) {
    return jsonRes({ error: `File size must be between 1 and ${maxBytes} bytes.` }, 413, request, env);
  }

  const safeName = sanitizeKey(String(body.filename || "book.pdf")) || "book.pdf";
  const key = `${crypto.randomUUID()}-${safeName}`;
  const uploadUrl = await presignPutUrl(env, key, contentType, 600);
  const publicUrl = `${new URL(request.url).origin}/files/${encodeURIComponent(key)}`;

  logEvent("info", "b2_presign_ok", { key, contentType, size });
  return jsonRes({ ok: true, key, uploadUrl, publicUrl, expiresIn: 600 }, 200, request, env);
}

async function handleDelete(request: Request, env: Env, rawKey: string): Promise<Response> {
  const authError = await requireLibrarian(request, env);
  if (authError) return authError;

  const key = sanitizeKey(decodeURIComponent(rawKey));
  if (!key) return jsonRes({ error: "Invalid file key." }, 400, request, env);

  const canonicalPath = `/${encodeURIComponent(env.B2_BUCKET_NAME)}/${encodeS3Path(key)}`;
  const signed = await signB2Request(env, "DELETE", canonicalPath);
  const upstream = await fetch(signed.url, { method: "DELETE", headers: signed.headers });
  if (!upstream.ok && upstream.status !== 204 && upstream.status !== 404) {
    return jsonRes({ error: `Delete failed (${upstream.status}).` }, 502, request, env);
  }
  logEvent("info", "b2_delete_ok", { key });
  return jsonRes({ ok: true, key }, 200, request, env);
}

async function handleUsage(request: Request, env: Env): Promise<Response> {
  const authError = await requireLibrarian(request, env);
  if (authError) return authError;

  const files: Array<{ key: string; size: number }> = [];
  let totalBytes = 0;
  let token = "";

  do {
    const qp = new URLSearchParams({ "list-type": "2", "max-keys": "500" });
    if (token) qp.set("continuation-token", token);
    qp.sort();
    const canonicalPath = `/${encodeURIComponent(env.B2_BUCKET_NAME)}`;
    const signed = await signB2Request(env, "GET", canonicalPath, qp.toString());
    const upstream = await fetch(signed.url, { method: "GET", headers: signed.headers });
    if (!upstream.ok) return jsonRes({ error: `Listing failed (${upstream.status}).` }, 502, request, env);
    const xml = await upstream.text();
    const blocks = xml.match(/<Contents>[\s\S]*?<\/Contents>/g) || [];
    for (const block of blocks) {
      const k = block.match(/<Key>([\s\S]*?)<\/Key>/)?.[1] || "";
      const s = Number(block.match(/<Size>(\d+)<\/Size>/)?.[1] || "0");
      if (k) {
        files.push({ key: k, size: s });
        totalBytes += s;
      }
    }
    const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
    token = truncated ? xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1] || "" : "";
  } while (token);

  return jsonRes({ count: files.length, totalBytes, limitBytes: B2_FREE_LIMIT_BYTES, files }, 200, request, env);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    const path = new URL(request.url).pathname;

    if (request.method === "GET" && path === "/health") {
      return jsonRes({ ok: true, service: "click-book-b2", configured: b2Configured(env) }, 200, request, env);
    }
    if (!b2Configured(env)) {
      return jsonRes({ error: "Backblaze B2 secrets are not configured yet." }, 503, request, env);
    }

    try {
      if ((request.method === "GET" || request.method === "HEAD") && path.startsWith("/files/")) {
        return await handleGetFile(request, env, path.slice("/files/".length), request.method === "HEAD");
      }
      if (request.method === "POST" && path === "/sign-upload") {
        return await handleSignUpload(request, env);
      }
      if (request.method === "DELETE" && path.startsWith("/files/")) {
        return await handleDelete(request, env, path.slice("/files/".length));
      }
      if (request.method === "GET" && path === "/usage") {
        return await handleUsage(request, env);
      }
      return jsonRes({ error: "Not found." }, 404, request, env);
    } catch (err) {
      logEvent("error", "unhandled_b2_worker_error", { path, message: String(err) });
      return jsonRes({ error: "Internal storage error." }, 500, request, env);
    }
  },
} satisfies ExportedHandler<Env>;
