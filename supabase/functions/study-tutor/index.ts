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

type BankQuestion = { question: string; answer: string; marks: string; importance: string };

// One shared question bank per book, keyed by standard, subject and title.
function bankKey(standard: string, subject: string, title: string) {
  return [standard, subject, title]
    .map((s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())
    .join("|")
    .slice(0, 300);
}

function cleanBank(raw: unknown): { questions: BankQuestion[] } | null {
  if (!raw || typeof raw !== "object") return null;
  const list = Array.isArray((raw as any).questions) ? (raw as any).questions : [];
  const questions: BankQuestion[] = [];
  for (const item of list.slice(0, 30)) {
    if (!item || typeof item !== "object") continue;
    const question = clean(item.question ?? item.q, 600);
    const answer = clean(item.answer ?? item.a, 2000);
    if (!question || !answer) continue;
    questions.push({
      question,
      answer,
      marks: clean(item.marks, 20),
      importance: clean(item.importance ?? item.type, 40),
    });
  }
  return questions.length ? { questions } : null;
}

function parseJsonLoose(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  turns: Array<{ role: "user" | "model"; text: string }>,
  generationConfig: Record<string, unknown>
): Promise<string | null> {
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
          contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
          generationConfig,
        }),
      }
    );
    if (res.status === 404) {
      console.error("gemini model missing", model);
      continue;
    }
    if (!res.ok) {
      console.error("gemini failed", res.status);
      throw new Error("GEMINI_FAILED");
    }
    const data = await res.json();
    const reply = (data?.candidates?.[0]?.content?.parts || [])
      .map((p: any) => p.text || "")
      .join("")
      .trim();
    if (reply) return reply;
  }
  return null;
}

async function loadBank(cfg: { url: string; key: string }, key: string) {
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/question_banks?book_key=eq.${encodeURIComponent(key)}&select=bank&limit=1`,
      { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` } }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    return rows && rows[0] ? rows[0].bank : null;
  } catch {
    return null;
  }
}

async function saveBank(
  cfg: { url: string; key: string },
  key: string,
  bookTitle: string,
  subject: string,
  standard: string,
  bank: { questions: BankQuestion[] }
) {
  try {
    const res = await fetch(`${cfg.url}/rest/v1/question_banks?on_conflict=book_key`, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({ book_key: key, book_title: bookTitle, subject, standard, bank }),
    });
    if (!res.ok) console.error("question bank save failed", res.status);
  } catch (error) {
    console.error("question bank save failed", String(error));
  }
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
  const action = clean(body.action, 40);
  const question = clean(body.question, 1500);
  if (action !== "question_bank" && !question) return json({ error: "Question is empty" }, 400);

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

  // Shared question bank: return the saved bank, or write it once with Gemini.
  if (action === "question_bank") {
    if (!bookTitle) return json({ error: "Book title is missing" }, 400);
    const key = bankKey(standard, subject, bookTitle);
    const saved = await loadBank(cfg, key);
    if (saved) return json({ bank: saved, cached: true });

    const bankApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!bankApiKey) {
      console.error("GEMINI_API_KEY is not set");
      return json({ error: "The AI helper is not set up yet. Please try again later." }, 503);
    }
    const bankPrompt = [
      "You are Click Book AI, an Indian school and college exam helper.",
      `Create an exam-focused Important Questions bank for the book \"${bookTitle}\" (subject: ${subject || "general"}) for ${standard || "school"}.`,
      "Use your general knowledge of this syllabus and common board-exam question patterns (CBSE, state boards, NCERT, university exams).",
      "Write your OWN original questions and model answers. Do not copy questions or answers word for word from any textbook, guide or website.",
      "Return ONLY valid JSON in this shape: {\"questions\":[{\"question\":\"...\",\"answer\":\"...\",\"marks\":\"2\",\"importance\":\"Very important\"}]}",
      "Rules: 15 to 20 questions, from 1-mark short questions to 5-mark long questions. Order them from most important to least important.",
      "Set importance to \"Very important\", \"Important\" or \"Practice\". Keep each answer clear, correct and exam-ready, with steps or formulas where needed.",
      "Use simple English and plain-text math only. No HTML and no tables.",
    ].join(" ");
    try {
      const raw = await callGemini(
        bankApiKey,
        bankPrompt,
        [{ role: "user", text: `Build the Important Questions bank for ${bookTitle}.` }],
        { maxOutputTokens: 4096, temperature: 0.35, responseMimeType: "application/json" }
      );
      const bank = raw ? cleanBank(parseJsonLoose(raw)) : null;
      if (!bank) {
        return json({ error: "Could not create the question bank. Please try again in a minute." }, 503);
      }
      await saveBank(cfg, key, bookTitle, subject, standard, bank);
      return json({ bank, cached: false });
    } catch (error) {
      console.error("question bank failed", String(error));
      return json({ error: "AI is busy. Please try again in a minute." }, 503);
    }
  }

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
    const reply = await callGemini(
      apiKey,
      systemPrompt,
      [...history, { role: "user", content: question }].map((m: any) => ({
        role: m.role === "assistant" ? ("model" as const) : ("user" as const),
        text: m.content,
      })),
      { maxOutputTokens: 900, temperature: 0.4 }
    );
    if (reply) return json({ reply });
  } catch (error) {
    console.error("gemini request failed", String(error));
    if (error instanceof Error && error.message === "GEMINI_FAILED") {
      return json({ error: "AI is busy. Please try again in a minute." }, 503);
    }
  }

  return json({ error: "AI is busy. Please try again in a minute." }, 503);
});
