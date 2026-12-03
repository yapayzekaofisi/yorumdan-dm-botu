// Metin eşleştirme: yapay zekâ yok, sabit kurallar var.
// Türkçe harfler sadeleştirilir, kelimenin ekli hali ve tek harflik yazım hatası kabul edilir.

const HARF = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

export function sadelestir(metin) {
  return String(metin ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[ışğüöçâîû]/g, h => HARF[h])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function kelimeler(metin) {
  return sadelestir(metin).split(/[^a-z0-9]+/).filter(Boolean);
}

// İki dize arasındaki en az düzeltme sayısı (Levenshtein), en fazla `sinir`e kadar hesaplanır.
function uzaklik(a, b, sinir = 1) {
  if (Math.abs(a.length - b.length) > sinir) return sinir + 1;
  let onceki = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const satir = [i];
    for (let j = 1; j <= b.length; j++) {
      satir[j] = Math.min(onceki[j] + 1, satir[j - 1] + 1, onceki[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    onceki = satir;
  }
  return onceki[b.length];
}

function kelimeUyar(kelime, aranan) {
  if (kelime.startsWith(aranan)) return true; // ekli hal: kılavuzu, linki
  if (aranan.length < 6) return false; // kısa kelimede yazım hatası kabul edilmez
  for (const boy of [aranan.length - 1, aranan.length, aranan.length + 1]) {
    if (kelime.length >= boy && uzaklik(kelime.slice(0, boy), aranan) <= 1) return true;
  }
  return false;
}

export function kelimeVarMi(metin, arananlar) {
  if (typeof metin !== 'string' || !metin.trim()) return false;
  const sade = arananlar.map(sadelestir);
  return kelimeler(metin).some(k => sade.some(a => kelimeUyar(k, a)));
}

export function metindenKural(metin, kurallar) {
  return kurallar.find(k => kelimeVarMi(metin, k.kelimeler)) ?? null;
}
