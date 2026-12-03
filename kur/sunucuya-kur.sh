#!/bin/sh
# Yorumdan DM botunu Linux sunucuya kurar (systemd). Root olarak çalıştır: sudo sh kur/sunucuya-kur.sh
# Tekrar çalıştırmak güvenli: .env, ayarlar.json ve veri/ klasörü korunur, sadece kod güncellenir.
# Başka hiçbir servise, güvenlik duvarına ya da SSH ayarına dokunmaz.
set -eu
HEDEF=/opt/yorumdan-dm-botu
SERVIS=yorumdan-dm-botu
KAYNAK=$(cd "$(dirname "$0")/.." && pwd)

[ "$(id -u)" -eq 0 ] || { echo "Root olarak çalıştır (sudo)."; exit 1; }
command -v node >/dev/null || { echo "Node.js gerekli (18 veya üstü)."; exit 1; }
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' || { echo "Node.js 18 veya üstü gerekli."; exit 1; }

id dmbot >/dev/null 2>&1 || useradd --system --no-create-home --home-dir "$HEDEF" --shell /usr/sbin/nologin dmbot
mkdir -p "$HEDEF/veri"
rm -rf "$HEDEF/src" "$HEDEF/bin"
cp -r "$KAYNAK/src" "$KAYNAK/bin" "$HEDEF/"
cp "$KAYNAK/package.json" "$KAYNAK/ayarlar.ornek.json" "$KAYNAK/.env.ornek" "$HEDEF/"
[ -f "$HEDEF/ayarlar.json" ] || cp "$KAYNAK/ayarlar.ornek.json" "$HEDEF/ayarlar.json"
[ -f "$HEDEF/.env" ] || cp "$KAYNAK/.env.ornek" "$HEDEF/.env"

chown -R root:dmbot "$HEDEF"
chmod 750 "$HEDEF"
chmod 640 "$HEDEF/.env" "$HEDEF/ayarlar.json"
chown -R dmbot:dmbot "$HEDEF/veri"
chmod 700 "$HEDEF/veri"

install -m 644 "$KAYNAK/kur/$SERVIS.service" "/etc/systemd/system/$SERVIS.service"
systemctl daemon-reload

if grep -q '^IG_KULLANICI_ID=.' "$HEDEF/.env" && grep -q '^UYGULAMA_SIRRI=.' "$HEDEF/.env" && grep -q '^DOGRULAMA_KELIMESI=.' "$HEDEF/.env"; then
  systemctl enable "$SERVIS" >/dev/null 2>&1
  systemctl restart "$SERVIS"
  sleep 2
  systemctl --no-pager --lines=5 status "$SERVIS" || true
  echo "Sağlık: $(curl -s 127.0.0.1:8790/saglik || echo 'cevap yok')"
else
  echo "Kod kuruldu. Şimdi $HEDEF/.env dosyasını doldur, sonra bu betiği yeniden çalıştır."
fi
echo "Durdurmak için: touch $HEDEF/veri/KAPALI   (devam: rm $HEDEF/veri/KAPALI)"
echo "Internete açmak için örnek (Tailscale Funnel): tailscale funnel --bg --set-path /ig http://127.0.0.1:8790"
