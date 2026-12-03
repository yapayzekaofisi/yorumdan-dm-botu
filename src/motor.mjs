// Motor: webhook olaylarını alır, kararı akis.mjs'e sordurur, eylemleri Instagram'a uygular,
// sonucu depoya yazar. Aynı olay iki kez işlenmez, aynı kişinin olayları sırayla işlenir.
import { webhookOlaylari } from './olaylar.mjs';
import { yeniKisi, kuralBul, yorumKarari, mesajKarari, yoklamaKarari, yoklamaZamaniGeldi } from './akis.mjs';
import { sadelestir } from './metin.mjs';

const SILINDI_MESAJI = 'Kayıtların silindi. (Bu mesaj otomatik gönderildi.)';
const silmeIstegiMi = metin => /\bverilerimi sil/.test(sadelestir(metin));
const SAAT = 3_600_000;
const GUN = 24 * SAAT;
const ISLENEN_EN_FAZLA = 5000;
const HAREKETSIZ_SILME = 30 * GUN;

export function motorKur({ igId, ayarlar, depo, api, saat = Date.now, gunluk = () => {}, kapaliMi = () => false }) {
  const durum = depo.oku();
  const kuyruklar = new Map();
  const kaydet = () => depo.kaydet(durum);

  // Aynı kişinin işleri sırayla yürür (iki mesaj aynı anda gelse de iki kez link gitmez).
  function sirayla(kisiId, is) {
    const onceki = kuyruklar.get(kisiId) ?? Promise.resolve();
    const sonraki = onceki.then(is, is);
    kuyruklar.set(kisiId, sonraki);
    sonraki.finally(() => { if (kuyruklar.get(kisiId) === sonraki) kuyruklar.delete(kisiId); });
    return sonraki;
  }

  async function takipDurumu(kisiId) {
    try {
      return (await api.profil(kisiId)).takipEdiyor;
    } catch (e) {
      gunluk({ tur: 'takip-sorulamadi', kisiId, hata: e.message, kod: e.kod ?? null });
      return null;
    }
  }

  function sonSaatIslem(simdi) {
    durum.islemler = durum.islemler.filter(t => simdi - t < SAAT);
    return durum.islemler.length;
  }

  async function eylemUygula(e) {
    if (e.tur === 'ozelYanit') {
      try {
        await api.ozelYanit(e.yorumId, e.metin, e.dugmeler);
      } catch (hata) {
        if (!e.dugmeler.length || hata.durum !== 400) throw hata;
        gunluk({ tur: 'dugmesiz-deneniyor', yorumId: e.yorumId, hata: hata.message });
        await api.ozelYanit(e.yorumId, e.metin, []);
      }
    } else if (e.tur === 'mesaj') {
      await api.mesajGonder(e.kisiId, e.metin, e.dugmeler);
    } else if (e.tur === 'yorumaCevap') {
      await api.yorumaCevap(e.yorumId, e.metin);
    }
  }

  // İlk eylem asıl iştir: o olmazsa kişinin durumu değişmez. Sonrakiler (yoruma cevap) olmasa da olur.
  async function uygula(kisiId, eylemler, yeniDurum, simdi, olayTuru) {
    if (!eylemler.length) return true;
    if (sonSaatIslem(simdi) + eylemler.length > ayarlar.sinirlar.saatlikIslem) {
      gunluk({ tur: 'sinir', kisiId, olay: olayTuru });
      return false;
    }
    for (const [i, e] of eylemler.entries()) {
      try {
        await eylemUygula(e);
        durum.islemler.push(simdi);
        gunluk({ tur: 'gonderildi', kisiId, eylem: e.tur, olay: olayTuru });
      } catch (hata) {
        gunluk({ tur: 'hata', kisiId, eylem: e.tur, hata: hata.message, durum: hata.durum ?? null, kod: hata.kod ?? null });
        if (i === 0) return false;
      }
    }
    durum.kisiler[kisiId] = { ...yeniDurum, sonIslem: simdi };
    return true;
  }

  async function olayIsle(olay) {
    const simdi = saat();
    if (olay.tur === 'mesaj' && silmeIstegiMi(olay.metin)) return veriSil(olay.kisiId, simdi);
    const bilinen = durum.kisiler[olay.kisiId];
    const kisi = bilinen ?? yeniKisi();
    const kural = kuralBul({ olay, kisi, ayarlar });
    const takip = kural && ayarlar.takipSarti ? await takipDurumu(olay.kisiId) : null;
    const karar = olay.tur === 'yorum'
      ? yorumKarari({ olay, kisi, ayarlar, simdi, takip })
      : mesajKarari({ olay, kisi, ayarlar, simdi, takip });

    if (karar.eylemler.length) {
      await uygula(olay.kisiId, karar.eylemler, karar.kisi, simdi, olay.tur);
    } else if (bilinen) {
      durum.kisiler[olay.kisiId] = { ...karar.kisi, sonIslem: simdi }; // ör. son mesaj saati (24 saatlik pencere)
    }
    kaydet();
  }

  // Gizlilik: "verilerimi sil" yazan kişinin kaydı hemen silinir.
  async function veriSil(kisiId, simdi) {
    delete durum.kisiler[kisiId];
    kaydet();
    gunluk({ tur: 'veri-silindi', kisiId });
    try {
      await api.mesajGonder(kisiId, ayarlar.mesajlar.silindi ?? SILINDI_MESAJI, []);
      durum.islemler.push(simdi);
    } catch (hata) {
      gunluk({ tur: 'hata', kisiId, eylem: 'silindi-mesaji', hata: hata.message, kod: hata.kod ?? null });
    }
    kaydet();
  }

  return {
    async isle(govde) {
      if (kapaliMi()) {
        gunluk({ tur: 'kapali' });
        return;
      }
      const isler = [];
      for (const olay of webhookOlaylari(govde, igId)) {
        if (durum.islenen.includes(olay.olayId)) continue;
        durum.islenen.push(olay.olayId);
        if (durum.islenen.length > ISLENEN_EN_FAZLA) durum.islenen.splice(0, durum.islenen.length - ISLENEN_EN_FAZLA);
        isler.push(sirayla(olay.kisiId, () => olayIsle(olay)));
      }
      await Promise.all(isler);
    },

    // Takip bekleyenlerin takibini zamanı gelince yeniden sorar; görünce linkleri gönderir.
    async yokla() {
      if (kapaliMi()) return;
      const simdi = saat();
      const isler = Object.entries(durum.kisiler)
        .filter(([, k]) => yoklamaZamaniGeldi(k, simdi))
        .map(([kisiId]) => sirayla(kisiId, async () => {
          const k = durum.kisiler[kisiId];
          const an = saat();
          if (!k || !yoklamaZamaniGeldi(k, an)) return;
          const takip = await takipDurumu(kisiId);
          const karar = yoklamaKarari({ kisi: k, kisiId, ayarlar, simdi: an, takip });
          if (karar.eylemler.length) await uygula(kisiId, karar.eylemler, karar.kisi, an, 'yoklama');
          else durum.kisiler[kisiId] = karar.kisi;
          kaydet();
        }));
      await Promise.all(isler);
    },

    temizle() {
      const simdi = saat();
      for (const [id, k] of Object.entries(durum.kisiler)) {
        const son = Math.max(k.sonIslem ?? 0, k.sonMesaj ?? 0, ...(k.gonderimler ?? [0]));
        if (simdi - son > HAREKETSIZ_SILME) delete durum.kisiler[id];
      }
      kaydet();
    },

    ozet() {
      const asamalar = {};
      for (const k of Object.values(durum.kisiler)) asamalar[k.asama] = (asamalar[k.asama] ?? 0) + 1;
      return { kisiSayisi: Object.keys(durum.kisiler).length, asamalar, sonSaatIslem: sonSaatIslem(saat()) };
    },
  };
}
