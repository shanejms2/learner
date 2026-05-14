# AGENTS.md — Learner

Learner is an AI-assisted spaced-repetition app: **Next.js 15 (App Router) + shadcn/ui** in `frontend/`, **FastAPI** in `backend/`, **PostgreSQL 16** via Docker Compose.

## Commands

- Local UI: `cd frontend && npm run dev` → http://localhost:3000  
- Local API (without Docker): `cd backend && pip install -r requirements.txt && uvicorn main:app --reload --port 8000`  
- Full stack: copy `.env.example` to `.env`, set `POSTGRES_PASSWORD`, then from repo root: `docker compose up --build`

## shadcn

Add components from `frontend/`: `npx shadcn@latest add card` (use pnpm/bun if the project does).

## Production host

Deploy path on VPS: `/projects/learner` (or your chosen directory). Install Docker + Nginx + TLS using `scripts/vps/` (run with `sudo`). Nginx site template: `infra/nginx/learner.shanejames.dev.conf`. Backups: `docs/BACKUPS.md`.

## Project skill

See `.cursor/skills/learner-stack/SKILL.md` for card types, API targets, OpenRouter, and SM-2 expectations.
