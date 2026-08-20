import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Loader2, Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "react-i18next";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

export const DoubtSolver = ({
  topicId,
  topicName,
  subjectName,
}: {
  topicId: string;
  topicName: string;
  subjectName: string;
}) => {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const { toast } = useToast();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const q = input.trim();
    if (!q || loading) return;

    setInput("");

    // Add user message + placeholder assistant
    setMessages((m) => [
      ...m,
      { role: "user", content: q },
      { role: "assistant", content: "..." },
    ]);

    setLoading(true);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/doubt-solver`;

      const resp = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question: q,
          topic: topicName,
          subject: subjectName,
          lang,
        }),
      });

      const data = await resp.json();

      if (!resp.ok) {
        throw new Error(data?.error || "AI error");
      }

      const answer = data?.answer || "No response received";

      // Replace last assistant message
      setMessages((m) =>
        m.map((msg, i) =>
          i === m.length - 1 ? { ...msg, content: answer } : msg
        )
      );
    } catch (e: any) {
      toast({
        title: t("doubt.error"),
        description: e.message,
        variant: "destructive",
      });

      // remove last assistant placeholder
      setMessages((m) => m.slice(0, -1));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Chat Box */}
      <div className="glass rounded-2xl p-4 min-h-[400px] max-h-[60vh] overflow-y-auto">
        {messages.length === 0 ? (
          <div className="text-center py-12">
            <Sparkles className="h-10 w-10 text-primary mx-auto mb-3" />
            <div className="font-display text-lg">
              {t("doubt.askAbout")} {topicName}
            </div>
            <div className="text-sm text-muted-foreground mt-1">
              {t("doubt.stepByStep")}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`flex ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                    m.role === "user"
                      ? "gradient-primary text-primary-foreground"
                      : "bg-secondary"
                  }`}
                >
                  {m.content === "..." ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    m.content
                  )}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex gap-2"
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("doubt.placeholder")}
          disabled={loading}
          className="bg-card/40"
        />

        <Button
          type="submit"
          disabled={loading || !input.trim()}
          className="gradient-primary text-primary-foreground"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </form>
    </div>
  );
};
