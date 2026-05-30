# AGENTS.md — Learner

Learner is a **Feynman-technique** spaced-repetition app: **Next.js 15 (App Router) + shadcn/ui** in `frontend/`, **FastAPI** in `backend/`, **PostgreSQL 16** via Docker Compose.

## Core loop

Explain → OpenRouter grade → SM-2 schedules only on pass. No client-side “Good/Again”; `POST /api/answers` is deprecated (410). Use `POST /api/explanations` with `{ card_id, text }`.

Card fields: `front` = explain prompt, `back` = reference (hidden in `GET /api/review`).

## Commands

- Local UI: `cd frontend && npm run dev` → http://localhost:3000  
- Local API (no Docker): `./scripts/setup-python.sh` then `cd backend && .venv/bin/uvicorn main:app --reload --host 127.0.0.1 --port 8000` — uses **SQLite** at `backend/learner.db` when `DATABASE_URL` is unset.  
- Full stack: copy `.env.example` to `.env`, set `POSTGRES_PASSWORD` and `OPENROUTER_API_KEY`, then: `docker compose up --build`
- **After any frontend/backend change**, rebuild so Docker serves the new code: `docker compose up -d --build` (images are baked at build time; no live mount).  
  (Compose builds the frontend with `NEXT_PUBLIC_API_BASE=http://127.0.0.1:8001` for local browser → API. Production: empty `NEXT_PUBLIC_API_BASE` for same-origin `/api` via Nginx.)

## shadcn

Add components from `frontend/`: `npx shadcn@latest add card`.

## Production host

Deploy path on VPS: `/projects/learner`. Docker + Nginx + TLS: `scripts/vps/`. Site: `infra/nginx/learner.shanejames.dev.conf`. Backups: `docs/BACKUPS.md`.

## Project skill

See `.cursor/skills/learner-stack/SKILL.md` for Feynman grading, card semantics, API routes, and SM-2.
