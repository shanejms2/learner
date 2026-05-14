#!/usr/bin/env bash
# Install Docker Engine + Compose plugin (Ubuntu 24.04+). Run: sudo bash scripts/vps/01-install-docker.sh
set -euo pipefail

apt-get update -qq
apt-get install -y ca-certificates curl gnupg

install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc

. /etc/os-release
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME:-noble} stable" \
  > /etc/apt/sources.list.d/docker.list

apt-get update -qq
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

DEFAULT_USER="${SUDO_USER:-${USER:-shane}}"
if id "$DEFAULT_USER" &>/dev/null; then
  usermod -aG docker "$DEFAULT_USER"
  echo "Added $DEFAULT_USER to docker group. Log out and back in (or reboot), then run: docker run --rm hello-world"
else
  echo "User $DEFAULT_USER not found; add manually: usermod -aG docker <user>"
fi

docker --version
docker compose version
