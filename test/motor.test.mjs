import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { motorKur } from '../src/motor.mjs';
import { bellekDeposu } from '../src/depo.mjs';
import { InstagramHatasi } from '../src/instagram.mjs';

const ORNEK = JSON.parse(fs.readFileSync(new URL('../ayarlar.ornek.json', import.meta.url), 'utf8'));
const IG = 'IG1';
const DK = 60_000;
const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);

function sahteApi({ takip = {}, hatalar = {} } = {}) {
  const cagrilar = [];
  const kayit = (ad, ...arg) => {
    cagrilar.push([ad, ...arg]);
    const h = hatalar[ad]?.shift?.();
    if (h) throw h;
  };
  return {
    cagrilar,
    takip,
    ozelYanit: async (...a) => kayit('ozelYanit', ...a),
    mesajGonder: async (...a) => kayit('mesajGonder', ...a),
    yorumaCevap: async (...a) => kayit('yorumaCevap', ...a),
    profil: async (id) => {
      cagrilar.push(['profil', id]);
      const t = takip[id];
      if (t instanceof Error) throw t;
      return { kullaniciAdi: id, takipEdiyor: t ?? null };
    },
  };
}

function kur({ ayar = {}, api = sahteApi(), kapali = false } = {}) {
  let simdi = T0;
  const depo = bellekDeposu();
  const kayitlar = [];
  const motor = motorKur({
    igId: IG, ayarlar: { ...structuredClone(ORNEK), ...ayar }, depo, api,
    saat: () => simdi, gunluk: k => kayitlar.push(k), kapaliMi: () => kapali,
  });
  return { motor, api, depo, kayitlar, ilerlet: ms => { simdi += ms; } };
}

const yorumGovdesi = (yorumId, kisiId, metin) => ({ object: 'instagram', entry: [{ id: IG, changes: [{ field: 'comments', value: { id: yorumId, text: metin, from: { id: kisiId, username: kisiId }, media: { id: 'M1' } } }] }] });
const mesajGovdesi = (mid, kisiId, metin, yuk) => ({ object: 'instagram', entry: [{ id: IG, messaging: [{ sender: { id: kisiId }, recipient: { id: IG }, timestamp: 1, message: { mid, text: metin, ...(yuk ? { quick_reply: { payload: yuk } } : {}) } }] }] });
const adlar = api => api.cagrilar.map(c => c[0]);

test('takip eden kişinin yorumuna linkler özel yanıtla gider ve yoruma cevap yazılır', async () => {
  const { motor, api, depo } = kur({ api: sahteApi({ takip: { U1: true } }) });
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  assert.deepEqual(adlar(api), ['profil', 'ozelYanit', 'yorumaCevap']);
  assert.equal(api.cagrilar[1][2], ORNEK.kurallar.find(k => k.ad === 'kilavuz').mesaj);
  assert.equal(depo.oku().kisiler.U1.asama, 'gonderildi');
});

test('aynı yorum iki kez gelirse bir kez işlenir', async () => {
  const { motor, api } = kur({ api: sahteApi({ takip: { U1: true } }) });
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  assert.equal(adlar(api).filter(a => a === 'ozelYanit').length, 1);
});

test('anahtar kelime yoksa takip sorulmaz, hiçbir şey gönderilmez', async () => {
  const { motor, api } = kur();
  await motor.isle(yorumGovdesi('C1', 'U1', 'güzel video'));
  assert.deepEqual(api.cagrilar, []);
});

test('takip şartı kapalıysa takip hiç sorulmaz', async () => {
  const { motor, api } = kur({ ayar: { takipSarti: false } });
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  assert.deepEqual(adlar(api), ['ozelYanit', 'yorumaCevap']);
});

test('kapatma dosyası varken hiçbir şey yapılmaz', async () => {
  const { motor, api } = kur({ kapali: true, api: sahteApi({ takip: { U1: true } }) });
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  assert.deepEqual(api.cagrilar, []);
});

test('düğmeli özel yanıt reddedilirse düğmesiz yeniden denenir', async () => {
  const api = sahteApi({ hatalar: { ozelYanit: [new InstagramHatasi('desteklenmiyor', 400, 100)] } });
  const { motor, depo } = kur({ api });
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  const ozel = api.cagrilar.filter(c => c[0] === 'ozelYanit');
  assert.equal(ozel.length, 2);
  assert.equal(ozel[0][3].length, 1);
  assert.deepEqual(ozel[1][3], []);
  assert.equal(depo.oku().kisiler.U1.asama, 'yanit_bekleniyor');
});

test('profil sorgusu hata verirse takip bilinmiyor sayılır ve kişiden cevap istenir', async () => {
  const api = sahteApi({ takip: { U1: new InstagramHatasi('izin yok', 400, 230) } });
  const { motor, depo } = kur({ api });
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  assert.equal(api.cagrilar.find(c => c[0] === 'ozelYanit')[2], ORNEK.mesajlar.yanitIste);
  assert.equal(depo.oku().kisiler.U1.asama, 'yanit_bekleniyor');
});

test('asıl gönderim başarısız olursa kişinin durumu değişmez', async () => {
  const api = sahteApi({ takip: { U1: true }, hatalar: { mesajGonder: [new InstagramHatasi('sunucu', 500, 2)] } });
  const { motor, depo, kayitlar } = kur({ api });
  await motor.isle(mesajGovdesi('m1', 'U1', 'kılavuz'));
  assert.equal(depo.oku().kisiler.U1?.asama ?? 'yok', 'yok');
  assert.ok(kayitlar.some(k => k.tur === 'hata'));
});

test('uçtan uca: takip etmeyen kişi takip edince linkler kendiliğinden gider', async () => {
  const api = sahteApi({ takip: { U2: null } });
  const { motor, depo, ilerlet } = kur({ api });
  await motor.isle(yorumGovdesi('C9', 'U2', 'kılavuz'));
  assert.equal(depo.oku().kisiler.U2.asama, 'yanit_bekleniyor');

  api.takip.U2 = false;
  ilerlet(DK);
  await motor.isle(mesajGovdesi('m9', 'U2', 'Kılavuzu gönder', 'GONDER:kilavuz'));
  assert.equal(depo.oku().kisiler.U2.asama, 'takip_bekleniyor');

  ilerlet(DK);
  await motor.yokla();
  assert.equal(depo.oku().kisiler.U2.asama, 'takip_bekleniyor', 'henüz takip yok');

  api.takip.U2 = true;
  ilerlet(DK);
  await motor.yokla();
  const son = api.cagrilar.filter(c => c[0] === 'mesajGonder').at(-1);
  assert.equal(son[1], 'U2');
  assert.match(son[2], /Takip ettiğin için teşekkürler/);
  assert.equal(depo.oku().kisiler.U2.asama, 'gonderildi');
});

test('saatlik işlem sınırı aşılınca yeni olay işlenmez', async () => {
  const api = sahteApi({ takip: { U1: true, U2: true } });
  const { motor, kayitlar } = kur({ api, ayar: { sinirlar: { ...ORNEK.sinirlar, saatlikIslem: 3 } } });
  await motor.isle(yorumGovdesi('C1', 'U1', 'kılavuz'));
  await motor.isle(yorumGovdesi('C2', 'U2', 'kılavuz'));
  assert.equal(adlar(api).filter(a => a === 'ozelYanit').length, 1);
  assert.ok(kayitlar.some(k => k.tur === 'sinir'));
});

test('aynı kişiden aynı anda gelen iki mesaj sırayla işlenir, sınır aşılmaz', async () => {
  const api = sahteApi({ takip: { U1: true } });
  const { motor } = kur({ api, ayar: { sinirlar: { ...ORNEK.sinirlar, kisiGunlukGonderim: 1 } } });
  await Promise.all([
    motor.isle(mesajGovdesi('a', 'U1', 'kılavuz')),
    motor.isle(mesajGovdesi('b', 'U1', 'kılavuz')),
  ]);
  assert.equal(adlar(api).filter(a => a === 'mesajGonder').length, 1);
});

test('30 gündür hareketsiz kişiler temizlenir, işlenen olay listesi sınırlı kalır', async () => {
  const api = sahteApi({ takip: { U1: true } });
  const { motor, depo, ilerlet } = kur({ api });
  await motor.isle(mesajGovdesi('m1', 'U1', 'kılavuz'));
  ilerlet(31 * 24 * 60 * DK);
  motor.temizle();
  assert.equal(depo.oku().kisiler.U1, undefined);
  for (let i = 0; i < 6000; i++) await motor.isle(mesajGovdesi(`x${i}`, `K${i % 3}`, 'merhaba'));
  assert.ok(depo.oku().islenen.length <= 5000);
});

test('"verilerimi sil" yazan kişinin kaydı silinir ve onay mesajı gider', async () => {
  const api = sahteApi({ takip: { U1: true } });
  const { motor, depo } = kur({ api });
  await motor.isle(mesajGovdesi('m1', 'U1', 'kılavuz'));
  assert.ok(depo.oku().kisiler.U1);
  await motor.isle(mesajGovdesi('m2', 'U1', 'Lütfen verilerimi sil'));
  assert.equal(depo.oku().kisiler.U1, undefined);
  const son = api.cagrilar.at(-1);
  assert.equal(son[0], 'mesajGonder');
  assert.match(son[2], /silindi/);
});
