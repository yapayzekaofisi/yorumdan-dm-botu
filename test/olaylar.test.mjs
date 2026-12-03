import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webhookOlaylari } from '../src/olaylar.mjs';

const IG = '1784000000000001';

test('yorum bildirimini yorum olayına çevirir', () => {
  const govde = {
    object: 'instagram',
    entry: [{
      id: IG, time: 1764700000,
      changes: [{
        field: 'comments',
        value: { id: 'C1', text: 'kılavuz', from: { id: 'U1', username: 'deneme_kisi' }, media: { id: 'M1', media_product_type: 'REELS' } },
      }],
    }],
  };
  assert.deepEqual(webhookOlaylari(govde, IG), [
    { tur: 'yorum', olayId: 'yorum:C1', yorumId: 'C1', kisiId: 'U1', kullaniciAdi: 'deneme_kisi', metin: 'kılavuz', medyaId: 'M1' },
  ]);
});

test('kendi hesabımızın yorumunu atlar', () => {
  const govde = { object: 'instagram', entry: [{ id: IG, changes: [{ field: 'comments', value: { id: 'C2', text: 'DM den gönderdim', from: { id: IG, username: 'biz' }, media: { id: 'M1' } } }] }] };
  assert.deepEqual(webhookOlaylari(govde, IG), []);
});

test('mesaj, hızlı yanıt ve geri dönüş (postback) olaylarını çevirir', () => {
  const govde = {
    object: 'instagram',
    entry: [{
      id: IG,
      messaging: [
        { sender: { id: 'U1' }, recipient: { id: IG }, timestamp: 1, message: { mid: 'm1', text: 'klavuz' } },
        { sender: { id: 'U2' }, recipient: { id: IG }, timestamp: 2, message: { mid: 'm2', text: 'Takip ettim ✅', quick_reply: { payload: 'TAKIP_ETTIM:kilavuz' } } },
        { sender: { id: 'U3' }, recipient: { id: IG }, timestamp: 3, postback: { mid: 'm3', title: 'Kılavuzu gönder', payload: 'GONDER:kilavuz' } },
      ],
    }],
  };
  assert.deepEqual(webhookOlaylari(govde, IG), [
    { tur: 'mesaj', olayId: 'mesaj:m1', kisiId: 'U1', metin: 'klavuz', yuk: null },
    { tur: 'mesaj', olayId: 'mesaj:m2', kisiId: 'U2', metin: 'Takip ettim ✅', yuk: 'TAKIP_ETTIM:kilavuz' },
    { tur: 'mesaj', olayId: 'mesaj:m3', kisiId: 'U3', metin: 'Kılavuzu gönder', yuk: 'GONDER:kilavuz' },
  ]);
});

test('yankı, okundu, tepki ve silinen mesajları atlar', () => {
  const govde = {
    object: 'instagram',
    entry: [{
      id: IG,
      messaging: [
        { sender: { id: IG }, recipient: { id: 'U1' }, message: { mid: 'e1', text: 'linkler', is_echo: true } },
        { sender: { id: 'U1' }, recipient: { id: IG }, read: { mid: 'x' } },
        { sender: { id: 'U1' }, recipient: { id: IG }, reaction: { mid: 'x', action: 'react' } },
        { sender: { id: 'U1' }, recipient: { id: IG }, message: { mid: 'd1', is_deleted: true } },
      ],
    }],
  };
  assert.deepEqual(webhookOlaylari(govde, IG), []);
});

test('bozuk ya da başka nesneye ait gövdede boş liste döner', () => {
  assert.deepEqual(webhookOlaylari(null, IG), []);
  assert.deepEqual(webhookOlaylari({ object: 'page', entry: [] }, IG), []);
  assert.deepEqual(webhookOlaylari({ object: 'instagram', entry: [{ changes: [{ field: 'comments', value: null }] }] }, IG), []);
});
