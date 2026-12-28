#!/usr/bin/env bash
# =====================================================================
#  Pemasang Laga Nalar Lantara (CBT LKPT 2026) untuk VPS Ubuntu 22.04/24.04
#  Dijalankan otomatis oleh "Pindah ke VPS.bat" dari laptop panitia.
#  Manual : sudo bash pasang.sh <domain|-> [paket.tar.gz]
#    domain : mis. lkptunhas.my.id   (pakai "-" kalau belum punya domain)
#    paket  : arsip web dari laptop  (default: ~/lantara-paket.tar.gz)
#  Aman diulang (juga untuk memperbarui kode). Data lama di VPS selalu
#  dicadangkan dulu ke /var/backups/lantara sebelum diganti.
# =====================================================================
set -euo pipefail

DOMAIN="${1:--}"; [ "$DOMAIN" = "-" ] && DOMAIN=""
PAKET="${2:-$HOME/lantara-paket.tar.gz}"
APP="${APP_DIR:-/opt/lantara}"
CADANGAN="${CADANGAN_DIR:-/var/backups/lantara}"
UJI="${UJI:-0}"            # 1 = hanya uji ekstraksi kode/data (tanpa apt/systemd)
export DEBIAN_FRONTEND=noninteractive
STAMP="$(date +%Y%m%d-%H%M%S)"

info()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
gagal() { printf '\n\033[1;31mGAGAL: %s\033[0m\n' "$*" >&2; exit 1; }
node_ok() { node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' 2>/dev/null; }

[ "$(id -u)" = 0 ] || [ "$UJI" = 1 ] || gagal "jalankan sebagai root (sudo bash pasang.sh ...)"
[ -f "$PAKET" ] || gagal "paket $PAKET tidak ditemukan"
DOMAIN="$(printf '%s' "$DOMAIN" | tr 'A-Z' 'a-z' | sed -e 's#^https\{0,1\}://##' -e 's#/.*$##' -e 's/^www\.//')"

siapkan_sistem() {
  info "Zona waktu WITA (Asia/Makassar)"
  timedatectl set-timezone Asia/Makassar 2>/dev/null || ln -sf /usr/share/zoneinfo/Asia/Makassar /etc/localtime

  info "Memasang paket dasar"
  if command -v curl >/dev/null && command -v gpg >/dev/null && command -v ufw >/dev/null && command -v sqlite3 >/dev/null; then
    info "Paket dasar sudah terpasang, dilewati"
  else
    apt-get update -y || info "apt-get update sebagian gagal (mirror Ubuntu), lanjut dengan indeks lama"
    apt-get install -y curl ca-certificates gnupg ufw sqlite3 tar \
      debian-keyring debian-archive-keyring apt-transport-https
  fi

  local ram; ram="$(free -m | awk '/^Mem:/{print $2}')"
  if [ "${ram:-0}" -lt 1900 ] && [ -z "$(swapon --show --noheadings)" ]; then
    info "RAM ${ram} MB: menambah swap 1 GB"
    fallocate -l 1G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=1024
    chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi

  if ! node_ok; then
    info "Memasang Node.js 22"
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y nodejs
  fi
  node_ok || gagal "Node.js minimal 22.13 tidak terpasang"

  if ! command -v caddy >/dev/null; then
    info "Memasang Caddy (HTTPS otomatis)"
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key \
      | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt \
      -o /etc/apt/sources.list.d/caddy-stable.list
    chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -y && apt-get install -y caddy
  fi
  id lantara >/dev/null 2>&1 || useradd --system --home-dir "$APP" --shell /usr/sbin/nologin lantara
}

pasang_aplikasi() {
  info "Menyiapkan kode web"
  local tmp; tmp="$(mktemp -d)"
  tar -xzf "$PAKET" -C "$tmp"
  [ -f "$tmp/server.js" ] || gagal "paket tidak berisi server.js"
  mkdir -p "$APP" "$CADANGAN"
  if [ "$UJI" != 1 ]; then systemctl stop lantara 2>/dev/null || true; fi

  if [ -d "$APP/data" ] && [ -n "$(ls -A "$APP/data" 2>/dev/null)" ]; then
    info "Mencadangkan data lama -> $CADANGAN/data-sebelum-$STAMP.tar.gz"
    tar -czf "$CADANGAN/data-sebelum-$STAMP.tar.gz" -C "$APP" data
  fi
  if [ -f "$tmp/data/lantara.db" ]; then
    info "Memakai data dari laptop (peserta, nilai, berkas)"
    rm -rf "$APP/data"
  else
    info "Paket tanpa data: data di VPS dipertahankan"
    rm -rf "$tmp/data"
  fi
  find "$APP" -mindepth 1 -maxdepth 1 ! -name data -exec rm -rf {} +
  cp -a "$tmp/." "$APP/"
  rm -rf "$tmp"
  mkdir -p "$APP/data"
  rm -f "$APP"/*.bat
  if [ "$UJI" != 1 ]; then chown -R lantara:lantara "$APP"; fi
}

pasang_layanan() {
  info "Layanan otomatis (menyala sendiri saat VPS restart)"
  cat > /etc/systemd/system/lantara.service <<EOF
[Unit]
Description=Laga Nalar Lantara (CBT LKPT 2026)
After=network.target

[Service]
Type=simple
User=lantara
WorkingDirectory=$APP
Environment=PORT=3000 HOST=127.0.0.1 TZ=Asia/Makassar
ExecStart=$(command -v node) --disable-warning=ExperimentalWarning server.js
Restart=always
RestartSec=2
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable lantara >/dev/null 2>&1
  systemctl restart lantara

  info "Alamat web (Caddy + HTTPS)"
  local situs=":80"; [ -n "$DOMAIN" ] && situs="$DOMAIN"
  cat > /etc/caddy/Caddyfile <<EOF
# Dibuat oleh pasang.sh. Caddy memasang HTTPS otomatis (Let's Encrypt).
$situs {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000 {
		header_up -Cf-Connecting-Ip
		flush_interval -1
	}
}
EOF
  if [ -n "$DOMAIN" ]; then
    cat >> /etc/caddy/Caddyfile <<EOF

# www.$DOMAIN dialihkan ke alamat utama
www.$DOMAIN {
	redir https://$DOMAIN{uri} permanent
}
EOF
  fi
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 \
    || gagal "konfigurasi Caddy tidak valid"
  systemctl enable caddy >/dev/null 2>&1
  systemctl restart caddy
}

pasang_firewall() {
  info "Firewall: hanya SSH, HTTP, HTTPS"
  local p
  for p in 22 $(grep -hE '^[[:space:]]*Port[[:space:]]+[0-9]+' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf 2>/dev/null | awk '{print $2}') \
           $(ss -Htlnp 2>/dev/null | awk '/sshd/{n=split($4,a,":");print a[n]}'); do
    ufw allow "$p/tcp" >/dev/null
  done
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
}

pasang_cadangan() {
  info "Cadangan otomatis tiap 6 jam -> $CADANGAN"
  cat > /usr/local/bin/lantara-cadangan <<EOF
#!/bin/sh
# Cadangan database (aman walau server menyala) + salinan berkas unggahan
set -e
D="$CADANGAN"; T=\$(date +%Y%m%d-%H%M)
mkdir -p "\$D/db" "\$D/berkas"
sqlite3 "$APP/data/lantara.db" ".backup '\$D/db/lantara-\$T.db'"
if [ -d "$APP/data/berkas" ]; then cp -a -u "$APP/data/berkas/." "\$D/berkas/"; fi
find "\$D/db" -name 'lantara-*.db' -mtime +7 -delete
EOF
  chmod 755 /usr/local/bin/lantara-cadangan
  echo "0 */6 * * * root /usr/local/bin/lantara-cadangan >/dev/null 2>&1" > /etc/cron.d/lantara-cadangan
  /usr/local/bin/lantara-cadangan || true
}

periksa() {
  info "Memeriksa"
  local _ kode=000
  for _ in $(seq 1 30); do
    kode="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/ || true)"
    [ "$kode" = 200 ] && break; sleep 1
  done
  [ "$kode" = 200 ] || { journalctl -u lantara -n 40 --no-pager || true; gagal "server web tidak menyala (kode $kode)"; }
  local ip dnsip
  ip="$(curl -4 -s --max-time 5 https://api.ipify.org || true)"; [ -n "$ip" ] || ip="$(hostname -I | awk '{print $1}')"
  echo
  echo "============================================================"
  echo "  WEB LAGA NALAR LANTARA SUDAH BERJALAN DI VPS"
  if [ -n "$DOMAIN" ]; then
    echo "  Peserta : https://$DOMAIN"
    echo "  Panitia : https://$DOMAIN/panitia"
    dnsip="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)"
    if [ "$dnsip" != "$ip" ]; then
      echo "  CATATAN : domain belum mengarah ke VPS ini (DNS: ${dnsip:-belum ada}, VPS: $ip)."
      echo "            Isi A record  $DOMAIN -> $ip . HTTPS aktif sendiri setelah DNS benar."
    fi
  else
    echo "  Sementara : http://$ip   (HTTPS aktif setelah domain dipasang)"
  fi
  if [ -f "$APP/data/KATA-SANDI-PANITIA.txt" ]; then echo "  Sandi panitia: $APP/data/KATA-SANDI-PANITIA.txt"; fi
  echo "  Cadangan otomatis tiap 6 jam: $CADANGAN"
  echo "============================================================"
}

if [ "$UJI" = 1 ]; then pasang_aplikasi; info "UJI selesai: kode di $APP"; exit 0; fi
siapkan_sistem
pasang_aplikasi
pasang_layanan
pasang_firewall
pasang_cadangan
periksa
