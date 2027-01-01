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
type PaperLink = { title: string; url: string; source: string; license: string };
type PaperSection = { name: string; instructions: string; questions: BankQuestion[] };
type SamplePaper = {
  title: string;
  duration: string;
  totalMarks: string;
  note: string;
  sections: PaperSection[];
  officialLinks: PaperLink[];
};
type RevisionSheet = {
  title: string;
  summary: string;
  keyDefinitions: string[];
  formulas: string[];
  commonMistakes: string[];
  memoryTips: string[];
  note: string;
};

const LANG_LABELS: Record<string, string> = {
  en: "Simple English",
  hinglish: "Simple Hinglish (Hindi written in English letters)",
  hi: "Hindi (Devanagari script)",
  mr: "Marathi (Devanagari script)",
};

function cleanLang(value: unknown): string {
  const v = String(value || "en").toLowerCase().trim();
  return Object.prototype.hasOwnProperty.call(LANG_LABELS, v) ? v : "en";
}

// One shared question bank per book, keyed by optional prefix/lang/chapter + standard|subject|title.
// English whole-book banks keep the exact original key format so existing cached rows stay valid.
function bankKey(standard: string, subject: string, title: string, prefix = "", lang = "en", chapter = "") {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const parts: string[] = [];
  if (prefix) parts.push(prefix);
  if (lang && lang !== "en") parts.push(`lang:${lang}`);
  if (chapter) parts.push(`ch:${norm(chapter).slice(0, 60)}`);
  parts.push(norm(standard), norm(subject), norm(title));
  return parts.join("|").slice(0, 300);
}

function cleanStringList(raw: unknown, maxItems = 10, maxLen = 400): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, maxItems)
    .map((item) => clean(item, maxLen))
    .filter(Boolean);
}

function cleanRevisionSheet(raw: unknown, bookTitle: string, chapter: string): RevisionSheet | null {
  if (!raw || typeof raw !== "object") return null;
  const src = raw as Record<string, unknown>;
  const summary = clean(src.summary, 1200);
  const keyDefinitions = cleanStringList(src.keyDefinitions ?? src.definitions, 10, 400);
  const formulas = cleanStringList(src.formulas, 10, 300);
  const commonMistakes = cleanStringList(src.commonMistakes ?? src.mistakes, 8, 300);
  const memoryTips = cleanStringList(src.memoryTips ?? src.tips, 8, 300);
  if (!summary && !keyDefinitions.length && !formulas.length) return null;
  return {
    title: clean(src.title, 160) || `${chapter ? chapter + " — " : ""}${bookTitle} Quick Revision`,
    summary,
    keyDefinitions,
    formulas,
    commonMistakes,
    memoryTips,
    note: "AI practice revision sheet. Check important facts and formulas with your textbook.",
  };
}

// Verified HTTPS 200 official free links only (no Shaalaa, no broken SSL sites).
function officialPapersForStandard(standard: string): PaperLink[] {
  const std = standard.toLowerCase();
  const isCollege = /college|year\s*[123]|degree/.test(std);
  const numMatch = std.match(/\b(6|7|8|9|10|11|12)\b/);
  const cls = numMatch ? Number(numMatch[1]) : 0;

  if (isCollege) {
    return [
      {
        title: "NDLI — Free Digital Library & Past Papers",
        url: "https://ndl.iitkgp.ac.in/",
        source: "NDLI (IIT Kharagpur)",
        license: "Official free link",
      },
      {
        title: "MIT OpenCourseWare — Exams & Solutions",
        url: "https://ocw.mit.edu/",
        source: "MIT OpenCourseWare",
        license: "CC-BY-NC-SA",
      },
      {
        title: "NPTEL — Courses & Assignment Prep",
        url: "https://nptel.ac.in/",
        source: "NPTEL",
        license: "Official free link",
      },
    ];
  }

  const links: PaperLink[] = [];

  if (cls === 10) {
    links.push(
      {
        title: "CBSE Class 10 Sample Papers (2026-27)",
        url: "https://cbseacademic.nic.in/SQP_CLASSX_2026-27.html",
        source: "CBSE Academic",
        license: "Official free link",
      },
      {
        title: "CBSE Previous Years' Question Papers",
        url: "https://www.cbse.gov.in/cbsenew/question-paper.html",
        source: "CBSE Official",
        license: "Official free link",
      },
      {
        title: "CBSE Class 10 Official Question Bank",
        url: "https://cbseacademic.nic.in/qbclass10.html",
        source: "CBSE Academic",
        license: "Official free link",
      }
    );
  } else if (cls === 12) {
    links.push(
      {
        title: "CBSE Class 12 Sample Papers (2026-27)",
        url: "https://cbseacademic.nic.in/SQP_CLASSXII_2026-27.html",
        source: "CBSE Academic",
        license: "Official free link",
      },
      {
        title: "CBSE Previous Years' Question Papers",
        url: "https://www.cbse.gov.in/cbsenew/question-paper.html",
        source: "CBSE Official",
        license: "Official free link",
      },
      {
        title: "CBSE Class 12 Official Question Bank",
        url: "https://cbseacademic.nic.in/qbclass12.html",
        source: "CBSE Academic",
        license: "Official free link",
      }
    );
  } else if (cls === 9 || cls === 11) {
    links.push(
      {
        title: "CBSE Curriculum & Syllabus (2026-27)",
        url: "https://cbseacademic.nic.in/curriculum_2027.html",
        source: "CBSE Academic",
        license: "Official free link",
      },
      {
        title: "CBSE Academic Sample Papers Hub",
        url: "https://cbseacademic.nic.in/",
        source: "CBSE Academic",
        license: "Official free link",
      }
    );
  } else {
    links.push(
      {
        title: "CBSE Academic Portal",
        url: "https://cbseacademic.nic.in/",
        source: "CBSE Academic",
        license: "Official free link",
      },
      {
        title: "NDLI — Free Digital Library & Past Papers",
        url: "https://ndl.iitkgp.ac.in/",
        source: "NDLI (IIT Kharagpur)",
        license: "Official free link",
      }
    );
  }

  return links;
}

function cleanSamplePaper(raw: unknown, bookTitle: string, standard: string): SamplePaper | null {
  if (!raw || typeof raw !== "object") return null;
  const src = raw as Record<string, unknown>;
  const rawSections = Array.isArray(src.sections) ? src.sections : [];
  const sections: PaperSection[] = [];
  for (const sec of rawSections.slice(0, 6)) {
    if (!sec || typeof sec !== "object") continue;
    const s = sec as Record<string, unknown>;
    const rawQs = Array.isArray(s.questions) ? s.questions : [];
    const questions: BankQuestion[] = [];
    for (const item of rawQs.slice(0, 12)) {
      if (!item || typeof item !== "object") continue;
      const q = item as Record<string, unknown>;
      const question = clean(q.question ?? q.q, 600);
      const answer = clean(q.answer ?? q.a, 2000);
      if (!question || !answer) continue;
      questions.push({
        question,
        answer,
        marks: clean(q.marks, 20) || "1",
        importance: clean(q.importance ?? q.type, 40) || "Practice",
      });
    }
    if (questions.length) {
      sections.push({
        name: clean(s.name ?? s.title, 80) || `Section ${String.fromCharCode(65 + sections.length)}`,
        instructions: clean(s.instructions, 200),
        questions,
      });
    }
  }
  if (!sections.length) return null;
  return {
    title: clean(src.title, 160) || `${bookTitle} — AI Practice Sample Paper`,
    duration: clean(src.duration, 40) || "3 hours",
    totalMarks: clean(src.totalMarks ?? src.total_marks, 30) || "80 marks",
    note: "AI practice sample paper — not an official board question paper. Check answers with your textbook.",
    sections,
    officialLinks: officialPapersForStandard(standard),
  };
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

function subjectGuidance(bookTitle: string, subject: string, standard: string): string {
  const txt = `${bookTitle} ${subject}`.toLowerCase();
  const isMahaTitle = /kumarbharati|aksharbharati|lokbharati|science part [i12]|mathematics part [i12]/.test(txt);
  const boardNote = isMahaTitle
    ? `This title matches the Maharashtra State Board (Balbharati SSC/HSC) syllabus for ${standard || "school"}. Follow Maharashtra board exam patterns (e.g., Give Reasons, Distinguish Between, Short Notes, Map/Diagram, Appreciation, Writing Skills, or Theorem/Proof where appropriate).`
    : `Follow Indian board/university exam patterns suitable for ${standard || "school"}.`;

  if (/geograph|history|civics|political|sociolog|psychology/.test(txt)) {
    return `${boardNote} This is a NON-NUMERICAL humanities/social-science subject. NEVER invent math formulas or numerical calculation problems unless the student explicitly asks. Focus on clear points, geographical/historical reasons, definitions, comparisons, and map/diagram recall tips.`;
  }
  if (/english|hindi|marathi|sanskrit|kumarbharati|aksharbharati|lokbharati|literature|grammar|urdu|gujarati|tamil/.test(txt)) {
    return `${boardNote} This is a LANGUAGE subject. NEVER invent math formulas or numerical problems. Focus on grammar rules with clear examples, writing-skill formats (letter/speech/report/essay/story), vocabulary, and poem/prose appreciation frameworks.`;
  }
  if (/math|algebra|geometry|calculus|physic|chemistr|science|biology|computer|coding|java|sql|python|stat|account|econom/.test(txt)) {
    return `${boardNote} Show clear step-by-step reasoning, state the formula/law first, include SI units where relevant, and highlight the final answer. Use LaTeX math ($...$ or $$...$$) only for real formulas.`;
  }
  return `${boardNote} Match the subject type accurately — never force formulas or numericals into non-numerical subjects.`;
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
    for (let attempt = 1; attempt <= 2; attempt += 1) {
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
        break;
      }
      if ((res.status === 429 || res.status === 503) && attempt === 1) {
        await new Promise((r) => setTimeout(r, 1200));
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
      break;
    }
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
  bank: Record<string, unknown>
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
  const lang = cleanLang(body.lang);
  const langInstruction = `Write in ${LANG_LABELS[lang]}.`;
  const chapter = clean(body.chapter, 120);
  const scopeLabel = chapter ? `chapter "${chapter}" of "${bookTitle}"` : `the book "${bookTitle}"`;
  const question = clean(body.question, 1500);
  const isBankAction =
    action === "question_bank" || action === "past_papers" || action === "revision_notes";
  if (!isBankAction && !question) return json({ error: "Question is empty" }, 400);

  const ip = clientIp(req);
  const authHeader = req.headers.get("authorization") || "";
  const librarian = await isLibrarianRequest(cfg, authHeader);
  const regenerate = librarian && body.regenerate === true;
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
    const key = bankKey(standard, subject, bookTitle, "", lang, chapter);
    if (!regenerate) {
      const saved = await loadBank(cfg, key);
      if (saved) return json({ bank: saved, cached: true, bookKey: key, lang, chapter });
    }

    const bankApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!bankApiKey) {
      console.error("GEMINI_API_KEY is not set");
      return json({ error: "The AI helper is not set up yet. Please try again later." }, 503);
    }
    const bankPrompt = [
      "You are Click Book AI, an Indian school and college exam helper.",
      `Create an exam-focused Important Questions bank for ${scopeLabel} (subject: ${subject || "general"}) for ${standard || "school"}.`,
      "Use your general knowledge of this syllabus and common board-exam question patterns (CBSE, state boards, NCERT, university exams).",
      "Write your OWN original questions and model answers. Do not copy questions or answers word for word from any textbook, guide or website.",
      "Return ONLY valid JSON in this shape: {\"questions\":[{\"question\":\"...\",\"answer\":\"...\",\"marks\":\"2\",\"importance\":\"Very important\"}]}",
      "Rules: 15 to 20 questions, from 1-mark short questions to 5-mark long questions. Order them from most important to least important.",
      "Set importance to \"Very important\", \"Important\" or \"Practice\". Keep each answer clear, correct and exam-ready, with steps or formulas where needed.",
      "Match the actual subject and board exam pattern strictly. For non-numerical subjects (such as Geography, History, Political Science, Civics, English, Hindi, Marathi, Sanskrit), do NOT include math formulas or numerical calculation problems — use concepts, reasoning, definitions, map/diagram topics, or writing skills instead.",
      langInstruction,
      "Use plain-text math only. No HTML and no tables.",
    ].join(" ");
    try {
      const raw = await callGemini(
        bankApiKey,
        bankPrompt,
        [{ role: "user", text: `Build the Important Questions bank for ${scopeLabel}.` }],
        { maxOutputTokens: 4096, temperature: 0.35, responseMimeType: "application/json" }
      );
      const bank = raw ? cleanBank(parseJsonLoose(raw)) : null;
      if (!bank) {
        return json({ error: "Could not create the question bank. Please try again in a minute." }, 503);
      }
      await saveBank(cfg, key, bookTitle, subject, standard, bank);
      return json({ bank, cached: false, bookKey: key, lang, chapter });
    } catch (error) {
      console.error("question bank failed", String(error));
      return json({ error: "AI is busy. Please try again in a minute." }, 503);
    }
  }

  // Shared 1-page Quick Revision Sheet (concept notes, formulas, mistakes & memory tips).
  if (action === "revision_notes") {
    if (!bookTitle) return json({ error: "Book title is missing" }, 400);
    const key = bankKey(standard, subject, bookTitle, "rev", lang, chapter);
    if (!regenerate) {
      const saved = await loadBank(cfg, key);
      if (saved) return json({ sheet: saved, cached: true, bookKey: key, lang, chapter });
    }
    const revApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!revApiKey) {
      console.error("GEMINI_API_KEY is not set");
      return json({ error: "The AI helper is not set up yet. Please try again later." }, 503);
    }
    const revPrompt = [
      "You are Click Book AI, an Indian school and college exam tutor.",
      `Create a crisp 1-page Quick Revision Sheet for ${scopeLabel} (subject: ${subject || "general"}) for ${standard || "school"}.`,
      "Write ONLY original study notes from general syllabus knowledge. Never claim to quote a book.",
      "Return ONLY valid JSON: {\"title\":\"...\",\"summary\":\"...\",\"keyDefinitions\":[\"...\"],\"formulas\":[\"...\"],\"commonMistakes\":[\"...\"],\"memoryTips\":[\"...\"]}",
      "Keep summary 2-4 concise sentences. Include 4-8 key definitions, up to 8 key formulas/rules (empty array if not applicable), 3-5 common exam mistakes, and 3-5 memory tips.",
      langInstruction,
      "Use plain-text math only. No HTML and no tables.",
    ].join(" ");
    try {
      const raw = await callGemini(
        revApiKey,
        revPrompt,
        [{ role: "user", text: `Create a 1-page revision sheet for ${scopeLabel}.` }],
        { maxOutputTokens: 2048, temperature: 0.35, responseMimeType: "application/json" }
      );
      const sheet = raw ? cleanRevisionSheet(parseJsonLoose(raw), bookTitle, chapter) : null;
      if (!sheet) {
        return json({ error: "Could not create the revision sheet. Please try again in a minute." }, 503);
      }
      await saveBank(cfg, key, bookTitle, subject, standard, sheet);
      return json({ sheet, cached: false, bookKey: key, lang, chapter });
    } catch (error) {
      console.error("revision notes failed", String(error));
      return json({ error: "AI is busy. Please try again in a minute." }, 503);
    }
  }

  // Shared past papers & AI sample paper: verified official links + one cached exam-pattern paper.
  // Resilient: if Gemini hits a transient 503, still return HTTP 200 with officialLinks + aiError.
  if (action === "past_papers") {
    if (!bookTitle) return json({ error: "Book title is missing" }, 400);
    const key = bankKey(standard, subject, bookTitle, "papers", lang, chapter);
    const officialLinks = officialPapersForStandard(standard);
    if (!regenerate) {
      const saved = await loadBank(cfg, key);
      if (saved) {
        return json({
          paper: { ...saved, officialLinks },
          officialLinks,
          cached: true,
          bookKey: key,
          lang,
          chapter,
        });
      }
    }

    const paperApiKey = Deno.env.get("GEMINI_API_KEY");
    if (!paperApiKey) {
      console.error("GEMINI_API_KEY is not set");
      return json({
        paper: null,
        officialLinks,
        cached: false,
        aiError: "The AI sample paper helper is not set up yet — verified official links are shown above.",
      });
    }
    const paperPrompt = [
      "You are Click Book AI, an Indian school and college exam paper setter.",
      `Write ONE original practice sample question paper in exam pattern for ${scopeLabel} (subject: ${subject || "general"}) for ${standard || "school"}.`,
      "Write ONLY original questions and model answers. NEVER copy or claim to be an official past board question paper.",
      "Return ONLY valid JSON in this exact shape: {\"title\":\"...\",\"duration\":\"3 hours\",\"totalMarks\":\"80 marks\",\"sections\":[{\"name\":\"Section A\",\"instructions\":\"Short objective questions\",\"questions\":[{\"question\":\"...\",\"answer\":\"...\",\"marks\":\"1\",\"importance\":\"Practice\"}]}]}",
      "Include 3 sections: Section A (4 short 1-mark questions), Section B (3 questions of 2-3 marks), Section C (2 long questions of 4-5 marks). Keep answers accurate, concise, plain-text math only, no HTML, no tables.",
      langInstruction,
    ].join(" ");
    try {
      const raw = await callGemini(
        paperApiKey,
        paperPrompt,
        [{ role: "user", text: `Create a practice sample paper for ${scopeLabel}.` }],
        { maxOutputTokens: 4096, temperature: 0.4, responseMimeType: "application/json" }
      );
      const paper = raw ? cleanSamplePaper(parseJsonLoose(raw), bookTitle, standard) : null;
      if (!paper) {
        return json({
          paper: null,
          officialLinks,
          cached: false,
          aiError: "Could not generate the AI sample paper right now — verified official links are shown above. Try again in a minute.",
        });
      }
      await saveBank(cfg, key, bookTitle, subject, standard, paper);
      return json({ paper, officialLinks, cached: false, bookKey: key, lang, chapter });
    } catch (error) {
      console.error("past papers failed", String(error));
      return json({
        paper: null,
        officialLinks,
        cached: false,
        aiError: "AI is busy right now — verified official links are shown above. Try again in a minute.",
      });
    }
  }

  const systemPrompt = [
    "You are Click Book AI, an expert, encouraging Indian school & college tutor.",
    `The student is studying ${scopeLabel} (${subject || "general"}) for ${standard || "school"}.`,
    "You do NOT have the text of the book. You only know the title, subject and standard.",
    "Never claim to quote the book or to see its pages. If the student asks about a page, exercise or figure, say clearly that you cannot see the book and immediately help with the topic instead.",
    subjectGuidance(bookTitle, subject, standard),
    "Structure answers cleanly for mobile reading: (1) direct short answer first, (2) bulleted key points or numbered steps, (3) one short **Exam Tip** at the end when helpful.",
    "If the student pastes their own draft answer asking to check/grade it, give an honest score estimate, what they got right, and 2-3 specific points to improve.",
    langInstruction,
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
      { maxOutputTokens: 1400, temperature: 0.38 }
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
