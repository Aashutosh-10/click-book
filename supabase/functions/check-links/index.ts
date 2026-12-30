// Click Book link health check (librarian only).
// Requires a valid librarian JWT verified via public.is_librarian().
// Checks each unique URL with a bounded concurrency pool (6 at a time),
// blocks private/loopback/link-local/metadata IPs (including DNS resolution)
// and non-standard ports, and validates every redirect target.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BODY_BYTES = 64 * 1024;
const MAX_URLS = 200;
const CONCURRENCY = 6;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function readJsonWithLimit(req: Request, maxBytes: number): Promise<Record<string, unknown>> {
  const declared = Number(req.headers.get("content-length") || "0");
  if (declared > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("BAD_JSON");
  }
  return parsed as Record<string, unknown>;
}

async function requireLibrarian(req: Request): Promise<Response | null> {
  const authHeader = req.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+/i.test(authHeader)) {
    return json({ error: "Librarian sign-in required." }, 401);
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey) {
    return json({ error: "Server configuration missing." }, 503);
  }
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/is_librarian`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (res.status === 401) return json({ error: "Invalid or expired session." }, 401);
    if (!res.ok) return json({ error: "Could not verify librarian access." }, 403);
    const allowed = await res.json();
    if (allowed !== true) return json({ error: "Librarian access required." }, 403);
    return null;
  } catch {
    return json({ error: "Could not verify librarian access." }, 503);
  }
}

function isPrivateIPv4(host: string) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const [a, b, c, d] = match.slice(1).map(Number);
  if ([a, b, c, d].some((part) => part > 255)) return true;
  if (a === 0 || a === 10 || a === 127) return true; // "this" net, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a === 169 && b === 254) return true; // link-local and cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 192 && b === 0 && c === 0) return true; // IETF protocol
  if (a === 192 && b === 0 && c === 2) return true; // docs
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a === 198 && b === 51 && c === 100) return true; // docs
  if (a === 203 && b === 0 && c === 113) return true; // docs
  if (a >= 224) return true; // multicast and reserved
  return false;
}

function expandIPv6(host: string) {
  const parts = host.split("::");
  const head = parts[0] ? parts[0].split(":") : [];
  const tail = parts.length > 1 && parts[1] ? parts[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  const groups = [...head, ...Array(Math.max(0, missing)).fill("0"), ...tail];
  return groups.map((group) => parseInt(group || "0", 16) || 0);
}

function isPrivateIPv6(host: string) {
  const lower = host.toLowerCase();
  if (lower.startsWith("::ffff:")) {
    const v4 = lower.slice("::ffff:".length);
    if (isPrivateIPv4(v4)) return true;
  }
  const groups = expandIPv6(lower);
  if (groups.length !== 8 || groups.some((group) => Number.isNaN(group))) return true;
  if (groups.slice(0, 7).every((group) => group === 0) && (groups[7] === 0 || groups[7] === 1)) {
    return true;
  }
  const first = groups[0];
  if ((first & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((first & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((first & 0xff00) === 0xff00) return true; // multicast ff00::/8
  return false;
}

function isBlockedHostString(host: string) {
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localdomain") ||
    host.endsWith(".home.arpa") ||
    host === "metadata.google.internal" ||
    host === "instance-data" ||
    host === "host.docker.internal"
  ) {
    return true;
  }
  if (host.includes(":")) return isPrivateIPv6(host);
  if (/^[\d.]+$/.test(host)) return isPrivateIPv4(host);
  return false;
}

/* Resolve DNS and block any hostname that resolves to a private/reserved address. */
async function resolvesToBlockedIp(host: string): Promise<boolean> {
  if (host.includes(":") || /^[\d.]+$/.test(host)) return false;
  if (typeof Deno.resolveDns !== "function") return false;

  const [v4, v6] = await Promise.allSettled([
    Deno.resolveDns(host, "A"),
    Deno.resolveDns(host, "AAAA"),
  ]);

  const aRecords = v4.status === "fulfilled" ? v4.value : [];
  const aaaaRecords = v6.status === "fulfilled" ? v6.value : [];

  for (const ip of aRecords) {
    if (isPrivateIPv4(ip)) return true;
  }
  for (const ip of aaaaRecords) {
    if (isPrivateIPv6(ip)) return true;
  }
  return false;
}

/* Returns true when the URL must not be fetched. */
async function isBlockedUrl(rawUrl: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return true;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return true;
  if (parsed.username || parsed.password) return true;
  if (parsed.port !== "") return true;

  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (isBlockedHostString(host)) return true;
  if (await resolvesToBlockedIp(host)) return true;
  return false;
}

async function checkUrl(url: string) {
  let current = url;
  for (let hop = 0; hop <= 5; hop += 1) {
    if (await isBlockedUrl(current)) return { url, status: 0, ok: false, blocked: true };
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) return { url, status: res.status, ok: false };
        const next = new URL(location, current).href;
        if (await isBlockedUrl(next)) return { url, status: 0, ok: false, blocked: true };
        current = next;
        continue;
      }
      return { url, status: res.status, ok: res.ok || res.status === 405 };
    } catch {
      return { url, status: 0, ok: false };
    }
  }
  return { url, status: 0, ok: false };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) break;
      results[index] = await worker(items[index]);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authError = await requireLibrarian(req);
  if (authError) return authError;

  let body: Record<string, unknown>;
  try {
    body = await readJsonWithLimit(req, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return json({ error: "Request is too large." }, 413);
    }
    return json({ error: "Bad JSON" }, 400);
  }

  const urls = Array.isArray(body.urls) ? body.urls : [];
  const uniqueUrls = [
    ...new Set(
      urls
        .map((url) => String(url ?? "").trim())
        .filter((url) => /^https?:\/\//i.test(url) && url.length <= 2000)
    ),
  ].slice(0, MAX_URLS);

  const results = await mapWithConcurrency(uniqueUrls, CONCURRENCY, checkUrl);
  return json({ results });
});
