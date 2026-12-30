// Click Book AI study helper.
// The page calls this function with the book title, subject, standard and the student question.
// AI keys stay on the server. GEMINI_API_KEY must be set in Supabase secrets.
// Questions go only to Gemini. There are no free keyless fallback services.
// Each request is atomically rate-limited per IP via public.rate_limit_check_and_log.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_BODY_BYTES = 32 * 1024;
const STUDENT_RATE_LIMIT_MAX = 10;
const LIBRARIAN_RATE_LIMIT_MAX = 60;
const RATE_LIMIT_WINDOW_SECONDS = 60;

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
// Use only that header, so a client cannot fake its IP.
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

function dbConfig() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || key;
  if (!url || !key) return null;
  return { url, key, anonKey: anonKey || key };
}

async function isLibrarianRequest(cfg: { url: string; anonKey: string }, authHeader: string) {
  if (!/^Bearer\s+/i.test(authHeader)) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/rpc/is_librarian`, {
      method: "POST",
      headers: {
        apikey: cfg.anonKey,
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (!res.ok) return false;
    return (await res.json()) === true;
  } catch {
    return false;
  }
}

async function checkAndLogRateLimit(
  cfg: { url: string; key: string },
  bucket: string,
  ip: string,
  max: number
): Promise<boolean> {
  const res = await fetch(`${cfg.url}/rest/v1/rpc/rate_limit_check_and_log`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_bucket: bucket,
      p_ip: ip,
      p_max: max,
      p_window_seconds: RATE_LIMIT_WINDOW_SECONDS,
    }),
  });
  if (!res.ok) throw new Error(`rate limit RPC failed: ${res.status}`);
  return Boolean(await res.json());
}

// Clean out old log rows now and then so the table stays small.
function cleanupOldLogs(cfg: { url: string; key: string }) {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  fetch(`${cfg.url}/rest/v1/ai_usage_logs?created_at=lt.${encodeURIComponent(cutoff)}`, {
    method: "DELETE",
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
  }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const cfg = dbConfig();
  if (!cfg) {
    console.error("study-tutor missing Supabase env config");
    return json({ error: "The AI helper is not set up yet. Please try again later." }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonWithLimit(req, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof Error && error.message === "PAYLOAD_TOO_LARGE") {
      return json({ error: "Question payload is too large." }, 413);
    }
    return json({ error: "Bad JSON" }, 400);
  }

  const bookTitle = clean(body.bookTitle, 160);
  const subject = clean(body.subject, 160);
  const standard = clean(body.standard, 80);
  const question = clean(body.question, 1500);
  if (!question) return json({ error: "Question is empty" }, 400);

  const ip = clientIp(req);
  const authHeader = req.headers.get("authorization") || "";
  const librarian = await isLibrarianRequest(cfg, authHeader);
  const bucket = librarian ? "study-tutor-admin" : "study-tutor";
  const maxPerWindow = librarian ? LIBRARIAN_RATE_LIMIT_MAX : STUDENT_RATE_LIMIT_MAX;

  try {
    const allowed = await checkAndLogRateLimit(cfg, bucket, ip, maxPerWindow);
    if (!allowed) {
      return json(
        { error: "Too many questions. Please wait a minute and try again." },
        429,
        { "Retry-After": String(RATE_LIMIT_WINDOW_SECONDS) }
      );
    }
    if (Math.random() < 0.05) cleanupOldLogs(cfg);
  } catch (error) {
    // Fail closed so a rate-limiter outage cannot burn the Gemini quota.
    console.error("rate limit check failed", String(error));
    return json({ error: "AI helper is temporarily unavailable. Please try again shortly." }, 503);
  }

  const history = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter(
          (m: any) =>
            m &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string"
        )
        .map((m: any) => ({ role: m.role, content: m.content.slice(0, 2000) }))
    : [];

  const systemPrompt = [
    "You are Click Book AI, a friendly, concise Indian school & college tutor.",
    `The student is studying \"${bookTitle}\" (${subject}) for ${standard}.`,
    "You do NOT have the text of the book. You only know the title, subject and standard.",
    "Never claim to quote the book or to see its pages. If the student asks about a page, exercise or figure, say that you cannot see the book and help with the topic instead.",
    "Give clear, accurate, syllabus-aligned explanations, formulas, or practice questions.",
    "Keep answers structured and easy to read on mobile.",
    "Use simple English unless the student asks for Hinglish or another language.",
    "You may use **bold** for key words. Do not use HTML or tables.",
    "If you are not sure about a fact, say that clearly.",
  ].join(" ");

  // Only Gemini is used. No other service receives the student question.
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not set");
    return json({ error: "The AI helper is not set up yet. Please try again later." }, 503);
  }

  try {
    const preferred = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
    // If a model name is removed by Google, try the moving "latest" name.
    const models = [preferred, "gemini-flash-lite-latest"].filter(
      (m, i, a) => a.indexOf(m) === i
    );
    for (const model of models) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [...history, { role: "user", content: question }].map((m: any) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            })),
            generationConfig: { maxOutputTokens: 900, temperature: 0.4 },
          }),
        }
      );
      if (res.status === 404) {
        console.error("gemini model missing", model);
        continue;
      }
      if (!res.ok) {
        console.error("gemini failed", res.status);
        return json({ error: "AI is busy. Please try again in a minute." }, 503);
      }
      const data = await res.json();
      const reply = (data?.candidates?.[0]?.content?.parts || [])
        .map((p: any) => p.text || "")
        .join("")
        .trim();
      if (reply) return json({ reply });
      break;
    }
  } catch (error) {
    console.error("gemini request failed", String(error));
  }

  return json({ error: "AI is busy. Please try again in a minute." }, 503);
});
