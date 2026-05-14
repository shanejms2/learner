---
name: learner-stack
description: >-
  Guides implementation of the Learner app: three card types (concept, vocabulary,
  cloze) with distinct prompts and UI; FastAPI routes under /api; OpenRouter via
  OpenAI-compatible client and env-driven model; simplified SM-2 updates on
  answers; PostgreSQL schema for users, topics, cards, answers, card_schedule.
  UI uses Next.js App Router with shadcn/ui (compose Card, Tabs, Button, etc.;
  add components with npx shadcn@latest add). Use when working on Learner,
  flashcards, spaced repetition, SM-2, OpenRouter, or learner API routes.
disable-model-invocation: true
---

# Learner stack

## Card types

| Type | Front | Back | Notes |
|------|--------|------|--------|
| `concept` | Question | Explanation | Follow-up goes deeper |
| `vocabulary` | Word in sentence | Meaning + etymology + hook | Optional `memory_hook` |
| `cloze` | Text with blank | Full text | Often `answer` for blanked token |

Keep `card_type` consistent from `topics` → `cards` → prompts → UI tabs.

## OpenRouter

- Base URL: `https://openrouter.ai/api/v1`
- Server-only secret: `OPENROUTER_API_KEY` (never `NEXT_PUBLIC_*`).
- Model from `OPENROUTER_MODEL` (default e.g. `anthropic/claude-sonnet-4-5`).
- Use the official OpenAI Python client pointed at OpenRouter; return **strict JSON** from generation endpoints and validate with Pydantic.

## API surface (target)

- `POST /api/topics`, `GET /api/topics`
- `POST /api/topics/{id}/generate`, `GET /api/topics/{id}/cards`
- `GET /api/review`, `POST /api/answers`, `GET /api/progress`

Bootstrap ships with `GET /api/health` only — extend in `backend/main.py` (split routers when it grows).

## SM-2 (simplified)

- Fields: `ease_factor` (initial ~2.5), `interval_days`, `next_review_at`.
- Correct → increase interval; incorrect → reset interval (~1 day), lower ease slightly if you extend the algorithm.

## Frontend

- **shadcn/ui** + Tailwind v4; config in `frontend/components.json`.
- Prefer semantic tokens (`bg-background`, `text-muted-foreground`) and `cn()` from `@/lib/utils`.
- Add UI primitives with `npx shadcn@latest add …` (match project package manager).

## Deploy

- Compose publishes `3001` (Next) and `8001` (FastAPI). Host Nginx proxies `learner.shanejames.dev` and `/api/` → see `infra/nginx/` and `scripts/vps/`.
