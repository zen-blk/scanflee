// Holds the API key on the server. Needs env vars ANTHROPIC_API_KEY and APP_PASSCODE.
const fail = (status, error) => Response.json({ error }, { status });

export default async (req) => {
  if (req.method !== "POST") return fail(405, "POST only.");
  const { ANTHROPIC_API_KEY: key, APP_PASSCODE: pass, MODEL } = process.env;
    if (!pass) return fail(500, "APP_PASSCODE is missing.");
  if (!key) return fail(500, "AI Gateway gave no key.");
  if (req.headers.get("x-passcode") !== pass) return fail(401, "Wrong passcode. Try again.");
  const { prompt, images, webSearch } = await req.json().catch(() => ({}));
  if (typeof prompt !== "string" || prompt.length > 4000 || !Array.isArray(images) || images.length > 4)
    return fail(400, "Bad request.");

    const res = await fetch((process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com") + "/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL || "claude-sonnet-5-6",
      max_tokens: 6000,
      messages: [{ role: "user", content: [
        ...images.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })),
        { type: "text", text: prompt },
      ] }],
      ...(webSearch ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }] } : {}),
    }),
  });
  const out = await res.json();
  if (!res.ok) return fail(502, "AI service error: " + (out.error?.message || res.status));
  const text = out.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    return Response.json(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
  } catch {
    return fail(502, "The answer was incomplete. Try again.");
  }
};

export const config = {
  path: "/api/scan",
  rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
