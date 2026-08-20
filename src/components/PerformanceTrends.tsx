import { useMemo } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, Cell,
} from "recharts";
import { LineChart as LineIcon, BarChart3 } from "lucide-react";

interface AttemptLite {
  scorePct: number;
  subjectId: string;
  createdAt: string;
}
interface SubjectLite { id: string; name: string }

const LINE_COLORS = ["hsl(var(--primary))", "hsl(var(--accent))", "hsl(var(--success))", "hsl(var(--warning))"];

export function PerformanceTrends({ attempts, subjects }: { attempts: AttemptLite[]; subjects: SubjectLite[] }) {
  const { trendData, subjectAvgData, activeSubjects } = useMemo(() => {
    // Last 7 days, daily averages per subject
    const now = new Date();
    const days: { key: string; label: string; date: Date }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      days.push({
        key: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString(undefined, { weekday: "short" }),
        date: d,
      });
    }

    const activeSubjects = subjects.filter((s) =>
      attempts.some((a) => a.subjectId === s.id),
    );

    const trendData = days.map((day) => {
      const next = new Date(day.date);
      next.setDate(next.getDate() + 1);
      const dayAttempts = attempts.filter((a) => {
        const t = new Date(a.createdAt).getTime();
        return t >= day.date.getTime() && t < next.getTime();
      });
      const row: Record<string, any> = { day: day.label };
      activeSubjects.forEach((s) => {
        const subj = dayAttempts.filter((a) => a.subjectId === s.id);
        row[s.name] = subj.length
          ? Math.round(subj.reduce((sum, a) => sum + a.scorePct, 0) / subj.length)
          : null;
      });
      return row;
    });

    const subjectAvgData = subjects.map((s) => {
      const subj = attempts.filter((a) => a.subjectId === s.id);
      const avg = subj.length
        ? Math.round(subj.reduce((sum, a) => sum + a.scorePct, 0) / subj.length)
        : 0;
      return { name: s.name, avg, attempts: subj.length };
    });

    return { trendData, subjectAvgData, activeSubjects };
  }, [attempts, subjects]);

  return (
    <section className="grid lg:grid-cols-2 gap-4">
      {/* Trend line */}
      <div className="glass rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <LineIcon className="h-4 w-4 text-accent" />
          <h3 className="font-display font-bold">7-day performance trend</h3>
          <span className="ml-auto text-xs text-muted-foreground">Daily class average per subject</span>
        </div>
        <div className="h-72">
          {attempts.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No attempts yet.</div>
          ) : (
            <ResponsiveContainer>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                  formatter={(v: any) => v == null ? "—" : `${v}%`}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {activeSubjects.map((s, i) => (
                  <Line
                    key={s.id}
                    type="monotone"
                    dataKey={s.name}
                    stroke={LINE_COLORS[i % LINE_COLORS.length]}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Subject comparison */}
      <div className="glass rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <BarChart3 className="h-4 w-4 text-accent" />
          <h3 className="font-display font-bold">Subject comparison</h3>
          <span className="ml-auto text-xs text-muted-foreground">All-time average</span>
        </div>
        <div className="h-72">
          {attempts.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No attempts yet.</div>
          ) : (
            <ResponsiveContainer>
              <BarChart data={subjectAvgData} layout="vertical" margin={{ left: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" domain={[0, 100]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} width={90} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                  formatter={(v: any) => `${v}%`}
                />
                <Bar dataKey="avg" radius={[0, 8, 8, 0]}>
                  {subjectAvgData.map((d, i) => (
                    <Cell key={i} fill={
                      d.avg >= 70 ? "hsl(var(--success))"
                      : d.avg >= 50 ? "hsl(var(--warning))"
                      : d.avg === 0 ? "hsl(var(--muted))"
                      : "hsl(var(--destructive))"
                    } />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  );
}
