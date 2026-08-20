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

    const {
      exam,
      mode,
      subject,
      score,
      maxScore,
      correct,
      wrong,
      unattempted,
      total,
      timeTakenSec,
      durationSec,
      weakChapters = [],
      strongChapters = [],
    } = body;

    const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");
    if (!GROQ_API_KEY) throw new Error("GROQ_API_KEY not configured");

    const prompt = `
You are a senior ${exam} coach.

STRICT RULES:
- Return ONLY valid JSON
- No markdown
- No explanation outside JSON
- Keep output SHORT and CLEAN

Analyze this test result:

Score: ${score}/${maxScore}
Correct: ${correct}
Wrong: ${wrong}
Unattempted: ${unattempted}
Total: ${total}
Time Taken: ${Math.round(timeTakenSec / 60)} min / ${Math.round(
      durationSec / 60
    )} min
Weak Chapters: ${weakChapters.join(", ") || "none"}
Strong Chapters: ${strongChapters.join(", ") || "none"}

FORMAT:

{
  "feedback": "2-3 line clear feedback",
  "next_level": "Stay / Improve / Advance",
  "recommendations": [
    {
      "title": "Revise topic name",
      "action": "Revise | Practice | Improve | Advance",
      "detail": "Short action step"
    }
  ]
}

Return ONLY JSON.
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
                "You are an AI that returns ONLY valid JSON. No extra text.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.5,
        }),
      }
    );

    const data = await resp.json();

    if (!resp.ok) {
      console.error("Groq error:", data);
      throw new Error(data?.error?.message || "Groq API failed");
    }

    let text = data.choices?.[0]?.message?.content || "";

    // 🔥 CLEAN MARKDOWN
    text = text
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    // 🔥 SAFE JSON EXTRACTION
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");

    if (start === -1 || end === -1) {
      console.error("No JSON found:", text);
      throw new Error("Invalid AI response");
    }

    let jsonString = text.substring(start, end + 1);

    // 🔥 FIX TRUNCATION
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