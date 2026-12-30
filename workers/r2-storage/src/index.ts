/**
 * Click Book — Cloudflare R2 Storage Worker (10 GB free tier, $0 egress).
 *
 * Routes:
 *   GET/HEAD /files/:key   -> Public read (streams directly from R2 with ETag/Cache-Control)
 *   PUT      /upload/:name -> Librarian-only upload (streams body directly into R2)
 *   DELETE   /files/:key   -> Librarian-only delete
 *   GET      /usage        -> Librarian-only bucket usage & object listing (paginated)
 *
 * Secrets (set with `wrangler secret put`):
 *   SUPABASE_ANON_KEY      -> Public anon key for verifying caller JWT via public.is_librarian()
 */

interface Env {
  BOOKS_BUCKET: R2Bucket;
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

function allowedOrigin(request: Request, env: Env): string {
  const origin = request.headers.get("Origin") || "";
  const list = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (origin && list.includes(origin)) return origin;
  return list[0] || "*";
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": allowedOrigin(request, env),
    "Access-Control-Allow-Headers": "authorization, content-type, if-none-match",
    "Access-Control-Allow-Methods": "GET, HEAD, PUT, DELETE, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  request: Request,
  env: Env
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(request, env),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function logEvent(level: "info" | "warn" | "error", event: string, meta: Record<string, unknown>) {
  const payload = JSON.stringify({ level, event, ...meta });
  if (level === "error") console.error(payload);
  else if (level === "warn") console.warn(payload);
  else console.log(payload);
}

function sanitizeKey(raw: string): string {
  const base = raw.split("/").pop() || "";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^\.+/, "");
  return cleaned.slice(0, 120);
}

async function requireLibrarian(request: Request, env: Env): Promise<Response | null> {
  const authHeader = request.headers.get("Authorization") || "";
  if (!/^Bearer\s+\S+/i.test(authHeader)) {
    return jsonResponse({ error: "Librarian sign-in required." }, 401, request, env);
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    logEvent("error", "missing_supabase_config", {});
    return jsonResponse({ error: "Worker authentication is not configured." }, 503, request, env);
  }
  try {
    const res = await fetch(`${env.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/rpc/is_librarian`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (res.status === 401) {
      return jsonResponse({ error: "Invalid or expired session." }, 401, request, env);
    }
    if (!res.ok) {
      logEvent("warn", "librarian_check_failed", { status: res.status });
      return jsonResponse({ error: "Could not verify librarian access." }, 403, request, env);
    }
    const ok = await res.json();
    if (ok !== true) {
      return jsonResponse({ error: "Librarian access required." }, 403, request, env);
    }
    return null;
  } catch (error) {
    logEvent("error", "librarian_check_error", { message: String(error) });
    return jsonResponse({ error: "Could not verify librarian access." }, 503, request, env);
  }
}

async function handleGetFile(
  request: Request,
  env: Env,
  key: string,
  headOnly: boolean
): Promise<Response> {
  const safeKey = sanitizeKey(decodeURIComponent(key));
  if (!safeKey) {
    return jsonResponse({ error: "Invalid file key." }, 400, request, env);
  }

  const ifNoneMatch = request.headers.get("If-None-Match");
  const object = headOnly
    ? await env.BOOKS_BUCKET.head(safeKey)
    : await env.BOOKS_BUCKET.get(safeKey);

  if (!object) {
    return jsonResponse({ error: "File not found." }, 404, request, env);
  }

  const headers = new Headers(corsHeaders(request, env));
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=86400, immutable");
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/octet-stream");
  }

  if (ifNoneMatch && ifNoneMatch === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }

  if (headOnly) {
    return new Response(null, { status: 200, headers });
  }

  return new Response((object as R2ObjectBody).body, { status: 200, headers });
}

async function handleUpload(request: Request, env: Env, rawName: string): Promise<Response> {
  const authError = await requireLibrarian(request, env);
  if (authError) return authError;

  const contentType = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.has(contentType)) {
    return jsonResponse(
      { error: "Only application/pdf, application/epub+zip, and image/webp are allowed." },
      415,
      request,
      env
    );
  }

  const maxBytes = Number(env.MAX_UPLOAD_BYTES) || 52428800;
  const contentLength = Number(request.headers.get("Content-Length") || "0");
  if (!contentLength || contentLength <= 0 || contentLength > maxBytes) {
    return jsonResponse(
      { error: `Invalid file size. Must be between 1 byte and ${maxBytes} bytes.` },
      413,
      request,
      env
    );
  }

  if (!request.body) {
    return jsonResponse({ error: "Upload body is empty." }, 400, request, env);
  }

  const safeName = sanitizeKey(decodeURIComponent(rawName)) || "book.pdf";
  const key = `${crypto.randomUUID()}-${safeName}`;

  await env.BOOKS_BUCKET.put(key, request.body, {
    httpMetadata: {
      contentType,
      cacheControl: "public, max-age=86400, immutable",
    },
  });

  const workerOrigin = new URL(request.url).origin;
  const url = `${workerOrigin}/files/${encodeURIComponent(key)}`;
  logEvent("info", "r2_upload_ok", { key, contentType, contentLength });
  return jsonResponse({ ok: true, key, url, size: contentLength }, 201, request, env);
}

async function handleDelete(request: Request, env: Env, rawKey: string): Promise<Response> {
  const authError = await requireLibrarian(request, env);
  if (authError) return authError;

  const safeKey = sanitizeKey(decodeURIComponent(rawKey));
  if (!safeKey) {
    return jsonResponse({ error: "Invalid file key." }, 400, request, env);
  }

  await env.BOOKS_BUCKET.delete(safeKey);
  logEvent("info", "r2_delete_ok", { key: safeKey });
  return jsonResponse({ ok: true, key: safeKey }, 200, request, env);
}

async function handleUsage(request: Request, env: Env): Promise<Response> {
  const authError = await requireLibrarian(request, env);
  if (authError) return authError;

  let cursor: string | undefined;
  let totalBytes = 0;
  let count = 0;
  const files: Array<{ key: string; size: number; uploaded: string }> = [];

  do {
    const listed = await env.BOOKS_BUCKET.list({ limit: 500, cursor });
    for (const obj of listed.objects) {
      count += 1;
      totalBytes += obj.size;
      files.push({
        key: obj.key,
        size: obj.size,
        uploaded: obj.uploaded.toISOString(),
      });
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  return jsonResponse(
    {
      count,
      totalBytes,
      limitBytes: 10 * 1024 * 1024 * 1024, // 10 GB free tier
      files,
    },
    200,
    request,
    env
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if ((request.method === "GET" || request.method === "HEAD") && path.startsWith("/files/")) {
        return await handleGetFile(
          request,
          env,
          path.slice("/files/".length),
          request.method === "HEAD"
        );
      }

      if (request.method === "PUT" && path.startsWith("/upload/")) {
        return await handleUpload(request, env, path.slice("/upload/".length));
      }

      if (request.method === "DELETE" && path.startsWith("/files/")) {
        return await handleDelete(request, env, path.slice("/files/".length));
      }

      if (request.method === "GET" && path === "/usage") {
        return await handleUsage(request, env);
      }

      if (request.method === "GET" && path === "/health") {
        return jsonResponse({ ok: true, service: "click-book-r2" }, 200, request, env);
      }

      return jsonResponse({ error: "Not found." }, 404, request, env);
    } catch (error) {
      logEvent("error", "unhandled_worker_error", { path, method: request.method, message: String(error) });
      return jsonResponse({ error: "Internal storage error." }, 500, request, env);
    }
  },
} satisfies ExportedHandler<Env>;
