-- Competitive exam mock test attempts
CREATE TABLE public.compete_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  exam text NOT NULL,                 -- 'JEE' | 'NEET'
  mode text NOT NULL,                 -- 'full' | 'subject' | 'chapter'
  subject text,                       -- e.g. 'Physics'
  chapter text,                       -- optional
  difficulty text NOT NULL,           -- 'easy' | 'medium' | 'exam'
  duration_sec integer NOT NULL,
  time_taken_sec integer NOT NULL,
  score numeric NOT NULL,             -- can be negative due to negative marking
  max_score numeric NOT NULL,
  correct_count integer NOT NULL,
  wrong_count integer NOT NULL,
  unattempted_count integer NOT NULL,
  total integer NOT NULL,
  questions jsonb NOT NULL,
  answers jsonb NOT NULL,
  weak_areas jsonb DEFAULT '[]'::jsonb,
  strong_areas jsonb DEFAULT '[]'::jsonb,
  recommendations jsonb DEFAULT '[]'::jsonb,
  ai_feedback text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.compete_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Student inserts own compete attempts"
  ON public.compete_attempts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Student reads own compete attempts"
  ON public.compete_attempts FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Teacher reads all compete attempts"
  ON public.compete_attempts FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Teachers delete compete attempts"
  ON public.compete_attempts FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'teacher'::app_role));

CREATE INDEX idx_compete_attempts_user_created ON public.compete_attempts(user_id, created_at DESC);