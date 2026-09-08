# EDFIEND — AI Learning System for Intermediate Students

A full-stack, AI-powered learning platform with separate student and teacher experiences, built on React, TypeScript, and Supabase.

## What it does

**For students:**
- AI-generated quizzes and mock exams tailored to subject and chapter (Groq-powered)
- Automated performance analysis after mock exams — identifies weak and strong chapters
- AI doubt-solver for open-ended question answering
- AI concept explainer for incorrect answers
- Adaptive "what to study next" recommendations based on performance history
- Curated YouTube video search integrated into the learning flow
- Multi-language interface (i18n)

**For teachers:**
- Insight dashboard with AI-generated summaries of class/student performance
- Subject score matrix and performance trend visualizations
- Year group and topic-mark management tools

## Architecture

- **Frontend:** React + TypeScript + Vite, shadcn/ui component library, Tailwind CSS
- **Backend:** Supabase (Postgres, Auth, Row-Level Security)
- **AI layer:** Supabase Edge Functions (Deno) calling the Groq API for quiz/mock generation, doubt-solving, concept explanation, and adaptive recommendations
- **Auth:** Role-based access control (student / teacher) via Supabase Auth + protected routes
- **Testing:** Vitest

```
src/
├── pages/               # Dashboard, Learn, Teacher, Compete, Auth
├── components/          # Quiz, DoubtSolver, TeacherAIInsights, PerformanceTrends, etc.
├── hooks/                # useAuth, useTheme
├── integrations/supabase/
supabase/
├── functions/            # generate-quiz, generate-mock, analyze-mock, doubt-solver,
│                          # explain-concept, suggest-next, youtube-search
└── migrations/            # Database schema history
```

## Run locally

```bash
npm install
cp .env.example .env   # fill in your own Supabase project values
npm run dev
```

Edge functions require `GROQ_API_KEY` (and `LOVABLE_API_KEY` where used) set as Supabase secrets, not in `.env` — they run server-side.

The floating admissions assistant uses `VITE_SALES_ASSISTANT_URL`. If it is not
set, it defaults to the Nova Growth AI Sales Agent demo. For public visitors,
point this variable to a publicly accessible deployment of the configured
education sales assistant.

Tests:
```bash
npm test
```
