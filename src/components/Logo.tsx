import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";

export const Logo = ({ className = "", showTagline = false }: { className?: string; showTagline?: boolean }) => (
  <Link to="/" className={`group flex items-center gap-2.5 ${className}`}>
    <div className="relative">
      <div className="absolute inset-0 rounded-xl bg-accent/40 blur-md group-hover:bg-accent/60 transition" />
      <div className="relative gradient-royal rounded-xl p-1.5 ring-1 ring-accent/40">
        <Sparkles className="h-5 w-5 text-accent-foreground" strokeWidth={2.5} />
      </div>
    </div>
    <div className="leading-none">
      <span className="font-display text-xl font-bold tracking-tight">
        ED<span className="gradient-text-gold">FIEND</span>
      </span>
      {showTagline && (
        <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground mt-0.5">
          Learn Smart. Understand Better.
        </div>
      )}
    </div>
  </Link>
);
