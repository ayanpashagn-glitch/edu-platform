import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { AppHeader } from "@/components/AppHeader";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  MessageSquare,
  Sparkles,
  Loader2,
} from "lucide-react";
import { Quiz } from "@/components/Quiz";
import { DoubtSolver } from "@/components/DoubtSolver";
import { useTranslation } from "react-i18next";

interface Topic {
  id: string;
  name: string;
  description: string | null;
  video_url: string | null;
  subject_id: string;
  year: number;
}

interface Subject {
  id: string;
  name: string;
}

interface Video {
  videoId: string;
  title: string;
  description: string;
  thumbnail: string;
  embedUrl: string;
  watchUrl: string;
}

const Learn = () => {
  const { topicId } = useParams();
  const { t } = useTranslation();

  const [topic, setTopic] = useState<Topic | null>(null);
  const [subject, setSubject] = useState<Subject | null>(null);
  const [tab, setTab] = useState<"video" | "quiz" | "doubt">("video");

  const [videos, setVideos] = useState<Video[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(false);

  useEffect(() => {
    if (!topicId) return;

    const loadData = async () => {
      const { data: tp } = await supabase
        .from("topics")
        .select("*")
        .eq("id", topicId)
        .maybeSingle();

      setTopic(tp as Topic);

      if (tp?.subject_id) {
        const { data: s } = await supabase
          .from("subjects")
          .select("id,name")
          .eq("id", tp.subject_id)
          .maybeSingle();

        setSubject(s as Subject);

        if (tp && s) {
          loadVideos(tp.name, s.name);
        }
      }
    };

    loadData();
  }, [topicId]);

  const loadVideos = async (
    topicName: string,
    subjectName: string
  ) => {
    try {
      setLoadingVideos(true);

      const { data, error } = await supabase.functions.invoke(
        "youtube-search",
        {
          body: {
            query: `${topicName} ${subjectName} Class 11 Telugu English`,
          },
        }
      );

      if (error) {
        console.error(error);
        return;
      }

      setVideos(data?.videos || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingVideos(false);
    }
  };

  if (!topic) {
    return (
      <div className="min-h-screen">
        <AppHeader />
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppHeader />

      <main className="container py-8 max-w-5xl">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-4"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("learn.back")}
        </Link>

        <div className="mb-6">
          <div className="text-sm text-primary font-medium">
            {subject?.name} • {t("auth.year")} {topic.year}
          </div>

          <h1 className="font-display text-4xl font-bold tracking-tight mt-1">
            {topic.name}
          </h1>

          {topic.description && (
            <p className="text-muted-foreground mt-2">
              {topic.description}
            </p>
          )}
        </div>

        <div className="flex gap-2 border-b border-border/40 mb-6">
          <TabBtn
            active={tab === "video"}
            onClick={() => setTab("video")}
          >
            📺 {t("learn.videoTab")}
          </TabBtn>

          <TabBtn
            active={tab === "quiz"}
            onClick={() => setTab("quiz")}
          >
            <Sparkles className="h-4 w-4 inline mr-1" />
            {t("learn.quizTab")}
          </TabBtn>

          <TabBtn
            active={tab === "doubt"}
            onClick={() => setTab("doubt")}
          >
            <MessageSquare className="h-4 w-4 inline mr-1" />
            {t("learn.askTab")}
          </TabBtn>
        </div>

        {tab === "video" && (
          <div>
            {loadingVideos ? (
              <div className="flex justify-center py-20">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : videos.length > 0 ? (
              <div className="space-y-8">
                {videos.map((video) => (
                  <div
                    key={video.videoId}
                    className="border rounded-xl overflow-hidden"
                  >
                    <div className="aspect-video bg-black">
                      <iframe
                        src={video.embedUrl}
                        title={video.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>

                    <div className="p-4">
                      <h3 className="font-semibold text-lg">
                        {video.title}
                      </h3>

                      <p className="text-muted-foreground text-sm mt-2">
                        {video.description}
                      </p>

                      <a
                        href={video.watchUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary text-sm mt-3 inline-block"
                      >
                        Watch on YouTube →
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed p-12 text-center text-muted-foreground">
                No videos found
              </div>
            )}

            <div className="mt-6 flex gap-3">
              <Button
                onClick={() => setTab("quiz")}
                className="gradient-primary text-primary-foreground hover:opacity-90"
              >
                <Sparkles className="mr-2 h-4 w-4" />
                {t("learn.testUnderstanding")}
              </Button>

              <Button
                variant="outline"
                onClick={() => setTab("doubt")}
              >
                <MessageSquare className="mr-2 h-4 w-4" />
                {t("learn.askDoubt")}
              </Button>
            </div>
          </div>
        )}

        {tab === "quiz" && (
          <Quiz
            topicId={topic.id}
            topicName={topic.name}
            subjectName={subject?.name ?? ""}
          />
        )}

        {tab === "doubt" && (
          <DoubtSolver
            topicId={topic.id}
            topicName={topic.name}
            subjectName={subject?.name ?? ""}
          />
        )}
      </main>
    </div>
  );
};

const TabBtn = ({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    onClick={onClick}
    className={`px-4 py-2.5 text-sm font-medium border-b-2 transition ${
      active
        ? "border-primary text-primary"
        : "border-transparent text-muted-foreground hover:text-foreground"
    }`}
  >
    {children}
  </button>
);

export default Learn;
