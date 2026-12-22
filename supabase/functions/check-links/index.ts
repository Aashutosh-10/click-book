// Click Book link health check.
// The librarian desk sends the link URLs. The function checks each URL with a
// HEAD request and returns { url, status, ok } for every unique URL.
// Local, private, link-local and metadata hosts and non-standard ports are blocked.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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
  // Unspecified (::) and loopback (::1).
  if (groups.slice(0, 7).every((group) => group === 0) && (groups[7] === 0 || groups[7] === 1)) {
    return true;
  }
  const first = groups[0];
  if ((first & 0xfe00) === 0xfc00) return true; // unique local fc00::/7
  if ((first & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((first & 0xff00) === 0xff00) return true; // multicast ff00::/8
  return false;
}

/* Returns true when the URL must not be fetched. */
function isBlockedUrl(rawUrl: string) {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return true;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return true;
  if (parsed.username || parsed.password) return true;

  // Only the default port is allowed. The URL parser clears the default port.
  if (parsed.port !== "") return true;

  // Strip brackets from IPv6 hosts like [::1].
  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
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

async function checkUrl(url: string) {
  let current = url;
  for (let hop = 0; hop <= 5; hop += 1) {
    if (isBlockedUrl(current)) return { url, status: 0, ok: false, blocked: true };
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
        if (isBlockedUrl(next)) return { url, status: 0, ok: false, blocked: true };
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad JSON" }, 400);
  }

  const urls = Array.isArray(body.urls) ? body.urls : [];
  const uniqueUrls = [
    ...new Set(
      urls
        .map((url) => String(url ?? "").trim())
        .filter((url) => /^https?:\/\//i.test(url) && url.length <= 2000)
    ),
  ].slice(0, 200);

  const results = await Promise.all(uniqueUrls.map((url) => checkUrl(url)));
  return json({ results });
});
