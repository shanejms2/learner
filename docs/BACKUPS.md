# PostgreSQL backups (Learner)

## One-off logical backup

Run on the host while the stack is up (password from `.env`):

```bash
cd /path/to/learner
source .env
docker compose exec -T db pg_dump -U postgres learner | gzip -9 > "learner-$(date -u +%Y%m%dT%H%MZ).sql.gz"
```

## Nightly cron (same machine)

1. Save a root-only script, e.g. `/root/backup-learner.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
cd /home/shane/projects/learner
/usr/bin/docker compose exec -T db pg_dump -U postgres learner | gzip -9 > "/var/backups/learner-$(date -u +%Y%m%dT%H%MZ).sql.gz"
find /var/backups -name 'learner-*.sql.gz' -mtime +14 -delete
```

2. `chmod 700 /root/backup-learner.sh` and add crontab: `17 3 * * * /root/backup-learner.sh`

## Off-site copy

Sync `/var/backups/` to Hetzner Storage Box, S3-compatible object storage, or another region using `rsync`/`rclone` on a second timer after the dump succeeds.

## Restore drill

1. Stop app containers (or use a new DB volume for practice).
2. `gunzip -c backup.sql.gz | docker compose exec -T db psql -U postgres -d learner`
