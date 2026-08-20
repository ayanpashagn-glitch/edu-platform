import { useMemo } from "react";
import { Brain, TrendingUp, TrendingDown, AlertTriangle, Award, Sparkles, Users } from "lucide-react";

interface AttemptLite {
  id: string;
  studentId: string;
  studentName: string;
  topicName: string;
  subjectId: string;
  scorePct: number;
  createdAt: string;
}
interface SubjectLite { id: string; name: string }

interface Props {
  attempts: AttemptLite[];
  subjects: SubjectLite[];
}

function startOfWeek(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - x.getDay());
  return x;
}

export function TeacherAIInsights({ attempts, subjects }: Props) {
  const insights = useMemo(() => {
    if (attempts.length === 0) {
      return {
        hardestTopic: null as null | { topic: string; pct: number; studentCount: number },
        topPerformers: [] as { name: string; avg: number }[],
        weakStudents: 0,
        strongStudents: 0,
        weeklyDelta: 0,
        thisWeekAvg: 0,
        lastWeekAvg: 0,
        hardestSubject: null as null | { name: string; avg: number },
      };
    }

    // Hardest topic = lowest avg (min 3 attempts)
    const byTopic = new Map<string, number[]>();
    attempts.forEach((a) => {
      const arr = byTopic.get(a.topicName) ?? [];
      arr.push(a.scorePct);
      byTopic.set(a.topicName, arr);
    });
    const topicStats = Array.from(byTopic.entries())
      .filter(([, arr]) => arr.length >= 1)
      .map(([topic, arr]) => ({
        topic,
        pct: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
        studentCount: arr.length,
      }))
      .sort((a, b) => a.pct - b.pct);
    const hardestTopic = topicStats[0] ?? null;

    // Per-student averages
    const byStudent = new Map<string, { name: string; scores: number[] }>();
    attempts.forEach((a) => {
      const e = byStudent.get(a.studentId) ?? { name: a.studentName, scores: [] };
      e.scores.push(a.scorePct);
      byStudent.set(a.studentId, e);
    });
    const studentAverages = Array.from(byStudent.values()).map((s) => ({
      name: s.name,
      avg: Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length),
    }));
    const topPerformers = [...studentAverages].sort((a, b) => b.avg - a.avg).slice(0, 3);
    const weakStudents = studentAverages.filter((s) => s.avg < 50).length;
    const strongStudents = studentAverages.filter((s) => s.avg >= 80).length;

    // Weekly delta
    const now = new Date();
    const thisWeekStart = startOfWeek(now);
    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const thisWeek = attempts.filter((a) => new Date(a.createdAt) >= thisWeekStart);
    const lastWeek = attempts.filter((a) => {
      const d = new Date(a.createdAt);
      return d >= lastWeekStart && d < thisWeekStart;
    });
    const avg = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
    const thisWeekAvg = avg(thisWeek.map((a) => a.scorePct));
    const lastWeekAvg = avg(lastWeek.map((a) => a.scorePct));
    const weeklyDelta = lastWeekAvg === 0 ? 0 : thisWeekAvg - lastWeekAvg;

    // Hardest subject
    const bySubject = new Map<string, number[]>();
    attempts.forEach((a) => {
      const arr = bySubject.get(a.subjectId) ?? [];
      arr.push(a.scorePct);
      bySubject.set(a.subjectId, arr);
    });
    const subjectStats = Array.from(bySubject.entries()).map(([id, arr]) => ({
      name: subjects.find((s) => s.id === id)?.name ?? "Subject",
      avg: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
    })).sort((a, b) => a.avg - b.avg);
    const hardestSubject = subjectStats[0] ?? null;

    return { hardestTopic, topPerformers, weakStudents, strongStudents, weeklyDelta, thisWeekAvg, lastWeekAvg, hardestSubject };
  }, [attempts, subjects]);

  const deltaPositive = insights.weeklyDelta >= 0;

  return (
    <section className="relative overflow-hidden rounded-3xl border border-accent/30 bg-gradient-to-br from-primary/10 via-card/60 to-accent/10 p-6 md:p-8">
      <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-accent/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-primary/15 blur-3xl pointer-events-none" />

      <div className="relative">
        <div className="flex items-center gap-2 mb-1">
          <span className="inline-flex items-center gap-1.5 rounded-full ai-badge px-3 py-1 text-xs font-semibold">
            <Brain className="h-3.5 w-3.5" /> AI Insights
          </span>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Auto-generated · live</span>
        </div>
        <h2 className="font-display text-2xl md:text-3xl font-bold mt-2">What your class needs right now</h2>
        <p className="text-sm text-muted-foreground mt-1">EDFIEND analyses every quiz attempt to surface the patterns that matter.</p>

        <div className="mt-6 grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Most difficult topic */}
          <div className="rounded-2xl border-2 border-destructive/30 bg-destructive/5 p-4 hover-lift">
            <div className="flex items-center gap-2 mb-2">
              <div className="rounded-lg bg-destructive/15 p-1.5 text-destructive"><AlertTriangle className="h-4 w-4" /></div>
              <div className="text-xs uppercase tracking-wider text-destructive font-semibold">Most difficult topic</div>
            </div>
            {insights.hardestTopic ? (
              <>
                <div className="font-display text-lg font-bold">{insights.hardestTopic.topic}</div>
                <div className="text-xs text-muted-foreground mt-1">
                  {Math.round(100 - insights.hardestTopic.pct)}% of students are weak in this · class avg {insights.hardestTopic.pct}%
                </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">Awaiting attempts.</div>
            )}
          </div>

          {/* Top performers */}
          <div className="rounded-2xl border-2 border-success/30 bg-success/5 p-4 hover-lift">
            <div className="flex items-center gap-2 mb-2">
              <div className="rounded-lg bg-success/15 p-1.5 text-success"><Award className="h-4 w-4" /></div>
              <div className="text-xs uppercase tracking-wider text-success font-semibold">Top performers</div>
            </div>
            {insights.topPerformers.length > 0 ? (
              <ul className="space-y-1">
                {insights.topPerformers.map((p, i) => (
                  <li key={p.name} className="flex items-center justify-between text-sm">
                    <span className="font-medium truncate">{i + 1}. {p.name}</span>
                    <span className="text-xs text-success font-semibold">{p.avg}%</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-sm text-muted-foreground">No data yet.</div>
            )}
          </div>

          {/* Weak vs strong students */}
          <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 hover-lift">
            <div className="flex items-center gap-2 mb-2">
              <div className="rounded-lg bg-primary/15 p-1.5 text-primary"><Users className="h-4 w-4" /></div>
              <div className="text-xs uppercase tracking-wider text-primary font-semibold">Class composition</div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <div className="rounded-lg bg-destructive/10 p-2 text-center">
                <div className="text-2xl font-display font-bold text-destructive">{insights.weakStudents}</div>
                <div className="text-[10px] uppercase tracking-wider text-destructive/80">Weak</div>
              </div>
              <div className="rounded-lg bg-success/10 p-2 text-center">
                <div className="text-2xl font-display font-bold text-success">{insights.strongStudents}</div>
                <div className="text-[10px] uppercase tracking-wider text-success/80">Strong</div>
              </div>
            </div>
          </div>

          {/* Weekly delta */}
          <div className="rounded-2xl border-2 border-accent/40 bg-accent/5 p-4 hover-lift">
            <div className="flex items-center gap-2 mb-2">
              <div className="rounded-lg bg-accent/15 p-1.5 text-accent">
                {deltaPositive ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
              </div>
              <div className="text-xs uppercase tracking-wider text-accent font-semibold">Weekly improvement</div>
            </div>
            <div className={`font-display text-3xl font-bold ${deltaPositive ? "text-success" : "text-destructive"}`}>
              {deltaPositive ? "+" : ""}{insights.weeklyDelta}%
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              This week {insights.thisWeekAvg}% · last week {insights.lastWeekAvg}%
            </div>
          </div>
        </div>

        {/* AI summary line */}
        {insights.hardestTopic && (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-accent/30 bg-accent/5 p-3">
            <Sparkles className="h-4 w-4 text-accent mt-0.5 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold">AI suggests:</span>{" "}
              Schedule a revision session on{" "}
              <span className="font-semibold text-accent">{insights.hardestTopic.topic}</span>
              {insights.hardestSubject && (
                <> — your weakest subject is <span className="font-semibold text-accent">{insights.hardestSubject.name}</span> ({insights.hardestSubject.avg}% avg).</>
              )}
              {insights.topPerformers[0] && (
                <> Consider peer mentoring led by <span className="font-semibold">{insights.topPerformers[0].name}</span>.</>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
