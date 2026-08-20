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
    const body = await req.json();

    const { exam, mode, subject, chapter, difficulty = "medium" } = body;

    const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");
    if (!GROQ_API_KEY) throw new Error("GROQ_API_KEY not configured");

    // 🔥 LIMIT OUTPUT TO AVOID TRUNCATION
    const count = 10;

    const prompt = `
You are an exam question generator.

STRICT RULES:
- Return ONLY valid JSON
- No markdown
- No explanation
- No extra text
- MUST generate exactly ${count} questions

QUESTION TYPES:
- mcq only

FORMAT:
{
  "questions": [
    {
      "type": "mcq",
      "subject": "Physics",
      "chapter": "Kinematics",
      "question": "Question here",
      "options": ["A", "B", "C", "D"],
      "correct_index": 0,
      "explanation": "Short explanation (max 2 lines)"
    }
  ]
}

Exam: ${exam}
Mode: ${mode}
Subject: ${subject || "Mixed"}
Chapter: ${chapter || "All"}
Difficulty: ${difficulty}
`;

    const resp = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          messages: [
            {
              role: "system",
              content:
                "You must return ONLY valid JSON. No extra text allowed.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.7,
        }),
      }
    );

    const data = await resp.json();

    if (!resp.ok) {
      console.error("Groq error:", data);
      throw new Error(data?.error?.message || "Groq API error");
    }

    let text = data.choices?.[0]?.message?.content || "";

    // 🔥 CLEAN OUTPUT
    text = text
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    // 🔥 SAFE JSON EXTRACTION
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");

    if (start === -1 || end === -1) {
      console.error("No JSON found:", text);
      throw new Error("Invalid AI response (no JSON found)");
    }

    let jsonString = text.substring(start, end + 1);

    // 🔥 SAFETY FIX FOR TRUNCATION
    if (!jsonString.trim().endsWith("}")) {
      jsonString += "}";
    }

    let parsed;

    try {
      parsed = JSON.parse(jsonString);
    } catch (err) {
      console.error("Broken JSON:", jsonString);
      throw new Error("AI returned invalid JSON");
    }

    return new Response(JSON.stringify(parsed), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });
  } catch (e) {
    console.error(e);

    return new Response(
      JSON.stringify({
        error: e instanceof Error ? e.message : "Unknown error",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      }
    );
  }
});