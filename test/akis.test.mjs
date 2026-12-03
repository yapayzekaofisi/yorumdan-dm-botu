import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { yeniKisi, kuralBul, yorumKarari, mesajKarari, yoklamaKarari, yoklamaZamaniGeldi } from '../src/akis.mjs';
import { kelimeVarMi } from '../src/metin.mjs';

const ORNEK = JSON.parse(fs.readFileSync(new URL('../ayarlar.ornek.json', import.meta.url), 'utf8'));
const ayar = (degisen = {}) => ({ ...structuredClone(ORNEK), ...degisen });
const DK = 60_000;
const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
const LINKLER = ORNEK.kurallar.find(k => k.ad === 'kilavuz').mesaj;
const yorum = (metin, yorumId = 'C1') => ({ tur: 'yorum', olayId: `yorum:${yorumId}`, yorumId, kisiId: 'U1', kullaniciAdi: 'deneme', metin, medyaId: 'M1' });
const mesaj = (metin, yuk = null) => ({ tur: 'mesaj', olayId: 'mesaj:x', kisiId: 'U1', metin, yuk });

test('takip eden kişi yorum yazınca linkler özel yanıtla gider ve yoruma kısa cevap verilir', () => {
  const { eylemler, kisi } = yorumKarari({ olay: yorum('kılavuz'), kisi: yeniKisi(), ayarlar: ayar(), simdi: T0, takip: true });
  assert.deepEqual(eylemler[0], { tur: 'ozelYanit', yorumId: 'C1', metin: LINKLER, dugmeler: [] });
  assert.equal(eylemler[1].tur, 'yorumaCevap');
  assert.ok(ORNEK.herkeseAcikCevaplar.includes(eylemler[1].metin));
  assert.equal(kisi.asama, 'gonderildi');
  assert.deepEqual(kisi.gonderimler, [T0]);
});

test('takip durumu bilinmiyorsa özel yanıt kişiden cevap ister ve düğme koyar', () => {
  const { eylemler, kisi } = yorumKarari({ olay: yorum('Kılavuz lütfen'), kisi: yeniKisi(), ayarlar: ayar(), simdi: T0, takip: null });
  assert.equal(eylemler[0].tur, 'ozelYanit');
  assert.equal(eylemler[0].metin, ORNEK.mesajlar.yanitIste);
  assert.deepEqual(eylemler[0].dugmeler, [{ baslik: 'Kılavuzu gönder', yuk: 'GONDER:kilavuz' }]);
  assert.equal(kisi.asama, 'yanit_bekleniyor');
  assert.equal(kisi.kural, 'kilavuz');
  assert.deepEqual(kisi.gonderimler, []);
});

test('takip etmeyen kişiye özel yanıtta takip ricası gider, pencere açık olmadığı için yoklama başlamaz', () => {
  const { eylemler, kisi } = yorumKarari({ olay: yorum('klavuz'), kisi: yeniKisi(), ayarlar: ayar(), simdi: T0, takip: false });
  assert.equal(eylemler[0].tur, 'ozelYanit');
  assert.match(eylemler[0].metin, /@yapay_zekaofisi hesabını takip/);
  assert.deepEqual(eylemler[0].dugmeler, [{ baslik: 'Takip ettim ✅', yuk: 'TAKIP_ETTIM:kilavuz' }]);
  assert.equal(kisi.asama, 'takip_bekleniyor');
  assert.equal(kisi.sonrakiYoklama, null);
});

test('takip şartı kapalıysa takip bilinmese de linkler doğrudan gider', () => {
  const { eylemler, kisi } = yorumKarari({ olay: yorum('kılavuz'), kisi: yeniKisi(), ayarlar: ayar({ takipSarti: false }), simdi: T0, takip: null });
  assert.equal(eylemler[0].metin, LINKLER);
  assert.equal(kisi.asama, 'gonderildi');
});

test('anahtar kelime yoksa hiçbir şey yapılmaz', () => {
  const once = yeniKisi();
  const { eylemler, kisi } = yorumKarari({ olay: yorum('harika video'), kisi: once, ayarlar: ayar(), simdi: T0, takip: true });
  assert.deepEqual(eylemler, []);
  assert.deepEqual(kisi, once);
});

test('herkese açık cevap kapalıysa yoruma cevap yazılmaz', () => {
  const { eylemler } = yorumKarari({ olay: yorum('kılavuz'), kisi: yeniKisi(), ayarlar: ayar({ herkeseAcikCevap: false }), simdi: T0, takip: true });
  assert.deepEqual(eylemler.map(e => e.tur), ['ozelYanit']);
});

test('aynı yoruma her seferinde aynı herkese açık cevap seçilir', () => {
  const a = yorumKarari({ olay: yorum('kılavuz', 'C77'), kisi: yeniKisi(), ayarlar: ayar(), simdi: T0, takip: true });
  const b = yorumKarari({ olay: yorum('kılavuz', 'C77'), kisi: yeniKisi(), ayarlar: ayar(), simdi: T0 + DK, takip: true });
  assert.equal(a.eylemler[1].metin, b.eylemler[1].metin);
});

test('kişi 24 saatte gönderim sınırına ulaştıysa sessiz kalınır', () => {
  const kisi = { ...yeniKisi(), asama: 'gonderildi', kural: 'kilavuz', gonderimler: [T0 - 60 * DK, T0 - 30 * DK, T0 - 5 * DK] };
  assert.deepEqual(yorumKarari({ olay: yorum('kılavuz'), kisi, ayarlar: ayar(), simdi: T0, takip: true }).eylemler, []);
  assert.deepEqual(mesajKarari({ olay: mesaj('kılavuz'), kisi, ayarlar: ayar(), simdi: T0, takip: true }).eylemler, []);
});

test('24 saatten eski gönderimler sınıra sayılmaz', () => {
  const kisi = { ...yeniKisi(), asama: 'gonderildi', kural: 'kilavuz', gonderimler: [T0 - 25 * 60 * DK, T0 - 26 * 60 * DK, T0 - 27 * 60 * DK] };
  const { eylemler, kisi: sonra } = mesajKarari({ olay: mesaj('kılavuz'), kisi, ayarlar: ayar(), simdi: T0, takip: true });
  assert.equal(eylemler[0].metin, LINKLER);
  assert.deepEqual(sonra.gonderimler, [T0]);
});

test('DM\'den anahtar kelime yazan takipçiye linkler gider', () => {
  const { eylemler, kisi } = mesajKarari({ olay: mesaj('klavuz atar mısın'), kisi: yeniKisi(), ayarlar: ayar(), simdi: T0, takip: true });
  assert.deepEqual(eylemler, [{ tur: 'mesaj', kisiId: 'U1', metin: LINKLER, dugmeler: [] }]);
  assert.equal(kisi.asama, 'gonderildi');
  assert.equal(kisi.sonMesaj, T0);
});

test('cevap beklenen kişi herhangi bir şey yazınca takip yoksa takip ricası gider ve yoklama başlar', () => {
  const kisi = { ...yeniKisi(), asama: 'yanit_bekleniyor', kural: 'kilavuz' };
  const { eylemler, kisi: sonra } = mesajKarari({ olay: mesaj('tamam'), kisi, ayarlar: ayar(), simdi: T0, takip: false });
  assert.equal(eylemler.length, 1);
  assert.match(eylemler[0].metin, /takip etmeni rica/);
  assert.deepEqual(eylemler[0].dugmeler, [{ baslik: 'Takip ettim ✅', yuk: 'TAKIP_ETTIM:kilavuz' }]);
  assert.equal(sonra.asama, 'takip_bekleniyor');
  assert.equal(sonra.hatirlatma, 0);
  assert.equal(sonra.sonrakiYoklama, T0 + 1 * DK);
});

test('takip bekleyen kişiye en fazla iki hatırlatma gider, sonra sessiz kalınır ama yoklama sürer', () => {
  let kisi = { ...yeniKisi(), asama: 'takip_bekleniyor', kural: 'kilavuz', sonMesaj: T0 - DK };
  const metinler = [];
  for (let i = 0; i < 3; i++) {
    const r = mesajKarari({ olay: mesaj('ettim'), kisi, ayarlar: ayar(), simdi: T0 + i * DK, takip: false });
    metinler.push(r.eylemler.map(e => e.metin));
    kisi = r.kisi;
  }
  assert.deepEqual(metinler, [[ORNEK.mesajlar.henuzTakipYok], [ORNEK.mesajlar.henuzTakipYok], []]);
  assert.equal(kisi.hatirlatma, 2);
  assert.equal(kisi.sonMesaj, T0 + 2 * DK);
  assert.equal(kisi.sonrakiYoklama, T0 + 3 * DK);
});

test('"Takip ettim" düğmesine basan kişi gerçekten takip ediyorsa teşekkür ve linkler gider', () => {
  const kisi = { ...yeniKisi(), asama: 'takip_bekleniyor', kural: 'kilavuz', hatirlatma: 1, sonrakiYoklama: T0 + 5 * DK };
  const { eylemler, kisi: sonra } = mesajKarari({ olay: mesaj('Takip ettim ✅', 'TAKIP_ETTIM:kilavuz'), kisi, ayarlar: ayar(), simdi: T0, takip: true });
  assert.equal(eylemler[0].metin, `${ORNEK.mesajlar.takipTesekkur}\n\n${LINKLER}`);
  assert.equal(sonra.asama, 'gonderildi');
  assert.equal(sonra.hatirlatma, 0);
  assert.equal(sonra.sonrakiYoklama, null);
});

test('akışta olmayan kişinin sıradan mesajına dokunulmaz (insan cevaplar)', () => {
  for (const asama of ['yok', 'gonderildi']) {
    const kisi = { ...yeniKisi(), asama, kural: asama === 'yok' ? null : 'kilavuz' };
    const { eylemler, kisi: sonra } = mesajKarari({ olay: mesaj('merhaba nasılsın'), kisi, ayarlar: ayar(), simdi: T0, takip: true });
    assert.deepEqual(eylemler, [], asama);
    assert.equal(sonra.sonMesaj, T0, asama);
  }
});

test('takip kontrolü hata verirse ayara göre davranır', () => {
  const gonder = mesajKarari({ olay: mesaj('kılavuz'), kisi: yeniKisi(), ayarlar: ayar(), simdi: T0, takip: null });
  assert.equal(gonder.eylemler[0].metin, LINKLER);
  const bekle = mesajKarari({ olay: mesaj('kılavuz'), kisi: yeniKisi(), ayarlar: ayar({ takipKontrolHatasinda: 'bekle' }), simdi: T0, takip: null });
  assert.match(bekle.eylemler[0].metin, /takip etmeni rica/);
});

test('yoklamada takip görülürse linkler kendiliğinden gider', () => {
  const kisi = { ...yeniKisi(), asama: 'takip_bekleniyor', kural: 'kilavuz', sonMesaj: T0, sonrakiYoklama: T0 + DK };
  const { eylemler, kisi: sonra } = yoklamaKarari({ kisi, kisiId: 'U1', ayarlar: ayar(), simdi: T0 + DK, takip: true });
  assert.deepEqual(eylemler, [{ tur: 'mesaj', kisiId: 'U1', metin: `${ORNEK.mesajlar.takipTesekkur}\n\n${LINKLER}`, dugmeler: [] }]);
  assert.equal(sonra.asama, 'gonderildi');
  assert.equal(sonra.sonrakiYoklama, null);
});

test('yoklamada takip yoksa bir sonraki zamana geçilir', () => {
  const kisi = { ...yeniKisi(), asama: 'takip_bekleniyor', kural: 'kilavuz', sonMesaj: T0, sonrakiYoklama: T0 + DK };
  const { eylemler, kisi: sonra } = yoklamaKarari({ kisi, kisiId: 'U1', ayarlar: ayar(), simdi: T0 + DK + 500, takip: false });
  assert.deepEqual(eylemler, []);
  assert.equal(sonra.sonrakiYoklama, T0 + 2 * DK);
});

test('24 saatlik mesaj penceresi dolmadan yoklama biter', () => {
  const son = 1380 * DK;
  const kisi = { ...yeniKisi(), asama: 'takip_bekleniyor', kural: 'kilavuz', sonMesaj: T0, sonrakiYoklama: T0 + son };
  const r = yoklamaKarari({ kisi, kisiId: 'U1', ayarlar: ayar(), simdi: T0 + son, takip: false });
  assert.equal(r.kisi.sonrakiYoklama, null);
  const gec = yoklamaKarari({ kisi, kisiId: 'U1', ayarlar: ayar(), simdi: T0 + 24 * 60 * DK, takip: true });
  assert.deepEqual(gec.eylemler, [], 'pencere kapandıktan sonra mesaj atılmaz');
});

test('yoklama zamanı yalnız takip bekleyen ve süresi gelen kişide gelir', () => {
  const k = { ...yeniKisi(), asama: 'takip_bekleniyor', sonrakiYoklama: T0 };
  assert.equal(yoklamaZamaniGeldi(k, T0), true);
  assert.equal(yoklamaZamaniGeldi(k, T0 - 1), false);
  assert.equal(yoklamaZamaniGeldi({ ...k, sonrakiYoklama: null }, T0), false);
  assert.equal(yoklamaZamaniGeldi({ ...k, asama: 'gonderildi' }, T0), false);
});

test('kuralBul düğme yükünü, metni ve bekleyen akışı tanır', () => {
  const a = ayar();
  assert.equal(kuralBul({ olay: mesaj('x', 'GONDER:kilavuz'), kisi: yeniKisi(), ayarlar: a })?.ad, 'kilavuz');
  assert.equal(kuralBul({ olay: mesaj('kılavuz'), kisi: yeniKisi(), ayarlar: a })?.ad, 'kilavuz');
  assert.equal(kuralBul({ olay: mesaj('tamam'), kisi: { ...yeniKisi(), asama: 'yanit_bekleniyor', kural: 'kilavuz' }, ayarlar: a })?.ad, 'kilavuz');
  assert.equal(kuralBul({ olay: mesaj('tamam'), kisi: yeniKisi(), ayarlar: a }), null);
  assert.equal(kuralBul({ olay: mesaj('x', 'GONDER:olmayan'), kisi: yeniKisi(), ayarlar: a }), null);
});

test('herkese açık cevaplar hiçbir anahtar kelimeyi içermez (kendini tetikleme olmaz)', () => {
  const kelimeler = ORNEK.kurallar.flatMap(k => k.kelimeler);
  for (const c of ORNEK.herkeseAcikCevaplar) assert.ok(!kelimeVarMi(c, kelimeler), c);
});

test('düğme yazıları Instagram sınırı olan 20 karakteri geçmez', () => {
  for (const d of [ORNEK.mesajlar.dugmeGonder, ORNEK.mesajlar.dugmeTakipEttim]) assert.ok([...d].length <= 20, d);
});
