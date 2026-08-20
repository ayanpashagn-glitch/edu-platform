import { Link, useLocation } from "react-router-dom";
import { Logo } from "./Logo";
import { Button } from "./ui/button";
import { useAuth, signOut } from "@/hooks/useAuth";
import { LayoutDashboard, BookOpen, BarChart3, LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./LanguageSwitcher";

export const AppHeader = () => {
  const { role, profile } = useAuth();
  const loc = useLocation();
  const isTeacher = role === "teacher";
  const { t } = useTranslation();

  return (
    <header className="sticky top-0 z-40 glass border-b border-border/40">
      <div className="container flex h-16 items-center justify-between">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden md:flex items-center gap-1">
            {isTeacher ? (
              <NavBtn to="/teacher" active={loc.pathname.startsWith("/teacher")} icon={<BarChart3 className="h-4 w-4" />}>{t("nav.insights")}</NavBtn>
            ) : (
              <>
                <NavBtn to="/dashboard" active={loc.pathname === "/dashboard"} icon={<LayoutDashboard className="h-4 w-4" />}>{t("nav.dashboard")}</NavBtn>
                <NavBtn to="/learn" active={loc.pathname.startsWith("/learn")} icon={<BookOpen className="h-4 w-4" />}>{t("nav.learn")}</NavBtn>
              </>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <div className="hidden sm:block text-right">
            <div className="text-sm font-medium">{profile?.full_name ?? t("common.student")}</div>
            <div className="text-xs text-muted-foreground">
              {isTeacher ? t("common.teacher") : `${profile?.stream ?? "MPC"} • ${t("common.student") === "Student" ? "Year" : "సం."} ${profile?.year ?? 1}`}
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={signOut} title={t("common.signOut")}>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
};

const NavBtn = ({ to, active, icon, children }: { to: string; active: boolean; icon: React.ReactNode; children: React.ReactNode }) => (
  <Link to={to} className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition ${active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-secondary"}`}>
    {icon}{children}
  </Link>
);
