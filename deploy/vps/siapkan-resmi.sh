#!/usr/bin/env bash
# Menyiapkan web di VPS untuk pemakaian resmi (dipanggil oleh "Siapkan Web Resmi.bat").
# Data dicadangkan dulu ke /var/backups/lantara; server otomatis dinyalakan lagi walau ada galat.
set -euo pipefail
APP=/opt/lantara; B=/var/backups/lantara; T="$(date +%Y%m%d-%H%M%S)"
[ "$(id -u)" = 0 ] || { echo "Jalankan dengan sudo."; exit 1; }
SRC="$(cd "$(dirname "$0")" && pwd)/siapkan-resmi.js"
[ -f "$SRC" ] || { echo "siapkan-resmi.js tidak ditemukan"; exit 1; }
install -m 644 -o lantara -g lantara "$SRC" "$APP/scripts/siapkan-resmi.js"
trap 'systemctl start lantara' EXIT
systemctl stop lantara
mkdir -p "$B"
tar -czf "$B/data-sebelum-resmi-$T.tar.gz" -C "$APP" data
echo "Cadangan data: $B/data-sebelum-resmi-$T.tar.gz"
sudo -u lantara env DATA_DIR="$APP/data" node --disable-warning=ExperimentalWarning "$APP/scripts/siapkan-resmi.js"
systemctl start lantara
trap - EXIT
for _ in $(seq 1 20); do [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/)" = 200 ] && break; sleep 1; done
echo "Server: $(systemctl is-active lantara) · mode publik: $(curl -s http://127.0.0.1:3000/api/info | grep -o '"mode":"[a-z]*"')"
