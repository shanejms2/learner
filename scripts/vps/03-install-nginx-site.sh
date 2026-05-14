#!/usr/bin/env bash
# Copy Nginx site for Learner (HTTP — Certbot adds HTTPS). Run: sudo bash scripts/vps/03-install-nginx-site.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
install -d /var/www/html
cp "$ROOT/infra/nginx/learner.shanejames.dev.conf" /etc/nginx/sites-available/learner.shanejames.dev.conf
ln -sf /etc/nginx/sites-available/learner.shanejames.dev.conf /etc/nginx/sites-enabled/learner.shanejames.dev.conf
nginx -t
systemctl reload nginx
echo "Nginx site installed. Ensure DNS A/AAAA for learner.shanejames.dev → this host, then:"
echo "  sudo certbot --nginx -d learner.shanejames.dev"
