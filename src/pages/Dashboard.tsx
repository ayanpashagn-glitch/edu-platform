import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppHeader } from "@/components/AppHeader";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  Atom,
  Dna,
  FlaskConical,
  Sigma,
  ArrowRight,
  Trophy,
  Target,
  Flame,
  Brain,
  Sparkles,
  Rocket,
} from "lucide-react";
import { useTranslation } from "react-i18next";

const ICONS: Record<string, any> = {
  Mathematics: Sigma,
  Physics: Atom,
  Chemistry: FlaskConical,
  Biology: Dna,
};

interface Subject {
  id: string;
  name: string;
  stream: string;
}

interface Topic {
  id: string;
  subject_id: string;
  name: string;
  description: string | null;
  year: number;
}

interface Attempt {
  id: string;
  topic_id: string;
  score: number;
  total: number;
  created_at: string;
}

const Dashboard = () => {
  const { profile } = useAuth();
  const { t } = useTranslation();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);

  useEffect(() => {
    (async () => {
      const [sub, tp, at] = await Promise.all([
        supabase.from("subjects").select("*"),
        supabase
          .from("topics")
          .select("*")
          .eq("year", profile?.year ?? 1),
        supabase
          .from("quiz_attempts")
          .select("id, topic_id, score, total, created_at")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      const filteredSubjects = (sub.data ?? []).filter(
        (s) =>
          s.stream === "BOTH" ||
          s.stream === (profile?.stream ?? "MPC")
      );

      setSubjects(filteredSubjects);
      setTopics(tp.data ?? []);
      setAttempts(at.data ?? []);
    })();
  }, [profile]);

  const totalAttempts = attempts.length;

  const avgScore = attempts.length
    ? Math.round(
        attempts.reduce(
          (s, a) => s + (a.score / a.total) * 100,
          0
        ) / attempts.length
      )
    : 0;

  const completedTopics = new Set(
    attempts.map((a) => a.topic_id)
  ).size;

  return (
    <div className="min-h-screen">
      <AppHeader />

      <main className="container py-10 space-y-10">
        {/* HEADER */}
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">
            {t("dashboard.hi")},{" "}
            <span className="gradient-text">
              {profile?.full_name?.split(" ")[0] ?? "there"}
            </span>{" "}
            👋
          </h1>

          <p className="text-muted-foreground mt-2">
            {profile?.stream} • {t("auth.year")} {profile?.year} —{" "}
            {t("dashboard.pickTopic")}
          </p>
        </div>

        {/* STATS */}
        <div className="grid sm:grid-cols-3 gap-4">
          <StatCard
            icon={<Trophy className="h-5 w-5" />}
            label={t("dashboard.avgScore")}
            value={`${avgScore}%`}
          />
          <StatCard
            icon={<Target className="h-5 w-5" />}
            label={t("dashboard.topicsCompleted")}
            value={completedTopics.toString()}
          />
          <StatCard
            icon={<Flame className="h-5 w-5" />}
            label={t("dashboard.quizzesTaken")}
            value={totalAttempts.toString()}
          />
        </div>

        {/* HERO */}
        <Link
          to="/compete"
          className="group relative block overflow-hidden rounded-3xl border-2 border-accent/40 bg-gradient-to-br from-primary/15 via-card/60 to-accent/15 p-6 md:p-8 hover-lift glow"
        >
          <div className="absolute -top-20 -right-16 h-56 w-56 rounded-full bg-accent/25 blur-3xl" />
          <div className="absolute -bottom-20 -left-12 h-56 w-56 rounded-full bg-primary/25 blur-3xl" />

          <div className="relative grid md:grid-cols-[1fr_auto] gap-4 items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full ai-badge px-3 py-1 text-xs font-semibold">
                <Brain className="h-3.5 w-3.5" /> AI-powered Mock Tests
              </div>

              <h2 className="font-display text-2xl md:text-3xl font-bold mt-3">
                Competitive Practice —{" "}
                <span className="gradient-text">JEE / NEET</span>
              </h2>

              <p className="text-muted-foreground mt-2 text-sm md:text-base max-w-xl">
                Real exam pattern with negative marking. AI analysis &
                weak-topic detection.
              </p>
            </div>

            <div className="flex items-center gap-2 text-accent font-semibold">
              Start Practice <ArrowRight className="h-5 w-5" />
            </div>
          </div>
        </Link>

        {/* SUBJECTS (🔥 FIXED SECTION) */}
        {subjects
          .map((s) => {
            const subjectTopics = topics.filter(
              (tp) => tp.subject_id === s.id
            );

            return {
              ...s,
              subjectTopics,
            };
          })
          .filter((s) => s.subjectTopics.length > 0) // ✅ REMOVE EMPTY SUBJECTS
          .map((s) => {
            const Icon = ICONS[s.name] ?? Sigma;

            return (
              <section key={s.id}>
                <div className="flex items-center gap-3 mb-4">
                  <div className="gradient-primary rounded-lg p-2">
                    <Icon className="h-5 w-5 text-primary-foreground" />
                  </div>

                  <h2 className="font-display text-2xl font-bold">
                    {s.name}
                  </h2>

                  <span className="text-sm text-muted-foreground">
                    ({s.subjectTopics.length} topics)
                  </span>
                </div>

                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {s.subjectTopics.map((tp) => {
                    const tAttempts = attempts.filter(
                      (a) => a.topic_id === tp.id
                    );

                    const best = tAttempts.length
                      ? Math.max(
                          ...tAttempts.map((a) =>
                            Math.round(
                              (a.score / a.total) * 100
                            )
                          )
                        )
                      : null;

                    return (
                      <Link
                        key={tp.id}
                        to={`/learn/${tp.id}`}
                        className="group rounded-2xl border border-border/60 bg-card/40 p-5 hover:border-primary/50 transition"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="font-display font-semibold text-lg group-hover:text-primary transition">
                              {tp.name}
                            </div>

                            <div className="text-sm text-muted-foreground mt-1 line-clamp-2">
                              {tp.description}
                            </div>
                          </div>

                          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition" />
                        </div>

                        {best !== null && (
                          <div className="mt-4 inline-flex items-center gap-2 text-xs">
                            <span
                              className={`px-2 py-0.5 rounded-full ${
                                best >= 70
                                  ? "bg-success/15 text-success"
                                  : best >= 40
                                  ? "bg-warning/15 text-warning"
                                  : "bg-destructive/15 text-destructive"
                              }`}
                            >
                              Best: {best}%
                            </span>

                            <span className="text-muted-foreground">
                              • {tAttempts.length} attempts
                            </span>
                          </div>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            );
          })}
      </main>
    </div>
  );
};

const StatCard = ({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) => (
  <div className="glass rounded-2xl p-5 flex items-center gap-4">
    <div className="gradient-primary rounded-xl p-3 text-primary-foreground">
      {icon}
    </div>
    <div>
      <div className="text-2xl font-display font-bold">
        {value}
      </div>
      <div className="text-sm text-muted-foreground">
        {label}
      </div>
    </div>
  </div>
);

export default Dashboard;
