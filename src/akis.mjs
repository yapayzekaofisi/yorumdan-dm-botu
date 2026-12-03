// Botun bütün kararları burada. Saf işlevler: dışarıya bir şey göndermez, saat ve takip
// bilgisini parametre olarak alır, yapılacak işleri (eylemler) ve kişinin yeni durumunu döndürür.
//
// Kişinin aşamaları:
//   yok               : bot bu kişiyle hiç konuşmadı
//   yanit_bekleniyor  : yoruma özel yanıt gitti, kişinin DM'den bir kez yazması bekleniyor
//   takip_bekleniyor  : kişiden takip etmesi rica edildi; takip görülünce linkler kendiliğinden gider
//   gonderildi        : linkler gönderildi

import { metindenKural } from './metin.mjs';

const DK = 60_000;
const SAAT = 60 * DK;
const PENCERE = 23.5 * SAAT; // Instagram, kişinin son mesajından sonra 24 saat yazmaya izin verir

export function yeniKisi() {
  return { asama: 'yok', kural: null, sonMesaj: null, hatirlatma: 0, gonderimler: [], sonrakiYoklama: null };
}

const adlaKural = (ayarlar, ad) => ayarlar.kurallar.find(k => k.ad === ad) ?? null;
const sablon = (metin, ayarlar) => metin.replaceAll('{hesap}', ayarlar.hesapAdi);
const sonGunGonderimleri = (kisi, simdi) => (kisi.gonderimler ?? []).filter(t => simdi - t < 24 * SAAT);

function yukCoz(yuk) {
  const m = /^(GONDER|TAKIP_ETTIM):(.+)$/.exec(yuk ?? '');
  return m ? { tur: m[1], kural: m[2] } : null;
}

export function kuralBul({ olay, kisi, ayarlar }) {
  if (olay.tur === 'yorum') return metindenKural(olay.metin, ayarlar.kurallar);
  const yuk = yukCoz(olay.yuk);
  if (yuk) return adlaKural(ayarlar, yuk.kural);
  const metinden = metindenKural(olay.metin, ayarlar.kurallar);
  if (metinden) return metinden;
  if (['yanit_bekleniyor', 'takip_bekleniyor'].includes(kisi.asama) && kisi.kural) return adlaKural(ayarlar, kisi.kural);
  return null;
}

function gonderilsinMi(ayarlar, takip) {
  if (!ayarlar.takipSarti || takip === true) return true;
  if (takip === null) return ayarlar.takipKontrolHatasinda !== 'bekle';
  return false;
}

function linkMetni(kural, ayarlar, tesekkur) {
  return tesekkur ? `${ayarlar.mesajlar.takipTesekkur}\n\n${kural.mesaj}` : kural.mesaj;
}

const takipDugmesi = (ayarlar, kural) => [{ baslik: ayarlar.mesajlar.dugmeTakipEttim, yuk: `TAKIP_ETTIM:${kural.ad}` }];
const gonderDugmesi = (ayarlar, kural) => [{ baslik: ayarlar.mesajlar.dugmeGonder, yuk: `GONDER:${kural.ad}` }];

function sonrakiYoklama(sonMesaj, simdi, ayarlar) {
  for (const dk of ayarlar.yoklamaDakikalari) {
    const t = sonMesaj + dk * DK;
    if (t > simdi && t - sonMesaj < PENCERE) return t;
  }
  return null;
}

function gonderildi(kisi, kural, simdi) {
  return { ...kisi, asama: 'gonderildi', kural: kural.ad, hatirlatma: 0, sonrakiYoklama: null, gonderimler: [...sonGunGonderimleri(kisi, simdi), simdi] };
}

// Herkese açık cevap, yorum kimliğinden hep aynı seçilir (tekrar denemede metin değişmez).
function herkeseAcikMetin(ayarlar, yorumId) {
  const liste = ayarlar.herkeseAcikCevaplar ?? [];
  if (!liste.length) return null;
  let h = 0;
  for (const c of String(yorumId)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return liste[h % liste.length];
}

export function yorumKarari({ olay, kisi, ayarlar, simdi, takip }) {
  const kural = kuralBul({ olay, kisi, ayarlar });
  if (!kural) return { eylemler: [], kisi };
  if (sonGunGonderimleri(kisi, simdi).length >= ayarlar.sinirlar.kisiGunlukGonderim) return { eylemler: [], kisi };

  let ozel;
  let yeni;
  if (!ayarlar.takipSarti || takip === true) {
    ozel = { tur: 'ozelYanit', yorumId: olay.yorumId, metin: kural.mesaj, dugmeler: [] };
    yeni = gonderildi(kisi, kural, simdi);
  } else if (takip === false) {
    ozel = { tur: 'ozelYanit', yorumId: olay.yorumId, metin: sablon(ayarlar.mesajlar.takipIste, ayarlar), dugmeler: takipDugmesi(ayarlar, kural) };
    yeni = { ...kisi, asama: 'takip_bekleniyor', kural: kural.ad, hatirlatma: 0, sonrakiYoklama: null };
  } else {
    ozel = { tur: 'ozelYanit', yorumId: olay.yorumId, metin: sablon(ayarlar.mesajlar.yanitIste, ayarlar), dugmeler: gonderDugmesi(ayarlar, kural) };
    yeni = { ...kisi, asama: 'yanit_bekleniyor', kural: kural.ad, hatirlatma: 0, sonrakiYoklama: null };
  }

  const eylemler = [ozel];
  const acik = ayarlar.herkeseAcikCevap ? herkeseAcikMetin(ayarlar, olay.yorumId) : null;
  if (acik) eylemler.push({ tur: 'yorumaCevap', yorumId: olay.yorumId, metin: acik });
  return { eylemler, kisi: yeni };
}

export function mesajKarari({ olay, kisi, ayarlar, simdi, takip }) {
  const yazdi = { ...kisi, sonMesaj: simdi };
  const kural = kuralBul({ olay, kisi, ayarlar });
  if (!kural) return { eylemler: [], kisi: yazdi };
  if (sonGunGonderimleri(kisi, simdi).length >= ayarlar.sinirlar.kisiGunlukGonderim) return { eylemler: [], kisi: yazdi };

  if (gonderilsinMi(ayarlar, takip)) {
    const metin = linkMetni(kural, ayarlar, kisi.asama === 'takip_bekleniyor');
    return { eylemler: [{ tur: 'mesaj', kisiId: olay.kisiId, metin, dugmeler: [] }], kisi: gonderildi(yazdi, kural, simdi) };
  }

  const yoklama = sonrakiYoklama(simdi, simdi, ayarlar);
  if (kisi.asama !== 'takip_bekleniyor') {
    const metin = sablon(ayarlar.mesajlar.takipIste, ayarlar);
    return {
      eylemler: [{ tur: 'mesaj', kisiId: olay.kisiId, metin, dugmeler: takipDugmesi(ayarlar, kural) }],
      kisi: { ...yazdi, asama: 'takip_bekleniyor', kural: kural.ad, hatirlatma: 0, sonrakiYoklama: yoklama },
    };
  }
  if (kisi.hatirlatma < ayarlar.sinirlar.hatirlatmaEnFazla) {
    const metin = sablon(ayarlar.mesajlar.henuzTakipYok, ayarlar);
    return {
      eylemler: [{ tur: 'mesaj', kisiId: olay.kisiId, metin, dugmeler: [] }],
      kisi: { ...yazdi, kural: kural.ad, hatirlatma: kisi.hatirlatma + 1, sonrakiYoklama: yoklama },
    };
  }
  return { eylemler: [], kisi: { ...yazdi, kural: kural.ad, sonrakiYoklama: yoklama } };
}

export function yoklamaZamaniGeldi(kisi, simdi) {
  return kisi.asama === 'takip_bekleniyor' && kisi.sonrakiYoklama != null && kisi.sonrakiYoklama <= simdi;
}

export function yoklamaKarari({ kisi, kisiId, ayarlar, simdi, takip }) {
  const pencereAcik = kisi.sonMesaj != null && simdi - kisi.sonMesaj < PENCERE;
  const kural = adlaKural(ayarlar, kisi.kural);
  if (!pencereAcik || !kural) return { eylemler: [], kisi: { ...kisi, sonrakiYoklama: null } };
  if (takip === true) {
    const metin = linkMetni(kural, ayarlar, true);
    return { eylemler: [{ tur: 'mesaj', kisiId, metin, dugmeler: [] }], kisi: gonderildi(kisi, kural, simdi) };
  }
  return { eylemler: [], kisi: { ...kisi, sonrakiYoklama: sonrakiYoklama(kisi.sonMesaj, simdi, ayarlar) } };
}
