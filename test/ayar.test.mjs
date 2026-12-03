import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ayarDogrula, envCoz } from '../src/ayar.mjs';

const ORNEK = JSON.parse(fs.readFileSync(new URL('../ayarlar.ornek.json', import.meta.url), 'utf8'));
const kopya = () => structuredClone(ORNEK);

test('örnek ayarlar geçerlidir', () => {
  assert.deepEqual(ayarDogrula(ORNEK), []);
});

test('kural yoksa hata verir', () => {
  const a = kopya();
  a.kurallar = [];
  assert.ok(ayarDogrula(a).some(h => /kural/.test(h)));
});

test('mesajı eksik kuralı adıyla bildirir', () => {
  const a = kopya();
  delete a.kurallar[0].mesaj;
  assert.ok(ayarDogrula(a).some(h => h.includes('kilavuz') && h.includes('mesaj')));
});

test('aynı adlı iki kural hata verir', () => {
  const a = kopya();
  a.kurallar.push({ ...a.kurallar[0] });
  assert.ok(ayarDogrula(a).some(h => /aynı ad/.test(h)));
});

test('20 karakterden uzun düğme yazısı hata verir', () => {
  const a = kopya();
  a.mesajlar.dugmeGonder = 'Bu düğme yazısı yirmi karakterden uzun';
  assert.ok(ayarDogrula(a).some(h => /dugmeGonder/.test(h)));
});

test('anahtar kelime içeren herkese açık cevap hata verir (bot kendini tetiklemesin)', () => {
  const a = kopya();
  a.herkeseAcikCevaplar = ['Kılavuzu DM\'den gönderdim'];
  assert.ok(ayarDogrula(a).some(h => /herkeseAcikCevaplar/.test(h)));
});

test('eksik mesaj metni ve sınır hata verir', () => {
  const a = kopya();
  delete a.mesajlar.takipIste;
  a.sinirlar.saatlikIslem = 0;
  const h = ayarDogrula(a);
  assert.ok(h.some(x => /takipIste/.test(x)));
  assert.ok(h.some(x => /saatlikIslem/.test(x)));
});

test('.env metnini çözer: yorum ve boş satır atlanır, tırnak kaldırılır', () => {
  assert.deepEqual(envCoz('# yorum\n\nA=1\nB="iki kelime"\nC=\'uc\'\n  D = dort \nbozuk satir\n'), { A: '1', B: 'iki kelime', C: 'uc', D: 'dort' });
});
