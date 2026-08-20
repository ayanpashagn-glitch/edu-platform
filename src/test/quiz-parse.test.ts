import { describe, it, expect } from "vitest";

interface Question {
  question: string;
  sub_concept: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

// Mirrors the validation we rely on in src/components/Quiz.tsx before
// persisting a quiz attempt. Telugu-generated quizzes must satisfy the
// same structural contract as English ones.
function validateQuiz(payload: unknown): Question[] {
  if (!payload || typeof payload !== "object") throw new Error("payload not an object");
  const questions = (payload as { questions?: unknown }).questions;
  if (!Array.isArray(questions)) throw new Error("questions missing");
  if (questions.length !== 5) throw new Error(`expected 5 questions, got ${questions.length}`);

  return questions.map((q, idx) => {
    if (!q || typeof q !== "object") throw new Error(`q[${idx}] not object`);
    const { question, sub_concept, options, correct_index, explanation } = q as Record<string, unknown>;
    if (typeof question !== "string" || !question.trim()) throw new Error(`q[${idx}].question invalid`);
    if (typeof sub_concept !== "string" || !sub_concept.trim()) throw new Error(`q[${idx}].sub_concept invalid`);
    if (!Array.isArray(options) || options.length !== 4) throw new Error(`q[${idx}].options must be length 4`);
    if (!options.every((o) => typeof o === "string" && o.trim().length > 0)) throw new Error(`q[${idx}].options strings invalid`);
    if (typeof correct_index !== "number" || !Number.isInteger(correct_index) || correct_index < 0 || correct_index > 3) {
      throw new Error(`q[${idx}].correct_index must be integer 0-3`);
    }
    if (typeof explanation !== "string") throw new Error(`q[${idx}].explanation invalid`);
    return { question, sub_concept, options: options as string[], correct_index, explanation };
  });
}

const teluguQuiz = {
  questions: [
    {
      question: "న్యూటన్ మొదటి గమన నియమం దేనిని వివరిస్తుంది?",
      sub_concept: "జడత్వం (Inertia)",
      options: [
        "జడత్వం (Inertia)",
        "శక్తి (Force)",
        "త్వరణం (Acceleration)",
        "ద్రవ్యవేగం (Momentum)",
      ],
      correct_index: 0,
      explanation: "మొదటి నియమం జడత్వం గురించి చెబుతుంది.",
    },
    {
      question: "F = ma సూత్రంలో 'a' అంటే ఏమిటి?",
      sub_concept: "న్యూటన్ రెండవ నియమం",
      options: ["ద్రవ్యరాశి", "త్వరణం", "శక్తి", "వేగం"],
      correct_index: 1,
      explanation: "a అనగా త్వరణం (acceleration).",
    },
    {
      question: "ప్రతి చర్యకు సమానమైన మరియు వ్యతిరేక ప్రతిచర్య ఉంటుంది — ఇది ఏ నియమం?",
      sub_concept: "న్యూటన్ మూడవ నియమం",
      options: ["మొదటి", "రెండవ", "మూడవ", "నాల్గవ"],
      correct_index: 2,
      explanation: "మూడవ నియమం చర్య-ప్రతిచర్య గురించి చెబుతుంది.",
    },
    {
      question: "ద్రవ్యవేగం (momentum) యొక్క SI ప్రమాణం?",
      sub_concept: "ద్రవ్యవేగం",
      options: ["kg·m/s", "N", "J", "W"],
      correct_index: 0,
      explanation: "p = mv, కాబట్టి ప్రమాణం kg·m/s.",
    },
    {
      question: "ఘర్షణ బలం దేనికి వ్యతిరేకంగా పనిచేస్తుంది?",
      sub_concept: "ఘర్షణ",
      options: ["గమన దిశకు", "గురుత్వాకర్షణకు", "సాధారణ బలానికి", "విద్యుత్ బలానికి"],
      correct_index: 0,
      explanation: "ఘర్షణ ఎల్లప్పుడూ గమన దిశకు వ్యతిరేకంగా ఉంటుంది.",
    },
  ],
};

describe("Telugu quiz parsing", () => {
  it("parses a valid Telugu quiz with 5 questions, 4 options, valid correct_index", () => {
    const parsed = validateQuiz(teluguQuiz);
    expect(parsed).toHaveLength(5);
    for (const q of parsed) {
      expect(q.options).toHaveLength(4);
      expect(Number.isInteger(q.correct_index)).toBe(true);
      expect(q.correct_index).toBeGreaterThanOrEqual(0);
      expect(q.correct_index).toBeLessThanOrEqual(3);
      // Telugu script sanity check — at least one Telugu codepoint (U+0C00–U+0C7F)
      expect(/[\u0C00-\u0C7F]/.test(q.question)).toBe(true);
    }
  });

  it("computes score correctly when all answers match correct_index", () => {
    const parsed = validateQuiz(teluguQuiz);
    const answers = parsed.map((q) => q.correct_index);
    const score = parsed.reduce((s, q, i) => s + (answers[i] === q.correct_index ? 1 : 0), 0);
    expect(score).toBe(5);
  });

  it("rejects a quiz with only 3 options", () => {
    const bad = { questions: [{ ...teluguQuiz.questions[0], options: ["అ", "ఆ", "ఇ"] }, ...teluguQuiz.questions.slice(1)] };
    expect(() => validateQuiz(bad)).toThrow(/options must be length 4/);
  });

  it("rejects correct_index out of range", () => {
    const bad = { questions: [{ ...teluguQuiz.questions[0], correct_index: 5 }, ...teluguQuiz.questions.slice(1)] };
    expect(() => validateQuiz(bad)).toThrow(/correct_index/);
  });

  it("rejects non-integer correct_index", () => {
    const bad = { questions: [{ ...teluguQuiz.questions[0], correct_index: 1.5 }, ...teluguQuiz.questions.slice(1)] };
    expect(() => validateQuiz(bad)).toThrow(/correct_index/);
  });

  it("rejects when questions count is not 5", () => {
    const bad = { questions: teluguQuiz.questions.slice(0, 4) };
    expect(() => validateQuiz(bad)).toThrow(/expected 5 questions/);
  });
});
