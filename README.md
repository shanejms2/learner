# Learner

AI-native adaptive flashcards (concept, vocabulary, cloze) with FastAPI, PostgreSQL, OpenRouter, and a **Next.js + shadcn/ui** frontend.

## Quick start

```bash
cp .env.example .env   # set POSTGRES_PASSWORD (and later OPENROUTER_API_KEY)
docker compose up --build
```

- App: http://localhost:3001  
- API: http://localhost:8001/api/health  

## VPS bootstrap (sudo required)

From this directory on the server:

```bash
sudo bash scripts/vps/01-install-docker.sh   # then log out/in for docker group
sudo bash scripts/vps/02-install-nginx-certbot.sh
sudo bash scripts/vps/03-install-nginx-site.sh
sudo certbot --nginx -d learner.shanejames.dev
```

Use `infra/nginx/learner.shanejames.dev.conf` as the HTTP template; Certbot extends it with TLS.

## Docs

- [docs/BACKUPS.md](docs/BACKUPS.md) — logical backups and off-site copy  
- [AGENTS.md](AGENTS.md) — agent / contributor index  

## License

Private / your choice — add a license file when you publish.
