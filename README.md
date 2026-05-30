# Learner

**Feynman-first** learning: explain concepts in your own words, get AI-graded feedback on gaps, then spaced repetition (SM-2) only advances when you pass. Supports concept, vocabulary, and cloze topics via FastAPI, PostgreSQL (Docker Compose), OpenRouter, and a **Next.js + shadcn/ui** frontend.

For a quick local API without Docker, the backend defaults to **SQLite** (`backend/learner.db`) when `DATABASE_URL` is unset.

## Quick start (local)

```bash
cp .env.example .env   # set POSTGRES_PASSWORD (and later OPENROUTER_API_KEY)
docker compose up --build
```

| Service | URL |
|---------|-----|
| App | http://localhost:3001 |
| API | http://localhost:8001/api/health |

### Environment

| Variable | Local | Production (`.env` on VPS) |
|----------|-------|----------------------------|
| `POSTGRES_PASSWORD` | required | required |
| `OPENROUTER_API_KEY` | for generation + grading | server-only, never `NEXT_PUBLIC_*` |
| `FEYNMAN_PASS_SCORE` | optional (default `7`) | min score 0–10 to pass an explanation |
| `NEXT_PUBLIC_API_BASE` | unset → `http://127.0.0.1:8001` at build | empty → browser uses same-origin `/api` via Nginx |
| `RESEND_API_KEY` / `EMAIL_FROM` | optional; use `EMAIL_DEV_LOG=true` | verified domain + from-address for magic links |
| `AUTH_SECRET` | required for auth | long random string |
| `MAGIC_LINK_BASE_URL` | `http://127.0.0.1:3001/auth/verify` | `https://learner.yourdomain.com/auth/verify` |
| `CORS_ORIGINS` | localhost defaults | your public app origin(s), comma-separated |
| `LEGACY_OWNER_EMAIL` | leave empty | set once if migrating pre-auth topics to your account |
| `COOKIE_SECURE` | `false` for plain HTTP local | `true` behind HTTPS |

Rebuild the frontend after changing `NEXT_PUBLIC_API_BASE`:

```bash
docker compose build --no-cache frontend && docker compose up -d frontend
```

## Local API without Docker (SQLite + uv)

```bash
./scripts/setup-python.sh
cd backend && .venv/bin/uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

With `DATABASE_URL` unset, the API uses **`backend/learner.db`**. Docker Compose sets `DATABASE_URL` for PostgreSQL; production should keep Postgres.

### Feynman review flow

1. Open **Review** — each due card shows an **explain prompt** (reference is hidden).
2. Write your explanation (min 40 characters) and **Submit for review**.
3. OpenRouter grades against the reference; **SM-2 only advances on pass** (`FEYNMAN_PASS_SCORE`, default 7, no gaps).
4. See feedback, gaps, and reference; failed cards return sooner.

API: `POST /api/explanations` (replaces deprecated `POST /api/answers`). After schema changes, dev SQLite DBs may need `rm backend/learner.db` and a restart.

### Verify install

```bash
# Local API must be running, or script runs in-process checks only:
./scripts/setup-python.sh
cd backend && .venv/bin/uvicorn main:app --reload --host 127.0.0.1 --port 8000
# another terminal:
./scripts/verify-feynman.sh
```

Set `OPENROUTER_API_KEY` in `.env` for real generation and grading (without it, `/api/explanations` returns 503).

## VPS bootstrap (sudo required)

Run from this directory on the server:

```bash
sudo bash scripts/vps/01-install-docker.sh   # then log out/in or: newgrp docker
sudo bash scripts/vps/02-install-nginx-certbot.sh
sudo bash scripts/vps/03-install-nginx-site.sh
sudo certbot --nginx -d learner.shanejames.dev
```

Site template: `infra/nginx/learner.shanejames.dev.conf` (TLS blocks match what Certbot expects).

### JSON access logs + real visitor IP (recommended)

Enables `/var/log/nginx/learner.access.log` and Cloudflare `CF-Connecting-IP` trust for Grafana:

```bash
sudo bash scripts/vps/04-nginx-access-logs.sh
cd ~/projects/observability && docker compose restart promtail
```

### Production URLs

| | |
|--|--|
| App | https://learner.shanejames.dev |
| Health | https://learner.shanejames.dev/api/health |
| Logs / dashboards | https://logs.shanejames.dev (see [../observability/README.md](../observability/README.md)) |

### Deploy / update

```bash
cd ~/projects/learner
git pull   # if applicable
docker compose up -d --build
sudo nginx -t && sudo systemctl reload nginx
```

## Logs

- **Docker:** `docker compose logs -f backend` (or `frontend`, `db`)
- **Nginx (host):** `/var/log/nginx/learner.access.log` after `04-nginx-access-logs.sh`, else filter `access.log` for `learner.shanejames.dev`
- **Grafana:** [Learner — Web traffic](https://logs.shanejames.dev/d/learner-web-traffic/learner-web-traffic) and [Learner VPS](https://logs.shanejames.dev/d/learner-vps/learner-vps) dashboards

## Docs

- [docs/BACKUPS.md](docs/BACKUPS.md) — logical backups and off-site copy
- [AGENTS.md](AGENTS.md) — agent / contributor index

## License

[MIT](LICENSE)
