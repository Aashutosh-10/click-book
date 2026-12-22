// Click Book link health check.
// The librarian desk sends the link URLs. The function checks each URL with a
// HEAD request and returns { url, status, ok } for every unique URL.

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

  const results = await Promise.all(
    uniqueUrls.map(async (url) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        const res = await fetch(url, {
          method: "HEAD",
          redirect: "follow",
          signal: controller.signal,
        });
        clearTimeout(timer);
        return { url, status: res.status, ok: res.ok || res.status === 405 };
      } catch {
        return { url, status: 0, ok: false };
      }
    })
  );

  return json({ results });
});
