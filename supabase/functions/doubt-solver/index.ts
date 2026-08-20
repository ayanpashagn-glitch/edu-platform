import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req:Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    console.log("➡️ Incoming request received");

    // ✅ SAFE JSON PARSE
    let body;
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "Invalid JSON body" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const {
      question,
      topic = "General",
      subject = "General",
      lang = "en",
    } = body || {};

    if (!question) {
      return new Response(
        JSON.stringify({ error: "Question is required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");

    if (!GROQ_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Missing GROQ_API_KEY in Supabase secrets" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const systemPrompt = `
You are EDFIEND, an expert tutor for AP Intermediate students.

Subject: ${subject}
Topic: ${topic}

Rules:
- Explain step by step
- Use simple language
- Give examples
- Use bullet points
- Be concise and accurate
- Answer in ${lang === "te" ? "Telugu" : "English"}
`;

    console.log("➡️ Calling Groq API...");

    // ✅ TIMEOUT CONTROL (prevents infinite loading)
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    let groqResponse;

    try {
      groqResponse = await fetch(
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
              { role: "system", content: systemPrompt },
              { role: "user", content: question },
            ],
            temperature: 0.7,
            max_tokens: 1000,
          }),
          signal: controller.signal,
        }
      );
    } catch (err) {
      clearTimeout(timeout);

      console.error("❌ Groq request failed:", err);

      return new Response(
        JSON.stringify({
          error: "Groq API request failed or timed out",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    clearTimeout(timeout);

    console.log("➡️ Groq response received");

    // ✅ SAFE JSON PARSE
    let data;
    try {
      data = await groqResponse.json();
    } catch (err) {
      console.error("❌ Failed to parse Groq response:", err);

      return new Response(
        JSON.stringify({ error: "Invalid response from Groq API" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    if (!groqResponse.ok) {
      console.error("❌ Groq API error:", data);

      return new Response(
        JSON.stringify({
          error: data?.error?.message || "Groq API Error",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const answer =
      data?.choices?.[0]?.message?.content ?? "No response generated";

    console.log("✅ Success");

    return new Response(
      JSON.stringify({ answer }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("🔥 Unexpected error:", err);

    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
