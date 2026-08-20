import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { topic, subject, lang = "en" } = await req.json();

    if (!topic || !subject) {
      return new Response(
        JSON.stringify({ error: "topic and subject required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");

    if (!GROQ_API_KEY) {
      return new Response(
        JSON.stringify({ error: "Missing GROQ_API_KEY" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const systemPrompt = `
You are an expert MCQ generator for Class 11–12 students (India).

Return ONLY valid JSON. No markdown, no explanation.

STRICT FORMAT:
{
  "questions": [
    {
      "question": "string",
      "sub_concept": "string",
      "options": ["A", "B", "C", "D"],
      "correct_index": 0,
      "explanation": "string"
    }
  ]
}

RULES:
- Exactly 5 questions
- Each question must have 4 options
- Only one correct answer
- Make distractors realistic
- Keep language simple
- Ensure exam-level quality
- Do NOT add extra text

Language: ${lang === "te" ? "Telugu" : "English"}
Topic: ${topic}
Subject: ${subject}
`;

    const response = await fetch(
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
            {
              role: "user",
              content: `Generate MCQs for ${topic} in ${subject}`,
            },
          ],
          temperature: 0.7,
          max_tokens: 2000,
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("GROQ ERROR:", data);
      return new Response(
        JSON.stringify({
          error: data?.error?.message || "Groq API error",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    let content = data?.choices?.[0]?.message?.content || "";

    // 🧠 SAFE JSON PARSE (important fix)
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (err) {
      console.error("JSON PARSE FAILED:", content);

      return new Response(
        JSON.stringify({
          error: "AI returned invalid JSON",
          raw: content,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    return new Response(JSON.stringify(parsed), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });
  } catch (err) {
    console.error(err);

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