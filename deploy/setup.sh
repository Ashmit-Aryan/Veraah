#!/usr/bin/env bash
# Prepares a fresh server (Ubuntu, Debian or Amazon Linux): sudo ./deploy/setup.sh
# Safe to run again, for example after a change in this folder. It never touches your settings or orders.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }

if ! command -v docker >/dev/null; then
  if command -v apt-get >/dev/null; then
    apt-get update -q && apt-get install -yq docker.io curl
  else
    dnf install -yq docker
  fi
fi
systemctl enable --now docker

install -d -m 755 /etc/veraah /etc/veraah/caddy /var/lib/veraah
install -d -m 700 -o 10001 -g 10001 /var/lib/veraah/data /var/lib/veraah/data/backups
install -m 644 caddy/Caddyfile /etc/veraah/caddy/Caddyfile
[ -f /etc/veraah/caddy/shop ] || echo 'reverse_proxy 127.0.0.1:4321' >/etc/veraah/caddy/shop
install -m 755 veraah-deploy /usr/local/sbin/veraah-deploy
install -m 644 veraah-deploy.service veraah-deploy.timer veraah-backup.service veraah-backup.timer /etc/systemd/system/

if [ ! -f /etc/veraah/backend.env ]; then
  # Readable by root and the backend only.
  install -m 640 -o root -g 10001 ../backend/.env.example /etc/veraah/backend.env
  sed -i 's#^SHOP_ORIGINS=.*#SHOP_ORIGINS=https://veraah.in#' /etc/veraah/backend.env
fi

docker rm -f veraah-caddy >/dev/null 2>&1 || true
docker run -d --name veraah-caddy --restart unless-stopped --network host \
  --log-opt max-size=10m --log-opt max-file=3 \
  -v /etc/veraah/caddy:/etc/caddy:ro -v veraah-caddy:/data \
  caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 >/dev/null
systemctl daemon-reload

if ! grep -q '^ADMIN_EMAIL=.' /etc/veraah/backend.env || ! grep -q '^ADMIN_PASSWORD=.' /etc/veraah/backend.env; then
  echo
  echo "Almost done. Fill in ADMIN_EMAIL, ADMIN_PASSWORD and SMTP_URL:"
  echo "  sudo nano /etc/veraah/backend.env"
  echo "Then run this script again."
  exit
fi
systemctl enable --now veraah-deploy.timer veraah-backup.timer
echo "Ready. The newest version goes live within a few minutes. Watch it: journalctl -fu veraah-deploy"
