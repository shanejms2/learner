#!/usr/bin/env bash
# Fix common VPS bootstrap gaps: docker group, nginx install, learner site.
# Run from repo root: sudo bash scripts/vps/fix-vps-bootstrap.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEPLOY_USER="${SUDO_USER:-shane}"

echo "==> Adding ${DEPLOY_USER} to docker group"
if id "$DEPLOY_USER" &>/dev/null; then
  usermod -aG docker "$DEPLOY_USER"
else
  echo "User ${DEPLOY_USER} not found" >&2
  exit 1
fi

if ! command -v nginx &>/dev/null; then
  echo "==> Installing nginx + certbot"
  bash "$ROOT/scripts/vps/02-install-nginx-certbot.sh"
else
  echo "==> nginx already installed"
  systemctl enable nginx
  systemctl start nginx
fi

echo "==> Installing learner nginx site"
bash "$ROOT/scripts/vps/03-install-nginx-site.sh"

echo ""
echo "Done."
echo "  - ${DEPLOY_USER} is in the docker group (log out/in or run: newgrp docker)"
echo "  - nginx is running with learner.shanejames.dev site (HTTP on port 80)"
echo ""
echo "Next (after DNS A/AAAA for learner.shanejames.dev -> this host):"
echo "  sudo certbot --nginx -d learner.shanejames.dev"
