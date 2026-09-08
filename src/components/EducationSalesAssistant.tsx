import { useEffect, useId, useState } from "react";
import { ExternalLink, GraduationCap, MessageCircle, Minimize2, X } from "lucide-react";

const DEFAULT_ASSISTANT_URL =
  "https://ayan-ai-sales-agent.ayanpashagn.chatgpt.site/?industry=education&source=edfiend";

export function EducationSalesAssistant() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const assistantUrl = import.meta.env.VITE_SALES_ASSISTANT_URL || DEFAULT_ASSISTANT_URL;

  useEffect(() => {
    if (!open) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [open]);

  return (
    <div className="fixed bottom-4 right-4 z-[100] sm:bottom-6 sm:right-6">
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-label="EDFIEND admissions assistant"
          className="fixed inset-3 bottom-24 flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-background shadow-2xl sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(680px,calc(100vh-8rem))] sm:w-[min(420px,calc(100vw-3rem))]"
        >
          <header className="gradient-royal flex items-center gap-3 px-4 py-3 text-primary-foreground">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-background/15">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-sm font-semibold">EDFIEND Admissions Assistant</h2>
              <p className="truncate text-xs opacity-85">Ask about learning plans, teachers, or enrolment</p>
            </div>
            <a
              href={assistantUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Open assistant in a new tab"
              className="rounded-lg p-2 transition hover:bg-background/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close admissions assistant"
              className="rounded-lg p-2 transition hover:bg-background/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background"
            >
              <X className="h-4 w-4 sm:hidden" />
              <Minimize2 className="hidden h-4 w-4 sm:block" />
            </button>
          </header>

          <iframe
            src={assistantUrl}
            title="EDFIEND admissions assistant conversation"
            className="min-h-0 flex-1 border-0 bg-background"
            allow="microphone"
            referrerPolicy="strict-origin-when-cross-origin"
          />

          <div className="border-t border-border/60 bg-card px-3 py-2 text-center text-[11px] text-muted-foreground">
            Powered by Nova Growth AI Sales Agent
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Toggle admissions assistant"
        className="gradient-royal glow-gold group flex h-14 items-center gap-2 rounded-full px-4 text-primary-foreground shadow-xl transition hover:-translate-y-0.5 hover:shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:h-16 sm:px-5"
      >
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5 transition group-hover:scale-110" />}
        <span className="font-display text-sm font-semibold">{open ? "Close" : "Ask EDFIEND"}</span>
      </button>
    </div>
  );
}
