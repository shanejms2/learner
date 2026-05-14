#!/usr/bin/env bash
# Install Nginx + Certbot. Run: sudo bash scripts/vps/02-install-nginx-certbot.sh
set -euo pipefail
apt-get update -qq
apt-get install -y nginx certbot python3-certbot-nginx
systemctl enable --now nginx
nginx -v
certbot --version
