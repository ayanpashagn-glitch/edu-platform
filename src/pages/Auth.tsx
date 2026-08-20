import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff, Loader2, GraduationCap, BookOpen, Sparkles, ShieldCheck } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";
type Role = "student" | "teacher";
type Stream = "MPC" | "BiPC";

const ALLOWED_ROLES: readonly Role[] = ["student", "teacher"] as const;
const isAllowedRole = (v: unknown): v is Role =>
  typeof v === "string" && (ALLOWED_ROLES as readonly string[]).includes(v);

const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(72),
});

const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(2, "Enter your full name").max(80),
  role: z.enum(["student", "teacher"]),
  stream: z.enum(["MPC", "BiPC"]).optional(),
  year: z.enum(["1", "2"]).optional(),
});

const friendlyError = (raw: string): string => {
  const m = raw.toLowerCase();
  if (m.includes("invalid login")) return "Email or password is incorrect.";
  if (m.includes("user already registered") || m.includes("already exists"))
    return "An account with this email already exists. Try signing in instead.";
  if (m.includes("email not confirmed")) return "Please verify your email first.";
  if (m.includes("rate")) return "Too many attempts. Please wait a moment.";
  if (m.includes("password")) return raw;
  return raw || "Something went wrong. Please try again.";
};

const Auth = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useTranslation();

  const initialMode: Mode = params.get("mode") === "signup" ? "signup" : "signin";
  const initialRole: Role = params.get("role") === "teacher" ? "teacher" : "student";

  const [mode, setMode] = useState<Mode>(initialMode);
  const [role, setRole] = useState<Role>(initialRole);
  const [showPwd, setShowPwd] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [stream, setStream] = useState<Stream>("MPC");
  const [year, setYear] = useState<"1" | "2">("1");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  // Auth listener — set up FIRST, then check session
  useEffect(() => {
    let redirected = false;
    const resolveAndGo = async (uid: string, fallback: string) => {
      if (redirected) return;
      redirected = true;
      // Source of truth: user_roles table (metadata may lag right after signup)
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", uid);
      const isTeacher = data?.some((r) => r.role === "teacher");
      const target = isTeacher ? "/teacher" : fallback === "teacher" ? "/teacher" : "/dashboard";
      navigate(target, { replace: true });
    };

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        const meta = (session.user.user_metadata?.role as string) ?? "student";
        // defer to avoid deadlock with auth callback
        setTimeout(() => resolveAndGo(session.user.id, meta), 0);
      }
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        const meta = (session.user.user_metadata?.role as string) ?? "student";
        resolveAndGo(session.user.id, meta);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  // Reset transient state when switching mode
  useEffect(() => {
    setErrors({});
    setPassword("");
  }, [mode]);

  const title = mode === "signup" ? "Create your account" : "Welcome back";
  const subtitle =
    mode === "signup"
      ? "Join EDFIEND and start AI-powered learning today."
      : "Sign in to continue your learning journey.";

  const passwordStrength = useMemo(() => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 6) score++;
    if (password.length >= 10) score++;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
    if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
    return score; // 0..4
  }, [password]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});

    if (mode === "signup") {
      if (!isAllowedRole(role)) {
        setErrors({ role: "Please select a valid role (Student or Teacher)." });
        toast({
          title: "Invalid role",
          description: "Please choose either Student or Teacher before continuing.",
          variant: "destructive",
        });
        return;
      }
      const parsed = signUpSchema.safeParse({
        fullName,
        email,
        password,
        role,
        stream: role === "student" ? stream : undefined,
        year: role === "student" ? year : undefined,
      });
      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        parsed.error.issues.forEach((i) => {
          if (i.path[0]) fieldErrors[i.path[0] as string] = i.message;
        });
        setErrors(fieldErrors);
        return;
      }
    } else {
      const parsed = signInSchema.safeParse({ email, password });
      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        parsed.error.issues.forEach((i) => {
          if (i.path[0]) fieldErrors[i.path[0] as string] = i.message;
        });
        setErrors(fieldErrors);
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/dashboard`,
            data: {
              full_name: fullName,
              role,
              ...(role === "student" ? { stream, year: parseInt(year) } : {}),
            },
          },
        });
        if (error) throw error;
        toast({
          title: "Account created",
          description: "Welcome to EDFIEND! Redirecting…",
        });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast({ title: "Signed in", description: "Welcome back 👋" });
      }
      // navigation handled by onAuthStateChange
    } catch (err: any) {
      toast({
        title: "Authentication failed",
        description: friendlyError(err?.message ?? ""),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen relative overflow-hidden">
      {/* Ambient background */}
      <div className="absolute inset-0 -z-10 grid-bg opacity-40" />
      <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-primary/30 blur-3xl -z-10" />
      <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-accent/30 blur-3xl -z-10" />

      <header className="container py-6 flex items-center justify-between">
        <Logo />
        <LanguageSwitcher />
      </header>

      <main className="container grid lg:grid-cols-2 gap-10 items-center pb-16">
        {/* Left — brand panel */}
        <section className="hidden lg:flex flex-col gap-8 pr-6">
          <div className="inline-flex items-center gap-2 ai-badge px-3 py-1.5 rounded-full text-xs font-semibold w-fit">
            <Sparkles className="h-3.5 w-3.5" /> AI-powered learning portal
          </div>
          <h2 className="font-display text-5xl font-bold leading-tight tracking-tight">
            Learn smarter. <br />
            <span className="gradient-text">Score higher.</span>
          </h2>
          <p className="text-muted-foreground text-lg max-w-md">
            EDFIEND blends Intermediate board prep with JEE & NEET practice — all guided by AI insights tailored to you.
          </p>
          <div className="grid gap-4 max-w-md">
            <FeatureRow
              icon={<BookOpen className="h-4 w-4" />}
              title="Adaptive quizzes"
              desc="Practice topics with AI-generated questions and explanations."
            />
            <FeatureRow
              icon={<GraduationCap className="h-4 w-4" />}
              title="JEE / NEET mock tests"
              desc="Real exam pattern with negative marking and weak-area detection."
            />
            <FeatureRow
              icon={<ShieldCheck className="h-4 w-4" />}
              title="Private & secure"
              desc="Your data is encrypted and only visible to you and your teacher."
            />
          </div>
        </section>

        {/* Right — form */}
        <section className="w-full max-w-md mx-auto lg:ml-auto">
          <div className="glass rounded-3xl p-8 shadow-xl">
            <h1 className="font-display text-3xl font-bold mb-1">{title}</h1>
            <p className="text-sm text-muted-foreground mb-6">{subtitle}</p>

            <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)} className="mb-6">
              <TabsList className="grid grid-cols-2 w-full">
                <TabsTrigger value="signin">Sign in</TabsTrigger>
                <TabsTrigger value="signup">Sign up</TabsTrigger>
              </TabsList>
            </Tabs>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {mode === "signup" && (
                <>
                  <Field label="Full name" error={errors.fullName}>
                    <Input
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Asha Reddy"
                      maxLength={80}
                      aria-invalid={!!errors.fullName}
                    />
                  </Field>

                  <div>
                    <Label className="mb-2 block">I am a</Label>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-md bg-muted">
                      {(["student", "teacher"] as Role[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRole(r)}
                          className={cn(
                            "h-9 rounded-sm text-sm font-medium transition-colors",
                            role === r
                              ? "bg-background text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                          aria-pressed={role === r}
                        >
                          {r === "student" ? "Student" : "Teacher"}
                        </button>
                      ))}
                    </div>
                    {errors.role && <p className="mt-1 text-xs text-destructive">{errors.role}</p>}
                  </div>

                  {role === "student" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="mb-2 block">Stream</Label>
                        <Select value={stream} onValueChange={(v) => setStream(v as Stream)}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="MPC">MPC</SelectItem>
                            <SelectItem value="BiPC">BiPC</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="mb-2 block">Year</Label>
                        <Select value={year} onValueChange={(v) => setYear(v as "1" | "2")}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1">Year 1</SelectItem>
                            <SelectItem value="2">Year 2</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  )}
                </>
              )}

              <Field label="Email" error={errors.email}>
                <Input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  maxLength={255}
                  aria-invalid={!!errors.email}
                />
              </Field>

              <Field label="Password" error={errors.password}>
                <div className="relative">
                  <Input
                    type={showPwd ? "text" : "password"}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={6}
                    maxLength={72}
                    aria-invalid={!!errors.password}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground hover:text-foreground transition"
                    aria-label={showPwd ? "Hide password" : "Show password"}
                    tabIndex={-1}
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {mode === "signup" && password.length > 0 && (
                  <div className="mt-2 flex items-center gap-1.5">
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={cn(
                          "h-1 flex-1 rounded-full transition-colors",
                          i < passwordStrength
                            ? passwordStrength <= 1
                              ? "bg-destructive"
                              : passwordStrength === 2
                                ? "bg-warning"
                                : "bg-success"
                            : "bg-muted",
                        )}
                      />
                    ))}
                  </div>
                )}
              </Field>

              <Button
                type="submit"
                disabled={loading}
                className="w-full gradient-primary text-primary-foreground hover:opacity-95 h-11 font-semibold"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === "signup" ? (
                  "Create account"
                ) : (
                  "Sign in"
                )}
              </Button>

              <p className="text-center text-xs text-muted-foreground pt-1">
                {mode === "signup" ? (
                  <>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => setMode("signin")}
                      className="text-accent font-semibold hover:underline"
                    >
                      Sign in
                    </button>
                  </>
                ) : (
                  <>
                    New to EDFIEND?{" "}
                    <button
                      type="button"
                      onClick={() => setMode("signup")}
                      className="text-accent font-semibold hover:underline"
                    >
                      Create an account
                    </button>
                  </>
                )}
              </p>
            </form>
          </div>

          <div className="text-center mt-4 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-foreground">
              ← Back to home
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
};

const Field = ({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) => (
  <div>
    <Label className="mb-1.5 block">{label}</Label>
    {children}
    {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
  </div>
);

const FeatureRow = ({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) => (
  <div className="flex items-start gap-3">
    <div className="rounded-lg gradient-primary text-primary-foreground p-2 mt-0.5">{icon}</div>
    <div>
      <div className="font-semibold">{title}</div>
      <div className="text-sm text-muted-foreground">{desc}</div>
    </div>
  </div>
);

export default Auth;
