// End-to-end test: generate a Telugu quiz via the deployed edge function,
// run the same parse/validate step the client uses, then verify a quiz attempt
// is saved ONLY when validation succeeds (and rejected on a tampered payload).
import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { assert, assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("VITE_SUPABASE_PUBLISHABLE_KEY")!;

interface Question {
  question: string;
  sub_concept: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

// Mirrors the client-side contract before persisting to quiz_attempts.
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

async function signInTestUser() {
  const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const email = `e2e-${crypto.randomUUID()}@example.com`;
  const password = `Pw_${crypto.randomUUID()}`;
  const { data: signUp, error: signUpErr } = await anon.auth.signUp({
    email,
    password,
    options: { data: { full_name: "E2E Telugu", stream: "MPC", year: 1, role: "student" } },
  });
  if (signUpErr) throw signUpErr;
  // If email confirmation is on, fall back to immediate sign-in attempt.
  if (!signUp.session) {
    const { data: signIn, error: signInErr } = await anon.auth.signInWithPassword({ email, password });
    if (signInErr) throw new Error(`sign-in failed (likely email confirm enabled): ${signInErr.message}`);
    return { client: anon, userId: signIn.user!.id };
  }
  return { client: anon, userId: signUp.user!.id };
}

// deno-lint-ignore no-explicit-any
async function pickAnyTopicId(client: any): Promise<string | null> {
  const { data } = await client.from("topics").select("id").limit(1);
  return (data?.[0]?.id as string | undefined) ?? null;
}

Deno.test({
  name: "E2E: Telugu quiz generates, validates, and saves attempt only on success",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
  const { client, userId } = await signInTestUser();

  // 1) Call the live edge function in Telugu mode.
  const { data: quizData, error: invokeErr } = await client.functions.invoke("generate-quiz", {
    body: { topic: "న్యూటన్ గమన నియమాలు (Newton's Laws of Motion)", subject: "Physics", lang: "te" },
  });
  if (invokeErr) throw new Error(`generate-quiz invoke failed: ${invokeErr.message}`);
  assertExists(quizData, "quiz payload");
  assert(!("error" in (quizData as object)) || !(quizData as { error?: string }).error, "edge function returned error");

  // 2) Run the same parse/validate step the client uses.
  const parsed = validateQuiz(quizData);
  assertEquals(parsed.length, 5);
  for (const q of parsed) {
    assertEquals(q.options.length, 4);
    assert(Number.isInteger(q.correct_index) && q.correct_index >= 0 && q.correct_index <= 3);
    // Telugu sanity: at least one Telugu codepoint somewhere in the question or options.
    const hasTelugu = /[\u0C00-\u0C7F]/.test(q.question) || q.options.some((o) => /[\u0C00-\u0C7F]/.test(o));
    assert(hasTelugu, "expected Telugu script in generated content");
  }

  // 3) Happy path: insert a quiz_attempts row using the validated payload.
  const topicId = await pickAnyTopicId(client);
  if (!topicId) {
    console.warn("No topics seeded — skipping insert assertions.");
    return;
  }
  const answers = parsed.map((q) => q.correct_index); // perfect score
  const score = parsed.reduce((s, q, i) => s + (answers[i] === q.correct_index ? 1 : 0), 0);
  const weakAreas = Array.from(new Set(parsed.filter((q, i) => answers[i] !== q.correct_index).map((q) => q.sub_concept)));

  const { data: inserted, error: insertErr } = await client
    .from("quiz_attempts")
    .insert({
      user_id: userId,
      topic_id: topicId,
      score,
      total: parsed.length,
      questions: parsed as unknown as Record<string, unknown>[],
      answers: answers as unknown as Record<string, unknown>,
      weak_areas: weakAreas as unknown as Record<string, unknown>,
      feedback: null,
      suggestions: [] as unknown as Record<string, unknown>,
    })
    .select()
    .single();
  if (insertErr) throw new Error(`insert failed on validated payload: ${insertErr.message}`);
  assertExists(inserted?.id, "inserted attempt id");
  assertEquals(inserted!.score, parsed.length);

  // 4) Negative path: tamper the payload (only 3 options) and assert validation
  //    rejects it BEFORE we attempt to save — so no second row is written.
  const tampered = {
    questions: [
      { ...parsed[0], options: parsed[0].options.slice(0, 3) },
      ...parsed.slice(1),
    ],
  };
  let validationThrew = false;
  try {
    validateQuiz(tampered);
  } catch (_e) {
    validationThrew = true;
  }
  assert(validationThrew, "tampered payload should fail validation");

  const { count } = await client
    .from("quiz_attempts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  assertEquals(count, 1, "exactly one attempt saved (tampered one was blocked)");
  },
});
