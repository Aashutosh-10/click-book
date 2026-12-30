// Click Book student book request endpoint.
// Verifies Cloudflare Turnstile server-side, validates fields, enforces an atomic
// per-IP rate limit, and inserts the request using the service_role key.
//
// Required Supabase Edge Function secrets:
//   TURNSTILE_SECRET_KEY       -> Cloudflare Turnstile secret key (server-side)
//   SUPABASE_URL               -> provided by Supabase
//   SUPABASE_SERVICE_ROLE_KEY  -> provided by Supabase

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT_BUCKET = "request-book";
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_SECONDS = 600; // 5 requests per 10 minutes per IP

const ALLOWED_STANDARDS = new Set([
  "Standard 6",
  "Standard 7",
  "Standard 8",
  "Standard 9",
  "Standard 10",
  "Standard 11",
  "Standard 12",
  "College — Year 1",
  "College — Year 2",
  "College — Year 3",
]);

function json(body: Record<string, unknown>, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extra },
  });
}

function clean(value: unknown, max: number) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

// Supabase's proxy sets sb-forwarded-for itself and replaces client values.
function clientIp(req: Request) {
  const forwarded = req.headers.get("sb-forwarded-for") || "";
  const first = forwarded.split(",")[0].trim();
  return (first || "unknown").slice(0, 100);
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

async function checkRateLimit(url: string, key: string, ip: string): Promise<boolean> {
  const res = await fetch(`${url}/rest/v1/rpc/rate_limit_check_and_log`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_bucket: RATE_LIMIT_BUCKET,
      p_ip: ip,
      p_max: RATE_LIMIT_MAX,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
    }),
  });
  if (!res.ok) throw new Error(`rate limit RPC failed: ${res.status}`);
  return Boolean(await res.json());
}

async function verifyTurnstile(secret: string, token: string, ip: string): Promise<boolean> {
  const form = new URLSearchParams();
  form.set("secret", secret);
  form.set("response", token);
  if (ip && ip !== "unknown") form.set("remoteip", ip);

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  if (!res.ok) return false;
  const data = await res.json();
  return data?.success === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");

  if (!supabaseUrl || !serviceKey || !turnstileSecret) {
    console.error("request-book missing required env secret(s)");
    return json({ error: "The request service is not set up yet. Please try again later." }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonWithLimit(req, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return json({ error: "Request is too large." }, 413);
    }
    return json({ error: "Invalid request data." }, 400);
  }

  const name = clean(body.name, 100);
  const standard = clean(body.standard, 40);
  const purpose = clean(body.purpose, 200);
  const contact = clean(body.contact, 120);
  const bookTitleRaw = clean(body.book_title, 200);
  const bookTitle = bookTitleRaw || null;
  const turnstileToken = clean(body.turnstileToken, 4096);

  if (name.length < 2) return json({ error: "Please write your full name." }, 400);
  if (!ALLOWED_STANDARDS.has(standard)) return json({ error: "Please select a valid standard." }, 400);
  if (purpose.length < 2) return json({ error: "Please select a purpose." }, 400);
  if (contact.length < 5) {
    return json({ error: "Please write a valid email address or phone number." }, 400);
  }
  if (!turnstileToken) {
    return json({ error: "Please complete the security check before sending." }, 400);
  }

  const ip = clientIp(req);

  // Rate limit before hitting external Turnstile verification.
  try {
    const allowed = await checkRateLimit(supabaseUrl, serviceKey, ip);
    if (!allowed) {
      return json(
        { error: "Too many requests from this network. Please wait a few minutes and try again." },
        429,
        { "Retry-After": String(RATE_LIMIT_WINDOW_SECONDS) }
      );
    }
  } catch (error) {
    console.error("request-book rate limit failed", String(error));
    return json({ error: "Unable to verify request limits right now. Please try again shortly." }, 503);
  }

  try {
    const ok = await verifyTurnstile(turnstileSecret, turnstileToken, ip);
    if (!ok) {
      return json({ error: "Security check failed or expired. Please try again." }, 403);
    }
  } catch (error) {
    console.error("turnstile verify failed", String(error));
    return json({ error: "Security check could not be verified. Please try again." }, 503);
  }

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/requests`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        name,
        standard,
        purpose,
        contact,
        book_title: bookTitle,
        status: "new",
      }),
    });
    if (!res.ok) {
      console.error("request insert failed", res.status);
      return json({ error: "Could not save your request right now. Please try again." }, 500);
    }
    const rows = await res.json();
    const id = Array.isArray(rows) && rows[0]?.id ? rows[0].id : null;
    return json({ ok: true, id }, 201);
  } catch (error) {
    console.error("request insert error", String(error));
    return json({ error: "Could not save your request right now. Please try again." }, 500);
  }
});
