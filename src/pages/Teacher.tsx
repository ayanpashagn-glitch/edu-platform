import { useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { supabase } from "@/integrations/supabase/client";
import {
  Atom, FlaskConical, Sigma, Leaf, Users, TrendingUp, AlertTriangle,
  Award, Target, ChevronRight, X, BarChart3, Radio, Pause, Play,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, CartesianGrid, Legend,
} from "recharts";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { YearGroupManager, type YGStudent } from "@/components/YearGroupManager";
import { TeacherAIInsights } from "@/components/TeacherAIInsights";
import { PerformanceTrends } from "@/components/PerformanceTrends";
import { SubjectScoresMatrix } from "@/components/SubjectScoresMatrix";
import { YearTopicMarks } from "@/components/YearTopicMarks";

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

type Level = "Weak" | "Average" | "Strong";

interface AttemptRow {
  id: string;
  user_id: string;
  topic_id: string;
  score: number;
  total: number;
  created_at: string;
}
interface ProfileRow { id: string; full_name: string | null; stream: string | null; year: number | null }
interface SubjectRow { id: string; name: string; stream: string; icon: string | null }
interface TopicRow { id: string; name: string; subject_id: string; year: number }

interface SubjectStats {
  subject: SubjectRow;
  icon: typeof Atom;
  color: string;
  attempts: EnrichedAttempt[];
  studentIds: Set<string>;
  avg: number;
  high: number;
  low: number;
  topics: string[];
}

interface EnrichedAttempt {
  id: string;
  studentId: string;
  studentName: string;
  section: string;
  exam: string;
  topicId: string;
  topicName: string;
  subjectId: string;
  scorePct: number;
  createdAt: string;
}

const ICON_MAP: Record<string, typeof Atom> = {
  Atom, FlaskConical, Sigma, Leaf, Dna: Leaf,
};
const COLOR_MAP: Record<string, string> = {
  Physics: "from-blue-500 to-cyan-500",
  Chemistry: "from-purple-500 to-pink-500",
  Mathematics: "from-orange-500 to-red-500",
  Biology: "from-emerald-500 to-teal-500",
};

const levelOf = (s: number): Level => (s < 50 ? "Weak" : s <= 80 ? "Average" : "Strong");

// Deterministic section/exam tagging from attempt id so filters work consistently
function tagFor(id: string, createdAt: string) {
  const sum = id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const sections = ["A", "B", "C"];
  const exams = ["Unit Test 1", "Unit Test 2", "Mid Term", "Pre-Final"];
  return {
    section: sections[sum % sections.length],
    exam: exams[Math.floor(new Date(createdAt).getTime() / 86400000) % exams.length],
  };
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

const SECTIONS = ["A", "B", "C"];
const EXAMS = ["Unit Test 1", "Unit Test 2", "Mid Term", "Pre-Final"];

const Teacher = () => {
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [pulse, setPulse] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [profiles, setProfiles] = useState<Map<string, ProfileRow>>(new Map());
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [topics, setTopics] = useState<TopicRow[]>([]);

  // Fetch all roster + attempts data (used on mount and on manual refresh)
  const fetchAll = async () => {
    const [{ data: a }, { data: s }, { data: t }, { data: p }] = await Promise.all([
      supabase.from("quiz_attempts").select("id,user_id,topic_id,score,total,created_at").order("created_at", { ascending: false }),
      supabase.from("subjects").select("*"),
      supabase.from("topics").select("id,name,subject_id,year"),
      supabase.from("profiles").select("id,full_name,stream,year"),
    ]);
    setAttempts((a ?? []) as AttemptRow[]);
    setSubjects((s ?? []) as SubjectRow[]);
    setTopics((t ?? []) as TopicRow[]);
    const pm = new Map<string, ProfileRow>();
    (p ?? []).forEach((r: any) => pm.set(r.id, r));
    setProfiles(pm);
    setLastUpdated(new Date());
  };

  // Initial load + realtime subscription
  useEffect(() => {
    let mounted = true;

    (async () => {
      await fetchAll();
      if (!mounted) return;
      setLoading(false);
    })();

    const channel = supabase
      .channel("teacher-quiz-attempts")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "quiz_attempts" },
        (payload) => {
          const row = payload.new as AttemptRow;
          setAttempts((prev) => (prev.some((x) => x.id === row.id) ? prev : [row, ...prev]));
          setPulse(true);
          setLastUpdated(new Date());
          setTimeout(() => setPulse(false), 1500);
          // Lazy-load profile if missing
          setProfiles((prev) => {
            if (prev.has(row.user_id)) return prev;
            supabase.from("profiles").select("id,full_name,stream,year").eq("id", row.user_id).maybeSingle().then(({ data }) => {
              if (data) setProfiles((cur) => new Map(cur).set(data.id, data as ProfileRow));
            });
            return prev;
          });
        },
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  // Index lookup tables
  const topicById = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);

  // Enrich each attempt
  const enriched = useMemo<EnrichedAttempt[]>(() => {
    return attempts
      .map((a) => {
        const topic = topicById.get(a.topic_id);
        if (!topic) return null;
        const profile = profiles.get(a.user_id);
        const tag = tagFor(a.id, a.created_at);
        return {
          id: a.id,
          studentId: a.user_id,
          studentName: profile?.full_name || `Student ${a.user_id.slice(0, 6)}`,
          section: tag.section,
          exam: tag.exam,
          topicId: topic.id,
          topicName: topic.name,
          subjectId: topic.subject_id,
          scorePct: a.total > 0 ? Math.round((a.score / a.total) * 100) : 0,
          createdAt: a.created_at,
        } as EnrichedAttempt;
      })
      .filter((x): x is EnrichedAttempt => x !== null);
  }, [attempts, topicById, profiles]);

  // Aggregate per subject
  const subjectStats = useMemo<SubjectStats[]>(() => {
    return subjects.map((s) => {
      const subjectAttempts = enriched.filter((e) => e.subjectId === s.id);
      const studentIds = new Set(subjectAttempts.map((e) => e.studentId));
      const scores = subjectAttempts.map((e) => e.scorePct);
      const subjectTopics = topics.filter((t) => t.subject_id === s.id).map((t) => t.name);
      return {
        subject: s,
        icon: ICON_MAP[s.icon ?? ""] ?? Atom,
        color: COLOR_MAP[s.name] ?? "from-primary to-primary/60",
        attempts: subjectAttempts,
        studentIds,
        avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
        high: scores.length ? Math.max(...scores) : 0,
        low: scores.length ? Math.min(...scores) : 0,
        topics: subjectTopics,
      };
    });
  }, [subjects, enriched, topics]);

  const totalStudents = useMemo(() => {
    const all = new Set<string>();
    enriched.forEach((e) => all.add(e.studentId));
    return all.size;
  }, [enriched]);

  const overallAvg = useMemo(() => {
    const withData = subjectStats.filter((s) => s.attempts.length > 0);
    if (!withData.length) return 0;
    return Math.round(withData.reduce((a, s) => a + s.avg, 0) / withData.length);
  }, [subjectStats]);

  const activeStats = active ? subjectStats.find((s) => s.subject.id === active) : null;

  // Build year-group students from profiles + enriched attempts
  const yearGroupStudents = useMemo<YGStudent[]>(() => {
    const byStudent = new Map<string, EnrichedAttempt[]>();
    enriched.forEach((e) => {
      const arr = byStudent.get(e.studentId) ?? [];
      arr.push(e);
      byStudent.set(e.studentId, arr);
    });
    const ids = new Set<string>([...profiles.keys(), ...byStudent.keys()]);
    return Array.from(ids).map((id) => {
      const p = profiles.get(id);
      const items = byStudent.get(id) ?? [];
      const avg = items.length
        ? Math.round(items.reduce((a, b) => a + b.scorePct, 0) / items.length)
        : null;
      return {
        id,
        name: p?.full_name || `Student ${id.slice(0, 6)}`,
        stream: p?.stream ?? null,
        year: p?.year ?? null,
        avgScore: avg,
        attempts: items.length,
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [profiles, enriched]);

  const handleYearChanged = (studentId: string, newYear: number) => {
    setProfiles((prev) => {
      const next = new Map(prev);
      const existing = next.get(studentId);
      if (existing) next.set(studentId, { ...existing, year: newYear });
      else next.set(studentId, { id: studentId, full_name: null, stream: null, year: newYear });
      return next;
    });
  };

  const handleStudentDeleted = (studentId: string) => {
    setProfiles((prev) => {
      const next = new Map(prev);
      next.delete(studentId);
      return next;
    });
    setAttempts((prev) => prev.filter((a) => a.user_id !== studentId));
    setLastUpdated(new Date());
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="container py-10 space-y-8">
        {/* Header */}
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm text-primary">
              <span className={`h-2 w-2 rounded-full bg-primary ${pulse ? "animate-ping" : "animate-pulse"}`} />
              Live analytics {pulse && <span className="text-xs text-success">• new attempt received</span>}
            </div>
            <h1 className="font-display text-4xl font-bold tracking-tight mt-1">Teacher Dashboard</h1>
            <p className="text-muted-foreground mt-2">Subject-wise performance analytics across all students.</p>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-1 justify-end text-xs uppercase tracking-wider text-muted-foreground">
              <Radio className="h-3 w-3" /> Live attempts
            </div>
            <div className="font-display text-2xl font-bold">{attempts.length}</div>
            <div className="text-xs text-muted-foreground">{totalStudents} active students</div>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid sm:grid-cols-3 gap-4">
          <Kpi icon={<Users className="h-5 w-5" />} label="Total Students" value={totalStudents.toString()} loading={loading} />
          <Kpi icon={<TrendingUp className="h-5 w-5" />} label="Overall Average" value={`${overallAvg}%`} loading={loading} />
          <Kpi icon={<BarChart3 className="h-5 w-5" />} label="Subjects Tracked" value={subjects.length.toString()} loading={loading} />
        </div>

        {/* AI Insights panel */}
        {!loading && (
          <TeacherAIInsights attempts={enriched} subjects={subjects} />
        )}

        {/* Performance trends + subject comparison */}
        {!loading && (
          <PerformanceTrends attempts={enriched} subjects={subjects} />
        )}

        {/* Subject-wise scores per student */}
        {!loading && (
          <SubjectScoresMatrix attempts={enriched} subjects={subjects} />
        )}

        {/* Marks segregated by year & topic */}
        {!loading && (
          <YearTopicMarks
            attempts={enriched}
            topics={topics}
            subjects={subjects}
            profiles={profiles}
          />
        )}


        <section>
          <h2 className="font-display text-xl font-bold mb-4">Subjects</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-2xl" />)
              : subjectStats.map((sd) => (
                  <SubjectCard key={sd.subject.id} data={sd} onClick={() => setActive(sd.subject.id)} />
                ))}
          </div>
        </section>

        {/* Class-level weak focus across subjects */}
        {!loading && (
          <section className="glass rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold mb-4 flex items-center gap-2">
              <Target className="h-5 w-5 text-primary" /> Recommended Focus Areas
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {subjectStats.map((sd) => {
                const weakTopic = topWeakTopic(sd.attempts);
                return (
                  <div key={sd.subject.id} className="rounded-xl border border-border/50 p-4 bg-card/40">
                    <div className="text-xs uppercase tracking-wider text-muted-foreground">{sd.subject.name}</div>
                    <div className="font-medium mt-1">{weakTopic.topic}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {weakTopic.weakCount > 0
                        ? `${weakTopic.weakCount} students struggling`
                        : sd.attempts.length === 0 ? "No attempts yet" : "No weak areas"}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <YearGroupManager
          students={yearGroupStudents}
          years={[1, 2]}
          loading={loading}
          lastUpdated={lastUpdated}
          onYearChanged={handleYearChanged}
          onRefresh={fetchAll}
          onStudentDeleted={handleStudentDeleted}
        />
      </main>

      {activeStats && (
        <SubjectDrawer data={activeStats} pulse={pulse} onClose={() => setActive(null)} />
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Pieces                                                             */
/* ------------------------------------------------------------------ */

const Kpi = ({ icon, label, value, loading }: { icon: React.ReactNode; label: string; value: string; loading: boolean }) => (
  <div className="glass rounded-2xl p-5 flex items-center gap-4">
    <div className="gradient-primary rounded-xl p-3 text-primary-foreground">{icon}</div>
    <div className="flex-1">
      {loading ? <Skeleton className="h-7 w-20" /> : <div className="text-2xl font-display font-bold">{value}</div>}
      <div className="text-sm text-muted-foreground">{label}</div>
    </div>
  </div>
);

const SubjectCard = ({ data, onClick }: { data: SubjectStats; onClick: () => void }) => {
  const Icon = data.icon;
  return (
    <button
      onClick={onClick}
      className="group text-left glass rounded-2xl p-5 hover:scale-[1.02] hover:shadow-xl transition-all duration-300 border border-border/50 hover:border-primary/40"
    >
      <div className={`inline-flex rounded-xl p-3 bg-gradient-to-br ${data.color} text-white shadow-lg`}>
        <Icon className="h-6 w-6" />
      </div>
      <div className="mt-4 flex items-start justify-between">
        <h3 className="font-display text-lg font-bold">{data.subject.name}</h3>
        <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <Stat label="Average" value={data.attempts.length ? `${data.avg}%` : "—"} tone={data.avg >= 70 ? "success" : data.avg >= 50 ? "warning" : "destructive"} />
        <Stat label="Students" value={data.studentIds.size.toString()} />
        <Stat label="Highest" value={data.attempts.length ? `${data.high}%` : "—"} tone="success" />
        <Stat label="Lowest" value={data.attempts.length ? `${data.low}%` : "—"} tone="destructive" />
      </div>
      <div className="mt-3 text-xs text-muted-foreground">{data.attempts.length} attempts</div>
    </button>
  );
};

const Stat = ({ label, value, tone }: { label: string; value: string; tone?: "success" | "warning" | "destructive" }) => {
  const cls =
    tone === "success" ? "text-success"
    : tone === "warning" ? "text-warning"
    : tone === "destructive" ? "text-destructive"
    : "text-foreground";
  return (
    <div className="rounded-lg bg-secondary/50 px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`font-semibold ${cls}`}>{value}</div>
    </div>
  );
};

/* ---------------------- Detailed drawer ---------------------- */

function topWeakTopic(items: EnrichedAttempt[]) {
  const m = new Map<string, number>();
  items.filter((s) => s.scorePct < 50).forEach((s) => m.set(s.topicName, (m.get(s.topicName) ?? 0) + 1));
  const sorted = [...m.entries()].sort((a, b) => b[1] - a[1]);
  return { topic: sorted[0]?.[0] ?? "—", weakCount: sorted[0]?.[1] ?? 0 };
}

interface TopicBreakdownRow {
  topic: string;
  students: number;
  avg: number;
  weak: number;
  weakPct: number;
}

function topicWeakBreakdown(items: EnrichedAttempt[]): TopicBreakdownRow[] {
  const groups = new Map<string, EnrichedAttempt[]>();
  items.forEach((a) => {
    const arr = groups.get(a.topicName) ?? [];
    arr.push(a);
    groups.set(a.topicName, arr);
  });
  const rows: TopicBreakdownRow[] = [];
  groups.forEach((arr, topic) => {
    const weak = arr.filter((a) => a.scorePct < 50).length;
    const avg = Math.round(arr.reduce((s, a) => s + a.scorePct, 0) / arr.length);
    rows.push({
      topic,
      students: arr.length,
      avg,
      weak,
      weakPct: Math.round((weak / arr.length) * 100),
    });
  });
  // Sort by weak% then by absolute weak count, then lowest avg
  return rows
    .sort((a, b) => b.weakPct - a.weakPct || b.weak - a.weak || a.avg - b.avg)
    .slice(0, 6);
}


const SubjectDrawer = ({ data, pulse, onClose }: { data: SubjectStats; pulse: boolean; onClose: () => void }) => {
  const [section, setSection] = useState<string>("all");
  const [exam, setExam] = useState<string>("all");
  const [topic, setTopic] = useState<string>("all");

  const filtered = useMemo(() => {
    // attempts are already ordered newest-first from the initial query;
    // keep only the latest attempt per student for the active filter set.
    const matching = data.attempts.filter(
      (s) =>
        (section === "all" || s.section === section) &&
        (exam === "all" || s.exam === exam) &&
        (topic === "all" || s.topicName === topic),
    );
    const sorted = [...matching].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    const seen = new Set<string>();
    const unique: EnrichedAttempt[] = [];
    for (const a of sorted) {
      if (seen.has(a.studentId)) continue;
      seen.add(a.studentId);
      unique.push(a);
    }
    return unique;
  }, [data.attempts, section, exam, topic]);

  const dist = useMemo(() => {
    const d = { Weak: 0, Average: 0, Strong: 0 } as Record<Level, number>;
    filtered.forEach((s) => d[levelOf(s.scorePct)]++);
    return [
      { name: "Weak", value: d.Weak, color: "hsl(var(--destructive))" },
      { name: "Average", value: d.Average, color: "hsl(var(--warning))" },
      { name: "Strong", value: d.Strong, color: "hsl(var(--success))" },
    ];
  }, [filtered]);

  const top3 = [...filtered].sort((a, b) => b.scorePct - a.scorePct).slice(0, 3);
  const weak = topWeakTopic(filtered);
  const liveTopicBreakdown = useMemo(() => topicWeakBreakdown(filtered), [filtered]);

  // Pause/resume realtime updates for the weak-topic breakdown
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState<TopicBreakdownRow[] | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  // When paused, freeze the breakdown to whatever was on screen at pause time
  const topicBreakdown = paused && frozen ? frozen : liveTopicBreakdown;

  // Count how many live updates have happened while paused
  useEffect(() => {
    if (paused) setPendingCount((n) => n + 1);
  }, [liveTopicBreakdown]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track previous ranking of topics to surface rank changes & pulse
  const [prevRanks, setPrevRanks] = useState<Map<string, number>>(new Map());
  const [breakdownPulse, setBreakdownPulse] = useState(false);
  useEffect(() => {
    if (paused) return;
    const next = new Map<string, number>();
    topicBreakdown.forEach((r, i) => next.set(r.topic, i));
    let changed = next.size !== prevRanks.size;
    if (!changed) {
      for (const [k, v] of next) {
        if (prevRanks.get(k) !== v) { changed = true; break; }
      }
    }
    if (changed && prevRanks.size > 0) {
      setBreakdownPulse(true);
      const t = setTimeout(() => setBreakdownPulse(false), 1400);
      setPrevRanks(next);
      return () => clearTimeout(t);
    }
    if (prevRanks.size === 0 && next.size > 0) setPrevRanks(next);
  }, [topicBreakdown, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // When parent flags a new realtime attempt, trigger a subtle pulse too (unless paused)
  useEffect(() => {
    if (!pulse || paused) return;
    setBreakdownPulse(true);
    const t = setTimeout(() => setBreakdownPulse(false), 1400);
    return () => clearTimeout(t);
  }, [pulse, paused]);

  const togglePause = () => {
    if (paused) {
      // Resuming: drop the frozen snapshot and clear pending counter
      setFrozen(null);
      setPendingCount(0);
      setPaused(false);
    } else {
      // Pausing: snapshot current view
      setFrozen(liveTopicBreakdown);
      setPendingCount(0);
      setBreakdownPulse(false);
      setPaused(true);
    }
  };

  const Icon = data.icon;

  return (
    <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm animate-in fade-in" onClick={onClose}>
      <div
        className="absolute inset-y-0 right-0 w-full lg:w-[min(1100px,95vw)] bg-card border-l border-border/50 overflow-y-auto animate-in slide-in-from-right duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-card/95 backdrop-blur border-b border-border/50 p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`rounded-xl p-2.5 bg-gradient-to-br ${data.color} text-white`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold">{data.subject.name}</h2>
              <p className="text-sm text-muted-foreground">Live performance · {data.attempts.length} attempts</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-secondary transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Filters */}
          <div className="grid sm:grid-cols-3 gap-3">
            <FilterSelect label="Section" value={section} onChange={setSection} options={["all", ...SECTIONS]} formatAll="All sections" />
            <FilterSelect label="Exam" value={exam} onChange={setExam} options={["all", ...EXAMS]} formatAll="All exams" />
            <FilterSelect label="Topic" value={topic} onChange={setTopic} options={["all", ...data.topics]} formatAll="All topics" />
          </div>

          {/* Insights */}
          <section className="glass rounded-2xl p-5">
            <h3 className="font-display font-bold mb-3 flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" /> Insights
            </h3>
            <div className="grid md:grid-cols-3 gap-3 text-sm">
              <Insight tone="destructive" icon={<AlertTriangle className="h-4 w-4" />}
                title="Weakest topic"
                body={weak.weakCount > 0 ? `Most students are weak in ${weak.topic} (${weak.weakCount} attempts).` : "No major weak areas detected."} />
              <Insight tone="success" icon={<Award className="h-4 w-4" />}
                title="Top 3 performers"
                body={top3.map((s) => `${s.studentName} (${s.scorePct}%)`).join(" • ") || "—"} />
              <Insight tone="primary" icon={<Target className="h-4 w-4" />}
                title="Recommended focus"
                body={weak.weakCount > 0
                  ? `Schedule a revision class on ${weak.topic} and a peer-mentoring session led by ${top3[0]?.studentName ?? "top performers"}.`
                  : "Class is performing well — keep reinforcing fundamentals."} />
            </div>
          </section>

          {/* Charts */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="glass rounded-2xl p-5">
              <h3 className="font-display font-bold mb-3">Student-wise scores</h3>
              <div className="h-72">
                {filtered.length === 0 ? (
                  <EmptyChart />
                ) : (
                  <ResponsiveContainer>
                    <BarChart data={filtered.slice(0, 18).map((s) => ({ name: s.studentName.split(" ")[0], score: s.scorePct }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} angle={-30} textAnchor="end" height={60} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} domain={[0, 100]} />
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                      <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                        {filtered.slice(0, 18).map((s, i) => (
                          <Cell key={i} fill={
                            s.scorePct < 50 ? "hsl(var(--destructive))"
                            : s.scorePct <= 80 ? "hsl(var(--warning))"
                            : "hsl(var(--success))"
                          } />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            <div className="glass rounded-2xl p-5">
              <h3 className="font-display font-bold mb-3">Performance distribution</h3>
              <div className="h-72">
                {filtered.length === 0 ? (
                  <EmptyChart />
                ) : (
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={dist} dataKey="value" nameKey="name" outerRadius={100} innerRadius={55} paddingAngle={4}>
                        {dist.map((d, i) => <Cell key={i} fill={d.color} />)}
                      </Pie>
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Weak skills / topics breakdown */}
          <section className={`glass rounded-2xl p-5 transition-shadow duration-500 ${breakdownPulse && !paused ? "ring-2 ring-primary/40 shadow-lg shadow-primary/10" : ""} ${paused ? "ring-1 ring-warning/30" : ""}`}>
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <h3 className="font-display font-bold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive" /> Weak skills · Topic breakdown
                {breakdownPulse && !paused && (
                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-primary animate-fade-in">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary animate-ping" /> updating
                  </span>
                )}
                {paused && (
                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-warning">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning" /> paused
                  </span>
                )}
              </h3>
              <div className="flex items-center gap-3">
                <div className="text-xs text-muted-foreground">
                  {paused
                    ? `Snapshot · ${pendingCount} update${pendingCount === 1 ? "" : "s"} pending`
                    : `Latest attempt per student · top ${topicBreakdown.length}`}
                </div>
                <button
                  type="button"
                  onClick={togglePause}
                  aria-pressed={paused}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    paused
                      ? "border-warning/40 bg-warning/10 text-warning hover:bg-warning/20"
                      : "border-border/60 bg-secondary/60 text-foreground hover:bg-secondary"
                  }`}
                >
                  {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                  {paused ? "Resume live" : "Pause live"}
                </button>
              </div>
            </div>
            {topicBreakdown.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">No topic data for the selected filters.</div>
            ) : (
              <div className="space-y-3">
                {topicBreakdown.map((row, idx) => {
                  const tone = row.weakPct >= 50 ? "destructive" : row.weakPct >= 25 ? "warning" : "success";
                  const barCls = tone === "destructive" ? "bg-destructive" : tone === "warning" ? "bg-warning" : "bg-success";
                  const chipCls = tone === "destructive"
                    ? "bg-destructive/15 text-destructive"
                    : tone === "warning" ? "bg-warning/15 text-warning"
                    : "bg-success/15 text-success";
                  const prevIdx = prevRanks.get(row.topic);
                  const delta = prevIdx === undefined ? 0 : prevIdx - idx; // + means moved up in weak ranking
                  const isNew = prevIdx === undefined && prevRanks.size > 0;
                  return (
                    <div
                      key={row.topic}
                      className={`rounded-xl border p-3 transition-all duration-500 ${
                        breakdownPulse && (delta !== 0 || isNew)
                          ? "border-primary/40 bg-primary/5 animate-fade-in"
                          : "border-border/40 bg-card/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="font-medium flex items-center gap-2">
                          <span className="text-xs text-muted-foreground tabular-nums w-5">#{idx + 1}</span>
                          {row.topic}
                          {isNew && (
                            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-primary/15 text-primary">new</span>
                          )}
                          {delta > 0 && (
                            <span className="text-[10px] font-medium text-destructive">▲ {delta}</span>
                          )}
                          {delta < 0 && (
                            <span className="text-[10px] font-medium text-success">▼ {Math.abs(delta)}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`px-2 py-0.5 rounded-full font-medium ${chipCls}`}>
                            {row.weak}/{row.students} weak · {row.weakPct}%
                          </span>
                          <span className="text-muted-foreground">avg {row.avg}%</span>
                        </div>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-full bg-secondary overflow-hidden">
                        <div className={`h-full ${barCls} transition-all duration-700`} style={{ width: `${row.weakPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Table */}
          <section className="glass rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold">Student performance</h3>
              <div className="text-xs text-muted-foreground">{filtered.length} students</div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground border-b border-border/40">
                  <tr>
                    <th className="pb-2 font-medium">Student Name</th>
                    <th className="pb-2 font-medium">Section</th>
                    <th className="pb-2 font-medium">Topic</th>
                    <th className="pb-2 font-medium">Score</th>
                    <th className="pb-2 font-medium">Performance</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No attempts match these filters.</td></tr>
                  )}
                  {filtered.map((s) => {
                    const lvl = levelOf(s.scorePct);
                    const isWeak = lvl === "Weak";
                    return (
                      <tr key={s.id} className={`border-b border-border/30 last:border-0 transition-colors ${isWeak ? "bg-destructive/5" : "hover:bg-secondary/40"}`}>
                        <td className="py-3 font-medium flex items-center gap-2">
                          {isWeak && <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />}
                          {s.studentName}
                        </td>
                        <td className="py-3 text-muted-foreground">{s.section}</td>
                        <td className="py-3 text-muted-foreground">{s.topicName}</td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 rounded-full bg-secondary overflow-hidden">
                              <div className={`h-full ${
                                lvl === "Strong" ? "bg-success" : lvl === "Average" ? "bg-warning" : "bg-destructive"
                              }`} style={{ width: `${s.scorePct}%` }} />
                            </div>
                            <span className="font-medium">{s.scorePct}%</span>
                          </div>
                        </td>
                        <td className="py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            lvl === "Strong" ? "bg-success/15 text-success"
                            : lvl === "Average" ? "bg-warning/15 text-warning"
                            : "bg-destructive/15 text-destructive"
                          }`}>{lvl}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

const EmptyChart = () => (
  <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
    No data for the selected filters yet.
  </div>
);

const FilterSelect = ({
  label, value, onChange, options, formatAll,
}: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; formatAll: string;
}) => (
  <div>
    <label className="text-xs uppercase tracking-wider text-muted-foreground mb-1 block">{label}</label>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>{o === "all" ? formatAll : o}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);

const Insight = ({
  icon, title, body, tone,
}: { icon: React.ReactNode; title: string; body: string; tone: "destructive" | "success" | "primary" }) => {
  const cls =
    tone === "destructive" ? "border-destructive/30 bg-destructive/5 text-destructive"
    : tone === "success" ? "border-success/30 bg-success/5 text-success"
    : "border-primary/30 bg-primary/5 text-primary";
  return (
    <div className={`rounded-xl border p-4 ${cls}`}>
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider font-medium">{icon}{title}</div>
      <div className="mt-1.5 text-sm text-foreground">{body}</div>
    </div>
  );
};

export default Teacher;
