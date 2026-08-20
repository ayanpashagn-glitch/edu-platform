import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  GraduationCap, Sparkles, ArrowUpCircle, ArrowDownCircle,
  CheckCircle2, AlertTriangle, Users, Loader2, Clock, RefreshCw, Trash2,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

function formatRelative(d: Date | null): string {
  if (!d) return "—";
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return d.toLocaleDateString();
}

export interface YGStudent {
  id: string;
  name: string;
  stream: string | null;
  year: number | null;
  avgScore: number | null;
  attempts: number;
}

interface Props {
  students: YGStudent[];
  years?: number[];
  loading?: boolean;
  lastUpdated?: Date | null;
  onYearChanged?: (studentId: string, newYear: number) => void;
  onRefresh?: () => Promise<void> | void;
  onStudentDeleted?: (studentId: string) => void;
}

type Suggestion = "promote" | "retain" | "keep" | "review";

function suggestFor(s: YGStudent): { kind: Suggestion; reason: string } {
  if (s.year == null) return { kind: "review", reason: "No year on record — assign a starting year" };
  if (s.attempts < 3) return { kind: "keep", reason: "Not enough attempts to recommend a change" };
  const avg = s.avgScore ?? 0;
  if (avg >= 75 && s.year < 4) return { kind: "promote", reason: `Strong average (${avg}%) — ready for Year ${s.year + 1}` };
  if (avg < 40 && s.year > 1) return { kind: "retain", reason: `Low average (${avg}%) — consider Year ${s.year - 1}` };
  return { kind: "keep", reason: `Performing in range for Year ${s.year}` };
}

const TONE: Record<Suggestion, string> = {
  promote: "text-success border-success/40 bg-success/10",
  retain: "text-destructive border-destructive/40 bg-destructive/10",
  keep: "text-muted-foreground border-border bg-secondary/40",
  review: "text-warning border-warning/40 bg-warning/10",
};

const ICON: Record<Suggestion, React.ReactNode> = {
  promote: <ArrowUpCircle className="h-3.5 w-3.5" />,
  retain: <ArrowDownCircle className="h-3.5 w-3.5" />,
  keep: <CheckCircle2 className="h-3.5 w-3.5" />,
  review: <AlertTriangle className="h-3.5 w-3.5" />,
};

export function YearGroupManager({ students, years = [1, 2, 3, 4], loading = false, lastUpdated = null, onYearChanged, onRefresh, onStudentDeleted }: Props) {
  const [filterYear, setFilterYear] = useState<string>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  async function deleteStudent(s: YGStudent) {
    setDeletingId(s.id);
    try {
      // Delete dependent rows first (no FK cascade defined)
      await supabase.from("doubts").delete().eq("user_id", s.id);
      await supabase.from("quiz_attempts").delete().eq("user_id", s.id);
      await supabase.from("user_roles").delete().eq("user_id", s.id);
      const { error } = await supabase.from("profiles").delete().eq("id", s.id);
      if (error) throw error;
      onStudentDeleted?.(s.id);
      setSelected((p) => {
        const n = new Set(p);
        n.delete(s.id);
        return n;
      });
      toast({
        title: "Student deleted",
        description: `${s.name} and all related data were permanently removed.`,
      });
    } catch (e: any) {
      toast({
        title: "Delete failed",
        description: e?.message ?? "Could not delete student.",
        variant: "destructive",
      });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleRefresh() {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
      toast({ title: "Roster refreshed", description: "Latest student data loaded." });
    } catch (e: any) {
      toast({ title: "Refresh failed", description: e?.message ?? "Try again.", variant: "destructive" });
    } finally {
      setRefreshing(false);
    }
  }

  // Re-render every 30s so the "Last updated" label stays fresh.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const enriched = useMemo(
    () => students.map((s) => ({ ...s, suggestion: suggestFor(s) })),
    [students],
  );

  const grouped = useMemo(() => {
    const m = new Map<string | "unassigned", typeof enriched>();
    enriched.forEach((s) => {
      const k = (s.year ?? "unassigned") as string | "unassigned";
      const arr = m.get(k) ?? [];
      arr.push(s);
      m.set(k, arr);
    });
    return m;
  }, [enriched]);

  const visible = useMemo(() => {
    if (filterYear === "all") return enriched;
    if (filterYear === "unassigned") return enriched.filter((s) => s.year == null);
    return enriched.filter((s) => String(s.year) === filterYear);
  }, [enriched, filterYear]);

  const toggle = (id: string) =>
    setSelected((p) => {
      const n = new Set(p);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const toggleAll = () =>
    setSelected((p) =>
      p.size === visible.length ? new Set() : new Set(visible.map((s) => s.id)),
    );

  async function setStudentYear(id: string, year: number) {
    setSavingId(id);
    const { error } = await supabase.from("profiles").update({ year }).eq("id", id);
    setSavingId(null);
    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      return;
    }
    onYearChanged?.(id, year);
    toast({ title: "Year updated", description: `Student moved to Year ${year}` });
  }

  async function bulkPromote(mode: "selected" | "smart") {
    const targets =
      mode === "selected"
        ? visible.filter((s) => selected.has(s.id) && s.year != null && s.year < Math.max(...years))
        : visible.filter((s) => s.suggestion.kind === "promote");

    if (!targets.length) {
      toast({ title: "Nothing to promote", description: "No eligible students in current view." });
      return;
    }

    setBulkBusy(true);
    let ok = 0;
    let fail = 0;
    for (const s of targets) {
      const next = (s.year ?? 0) + 1;
      const { error } = await supabase.from("profiles").update({ year: next }).eq("id", s.id);
      if (error) fail++;
      else {
        ok++;
        onYearChanged?.(s.id, next);
      }
    }
    setBulkBusy(false);
    setSelected(new Set());
    toast({
      title: `Promoted ${ok} student${ok === 1 ? "" : "s"}`,
      description: fail ? `${fail} failed — check permissions` : "All selected students moved up a year",
      variant: fail ? "destructive" : "default",
    });
  }

  const yearTallies = useMemo(() => {
    return years.map((y) => ({
      year: y,
      count: (grouped.get(y as unknown as string) ?? []).length,
    }));
  }, [grouped, years]);

  const unassignedCount = (grouped.get("unassigned") ?? []).length;

  return (
    <section className="glass rounded-2xl p-6 space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            Year Group Management
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Auto-grouped by enrollment year. Override manually, bulk-promote, or follow performance-based suggestions.
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {loading ? (
              <span className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin" /> Loading roster…
              </span>
            ) : (
              <span>Last updated {formatRelative(lastUpdated)}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              disabled={refreshing || loading}
              onClick={handleRefresh}
              title="Re-fetch latest roster"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              Refresh roster
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={bulkBusy || selected.size === 0}
            onClick={() => bulkPromote("selected")}
          >
            {bulkBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUpCircle className="h-4 w-4" />}
            Promote selected ({selected.size})
          </Button>
          <Button
            size="sm"
            disabled={bulkBusy}
            onClick={() => bulkPromote("smart")}
            className="gradient-primary text-primary-foreground"
          >
            <Sparkles className="h-4 w-4" />
            Smart-promote eligible
          </Button>
        </div>
      </header>

      {/* Year tallies */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {loading
          ? Array.from({ length: years.length + 1 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-border/50 bg-card/40 p-3 space-y-2">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-7 w-10" />
                <Skeleton className="h-3 w-16" />
              </div>
            ))
          : (
            <>
              {yearTallies.map((y) => (
                <button
                  key={y.year}
                  onClick={() => setFilterYear(String(y.year))}
                  className={`rounded-xl border p-3 text-left transition-all ${
                    filterYear === String(y.year)
                      ? "border-primary bg-primary/10"
                      : "border-border/50 bg-card/40 hover:border-primary/40"
                  }`}
                >
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">Year {y.year}</div>
                  <div className="font-display text-2xl font-bold mt-1">{y.count}</div>
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <Users className="h-3 w-3" /> students
                  </div>
                </button>
              ))}
              <button
                onClick={() => setFilterYear("unassigned")}
                className={`rounded-xl border p-3 text-left transition-all ${
                  filterYear === "unassigned"
                    ? "border-warning bg-warning/10"
                    : "border-border/50 bg-card/40 hover:border-warning/40"
                }`}
              >
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Unassigned</div>
                <div className="font-display text-2xl font-bold mt-1">{unassignedCount}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> needs review
                </div>
              </button>
            </>
          )}
      </div>

      {/* Empty state when no students in any year card */}
      {!loading && yearTallies.every((y) => y.count === 0) && unassignedCount === 0 && (
        <div className="rounded-xl border border-dashed border-border/60 bg-card/30 p-8 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <GraduationCap className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold">No students in Years {years.join("–")}</h3>
            <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
              Once students sign up and complete their profile, they'll appear here grouped by enrollment year.
              You can then assign or promote them between year groups.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setFilterYear("all")}
          >
            <Users className="h-4 w-4" />
            Refresh roster view
          </Button>
        </div>
      )}

      {/* Filter row */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={filterYear} onValueChange={setFilterYear}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Filter year" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All years</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>
            ))}
            <SelectItem value="unassigned">Unassigned</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground">
          Showing {visible.length} student{visible.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border/50 overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={visible.length > 0 && selected.size === visible.length}
                  onCheckedChange={toggleAll}
                  aria-label="Select all"
                />
              </TableHead>
              <TableHead>Student</TableHead>
              <TableHead>Stream</TableHead>
              <TableHead>Avg score</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Year</TableHead>
              <TableHead>Suggestion</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={`sk-${i}`}>
                  <TableCell><Skeleton className="h-4 w-4 rounded" /></TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-32 mb-1" />
                    <Skeleton className="h-3 w-16" />
                  </TableCell>
                  <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-10" /></TableCell>
                  <TableCell><Skeleton className="h-4 w-8" /></TableCell>
                  <TableCell><Skeleton className="h-8 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-20 rounded-full" /></TableCell>
                  <TableCell><Skeleton className="h-8 w-8 ml-auto rounded" /></TableCell>
                </TableRow>
              ))
            ) : visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10">
                  <div className="flex flex-col items-center gap-2 text-center">
                    <Users className="h-6 w-6 text-muted-foreground/60" />
                    <div className="text-sm font-medium">
                      {filterYear === "unassigned"
                        ? "No unassigned students"
                        : filterYear === "all"
                          ? "No students yet"
                          : `No students in Year ${filterYear}`}
                    </div>
                    <p className="text-xs text-muted-foreground max-w-xs">
                      {filterYear === "all"
                        ? "Invite students or wait for sign-ups to populate this list."
                        : "Try a different year, or assign students to this group from another tab."}
                    </p>
                    {filterYear !== "all" && (
                      <Button size="sm" variant="ghost" onClick={() => setFilterYear("all")}>
                        View all years
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              visible.map((s) => {
                const tone = TONE[s.suggestion.kind];
                const weak = (s.avgScore ?? 0) < 50 && s.attempts > 0;
                return (
                  <TableRow key={s.id} className={weak ? "bg-destructive/5" : ""}>
                    <TableCell>
                      <Checkbox
                        checked={selected.has(s.id)}
                        onCheckedChange={() => toggle(s.id)}
                        aria-label={`Select ${s.name}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-muted-foreground">{s.id.slice(0, 8)}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{s.stream ?? "—"}</Badge>
                    </TableCell>
                    <TableCell>
                      <span className={weak ? "text-destructive font-semibold" : ""}>
                        {s.avgScore == null ? "—" : `${s.avgScore}%`}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{s.attempts}</TableCell>
                    <TableCell>
                      <Select
                        value={s.year == null ? "" : String(s.year)}
                        onValueChange={(v) => setStudentYear(s.id, Number(v))}
                        disabled={savingId === s.id}
                      >
                        <SelectTrigger className="w-28 h-8">
                          <SelectValue placeholder="Set" />
                        </SelectTrigger>
                        <SelectContent>
                          {years.map((y) => (
                            <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs ${tone}`}>
                        {ICON[s.suggestion.kind]}
                        <span className="capitalize">{s.suggestion.kind}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-1 max-w-[220px]">
                        {s.suggestion.reason}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                            disabled={deletingId === s.id}
                            title="Delete student permanently"
                            aria-label={`Delete ${s.name}`}
                          >
                            {deletingId === s.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete {s.name}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This permanently removes the student's profile, quiz attempts, doubts, and role assignments. This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteStudent(s)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Delete permanently
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
