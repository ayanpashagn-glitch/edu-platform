import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  Atom, FlaskConical, Sigma, Dna, Trophy, Brain, Sparkles, Loader2,
  Timer, Flag, ChevronLeft, ChevronRight, AlertTriangle, TrendingUp,
  Award, Target, ArrowRight, BarChart3, History, Lightbulb,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";

/* =========================================================
   Types
========================================================= */
type Exam = "JEE" | "NEET";
type Mode = "full" | "subject" | "chapter";
type Difficulty = "easy" | "medium" | "exam";

interface MockQuestion {
  type: "mcq" | "numerical";
  subject: string;
  chapter: string;
  question: string;
  options: string[];
  correct_index: number;
  numerical_answer?: number;
  explanation: string;
}

interface AnswerState {
  selected: number | null;     // mcq option index
  numerical: string;           // numerical input
  marked: boolean;
  visited: boolean;
}

interface Recommendation { title: string; action: string; detail: string; }

interface PastAttempt {
  id: string;
  exam: string;
  mode: string;
  subject: string | null;
  difficulty: string;
  score: number;
  max_score: number;
  total: number;
  correct_count: number;
  wrong_count: number;
  time_taken_sec: number;
  created_at: string;
}

/* =========================================================
   Constants
========================================================= */
const SUBJECTS_BY_EXAM: Record<Exam, string[]> = {
  JEE: ["Physics", "Chemistry", "Mathematics"],
  NEET: ["Physics", "Chemistry", "Biology"],
};
const SUBJECT_ICON: Record<string, any> = {
  Physics: Atom, Chemistry: FlaskConical, Mathematics: Sigma, Biology: Dna,
};

const DEFAULT_DURATION_SEC = 60 * 60;     // 60 min
const DEFAULT_COUNT = 30;

/* =========================================================
   Marking helpers
========================================================= */
function markFor(exam: Exam, q: MockQuestion, ans: AnswerState): { delta: number; correct: boolean; attempted: boolean } {
  const attempted =
    q.type === "mcq" ? ans.selected !== null : ans.numerical.trim() !== "";
  if (!attempted) return { delta: 0, correct: false, attempted: false };

  let correct = false;
  if (q.type === "mcq") {
    correct = ans.selected === q.correct_index;
  } else {
    const v = parseFloat(ans.numerical);
    if (!Number.isNaN(v) && q.numerical_answer !== undefined) {
      correct = Math.abs(v - q.numerical_answer) < 0.01;
    }
  }

  // JEE: +4/-1 (mcq), +4/0 (numerical). NEET: +4/-1 (mcq).
  if (q.type === "numerical") {
    return { delta: correct ? 4 : 0, correct, attempted: true };
  }
  return { delta: correct ? 4 : -1, correct, attempted: true };
}

/* =========================================================
   Page
========================================================= */
const Compete = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Stage machine
  type Stage = "config" | "loading" | "active" | "submitting" | "results";
  const [stage, setStage] = useState<Stage>("config");

  // Config selections
  const [exam, setExam] = useState<Exam>("JEE");
  const [mode, setMode] = useState<Mode>("full");
  const [subject, setSubject] = useState<string>("Physics");
  const [chapter, setChapter] = useState<string>("");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");

  // Test state
  const [questions, setQuestions] = useState<MockQuestion[]>([]);
  const [answers, setAnswers] = useState<AnswerState[]>([]);
  const [current, setCurrent] = useState(0);
  const [durationSec, setDurationSec] = useState(DEFAULT_DURATION_SEC);
  const [remaining, setRemaining] = useState(DEFAULT_DURATION_SEC);
  const [startedAt, setStartedAt] = useState<number>(0);

  // Result state
  const [aiResult, setAiResult] = useState<{ feedback: string; recommendations: Recommendation[]; next_level: string } | null>(null);
  const [savedAttemptId, setSavedAttemptId] = useState<string | null>(null);

  // History
  const [history, setHistory] = useState<PastAttempt[]>([]);

  /* ----- Load history ----- */
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("compete_attempts")
        .select("id, exam, mode, subject, difficulty, score, max_score, total, correct_count, wrong_count, time_taken_sec, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      setHistory((data ?? []) as PastAttempt[]);
    })();
  }, [stage]); // refresh when returning to config / after results

  /* ----- Timer ----- */
  const timerRef = useRef<number | null>(null);
  useEffect(() => {
    if (stage !== "active") return;
    timerRef.current = window.setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          window.clearInterval(timerRef.current!);
          // auto-submit
          submitTest(true);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  /* ----- Start test ----- */
  async function startTest() {
    if (mode === "chapter" && !chapter.trim()) {
      toast({ title: "Enter a chapter", description: "Type a chapter name to practice.", variant: "destructive" });
      return;
    }
    setStage("loading");
    try {
      const { data, error } = await supabase.functions.invoke("generate-mock", {
        body: {
          exam, mode,
          subject: mode === "full" ? undefined : subject,
          chapter: mode === "chapter" ? chapter : undefined,
          difficulty,
          count: DEFAULT_COUNT,
        },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);

      const qs: MockQuestion[] = data.questions ?? [];
      if (!qs.length) throw new Error("No questions returned");
      setQuestions(qs);
      setAnswers(qs.map((_, i) => ({
        selected: null, numerical: "", marked: false, visited: i === 0,
      })));
      setCurrent(0);
      setDurationSec(DEFAULT_DURATION_SEC);
      setRemaining(DEFAULT_DURATION_SEC);
      setStartedAt(Date.now());
      setStage("active");
    } catch (e: any) {
      toast({ title: "Could not generate test", description: e.message, variant: "destructive" });
      setStage("config");
    }
  }

  /* ----- Navigation in test ----- */
  function goTo(i: number) {
    setCurrent(i);
    setAnswers((prev) => prev.map((a, idx) => idx === i ? { ...a, visited: true } : a));
  }
  function setSelected(idx: number) {
    setAnswers((prev) => prev.map((a, i) => i === current ? { ...a, selected: idx } : a));
  }
  function setNumerical(val: string) {
    setAnswers((prev) => prev.map((a, i) => i === current ? { ...a, numerical: val } : a));
  }
  function toggleMark() {
    setAnswers((prev) => prev.map((a, i) => i === current ? { ...a, marked: !a.marked } : a));
  }
  function clearAnswer() {
    setAnswers((prev) => prev.map((a, i) => i === current ? { ...a, selected: null, numerical: "" } : a));
  }

  /* ----- Submit ----- */
  async function submitTest(auto = false) {
    if (stage !== "active") return;
    setStage("submitting");

    const timeTakenSec = Math.min(durationSec, Math.round((Date.now() - startedAt) / 1000));

    let correct = 0, wrong = 0, unattempted = 0, score = 0;
    const maxScore = questions.length * 4;

    const conceptStats = new Map<string, { right: number; wrong: number }>();

    questions.forEach((q, i) => {
      const r = markFor(exam, q, answers[i]);
      if (!r.attempted) unattempted++;
      else if (r.correct) correct++;
      else wrong++;
      score += r.delta;

      const key = q.chapter;
      const e = conceptStats.get(key) ?? { right: 0, wrong: 0 };
      if (r.correct) e.right++; else if (r.attempted) e.wrong++;
      conceptStats.set(key, e);
    });

    const conceptList = Array.from(conceptStats.entries()).map(([name, c]) => ({
      name, pct: c.right + c.wrong === 0 ? 0 : Math.round((c.right / (c.right + c.wrong)) * 100),
    }));
    const weakChapters = conceptList.filter((c) => c.pct < 50).map((c) => c.name);
    const strongChapters = conceptList.filter((c) => c.pct >= 80).map((c) => c.name);

    // AI analysis
    let ai: any = null;
    try {
      const { data, error } = await supabase.functions.invoke("analyze-mock", {
        body: {
          exam, mode, subject: mode === "full" ? null : subject,
          difficulty,
          score, maxScore,
          correct, wrong, unattempted, total: questions.length,
          timeTakenSec, durationSec,
          weakChapters, strongChapters,
        },
      });
      if (!error && !data?.error) ai = data;
    } catch { /* ignore — show manual fallback */ }

    setAiResult(ai);

    // Persist
    try {
      const { data: u } = await supabase.auth.getUser();
      if (u.user) {
        const { data: inserted } = await supabase.from("compete_attempts").insert({
          user_id: u.user.id,
          exam, mode,
          subject: mode === "full" ? null : subject,
          chapter: mode === "chapter" ? chapter : null,
          difficulty,
          duration_sec: durationSec,
          time_taken_sec: timeTakenSec,
          score, max_score: maxScore,
          correct_count: correct, wrong_count: wrong, unattempted_count: unattempted,
          total: questions.length,
          questions: questions as any,
          answers: answers as any,
          weak_areas: weakChapters as any,
          strong_areas: strongChapters as any,
          recommendations: (ai?.recommendations ?? []) as any,
          ai_feedback: ai?.feedback ?? null,
        }).select("id").maybeSingle();
        setSavedAttemptId(inserted?.id ?? null);
      }
    } catch (e: any) {
      console.error("save failed", e);
    }

    setStage("results");
    if (auto) toast({ title: "Time's up!", description: "Your test was auto-submitted." });
  }

  /* ----- Reset to config ----- */
  function reset() {
    setStage("config");
    setQuestions([]); setAnswers([]); setCurrent(0); setAiResult(null);
  }

  /* ----- Render branches ----- */
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="container py-8 md:py-10 space-y-8">
        {stage === "config" && (
          <ConfigView
            exam={exam} setExam={setExam}
            mode={mode} setMode={setMode}
            subject={subject} setSubject={setSubject}
            chapter={chapter} setChapter={setChapter}
            difficulty={difficulty} setDifficulty={setDifficulty}
            onStart={startTest}
            history={history}
            onBack={() => navigate("/dashboard")}
          />
        )}

        {stage === "loading" && (
          <div className="glass rounded-3xl p-16 text-center max-w-2xl mx-auto">
            <div className="relative inline-flex">
              <div className="absolute inset-0 rounded-full bg-primary/30 blur-xl animate-pulse" />
              <Loader2 className="relative h-12 w-12 animate-spin text-accent" />
            </div>
            <div className="font-display text-2xl mt-5">Crafting your {exam} mock…</div>
            <div className="text-sm text-muted-foreground mt-2">EDFIEND AI is generating exam-pattern questions tailored to {difficulty} level.</div>
          </div>
        )}

        {stage === "active" && (
          <TestView
            exam={exam}
            questions={questions}
            answers={answers}
            current={current}
            remaining={remaining}
            onSelect={setSelected}
            onNumerical={setNumerical}
            onGoTo={goTo}
            onMark={toggleMark}
            onClear={clearAnswer}
            onPrev={() => goTo(Math.max(0, current - 1))}
            onNext={() => goTo(Math.min(questions.length - 1, current + 1))}
            onSubmit={() => submitTest(false)}
          />
        )}

        {stage === "submitting" && (
          <div className="glass rounded-3xl p-16 text-center max-w-2xl mx-auto">
            <Loader2 className="h-10 w-10 animate-spin text-accent mx-auto" />
            <div className="font-display text-xl mt-4">Analysing your performance with AI…</div>
          </div>
        )}

        {stage === "results" && (
          <ResultsView
            exam={exam}
            mode={mode}
            subject={mode === "full" ? null : subject}
            difficulty={difficulty}
            questions={questions}
            answers={answers}
            durationSec={durationSec}
            ai={aiResult}
            history={history}
            onRetake={reset}
            onDashboard={() => navigate("/dashboard")}
          />
        )}
      </main>
    </div>
  );
};

export default Compete;

/* =========================================================
   Config View
========================================================= */
function ConfigView(props: {
  exam: Exam; setExam: (e: Exam) => void;
  mode: Mode; setMode: (m: Mode) => void;
  subject: string; setSubject: (s: string) => void;
  chapter: string; setChapter: (c: string) => void;
  difficulty: Difficulty; setDifficulty: (d: Difficulty) => void;
  onStart: () => void;
  history: PastAttempt[];
  onBack: () => void;
}) {
  const { exam, setExam, mode, setMode, subject, setSubject, chapter, setChapter, difficulty, setDifficulty, onStart, history, onBack } = props;
  const subjects = SUBJECTS_BY_EXAM[exam];

  // Make sure subject is valid for current exam
  useEffect(() => {
    if (!subjects.includes(subject)) setSubject(subjects[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam]);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-accent/30 bg-gradient-to-br from-primary/15 via-card/60 to-accent/15 p-8 md:p-10">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative flex items-start justify-between gap-4 flex-wrap">
          <div>
            <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
              <ChevronLeft className="h-3 w-3" /> Back to Dashboard
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-full ai-badge px-3 py-1 text-xs font-semibold mt-3">
              <Brain className="h-3.5 w-3.5" /> AI-powered Mock Tests
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-bold mt-3">Competitive Practice — JEE & NEET</h1>
            <p className="text-muted-foreground mt-2 max-w-xl">Real exam pattern. Negative marking. AI analysis after every test. Track your trend across attempts.</p>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <Trophy className="h-12 w-12 text-accent" />
          </div>
        </div>
      </div>

      {/* Step 1 — Exam */}
      <Section title="1. Choose Exam" icon={<Sparkles className="h-4 w-4" />}>
        <div className="grid sm:grid-cols-2 gap-4">
          <ExamCard
            label="JEE"
            sub="Physics · Chemistry · Mathematics"
            extra="MCQs + Numerical · +4/-1"
            active={exam === "JEE"}
            onClick={() => setExam("JEE")}
          />
          <ExamCard
            label="NEET"
            sub="Physics · Chemistry · Biology"
            extra="MCQs only · +4/-1"
            active={exam === "NEET"}
            onClick={() => setExam("NEET")}
          />
        </div>
      </Section>

      {/* Step 2 — Mode */}
      <Section title="2. Choose Mode" icon={<Target className="h-4 w-4" />}>
        <div className="grid sm:grid-cols-3 gap-4">
          <ModeCard label="Full Mock Test" desc="All subjects · 30 Q · 60 min" active={mode === "full"} onClick={() => setMode("full")} />
          <ModeCard label="Subject-wise Test" desc="Pick one subject · 30 Q" active={mode === "subject"} onClick={() => setMode("subject")} />
          <ModeCard label="Chapter-wise Practice" desc="Drill one chapter · 30 Q" active={mode === "chapter"} onClick={() => setMode("chapter")} />
        </div>

        {(mode === "subject" || mode === "chapter") && (
          <div className="mt-5 grid sm:grid-cols-2 gap-4 animate-fade-in">
            <div>
              <div className="text-xs text-muted-foreground mb-2">Subject</div>
              <div className="flex flex-wrap gap-2">
                {subjects.map((s) => {
                  const Icon = SUBJECT_ICON[s] ?? Sigma;
                  return (
                    <button
                      key={s}
                      onClick={() => setSubject(s)}
                      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
                        subject === s ? "border-accent bg-accent/10 text-accent-foreground" : "border-border/60 hover:border-primary/50 bg-card/40"
                      }`}
                    >
                      <Icon className="h-4 w-4" /> {s}
                    </button>
                  );
                })}
              </div>
            </div>

            {mode === "chapter" && (
              <div>
                <div className="text-xs text-muted-foreground mb-2">Chapter / Topic</div>
                <Input
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  placeholder="e.g. Thermodynamics, Organic Chemistry, Kinematics"
                />
              </div>
            )}
          </div>
        )}
      </Section>

      {/* Step 3 — Difficulty */}
      <Section title="3. Difficulty" icon={<TrendingUp className="h-4 w-4" />}>
        <div className="grid sm:grid-cols-3 gap-4">
          <DiffCard label="Easy" desc="Foundation · Build confidence" active={difficulty === "easy"} onClick={() => setDifficulty("easy")} />
          <DiffCard label="Medium" desc="Board + entrance hybrid" active={difficulty === "medium"} onClick={() => setDifficulty("medium")} />
          <DiffCard label={`${exam} Level`} desc="Real exam difficulty" active={difficulty === "exam"} onClick={() => setDifficulty("exam")} />
        </div>
      </Section>

      {/* Start */}
      <div className="flex justify-end">
        <Button onClick={onStart} size="lg" className="gradient-royal text-accent-foreground glow">
          <Sparkles className="mr-2 h-4 w-4" /> Start AI Mock Test
        </Button>
      </div>

      {/* Progress tracking */}
      <ProgressPanel history={history} />
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-center gap-2 mb-4">
        <div className="rounded-lg gradient-primary p-2 text-primary-foreground">{icon}</div>
        <h2 className="font-display text-xl font-bold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function ExamCard({ label, sub, extra, active, onClick }: any) {
  return (
    <button
      onClick={onClick}
      className={`text-left rounded-2xl border-2 p-5 transition hover-lift ${
        active ? "border-accent bg-accent/10" : "border-border/60 hover:border-primary/50 bg-card/40"
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="font-display text-2xl font-extrabold">{label}</div>
        {active && <span className="text-xs px-2 py-0.5 rounded-full bg-accent/20 text-accent font-semibold">Selected</span>}
      </div>
      <div className="text-sm text-muted-foreground mt-1">{sub}</div>
      <div className="text-xs text-accent mt-2 font-medium">{extra}</div>
    </button>
  );
}
function ModeCard({ label, desc, active, onClick }: any) {
  return (
    <button onClick={onClick} className={`text-left rounded-xl border-2 p-4 transition hover-lift ${active ? "border-accent bg-accent/10" : "border-border/60 hover:border-primary/50 bg-card/40"}`}>
      <div className="font-display font-semibold">{label}</div>
      <div className="text-xs text-muted-foreground mt-1">{desc}</div>
    </button>
  );
}
function DiffCard({ label, desc, active, onClick }: any) {
  return (
    <button onClick={onClick} className={`text-left rounded-xl border-2 p-4 transition hover-lift ${active ? "border-accent bg-accent/10" : "border-border/60 hover:border-primary/50 bg-card/40"}`}>
      <div className="font-display font-semibold">{label}</div>
      <div className="text-xs text-muted-foreground mt-1">{desc}</div>
    </button>
  );
}

/* =========================================================
   Test View
========================================================= */
function TestView(props: {
  exam: Exam;
  questions: MockQuestion[];
  answers: AnswerState[];
  current: number;
  remaining: number;
  onSelect: (i: number) => void;
  onNumerical: (v: string) => void;
  onGoTo: (i: number) => void;
  onMark: () => void;
  onClear: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSubmit: () => void;
}) {
  const { exam, questions, answers, current, remaining, onSelect, onNumerical, onGoTo, onMark, onClear, onPrev, onNext, onSubmit } = props;
  const q = questions[current];
  const a = answers[current];

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");
  const lowTime = remaining <= 60;

  const answeredCount = answers.filter((x) => (x.selected !== null) || x.numerical.trim() !== "").length;
  const markedCount = answers.filter((x) => x.marked).length;

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6 animate-fade-in">
      {/* Main area */}
      <div className="space-y-4">
        {/* Top bar */}
        <div className="glass rounded-2xl p-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{exam} Mock</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-accent/15 text-accent font-semibold">{q.subject}</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/15 text-primary font-semibold">
              {q.type === "mcq" ? "Section A · MCQ" : "Section B · Numerical"}
            </span>
          </div>
          <div className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 font-mono text-sm ${lowTime ? "border-destructive/60 bg-destructive/10 text-destructive animate-pulse" : "border-accent/40 bg-accent/10 text-accent"}`}>
            <Timer className="h-4 w-4" /> {mm}:{ss}
          </div>
        </div>

        {/* Question card */}
        <div className="glass rounded-2xl p-6 md:p-8">
          <div className="text-xs text-muted-foreground mb-2">Question {current + 1} of {questions.length} · <span className="text-accent">{q.chapter}</span></div>
          <h3 className="font-display text-lg md:text-xl font-semibold leading-relaxed whitespace-pre-wrap">{q.question}</h3>

          {q.type === "mcq" ? (
            <div className="mt-6 grid gap-3">
              {q.options.map((opt, i) => {
                const selected = a.selected === i;
                return (
                  <button
                    key={i}
                    onClick={() => onSelect(i)}
                    className={`text-left rounded-xl border p-4 transition ${
                      selected ? "border-accent bg-accent/10" : "border-border/60 hover:border-primary/50 bg-card/40"
                    }`}
                  >
                    <span className="font-medium mr-2 text-muted-foreground">{String.fromCharCode(65 + i)}.</span>
                    {opt}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-6">
              <label className="text-xs text-muted-foreground">Numerical answer</label>
              <Input
                type="text"
                inputMode="decimal"
                value={a.numerical}
                onChange={(e) => onNumerical(e.target.value)}
                placeholder="Enter your answer"
                className="mt-1 max-w-xs text-lg font-mono"
              />
              <div className="text-xs text-muted-foreground mt-2">Marking: +4 correct, 0 wrong (no negative).</div>
            </div>
          )}
        </div>

        {/* Action bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex gap-2">
            <Button variant="outline" onClick={onPrev} disabled={current === 0}>
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>
            <Button variant="outline" onClick={onClear}>Clear</Button>
            <Button variant="outline" onClick={onMark}>
              <Flag className="h-4 w-4" /> {a.marked ? "Unmark" : "Mark for review"}
            </Button>
          </div>
          <div className="flex gap-2">
            {current < questions.length - 1 ? (
              <Button onClick={onNext} className="gradient-primary text-primary-foreground">
                Save & Next <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={onSubmit} className="gradient-royal text-accent-foreground glow">
                Submit Test
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Side panel */}
      <aside className="space-y-4">
        <div className="glass rounded-2xl p-4">
          <div className="font-display font-semibold mb-3">Question Palette</div>
          <div className="grid grid-cols-6 gap-2">
            {questions.map((_, i) => {
              const ans = answers[i];
              const answered = (ans.selected !== null) || ans.numerical.trim() !== "";
              const cls = i === current
                ? "ring-2 ring-accent bg-accent text-accent-foreground"
                : ans.marked && answered
                  ? "bg-warning text-white"
                  : ans.marked
                    ? "bg-warning/30 text-warning border border-warning/50"
                    : answered
                      ? "bg-success text-white"
                      : ans.visited
                        ? "bg-destructive/20 text-destructive border border-destructive/40"
                        : "bg-secondary text-foreground/70 border border-border/60";
              return (
                <button
                  key={i}
                  onClick={() => onGoTo(i)}
                  className={`h-9 w-9 rounded-md text-xs font-semibold transition ${cls}`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <Legend color="bg-success" label={`Answered ${answeredCount}`} />
            <Legend color="bg-warning" label={`Marked ${markedCount}`} />
            <Legend color="bg-destructive/30" label="Visited" />
            <Legend color="bg-secondary" label="Not visited" />
          </div>
        </div>

        <div className="glass rounded-2xl p-4">
          <div className="font-display font-semibold mb-2">Summary</div>
          <div className="text-sm space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Total</span><span>{questions.length}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Attempted</span><span>{answeredCount}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Unattempted</span><span>{questions.length - answeredCount}</span></div>
          </div>
          <Button onClick={onSubmit} className="w-full mt-3 gradient-royal text-accent-foreground glow">Submit Test</Button>
        </div>
      </aside>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2"><span className={`h-3 w-3 rounded ${color}`} /> <span>{label}</span></div>
  );
}

/* =========================================================
   Results View
========================================================= */
function ResultsView(props: {
  exam: Exam;
  mode: Mode;
  subject: string | null;
  difficulty: Difficulty;
  questions: MockQuestion[];
  answers: AnswerState[];
  durationSec: number;
  ai: { feedback: string; recommendations: Recommendation[]; next_level: string } | null;
  history: PastAttempt[];
  onRetake: () => void;
  onDashboard: () => void;
}) {
  const { exam, mode, subject, difficulty, questions, answers, durationSec, ai, history, onRetake, onDashboard } = props;

  const stats = useMemo(() => {
    let correct = 0, wrong = 0, unattempted = 0, score = 0;
    const conceptMap = new Map<string, { right: number; wrong: number }>();
    questions.forEach((q, i) => {
      const r = markFor(exam, q, answers[i]);
      if (!r.attempted) unattempted++;
      else if (r.correct) correct++;
      else wrong++;
      score += r.delta;
      const e = conceptMap.get(q.chapter) ?? { right: 0, wrong: 0 };
      if (r.correct) e.right++; else if (r.attempted) e.wrong++;
      conceptMap.set(q.chapter, e);
    });
    const max = questions.length * 4;
    const concepts = Array.from(conceptMap.entries()).map(([name, c]) => ({
      name,
      pct: c.right + c.wrong === 0 ? 0 : Math.round((c.right / (c.right + c.wrong)) * 100),
      attempts: c.right + c.wrong,
    }));
    return {
      correct, wrong, unattempted, score, max,
      accuracy: correct + wrong === 0 ? 0 : Math.round((correct / (correct + wrong)) * 100),
      weak: concepts.filter((c) => c.pct < 50 && c.attempts > 0).sort((a, b) => a.pct - b.pct),
      strong: concepts.filter((c) => c.pct >= 80).sort((a, b) => b.pct - a.pct),
      improving: concepts.filter((c) => c.pct >= 50 && c.pct < 80),
    };
  }, [questions, answers, exam]);

  const pct = stats.max === 0 ? 0 : Math.round((stats.score / stats.max) * 100);
  const tone =
    pct >= 70 ? { ring: "ring-success/40", chip: "bg-success/15 text-success border-success/40", label: "Strong" }
      : pct >= 40 ? { ring: "ring-warning/40", chip: "bg-warning/15 text-warning border-warning/40", label: "Improving" }
        : { ring: "ring-destructive/40", chip: "bg-destructive/15 text-destructive border-destructive/40", label: "Needs work" };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Hero score */}
      <div className={`relative overflow-hidden rounded-3xl border border-accent/30 bg-gradient-to-br from-primary/10 via-card/60 to-accent/10 p-8 md:p-10 ring-1 ${tone.ring}`}>
        <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />
        <div className="relative grid md:grid-cols-3 gap-6 items-center">
          <div className="md:col-span-2">
            <div className="inline-flex items-center gap-1.5 rounded-full ai-badge px-3 py-1 text-xs font-semibold">
              <Brain className="h-3.5 w-3.5" /> AI Performance Analysis
            </div>
            <h2 className="font-display text-3xl md:text-4xl font-bold mt-3">
              {exam} {mode === "full" ? "Full Mock" : mode === "subject" ? `${subject} Test` : `${subject} · Chapter Practice`}
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${tone.chip}`}>
                <Trophy className="h-3.5 w-3.5" /> {tone.label}
              </span>
              <span className="text-xs text-muted-foreground">Difficulty: {difficulty}</span>
              <span className="text-xs text-muted-foreground">Accuracy: {stats.accuracy}%</span>
            </div>
            <div className="grid grid-cols-4 gap-3 mt-5 max-w-xl">
              <Stat label="Correct" value={stats.correct} tone="success" />
              <Stat label="Wrong" value={stats.wrong} tone="destructive" />
              <Stat label="Skipped" value={stats.unattempted} tone="muted" />
              <Stat label="Time" value={`${Math.round(durationSec / 60)}m`} tone="muted" />
            </div>
          </div>
          <div className="text-center md:text-right">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Score</div>
            <div className="text-6xl md:text-7xl font-display font-extrabold gradient-text leading-none">{stats.score}</div>
            <div className="text-sm text-muted-foreground mt-1">of {stats.max} ({pct}%)</div>
          </div>
        </div>
      </div>

      {/* AI feedback */}
      {ai?.feedback && (
        <div className="rounded-2xl border border-accent/40 bg-accent/5 p-5">
          <div className="flex items-center gap-2 mb-2">
            <Lightbulb className="h-4 w-4 text-accent" />
            <div className="font-display font-bold">AI Coach Says</div>
          </div>
          <p className="text-sm leading-relaxed">{ai.feedback}</p>
          {ai.next_level && (
            <div className="mt-3 inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-full bg-primary/15 text-primary font-semibold">
              <ArrowRight className="h-3 w-3" /> Next level: {ai.next_level}
            </div>
          )}
        </div>
      )}

      {/* 3 insight cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <InsightCard
          icon={<AlertTriangle className="h-4 w-4" />}
          title="Weak Topics"
          tone="destructive"
          items={stats.weak}
          emptyText="No weak topics detected. 🎉"
        />
        <InsightCard
          icon={<TrendingUp className="h-4 w-4" />}
          title="Improving"
          tone="warning"
          items={stats.improving}
          emptyText="Build more consistency."
        />
        <InsightCard
          icon={<Award className="h-4 w-4" />}
          title="Strong Topics"
          tone="success"
          items={stats.strong}
          emptyText="Master a chapter to see strengths."
        />
      </div>

      {/* Recommendations */}
      {ai?.recommendations?.length && (
        <div className="glass rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="rounded-lg gradient-royal p-2"><Target className="h-4 w-4 text-accent-foreground" /></div>
            <div className="font-display font-bold text-lg">Personalised Next Steps</div>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {ai.recommendations.map((r, i) => (
              <div key={i} className="rounded-xl border border-border/60 bg-card/40 p-4">
                <div className="text-xs uppercase tracking-wider text-accent font-semibold">{r.action}</div>
                <div className="font-display font-semibold mt-1">{r.title}</div>
                <div className="text-sm text-muted-foreground mt-1">{r.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Question review */}
      <details className="glass rounded-2xl p-6">
        <summary className="cursor-pointer font-display font-bold text-lg">Question-by-question review</summary>
        <div className="mt-4 space-y-4">
          {questions.map((q, i) => {
            const r = markFor(exam, q, answers[i]);
            const status = !r.attempted ? "skipped" : r.correct ? "correct" : "wrong";
            return (
              <div key={i} className="rounded-xl border border-border/60 p-4">
                <div className="flex items-start gap-2 flex-wrap">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                    status === "correct" ? "bg-success/15 text-success" :
                    status === "wrong" ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground"
                  }`}>{status}</span>
                  <span className="text-xs text-muted-foreground">Q{i + 1} · {q.subject} · {q.chapter}</span>
                </div>
                <div className="mt-2 text-sm font-medium">{q.question}</div>
                {q.type === "mcq" ? (
                  <div className="mt-2 text-xs space-y-1">
                    <div className="text-success">✔ Correct: {String.fromCharCode(65 + q.correct_index)}. {q.options[q.correct_index]}</div>
                    {answers[i].selected !== null && answers[i].selected !== q.correct_index && (
                      <div className="text-destructive">✘ Your answer: {String.fromCharCode(65 + (answers[i].selected as number))}. {q.options[answers[i].selected as number]}</div>
                    )}
                  </div>
                ) : (
                  <div className="mt-2 text-xs">
                    <div className="text-success">✔ Correct: {q.numerical_answer}</div>
                    {answers[i].numerical.trim() !== "" && <div className="text-muted-foreground">Your answer: {answers[i].numerical}</div>}
                  </div>
                )}
                <div className="mt-2 text-xs text-muted-foreground"><strong>Explanation:</strong> {q.explanation}</div>
              </div>
            );
          })}
        </div>
      </details>

      {/* Trend */}
      <ProgressPanel history={history} />

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={onDashboard}>Back to Dashboard</Button>
        <Button onClick={onRetake} className="gradient-royal text-accent-foreground glow">
          <Sparkles className="h-4 w-4 mr-2" /> Take another test
        </Button>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone: "success" | "destructive" | "muted" }) {
  const cls = tone === "success" ? "text-success" : tone === "destructive" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-xl border border-border/60 bg-card/40 p-3 text-center">
      <div className={`text-2xl font-display font-bold ${cls}`}>{value}</div>
      <div className="text-[11px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}

function InsightCard({ icon, title, tone, items, emptyText }: {
  icon: React.ReactNode; title: string; tone: "destructive" | "warning" | "success";
  items: { name: string; pct: number }[]; emptyText: string;
}) {
  const colors = {
    destructive: { border: "border-destructive/40", bg: "bg-destructive/5", chip: "bg-destructive/15 text-destructive", title: "text-destructive", iconBg: "bg-destructive/15 text-destructive" },
    warning: { border: "border-warning/40", bg: "bg-warning/5", chip: "bg-warning/15 text-warning", title: "text-warning", iconBg: "bg-warning/15 text-warning" },
    success: { border: "border-success/40", bg: "bg-success/5", chip: "bg-success/15 text-success", title: "text-success", iconBg: "bg-success/15 text-success" },
  }[tone];
  return (
    <div className={`rounded-2xl border-2 ${colors.border} ${colors.bg} p-5 hover-lift`}>
      <div className="flex items-center gap-2 mb-3">
        <div className={`rounded-lg p-2 ${colors.iconBg}`}>{icon}</div>
        <div className={`font-display font-bold ${colors.title}`}>{title}</div>
      </div>
      {items.length === 0 ? (
        <div className="text-sm text-muted-foreground">{emptyText}</div>
      ) : (
        <ul className="space-y-2">
          {items.slice(0, 6).map((c) => (
            <li key={c.name} className="flex items-center justify-between text-sm">
              <span className="font-medium truncate pr-2">{c.name}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${colors.chip}`}>{c.pct}%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* =========================================================
   Progress Panel (history + chart)
========================================================= */
function ProgressPanel({ history }: { history: PastAttempt[] }) {
  if (!history.length) {
    return (
      <div className="glass rounded-2xl p-6 text-center">
        <History className="h-6 w-6 mx-auto text-muted-foreground" />
        <div className="font-display font-semibold mt-2">No mock attempts yet</div>
        <div className="text-sm text-muted-foreground">Take your first test to start tracking progress.</div>
      </div>
    );
  }

  // Trend (oldest -> newest, %)
  const trend = [...history].reverse().map((h, i) => ({
    label: `#${i + 1}`,
    pct: h.max_score === 0 ? 0 : Math.round((h.score / h.max_score) * 100),
    exam: h.exam,
  }));

  // Subject performance averages
  const subjMap = new Map<string, { sum: number; n: number }>();
  history.forEach((h) => {
    const key = h.subject ?? `${h.exam} Full`;
    const e = subjMap.get(key) ?? { sum: 0, n: 0 };
    e.sum += h.max_score === 0 ? 0 : (h.score / h.max_score) * 100;
    e.n++;
    subjMap.set(key, e);
  });
  const subjects = Array.from(subjMap.entries()).map(([name, v]) => ({ name, avg: Math.round(v.sum / v.n) }));

  return (
    <section className="glass rounded-2xl p-6">
      <div className="flex items-center gap-2 mb-4">
        <BarChart3 className="h-4 w-4 text-accent" />
        <h2 className="font-display font-bold text-lg">Your Mock Test Progress</h2>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="text-xs text-muted-foreground mb-2">Score Trend (% of max)</div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12 }}
                  labelStyle={{ color: "hsl(var(--foreground))" }}
                />
                <Line type="monotone" dataKey="pct" stroke="hsl(var(--accent))" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-2">Subject-wise average</div>
          <ul className="space-y-2">
            {subjects.map((s) => (
              <li key={s.name} className="flex items-center justify-between text-sm border border-border/60 rounded-lg px-3 py-2">
                <span>{s.name}</span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${s.avg >= 70 ? "bg-success/15 text-success" : s.avg >= 40 ? "bg-warning/15 text-warning" : "bg-destructive/15 text-destructive"}`}>{s.avg}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* History list */}
      <div className="mt-6">
        <div className="text-xs text-muted-foreground mb-2">Recent attempts</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Exam</th>
                <th className="py-2 pr-4">Mode</th>
                <th className="py-2 pr-4">Difficulty</th>
                <th className="py-2 pr-4">Score</th>
                <th className="py-2 pr-4">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 8).map((h) => {
                const acc = h.correct_count + h.wrong_count === 0 ? 0 : Math.round((h.correct_count / (h.correct_count + h.wrong_count)) * 100);
                return (
                  <tr key={h.id} className="border-t border-border/60">
                    <td className="py-2 pr-4">{new Date(h.created_at).toLocaleDateString()}</td>
                    <td className="py-2 pr-4 font-semibold">{h.exam}</td>
                    <td className="py-2 pr-4 capitalize">{h.mode}{h.subject ? ` · ${h.subject}` : ""}</td>
                    <td className="py-2 pr-4 capitalize">{h.difficulty}</td>
                    <td className="py-2 pr-4">{h.score}/{h.max_score}</td>
                    <td className="py-2 pr-4">{acc}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
