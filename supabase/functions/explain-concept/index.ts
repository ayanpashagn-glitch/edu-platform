import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    let body;

    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid JSON body" }),
        { status: 400, headers: corsHeaders }
      );
    }

    const {
      question,
      correctAnswer,
      topic = "General",
      subject = "General",
      lang = "en",
    } = body || {};

    if (!question) {
      return new Response(
        JSON.stringify({ error: "question is required" }),
        { status: 400, headers: corsHeaders }
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

    if (!LOVABLE_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Missing LOVABLE_API_KEY in Supabase secrets" }),
        { status: 500, headers: corsHeaders }
      );
    }

    const langInstruction =
      lang === "te"
        ? "Respond ENTIRELY in TELUGU (తెలుగు script)."
        : "Respond in simple English.";

    const prompt = `
Explain simply:

Question: ${question}
Correct Answer: ${correctAnswer || "N/A"}
Topic: ${topic}
Subject: ${subject}

Format:
- Core idea
- Analogy
- Why answer is correct
- <120 words
${langInstruction}
`;

    // ✅ TIMEOUT FIX
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    let resp;

    try {
      resp = await fetch(
        "https://ai.gateway.lovable.dev/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [
              {
                role: "system",
                content:
                  "You are EDFIEND, a simple Indian student tutor AI.",
              },
              { role: "user", content: prompt },
            ],
          }),
          signal: controller.signal,
        }
      );
    } catch (err) {
      clearTimeout(timeout);
      console.error("AI request failed:", err);

      return new Response(
        JSON.stringify({ error: "AI request failed or timed out" }),
        { status: 500, headers: corsHeaders }
      );
    }

    clearTimeout(timeout);

    let data;

    try {
      data = await resp.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid AI response format" }),
        { status: 500, headers: corsHeaders }
      );
    }

    if (!resp.ok) {
      console.error("AI error:", data);

      return new Response(
        JSON.stringify({
          error: data?.error?.message || "AI gateway error",
        }),
        { status: resp.status, headers: corsHeaders }
      );
    }

    const explanation =
      data?.choices?.[0]?.message?.content ??
      "No explanation available.";

    return new Response(
      JSON.stringify({ explanation }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  } catch (e) {
    console.error("Unexpected error:", e);

    return new Response(
      JSON.stringify({
        error: e instanceof Error ? e.message : "Unknown error",
      }),
      { status: 500, headers: corsHeaders }
    );
  }
});