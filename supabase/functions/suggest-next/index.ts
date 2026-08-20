import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  // ✅ HANDLE PRE-FLIGHT REQUEST (THIS FIXES YOUR ERROR)
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      status: 200,
      headers: corsHeaders,
    });
  }

  try {
    const body = await req.json();

    const { topic, subject, score, total, weakAreas, lang = "en" } = body;

    const prompt = `
You are an AI tutor.

Student performance:
- Topic: ${topic}
- Subject: ${subject}
- Score: ${score}/${total}
- Weak areas: ${weakAreas?.join(", ") || "None"}

Give:
1. Short feedback
2. 3 improvement suggestions

Return STRICT JSON:
{
  "feedback": "...",
  "suggestions": [
    {
      "title": "...",
      "action": "...",
      "detail": "..."
    }
  ]
}
`;

    const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");

    const resp = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [
            { role: "system", content: "Return only valid JSON." },
            { role: "user", content: prompt },
          ],
        }),
      }
    );

    const data = await resp.json();

    const content = data?.choices?.[0]?.message?.content || "{}";

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = {
        feedback: content,
        suggestions: [],
      };
    }

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unknown error",
      }),
      {
        status: 500,
        headers: corsHeaders,
      }
    );
  }
});