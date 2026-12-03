#!/usr/bin/env node
// Botu başlatır: .env ve ayarlar.json okunur, web sunucusu 127.0.0.1'de açılır,
// takip yoklaması ve erişim anahtarı yenilemesi zamanlanır.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ayarDogrula, envCoz } from '../src/ayar.mjs';
import { dosyaDeposu } from '../src/depo.mjs';
import { instagramIstemcisi } from '../src/instagram.mjs';
import { motorKur } from '../src/motor.mjs';
import { sunucuKur } from '../src/sunucu.mjs';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envYolu = path.join(KOK, '.env');
if (fs.existsSync(envYolu)) {
  for (const [k, v] of Object.entries(envCoz(fs.readFileSync(envYolu, 'utf8')))) if (process.env[k] === undefined) process.env[k] = v;
}
const E = process.env;
const KURU = E.KURU_CALISMA === '1';
const VERI = E.VERI_KLASORU || path.join(KOK, 'veri');
fs.mkdirSync(VERI, { recursive: true });

const eksik = ['IG_KULLANICI_ID', 'UYGULAMA_SIRRI', 'DOGRULAMA_KELIMESI', ...(KURU ? [] : ['IG_ERISIM_ANAHTARI'])].filter(k => !E[k]);
if (eksik.length) {
  console.error(`Eksik ayar (.env): ${eksik.join(', ')}`);
  process.exit(1);
}

const ayarYolu = fs.existsSync(path.join(KOK, 'ayarlar.json')) ? path.join(KOK, 'ayarlar.json') : path.join(KOK, 'ayarlar.ornek.json');
const ayarlar = JSON.parse(fs.readFileSync(ayarYolu, 'utf8'));
const hatalar = ayarDogrula(ayarlar);
if (hatalar.length) {
  console.error(`Ayar hatası (${path.basename(ayarYolu)}):\n- ${hatalar.join('\n- ')}`);
  process.exit(1);
}

// Günlük: her satır bir JSON. Kişinin kimliği yerine kısa bir izi (özet) yazılır;
// mesaj metni ve kullanıcı adı hiç yazılmaz.
const gunlukYolu = path.join(VERI, 'gunluk.jsonl');
const kisiIzi = id => crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 10);
function gunluk(kayit) {
  const { kisiId, ...geri } = kayit;
  const satir = JSON.stringify({ zaman: new Date().toISOString(), ...(kisiId ? { kisi: kisiIzi(kisiId) } : {}), ...geri });
  console.log(satir);
  try {
    if (fs.existsSync(gunlukYolu) && fs.statSync(gunlukYolu).size > 5_000_000) fs.renameSync(gunlukYolu, `${gunlukYolu}.1`);
    fs.appendFileSync(gunlukYolu, satir + '\n', { mode: 0o600 });
  } catch { /* günlük yazılamasa da bot çalışmaya devam eder */ }
}

// Erişim anahtarı: yenilenmiş olanı veri/anahtar.json'da durur. .env'deki anahtar değişmişse
// (kullanıcı yeni anahtar koyduysa) o kullanılır. Yenileme zamanı dosyada saklanır, yeniden başlatma sıfırlamaz.
const anahtarYolu = path.join(VERI, 'anahtar.json');
const envIzi = E.IG_ERISIM_ANAHTARI ? crypto.createHash('sha256').update(E.IG_ERISIM_ANAHTARI).digest('hex').slice(0, 16) : null;
let anahtarKaydi = null;
try { anahtarKaydi = JSON.parse(fs.readFileSync(anahtarYolu, 'utf8')); } catch { /* ilk açılış */ }
if (!anahtarKaydi?.anahtar || anahtarKaydi.envIzi !== envIzi) {
  anahtarKaydi = { anahtar: E.IG_ERISIM_ANAHTARI, yenilendi: Date.now(), envIzi };
  if (!KURU) fs.writeFileSync(anahtarYolu, JSON.stringify(anahtarKaydi), { mode: 0o600 });
}

const gercekApi = instagramIstemcisi({ igId: E.IG_KULLANICI_ID, anahtar: () => anahtarKaydi.anahtar, surum: E.API_SURUMU || 'v23.0' });
const kuruApi = {
  ozelYanit: async (yorumId, metin) => gunluk({ tur: 'kuru', eylem: 'ozelYanit', yorumId, uzunluk: metin.length }),
  mesajGonder: async (kisiId, metin) => gunluk({ tur: 'kuru', eylem: 'mesaj', kisiId, uzunluk: metin.length }),
  yorumaCevap: async (yorumId) => gunluk({ tur: 'kuru', eylem: 'yorumaCevap', yorumId }),
  profil: async () => ({ kullaniciAdi: null, takipEdiyor: null }),
};

const kapaliMi = () => fs.existsSync(path.join(VERI, 'KAPALI'));
const motor = motorKur({ igId: E.IG_KULLANICI_ID, ayarlar, depo: dosyaDeposu(path.join(VERI, 'durum.json')), api: KURU ? kuruApi : gercekApi, gunluk, kapaliMi });
const sunucu = sunucuKur({
  motor, gunluk,
  dogrulamaKelimesi: E.DOGRULAMA_KELIMESI,
  uygulamaSirri: E.UYGULAMA_SIRRI,
  durumBilgisi: () => ({ kapali: kapaliMi(), kuru: KURU, ...motor.ozet() }),
});

const PORT = Number(E.PORT) || 8790;
sunucu.listen(PORT, '127.0.0.1', () => gunluk({ tur: 'basladi', port: PORT, kuru: KURU, ayar: path.basename(ayarYolu) }));

const zamanlayicilar = [
  setInterval(() => motor.yokla().catch(e => gunluk({ tur: 'hata', yer: 'yokla', hata: e.message })), 30_000),
  setInterval(() => { try { motor.temizle(); } catch (e) { gunluk({ tur: 'hata', yer: 'temizle', hata: e.message }); } }, 6 * 3_600_000),
  setInterval(anahtarYenile, 3_600_000),
];

async function anahtarYenile() {
  if (KURU || Date.now() - anahtarKaydi.yenilendi < 7 * 24 * 3_600_000) return;
  try {
    const { anahtar } = await gercekApi.anahtarYenile();
    anahtarKaydi = { anahtar, yenilendi: Date.now(), envIzi };
    fs.writeFileSync(anahtarYolu, JSON.stringify(anahtarKaydi), { mode: 0o600 });
    gunluk({ tur: 'anahtar-yenilendi' });
  } catch (e) {
    gunluk({ tur: 'hata', yer: 'anahtar-yenile', hata: e.message, kod: e.kod ?? null });
  }
}

for (const sinyal of ['SIGTERM', 'SIGINT']) {
  process.on(sinyal, () => {
    zamanlayicilar.forEach(clearInterval);
    sunucu.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
