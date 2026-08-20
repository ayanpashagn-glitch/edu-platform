import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Sparkles,
  Check,
  X,
  RefreshCw,
  Trophy,
  Brain,
  AlertTriangle,
  TrendingUp,
  Award,
  Target,
  Lightbulb,
  BookOpen,
  MessageSquare,
  Send,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { useTranslation } from "react-i18next";

interface Question {
  question: string;
  sub_concept: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

interface Suggestion {
  title: string;
  action: string;
  detail: string;
}

type Status = "Weak" | "Improving" | "Strong";

function statusFromPct(pct: number): Status {
  if (pct < 50) return "Weak";
  if (pct < 80) return "Improving";
  return "Strong";
}

export const Quiz = ({
  topicId,
  topicName,
  subjectName,
}: {
  topicId: string;
  topicName: string;
  subjectName: string;
}) => {
  const [stage, setStage] = useState<
    "idle" | "loading" | "active" | "results"
  >("idle");

  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [current, setCurrent] = useState(0);

  const [feedback, setFeedback] = useState<{
    feedback: string;
    suggestions: Suggestion[];
  } | null>(null);

  const [savingFeedback, setSavingFeedback] = useState(false);

  const { toast } = useToast();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  // ---------------- GENERATE QUIZ ----------------
  async function generate() {
    setStage("loading");

    try {
      const { data, error } = await supabase.functions.invoke(
        "generate-quiz",
        {
          body: { topic: topicName, subject: subjectName, lang },
        }
      );

      if (error) throw error;

      console.log("QUIZ DATA:", data);

      if (!data?.questions || !Array.isArray(data.questions)) {
        throw new Error("Invalid quiz format from AI");
      }

      setQuestions(data.questions);
      setAnswers(new Array(data.questions.length).fill(-1));
      setCurrent(0);
      setFeedback(null);

      setStage("active");
    } catch (e: any) {
      toast({
        title: t("quiz.couldNotGenerate"),
        description: e.message,
        variant: "destructive",
      });
      setStage("idle");
    }
  }

  function selectAnswer(idx: number) {
    const next = [...answers];
    next[current] = idx;
    setAnswers(next);
  }

  // ---------------- SUBMIT QUIZ ----------------
  async function submit() {
    const score = questions.reduce((s, q, i) => {
      if (!q) return s;
      return s + (answers[i] === q.correct_index ? 1 : 0);
    }, 0);

    const total = questions.length;

    const weakAreas = Array.from(
      new Set(
        questions
          .filter((q, i) => answers[i] !== q.correct_index)
          .map((q) => q.sub_concept)
      )
    );

    setStage("results");
    setSavingFeedback(true);

    try {
      const { data, error } = await supabase.functions.invoke(
        "suggest-next",
        {
          body: {
            topic: topicName,
            subject: subjectName,
            score,
            total,
            weakAreas,
            lang,
          },
        }
      );

      if (error) throw error;

      setFeedback(data);

      const { data: u } = await supabase.auth.getUser();

      if (u.user) {
        const { error: dbError } = await supabase
          .from("quiz_attempts")
          .insert({
            user_id: u.user.id,
            topic_id: topicId,
            score,
            total,
            questions,
            answers,
            weak_areas: weakAreas,
          });

        console.log("DB ERROR:", dbError);
      }
    } catch (e: any) {
      toast({
        title: t("quiz.feedbackUnavailable"),
        description: e.message,
        variant: "destructive",
      });
    } finally {
      setSavingFeedback(false);
    }
  }

  function reset() {
    setQuestions([]);
    setAnswers([]);
    setFeedback(null);
    setStage("idle");
    setCurrent(0);
  }

  // ---------------- UI ----------------

  if (stage === "idle") {
    return (
      <div className="text-center p-10">
        <Sparkles className="mx-auto h-10 w-10 text-primary" />
        <h2 className="text-xl font-bold mt-3">{t("quiz.ready")}</h2>
        <Button onClick={generate} className="mt-4">
          Start Quiz
        </Button>
      </div>
    );
  }

  if (stage === "loading") {
    return (
      <div className="text-center p-10">
        <Loader2 className="mx-auto h-10 w-10 animate-spin" />
        <p className="mt-3">Generating Quiz...</p>
      </div>
    );
  }

  if (stage === "active") {
    const q = questions[current];
    const selected = answers[current];

    return (
      <div className="space-y-6">
        <h2 className="text-lg font-bold">
          Q{current + 1}. {q?.question}
        </h2>

        <div className="space-y-2">
          {q?.options?.map((opt, i) => (
            <button
              key={i}
              onClick={() => selectAnswer(i)}
              className={`block w-full text-left p-3 border rounded ${
                selected === i ? "bg-blue-100 border-blue-400" : ""
              }`}
            >
              {opt}
            </button>
          ))}
        </div>

        <div className="flex justify-between mt-4">
          <Button
            disabled={current === 0}
            onClick={() => setCurrent(current - 1)}
          >
            Prev
          </Button>

          {current < questions.length - 1 ? (
            <Button onClick={() => setCurrent(current + 1)}>Next</Button>
          ) : (
            <Button onClick={submit}>Submit</Button>
          )}
        </div>
      </div>
    );
  }

  // ---------------- RESULTS ----------------

  const score = questions.reduce(
    (s, q, i) => s + (answers[i] === q.correct_index ? 1 : 0),
    0
  );

  return (
    <div className="text-center p-10">
      <Trophy className="mx-auto h-10 w-10 text-yellow-500" />
      <h2 className="text-2xl font-bold mt-3">
        Score: {score} / {questions.length}
      </h2>

      <Button onClick={reset} className="mt-4">
        <RefreshCw className="mr-2 h-4 w-4" />
        Try Again
      </Button>
    </div>
  );
};
