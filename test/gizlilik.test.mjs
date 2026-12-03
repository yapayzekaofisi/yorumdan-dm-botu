// Herkese açık depoda kişisel ya da gizli bilgi kalmasın: e-posta, kişisel yol, sunucu adresi,
// erişim anahtarı. Yeni dosya eklendikçe kendiliğinden taranır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ATLA = new Set(['.git', 'node_modules', 'veri']);
const METIN = /\.(m?js|cjs|json|md|txt|sh|service|ya?ml|ornek|gitignore)$|^LICENSE$/i;

function dosyalar(klasor) {
  const sonuc = [];
  for (const g of fs.readdirSync(klasor, { withFileTypes: true })) {
    if (ATLA.has(g.name)) continue;
    const y = path.join(klasor, g.name);
    if (g.isDirectory()) sonuc.push(...dosyalar(y));
    else if (METIN.test(g.name)) sonuc.push(y);
  }
  return sonuc;
}

const KURALLAR = [
  ['e-posta', /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, m => /noreply@anthropic\.com|users\.noreply\.github\.com/.test(m)],
  ['Windows kullanıcı yolu', /[A-Z]:[\\/]+Users[\\/]+/i],
  ['Linux ev klasörü', /\/home\/[a-z]/i],
  ['IP adresi', /\b(?:\d{1,3}\.){3}\d{1,3}\b/, m => ['127.0.0.1', '0.0.0.0'].includes(m)],
  ['sunucu bilgisi', /bluehost|tailnet|\.ts\.net|ko[çc] ?deco|kocdeco/i],
  ['kişi ya da başka proje adı', /ensar|eyüp|eyup|poyraz|snack|balonbot|hafız/i],
  ['Instagram ya da Meta erişim anahtarı', /\b(?:IGAA|IGQV|EAA)[A-Za-z0-9_-]{20,}/],
  ['.env değeri dolu', /^(IG_ERISIM_ANAHTARI|UYGULAMA_SIRRI|DOGRULAMA_KELIMESI)=\S+/m],
];

test('depoda kişisel ya da gizli bilgi yok', () => {
  const bulunan = [];
  for (const d of dosyalar(KOK)) {
    const goreli = path.relative(KOK, d).replaceAll('\\', '/');
    if (goreli === 'test/gizlilik.test.mjs') continue;
    const metin = fs.readFileSync(d, 'utf8');
    for (const [ad, desen, izin] of KURALLAR) {
      const g = new RegExp(desen.source, desen.flags.includes('g') ? desen.flags : desen.flags + 'g');
      for (const m of metin.matchAll(g)) {
        if (izin?.(m[0])) continue;
        bulunan.push(`${goreli}: ${ad}: "${m[0]}"`);
      }
    }
  }
  assert.deepEqual(bulunan, []);
});

test('.env, veri klasörü ve kişisel ayar dosyası git dışında', () => {
  const yoksay = fs.readFileSync(path.join(KOK, '.gitignore'), 'utf8').split(/\r?\n/);
  for (const s of ['.env', 'veri/', 'ayarlar.json']) assert.ok(yoksay.includes(s), s);
});
