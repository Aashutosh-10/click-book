// Click Book AI study tutor.
// The page calls this function with the book details and the student question.
// AI keys stay here on the server. GEMINI_API_KEY must be set in Supabase secrets.
// If the key is missing or Gemini fails, the function tries free keyless services.
// Each request is logged to public.ai_usage_logs and limited per IP.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Rate limit: at most this many requests per client IP in the window.
const RATE_LIMIT_MAX = 10;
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

function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const first = forwarded.split(",")[0].trim();
  const ip =
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    first ||
    "unknown";
  return ip.slice(0, 100);
}

// Admin REST helpers for ai_usage_logs (service_role key only).
function dbConfig() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  return { url, key };
}

async function countRecent(cfg: { url: string; key: string }, ip: string) {
  const since = new Date(Date.now() - RATE_LIMIT_WINDOW_SECONDS * 1000).toISOString();
  const query =
    `client_ip=eq.${encodeURIComponent(ip)}` +
    `&created_at=gte.${encodeURIComponent(since)}` +
    `&select=id&limit=${RATE_LIMIT_MAX}`;
  const res = await fetch(`${cfg.url}/rest/v1/ai_usage_logs?${query}`, {
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
  });
  if (!res.ok) throw new Error(`count failed: ${res.status}`);
  const rows = await res.json();
  return Array.isArray(rows) ? rows.length : 0;
}

async function logUsage(cfg: { url: string; key: string }, ip: string) {
  const res = await fetch(`${cfg.url}/rest/v1/ai_usage_logs`, {
    method: "POST",
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ client_ip: ip }),
  });
  if (!res.ok) throw new Error(`insert failed: ${res.status}`);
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

  const ip = clientIp(req);
  const cfg = dbConfig();
  if (cfg) {
    try {
      const used = await countRecent(cfg, ip);
      if (used >= RATE_LIMIT_MAX) {
        return json(
          { error: "Too many questions. Please wait a minute and try again." },
          429,
          { "Retry-After": String(RATE_LIMIT_WINDOW_SECONDS) }
        );
      }
      await logUsage(cfg, ip);
      if (Math.random() < 0.05) cleanupOldLogs(cfg);
    } catch (error) {
      // If the log table is unreachable, do not block students.
      console.error("rate limit check failed", String(error));
    }
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad JSON" }, 400);
  }

  const bookTitle = clean(body.bookTitle, 160);
  const subject = clean(body.subject, 160);
  const standard = clean(body.standard, 80);
  const question = clean(body.question, 1500);
  if (!question) return json({ error: "Question is empty" }, 400);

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
    `The student is studying "${bookTitle}" (${subject}) for ${standard}.`,
    "Give clear, accurate, syllabus-aligned explanations, formulas, or practice questions.",
    "Keep answers structured and easy to read on mobile.",
    "Use simple English unless the student asks for Hinglish or another language.",
    "You may use **bold** for key words. Do not use HTML or tables.",
    "If you are not sure about a fact, say that clearly.",
  ].join(" ");

  // 1) Gemini, using the GEMINI_API_KEY secret.
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (apiKey) {
    try {
      const model = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";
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
      if (res.ok) {
        const data = await res.json();
        const reply = (data?.candidates?.[0]?.content?.parts || [])
          .map((p: any) => p.text || "")
          .join("")
          .trim();
        if (reply) return json({ reply });
      }
    } catch (_error) {
      /* fall through to the free services */
    }
  }

  // 2) Free keyless text services, tried in order.
  const messages = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: question },
  ];
  const providers = [
    { url: "https://text.pollinations.ai/openai", body: { model: "openai-fast", messages } },
    { url: "https://api.apiaifree.com/v1/chat/completions", body: { messages } },
  ];

  for (const provider of providers) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 28000);
      const res = await fetch(provider.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(provider.body),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = await res.json();
      const reply = data?.choices?.[0]?.message?.content;
      if (reply && String(reply).trim()) return json({ reply: String(reply).trim() });
    } catch (_error) {
      /* try the next provider */
    }
  }

  return json({ error: "AI is busy. Please try again in a minute." }, 503);
});
