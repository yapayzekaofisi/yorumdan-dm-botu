import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { sunucuKur } from '../src/sunucu.mjs';

const SIR = 'uygulama-sirri';
const gelenler = [];
let sunucu;
let taban;

before(async () => {
  sunucu = sunucuKur({
    motor: { isle: async g => { gelenler.push(g); } },
    dogrulamaKelimesi: 'dogrula',
    uygulamaSirri: SIR,
    durumBilgisi: () => ({ kapali: false }),
  });
  await new Promise(r => sunucu.listen(0, '127.0.0.1', r));
  taban = `http://127.0.0.1:${sunucu.address().port}`;
});
after(() => new Promise(r => sunucu.close(r)));

const imza = ham => 'sha256=' + crypto.createHmac('sha256', SIR).update(ham).digest('hex');
const gonder = (yol, ham, baslik = imza(ham)) => fetch(taban + yol, { method: 'POST', body: ham, headers: { 'content-type': 'application/json', 'x-hub-signature-256': baslik } });

test('Meta doğrulama isteğine doğru kelimeyle challenge döner', async () => {
  const r = await fetch(`${taban}/webhook?hub.mode=subscribe&hub.verify_token=dogrula&hub.challenge=12345`);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), '12345');
});

test('yanlış doğrulama kelimesi reddedilir', async () => {
  const r = await fetch(`${taban}/webhook?hub.mode=subscribe&hub.verify_token=yanlis&hub.challenge=1`);
  assert.equal(r.status, 403);
});

test('imzalı bildirim kabul edilir ve motora iletilir (önekli yolda da)', async () => {
  gelenler.length = 0;
  for (const yol of ['/webhook', '/ig/webhook']) {
    const r = await gonder(yol, JSON.stringify({ object: 'instagram', entry: [{ yol }] }));
    assert.equal(r.status, 200, yol);
  }
  await new Promise(r => setTimeout(r, 20));
  assert.equal(gelenler.length, 2);
  assert.equal(gelenler[1].entry[0].yol, '/ig/webhook');
});

test('imzası yanlış bildirim reddedilir, motora gitmez', async () => {
  gelenler.length = 0;
  const r = await gonder('/webhook', '{"object":"instagram"}', 'sha256=' + '0'.repeat(64));
  assert.equal(r.status, 401);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(gelenler.length, 0);
});

test('imzası doğru ama JSON olmayan gövde 400 alır', async () => {
  const r = await gonder('/webhook', 'json-degil');
  assert.equal(r.status, 400);
});

test('çok büyük gövde 413 alır', async () => {
  const r = await gonder('/webhook', 'x'.repeat(1_100_000), 'sha256=00');
  assert.equal(r.status, 413);
});

test('sağlık adresi çalıştığını söyler, bilinmeyen yol 404 alır', async () => {
  const s = await fetch(`${taban}/saglik`);
  assert.equal(s.status, 200);
  assert.deepEqual(await s.json(), { durum: 'calisiyor', kapali: false });
  assert.equal((await fetch(`${taban}/baska`)).status, 404);
});
