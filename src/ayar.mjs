// Ayar dosyasını bot açılmadan denetler. Hata varsa bot çalışmaz ve neyin yanlış olduğunu yazar.
import { kelimeVarMi } from './metin.mjs';

const MESAJLAR = ['yanitIste', 'takipIste', 'henuzTakipYok', 'takipTesekkur', 'dugmeGonder', 'dugmeTakipEttim'];
const SINIRLAR = ['hatirlatmaEnFazla', 'kisiGunlukGonderim', 'saatlikIslem'];
const dolu = s => typeof s === 'string' && s.trim().length > 0;

export function ayarDogrula(a) {
  const h = [];
  if (!dolu(a?.hesapAdi)) h.push('hesapAdi boş');
  if (!Array.isArray(a?.kurallar) || !a.kurallar.length) {
    h.push('en az bir kural gerekli (kurallar)');
  } else {
    const adlar = new Set();
    for (const [i, k] of a.kurallar.entries()) {
      const ad = dolu(k?.ad) ? k.ad : `#${i + 1}`;
      if (!dolu(k?.ad)) h.push(`kural ${ad}: ad boş`);
      else if (adlar.has(k.ad)) h.push(`kural ${ad}: aynı adla iki kural var`);
      adlar.add(k?.ad);
      if (!Array.isArray(k?.kelimeler) || !k.kelimeler.some(dolu)) h.push(`kural ${ad}: kelimeler boş`);
      if (!dolu(k?.mesaj)) h.push(`kural ${ad}: mesaj boş`);
      else if ([...k.mesaj].length > 1000) h.push(`kural ${ad}: mesaj 1000 karakterden uzun`);
    }
  }
  for (const m of MESAJLAR) if (!dolu(a?.mesajlar?.[m])) h.push(`mesajlar.${m} boş`);
  for (const d of ['dugmeGonder', 'dugmeTakipEttim']) {
    if (dolu(a?.mesajlar?.[d]) && [...a.mesajlar[d]].length > 20) h.push(`mesajlar.${d} 20 karakteri geçiyor (Instagram sınırı)`);
  }
  for (const s of SINIRLAR) if (!(Number.isInteger(a?.sinirlar?.[s]) && a.sinirlar[s] > 0)) h.push(`sinirlar.${s} pozitif tam sayı olmalı`);
  if (!['gonder', 'bekle'].includes(a?.takipKontrolHatasinda)) h.push('takipKontrolHatasinda "gonder" ya da "bekle" olmalı');
  if (!Array.isArray(a?.yoklamaDakikalari) || !a.yoklamaDakikalari.length || a.yoklamaDakikalari.some(d => !(d > 0))) {
    h.push('yoklamaDakikalari pozitif sayılardan oluşan bir liste olmalı');
  }
  const kelimeler = (a?.kurallar ?? []).flatMap(k => k?.kelimeler ?? []).filter(dolu);
  for (const c of a?.herkeseAcikCevaplar ?? []) {
    if (kelimeVarMi(c, kelimeler)) h.push(`herkeseAcikCevaplar: "${c}" bir anahtar kelime içeriyor, bot kendini tetikleyebilir`);
  }
  return h;
}

export function envCoz(metin) {
  const sonuc = {};
  for (const satir of String(metin).split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(satir);
    if (!m || satir.trim().startsWith('#')) continue;
    let deger = m[2];
    if (/^(['"]).*\1$/.test(deger)) deger = deger.slice(1, -1);
    sonuc[m[1]] = deger;
  }
  return sonuc;
}
