---
name: learner-stack
description: >-
  Guides implementation of the Learner app: Feynman explain-first review with
  OpenRouter grading; three card types (concept, vocabulary, cloze) with
  front=prompt and back=reference; strict pass gate before SM-2 advances;
  FastAPI routes under /api; PostgreSQL/SQLite; Next.js + shadcn/ui. Use when
  working on Learner, Feynman technique, explanations, spaced repetition,
  SM-2, OpenRouter, or learner API routes.
disable-model-invocation: true
---

# Learner stack

## Deck size

- **New topic / learn**: default **1** practice question unless the user explicitly asks for multiple (e.g. “5 French words”).
- **Add more**: `POST /api/topics/{id}/add` — same rule; use “Add a question” on the deck page.

## Feynman loop

1. Learner sees **prompt** (`cards.front`) — never the reference before submit.
2. Learner submits explanation → `POST /api/explanations`.
3. `grading.py` returns JSON: `passed`, `score`, `gaps`, `feedback`.
4. Backend enforces pass: `score >= FEYNMAN_PASS_SCORE` (default 7) and `gaps` empty.
5. SM-2 updates with `correct=passed` only — no manual bypass.

## Card types

| Type | front (prompt) | back (reference) |
|------|----------------|------------------|
| `concept` | “Explain …” | Canonical explanation |
| `vocabulary` | Explain word in context | Meaning, etymology, hook |
| `cloze` | Explain blank + idea | Full sentence + why |

`memory_hook` optional, mainly vocabulary. Generation in `generation.py` must follow these semantics.

## OpenRouter

- Base URL: `https://openrouter.ai/api/v1`
- Server-only: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`
- Used for **generation** and **grading** — never `NEXT_PUBLIC_*`
- Strict JSON + Pydantic validation

## Tags

- Max **3 tags per deck**; unique per user on normalized name.
- AI returns 1–3 tags in `interpret_learning_intent` on create; merged on reuse (cap 3).
- **Semantic reuse**: `tag_match.py` + existing catalog in prompts; `get_or_create_tag` won't duplicate French / french / French language.
- `POST /api/tags/backfill` — AI-tag untagged decks (Decks page button).
- `GET/POST/PATCH/DELETE /api/tags`; `PUT /api/topics/{id}/tags` with `{ tag_ids }`.
- `GET /api/topics?tag_id=` or `?untagged=true` to filter decks.

## API surface

- `POST /api/topics`, `GET /api/topics`, `GET /api/topics/{id}`, `GET /api/topics/{id}/cards`
- `POST /api/topics/{id}/generate`
- `GET /api/review` — `ReviewItem` with `prompt` only (no `back`)
- `POST /api/explanations` — grade, persist `Explanation`, SM-2
- `GET /api/progress` — includes `explanations_total`, `explanations_passed`
- `POST /api/answers` — **410 deprecated**

## SM-2 (simplified)

- `ease_factor`, `interval_days`, `next_review_at` on `card_schedules`
- Pass → longer interval; fail → ~1 day, ease down

## Frontend

- Review page: textarea → submit → feedback/gaps/reference — **no self-grade buttons**
- shadcn/ui + semantic tokens; `npx shadcn@latest add …`

## Deploy

- Compose: `3001` (Next), `8001` (FastAPI). Nginx: `infra/nginx/`, `scripts/vps/`.
