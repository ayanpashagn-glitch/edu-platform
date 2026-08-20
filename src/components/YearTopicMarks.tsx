import { useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Layers, GraduationCap } from "lucide-react";

interface AttemptLite {
  studentId: string;
  studentName: string;
  topicId: string;
  topicName: string;
  subjectId: string;
  scorePct: number;
}
interface SubjectLite { id: string; name: string }
interface TopicLite { id: string; name: string; subject_id: string; year: number }
interface ProfileLite { id: string; year: number | null }

function toneFor(pct: number | null) {
  if (pct == null) return "text-muted-foreground bg-muted/30";
  if (pct >= 80) return "text-success bg-success/10";
  if (pct >= 50) return "text-warning bg-warning/10";
  return "text-destructive bg-destructive/10";
}

export function YearTopicMarks({
  attempts,
  topics,
  subjects,
  profiles,
}: {
  attempts: AttemptLite[];
  topics: TopicLite[];
  subjects: SubjectLite[];
  profiles: Map<string, ProfileLite>;
}) {
  const years = useMemo(() => {
    const set = new Set<number>();
    topics.forEach((t) => set.add(t.year));
    return Array.from(set).sort((a, b) => a - b);
  }, [topics]);

  const [year, setYear] = useState<number | null>(years[0] ?? 1);
  const [subjectId, setSubjectId] = useState<string>("all");

  const effectiveYear = year ?? years[0] ?? 1;

  // Topics that belong to this year (and optional subject)
  const yearTopics = useMemo(() => {
    return topics
      .filter((t) => t.year === effectiveYear)
      .filter((t) => subjectId === "all" || t.subject_id === subjectId);
  }, [topics, effectiveYear, subjectId]);

  // Filter attempts to those whose student is in this year (by profile.year)
  // and whose topic is in this year. Fall back to topic.year if no profile year.
  const filtered = useMemo(() => {
    const topicIds = new Set(yearTopics.map((t) => t.id));
    return attempts.filter((a) => {
      if (!topicIds.has(a.topicId)) return false;
      const py = profiles.get(a.studentId)?.year ?? null;
      return py == null || py === effectiveYear;
    });
  }, [attempts, yearTopics, profiles, effectiveYear]);

  // Build student × topic matrix
  const rows = useMemo(() => {
    const byStudent = new Map<string, { name: string; topics: Map<string, number[]> }>();
    filtered.forEach((a) => {
      const cur = byStudent.get(a.studentId) ?? { name: a.studentName, topics: new Map() };
      const arr = cur.topics.get(a.topicId) ?? [];
      arr.push(a.scorePct);
      cur.topics.set(a.topicId, arr);
      byStudent.set(a.studentId, cur);
    });
    return Array.from(byStudent.entries()).map(([id, v]) => {
      const topicAvgs: Record<string, number | null> = {};
      let total = 0;
      let count = 0;
      yearTopics.forEach((t) => {
        const list = v.topics.get(t.id);
        if (list && list.length) {
          const avg = Math.round(list.reduce((a, b) => a + b, 0) / list.length);
          topicAvgs[t.id] = avg;
          total += avg;
          count += 1;
        } else {
          topicAvgs[t.id] = null;
        }
      });
      return {
        id,
        name: v.name,
        topicAvgs,
        overall: count ? Math.round(total / count) : null,
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [filtered, yearTopics]);

  // Per-topic class average
  const topicAverages = useMemo(() => {
    const map: Record<string, number | null> = {};
    yearTopics.forEach((t) => {
      const scores = filtered.filter((a) => a.topicId === t.id).map((a) => a.scorePct);
      map[t.id] = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    });
    return map;
  }, [filtered, yearTopics]);

  return (
    <section className="glass rounded-2xl p-5">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Layers className="h-4 w-4 text-accent" />
        <h3 className="font-display font-bold">Marks by year & topic</h3>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg bg-secondary/50 p-1">
            <GraduationCap className="h-3.5 w-3.5 text-muted-foreground ml-1" />
            {years.length === 0 ? (
              <span className="px-2 py-1 text-xs text-muted-foreground">No years</span>
            ) : years.map((y) => (
              <button
                key={y}
                onClick={() => setYear(y)}
                className={`px-3 py-1 text-xs rounded-md font-medium transition ${
                  effectiveYear === y
                    ? "bg-background shadow text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Year {y}
              </button>
            ))}
          </div>

          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="text-xs rounded-lg bg-secondary/50 px-3 py-2 border border-border/50 focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {yearTopics.length === 0 ? (
        <div className="text-sm text-muted-foreground py-8 text-center">
          No topics for Year {effectiveYear}{subjectId !== "all" ? " in this subject" : ""}.
        </div>
      ) : rows.length === 0 ? (
        <div className="text-sm text-muted-foreground py-8 text-center">
          No attempts yet for Year {effectiveYear}.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 bg-background/80 backdrop-blur">Student</TableHead>
                {yearTopics.map((t) => {
                  const subj = subjects.find((s) => s.id === t.subject_id);
                  return (
                    <TableHead key={t.id} className="text-center min-w-[120px]">
                      <div className="font-medium">{t.name}</div>
                      {subj && (
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-normal">
                          {subj.name}
                        </div>
                      )}
                    </TableHead>
                  );
                })}
                <TableHead className="text-center">Overall</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium sticky left-0 bg-background/80 backdrop-blur">{r.name}</TableCell>
                  {yearTopics.map((t) => {
                    const v = r.topicAvgs[t.id];
                    return (
                      <TableCell key={t.id} className="text-center">
                        <span className={`inline-block min-w-[3.25rem] rounded-md px-2 py-1 text-xs font-semibold ${toneFor(v)}`}>
                          {v == null ? "—" : `${v}%`}
                        </span>
                      </TableCell>
                    );
                  })}
                  <TableCell className="text-center">
                    <span className={`inline-block min-w-[3.25rem] rounded-md px-2 py-1 text-xs font-bold ${toneFor(r.overall)}`}>
                      {r.overall == null ? "—" : `${r.overall}%`}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/30">
                <TableCell className="font-bold sticky left-0 bg-muted/60 backdrop-blur">Class Avg</TableCell>
                {yearTopics.map((t) => {
                  const v = topicAverages[t.id];
                  return (
                    <TableCell key={t.id} className="text-center">
                      <span className={`inline-block min-w-[3.25rem] rounded-md px-2 py-1 text-xs font-bold ${toneFor(v)}`}>
                        {v == null ? "—" : `${v}%`}
                      </span>
                    </TableCell>
                  );
                })}
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
