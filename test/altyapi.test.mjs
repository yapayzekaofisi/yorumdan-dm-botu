import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { imzaDogru } from '../src/imza.mjs';
import { instagramIstemcisi, InstagramHatasi } from '../src/instagram.mjs';
import { dosyaDeposu } from '../src/depo.mjs';

// ---------- imza ----------
const imzala = (ham, sir) => 'sha256=' + crypto.createHmac('sha256', sir).update(ham).digest('hex');

test('doğru imzayı kabul eder, yanlış ya da eksik imzayı reddeder', () => {
  const ham = Buffer.from('{"a":1}');
  assert.equal(imzaDogru(ham, imzala(ham, 'sir'), 'sir'), true);
  assert.equal(imzaDogru(ham, imzala(ham, 'baska'), 'sir'), false);
  assert.equal(imzaDogru(ham, undefined, 'sir'), false);
  assert.equal(imzaDogru(ham, 'sha256=abc', 'sir'), false);
  assert.equal(imzaDogru(ham, imzala(ham, 'sir'), ''), false);
});

// ---------- instagram istemcisi ----------
function sahteFetch(cevaplar = []) {
  const istekler = [];
  const fn = async (url, secenek = {}) => {
    istekler.push({ url: String(url), method: secenek.method ?? 'GET', headers: secenek.headers ?? {}, body: secenek.body ? JSON.parse(secenek.body) : null });
    const c = cevaplar.shift() ?? { durum: 200, govde: { ok: true } };
    return { ok: c.durum < 300, status: c.durum, json: async () => c.govde };
  };
  fn.istekler = istekler;
  return fn;
}

test('özel yanıt yorum kimliğine, düğmeler hızlı yanıt olarak gider', async () => {
  const fetch = sahteFetch();
  const api = instagramIstemcisi({ igId: 'IG', anahtar: () => 'TOKEN', fetch });
  await api.ozelYanit('C1', 'merhaba', [{ baslik: 'Takip ettim', yuk: 'TAKIP_ETTIM:k' }]);
  const i = fetch.istekler[0];
  assert.equal(i.url, 'https://graph.instagram.com/v23.0/IG/messages');
  assert.equal(i.method, 'POST');
  assert.equal(i.headers.Authorization, 'Bearer TOKEN');
  assert.deepEqual(i.body, { recipient: { comment_id: 'C1' }, message: { text: 'merhaba', quick_replies: [{ content_type: 'text', title: 'Takip ettim', payload: 'TAKIP_ETTIM:k' }] } });
});

test('düz mesaj kişi kimliğine gider, düğme yoksa hızlı yanıt alanı olmaz', async () => {
  const fetch = sahteFetch();
  const api = instagramIstemcisi({ igId: 'IG', anahtar: () => 'TOKEN', fetch, surum: 'v24.0' });
  await api.mesajGonder('U1', 'linkler', []);
  assert.equal(fetch.istekler[0].url, 'https://graph.instagram.com/v24.0/IG/messages');
  assert.deepEqual(fetch.istekler[0].body, { recipient: { id: 'U1' }, message: { text: 'linkler' } });
});

test('profil takip bilgisini döndürür', async () => {
  const fetch = sahteFetch([{ durum: 200, govde: { username: 'deneme', is_user_follow_business: true } }]);
  const api = instagramIstemcisi({ igId: 'IG', anahtar: () => 'TOKEN', fetch });
  assert.deepEqual(await api.profil('U1'), { kullaniciAdi: 'deneme', takipEdiyor: true });
  assert.equal(fetch.istekler[0].url, 'https://graph.instagram.com/v23.0/U1?fields=username%2Cis_user_follow_business');
});

test('profilde takip alanı yoksa takip bilinmiyor (null) döner', async () => {
  const fetch = sahteFetch([{ durum: 200, govde: { username: 'deneme' } }]);
  const api = instagramIstemcisi({ igId: 'IG', anahtar: () => 'TOKEN', fetch });
  assert.deepEqual(await api.profil('U1'), { kullaniciAdi: 'deneme', takipEdiyor: null });
});

test('yoruma herkese açık cevap replies uç noktasına gider', async () => {
  const fetch = sahteFetch();
  const api = instagramIstemcisi({ igId: 'IG', anahtar: () => 'TOKEN', fetch });
  await api.yorumaCevap('C1', 'DM\'den gönderdim');
  assert.equal(fetch.istekler[0].url, 'https://graph.instagram.com/v23.0/C1/replies');
  assert.deepEqual(fetch.istekler[0].body, { message: 'DM\'den gönderdim' });
});

test('Instagram hata verirse durum ve kodla InstagramHatasi fırlatılır', async () => {
  const fetch = sahteFetch([{ durum: 400, govde: { error: { message: 'Geçersiz', code: 100 } } }]);
  const api = instagramIstemcisi({ igId: 'IG', anahtar: () => 'TOKEN', fetch });
  await assert.rejects(api.mesajGonder('U1', 'x', []), e => e instanceof InstagramHatasi && e.durum === 400 && e.kod === 100);
});

test('erişim anahtarı yenilenir', async () => {
  const fetch = sahteFetch([{ durum: 200, govde: { access_token: 'YENI', token_type: 'bearer', expires_in: 5184000 } }]);
  const api = instagramIstemcisi({ igId: 'IG', anahtar: () => 'ESKI', fetch });
  assert.deepEqual(await api.anahtarYenile(), { anahtar: 'YENI', sureSn: 5184000 });
  assert.equal(fetch.istekler[0].url, 'https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=ESKI');
});

// ---------- depo ----------
const geciciKlasor = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dmbot-'));

test('depo dosya yoksa boş durumla başlar, kaydedileni geri okur', () => {
  const yol = path.join(geciciKlasor(), 'veri', 'durum.json');
  const depo = dosyaDeposu(yol);
  assert.deepEqual(depo.oku(), { kisiler: {}, islenen: [], islemler: [] });
  depo.kaydet({ kisiler: { U1: { asama: 'gonderildi' } }, islenen: ['yorum:C1'], islemler: [1] });
  assert.deepEqual(dosyaDeposu(yol).oku().kisiler.U1, { asama: 'gonderildi' });
  assert.ok(!fs.existsSync(yol + '.tmp'), 'geçici dosya kalmaz');
});

test('bozuk durum dosyası kenara alınır ve boş durumla devam edilir', () => {
  const klasor = geciciKlasor();
  const yol = path.join(klasor, 'durum.json');
  fs.writeFileSync(yol, '{yarım');
  assert.deepEqual(dosyaDeposu(yol).oku(), { kisiler: {}, islenen: [], islemler: [] });
  assert.ok(fs.readdirSync(klasor).some(d => d.startsWith('durum.json.bozuk-')));
});
