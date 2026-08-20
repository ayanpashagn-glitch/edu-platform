import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Brain, Sparkles, Target, MessageSquare, BarChart3, Zap, ArrowRight, Check, GraduationCap, Atom, FlaskConical, Dna, Sigma, Sun, Moon } from "lucide-react";
import { useTranslation } from "react-i18next";
import apEmblem from "@/assets/ap-emblem.svg";
import { useTheme } from "@/hooks/useTheme";

const Index = () => {
  const { t } = useTranslation();
  const { theme, toggle } = useTheme();
  // Light mode needs lower opacity (image reads stronger on white);
  // dark mode can show a bit more presence.
  const watermarkOpacity = theme === "dark" ? 0.09 : 0.05;
  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Andhra Pradesh emblem watermark background */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center"
      >
        <img
          src={apEmblem}
          alt=""
          style={{ opacity: watermarkOpacity }}
          className="w-[min(80vw,720px)] select-none transition-opacity duration-300"
        />
      </div>
      <div className="relative z-10">
      <header className="sticky top-0 z-40 glass border-b border-border/40">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button
              variant="ghost"
              size="icon"
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              onClick={toggle}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Link to="/auth"><Button variant="ghost">{t("common.signIn")}</Button></Link>
            <Link to="/auth?mode=signup"><Button className="gradient-primary text-primary-foreground hover:opacity-90">{t("common.getStarted")}</Button></Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 grid-bg opacity-50" />
        <div className="container relative py-24 md:py-32">
          <div className="mx-auto max-w-4xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 text-sm text-primary mb-6">
              <Sparkles className="h-3.5 w-3.5" /> {t("landing.badge")}
            </div>
            <h1 className="font-display text-5xl md:text-7xl font-bold leading-[1.05] tracking-tighter">
              {t("landing.heroA")}<span className="gradient-text">{t("landing.heroB")}</span>{t("landing.heroC")}
            </h1>
            <p className="mt-6 text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto">{t("landing.heroSub")}</p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              <Link to="/auth?mode=signup">
                <Button size="lg" className="gradient-primary text-primary-foreground glow hover:opacity-90 h-12 px-7">
                  {t("landing.startFree")} <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/auth?mode=signup&role=teacher">
                <Button size="lg" variant="outline" className="h-12 px-7 border-border/60">{t("landing.iAmTeacher")}</Button>
              </Link>
            </div>
          </div>

          <div className="mt-16 flex flex-wrap justify-center gap-3">
            {[{ icon: Sigma, name: "Mathematics" }, { icon: Atom, name: "Physics" }, { icon: FlaskConical, name: "Chemistry" }, { icon: Dna, name: "Biology" }].map((s) => (
              <div key={s.name} className="glass rounded-full px-5 py-2.5 flex items-center gap-2 text-sm">
                <s.icon className="h-4 w-4 text-primary" /> {s.name}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container py-20 md:py-28">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="text-sm font-medium text-primary mb-3">{t("landing.problemTag")}</div>
            <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">{t("landing.problemTitle")}</h2>
            <p className="mt-4 text-muted-foreground text-lg">
              {t("landing.problemSub")}<span className="text-foreground font-medium">{t("landing.problemSubBold")}</span>{t("landing.problemSubEnd")}
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { t: t("landing.p1t"), d: t("landing.p1d") },
              { t: t("landing.p2t"), d: t("landing.p2d") },
              { t: t("landing.p3t"), d: t("landing.p3d") },
              { t: t("landing.p4t"), d: t("landing.p4d") },
            ].map((p) => (
              <div key={p.t} className="glass rounded-2xl p-5">
                <div className="font-display font-semibold text-lg">{p.t}</div>
                <div className="text-sm text-muted-foreground mt-1">{p.d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container py-20 md:py-28">
        <div className="text-center mb-14 max-w-2xl mx-auto">
          <div className="text-sm font-medium text-primary mb-3">{t("landing.featTag")}</div>
          <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">{t("landing.featTitle")}</h2>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { i: Brain, t: t("landing.f1t"), d: t("landing.f1d") },
            { i: Zap, t: t("landing.f2t"), d: t("landing.f2d") },
            { i: MessageSquare, t: t("landing.f3t"), d: t("landing.f3d") },
            { i: Target, t: t("landing.f4t"), d: t("landing.f4d") },
          ].map((f) => (
            <div key={f.t} className="group relative rounded-2xl border border-border/60 bg-card/40 p-6 hover:border-primary/50 transition">
              <div className="gradient-primary inline-flex rounded-xl p-2.5 mb-4">
                <f.i className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="font-display font-semibold text-lg">{f.t}</div>
              <div className="text-sm text-muted-foreground mt-2">{f.d}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="container py-20 md:py-28">
        <div className="text-center mb-14">
          <div className="text-sm font-medium text-primary mb-3">{t("landing.howTag")}</div>
          <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">{t("landing.howTitle")}</h2>
        </div>
        <div className="grid md:grid-cols-5 gap-4">
          {[t("landing.s1"), t("landing.s2"), t("landing.s3"), t("landing.s4"), t("landing.s5")].map((step, i) => (
            <div key={step} className="relative glass rounded-2xl p-5">
              <div className="text-3xl font-display font-bold gradient-text">0{i + 1}</div>
              <div className="mt-2 font-medium">{step}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="container py-20 md:py-28">
        <div className="rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/5 via-card/40 to-accent/5 p-10 md:p-14">
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <div>
              <div className="text-sm font-medium text-primary mb-3">{t("landing.teachTag")}</div>
              <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">{t("landing.teachTitle")}</h2>
              <p className="mt-4 text-muted-foreground text-lg">{t("landing.teachSub")}</p>
              <ul className="mt-6 space-y-2.5">
                {[t("landing.b1"), t("landing.b2"), t("landing.b3"), t("landing.b4")].map((b) => (
                  <li key={b} className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 text-primary" /> {b}</li>
                ))}
              </ul>
            </div>
            <div className="relative">
              <div className="glass rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm text-muted-foreground">{t("landing.classAvg")}</div>
                  <BarChart3 className="h-4 w-4 text-primary" />
                </div>
                <div className="text-5xl font-display font-bold gradient-text">78%</div>
                <div className="space-y-2">
                  {[{ n: "Mathematics", v: 84 }, { n: "Physics", v: 72 }, { n: "Chemistry", v: 65 }].map((s) => (
                    <div key={s.n}>
                      <div className="flex justify-between text-xs mb-1"><span>{s.n}</span><span className="text-muted-foreground">{s.v}%</span></div>
                      <div className="h-2 rounded-full bg-secondary overflow-hidden"><div className="h-full gradient-primary" style={{ width: `${s.v}%` }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="container py-20 md:py-28">
        <div className="text-center max-w-2xl mx-auto">
          <GraduationCap className="h-12 w-12 text-primary mx-auto mb-6" />
          <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">{t("landing.ctaTitle")}</h2>
          <p className="mt-4 text-muted-foreground text-lg">{t("landing.ctaSub")}</p>
          <Link to="/auth?mode=signup">
            <Button size="lg" className="mt-8 gradient-primary text-primary-foreground glow h-12 px-8">
              {t("landing.ctaBtn")} <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-border/40 py-8">
        <div className="container flex items-center justify-between text-sm text-muted-foreground">
          <Logo />
          <div>© {new Date().getFullYear()} EDFIEND</div>
        </div>
      </footer>
      </div>
    </div>
  );
};

export default Index;
