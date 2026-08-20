import { useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Grid3x3, ArrowUpDown } from "lucide-react";

interface AttemptLite {
  studentId: string;
  studentName: string;
  subjectId: string;
  scorePct: number;
}
interface SubjectLite { id: string; name: string }

function toneFor(pct: number | null) {
  if (pct == null) return "text-muted-foreground bg-muted/30";
  if (pct >= 80) return "text-success bg-success/10";
  if (pct >= 50) return "text-warning bg-warning/10";
  return "text-destructive bg-destructive/10";
}

type SortKey = "name" | "overall" | string; // string = subjectId

export function SubjectScoresMatrix({
  attempts,
  subjects,
}: {
  attempts: AttemptLite[];
  subjects: SubjectLite[];
}) {
  const [sortKey, setSortKey] = useState<SortKey>("overall");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const rows = useMemo(() => {
    // group attempts per student
    const byStudent = new Map<string, { name: string; subj: Map<string, number[]> }>();
    attempts.forEach((a) => {
      const cur = byStudent.get(a.studentId) ?? { name: a.studentName, subj: new Map() };
      const arr = cur.subj.get(a.subjectId) ?? [];
      arr.push(a.scorePct);
      cur.subj.set(a.subjectId, arr);
      byStudent.set(a.studentId, cur);
    });

    return Array.from(byStudent.entries()).map(([id, v]) => {
      const subjectAvgs: Record<string, number | null> = {};
      let total = 0;
      let count = 0;
      subjects.forEach((s) => {
        const list = v.subj.get(s.id);
        if (list && list.length) {
          const avg = Math.round(list.reduce((a, b) => a + b, 0) / list.length);
          subjectAvgs[s.id] = avg;
          total += avg;
          count += 1;
        } else {
          subjectAvgs[s.id] = null;
        }
      });
      return {
        id,
        name: v.name,
        subjectAvgs,
        overall: count ? Math.round(total / count) : null,
      };
    });
  }, [attempts, subjects]);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let av: number | string | null;
      let bv: number | string | null;
      if (sortKey === "name") { av = a.name; bv = b.name; }
      else if (sortKey === "overall") { av = a.overall; bv = b.overall; }
      else { av = a.subjectAvgs[sortKey]; bv = b.subjectAvgs[sortKey]; }

      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "string" && typeof bv === "string") {
        return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return sortDir === "asc" ? (av as number) - (bv as number) : (bv as number) - (av as number);
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir(key === "name" ? "asc" : "desc"); }
  };

  return (
    <section className="glass rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <Grid3x3 className="h-4 w-4 text-accent" />
        <h3 className="font-display font-bold">Subject-wise scores</h3>
        <span className="ml-auto text-xs text-muted-foreground">
          Per-student average by subject
        </span>
      </div>
      {rows.length === 0 ? (
        <div className="text-sm text-muted-foreground py-8 text-center">
          No attempts yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <button
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Student <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
                {subjects.map((s) => (
                  <TableHead key={s.id} className="text-center">
                    <button
                      onClick={() => toggleSort(s.id)}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      {s.name} <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </TableHead>
                ))}
                <TableHead className="text-center">
                  <button
                    onClick={() => toggleSort("overall")}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Overall <ArrowUpDown className="h-3 w-3" />
                  </button>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  {subjects.map((s) => {
                    const v = r.subjectAvgs[s.id];
                    return (
                      <TableCell key={s.id} className="text-center">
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
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
