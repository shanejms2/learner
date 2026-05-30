#!/usr/bin/env bash
# Per-site JSON access logs + Cloudflare real client IP. Run on the VPS with sudo.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

cp "$ROOT/infra/nginx/cloudflare-real-ip.conf" /etc/nginx/conf.d/cloudflare-real-ip.conf
cp "$ROOT/infra/nginx/log-formats.conf" /etc/nginx/conf.d/log-formats.conf
cp "$ROOT/infra/nginx/learner.shanejames.dev.conf" /etc/nginx/sites-enabled/learner.shanejames.dev.conf

touch /var/log/nginx/learner.access.log /var/log/nginx/learner.error.log
chown www-data:adm /var/log/nginx/learner.access.log /var/log/nginx/learner.error.log
chmod 640 /var/log/nginx/learner.access.log /var/log/nginx/learner.error.log

nginx -t
systemctl reload nginx

echo "Done. learner access log: /var/log/nginx/learner.access.log"
echo "Restart Promtail in observability: cd ~/projects/observability && docker compose restart promtail"
