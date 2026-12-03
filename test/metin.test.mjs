import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sadelestir, kelimeVarMi, metindenKural } from '../src/metin.mjs';

test('Türkçe harfleri ve büyük harfleri sadeleştirir', () => {
  assert.equal(sadelestir('KILAVUZ İste Şimdi Ğüöç'), 'kilavuz iste simdi guoc');
});

test('yazım hatalı ve ekli halleri yakalar', () => {
  for (const m of ['kılavuz', 'Kılavuz lütfen', 'KLAVUZ', 'kilavuzu atar mısın', 'kılavız', 'Kılavuzz 🙏', 'klavuzunu gönder', 'kılavuz.']) {
    assert.ok(kelimeVarMi(m, ['kılavuz']), m);
  }
});

test('ilgisiz metni yakalamaz', () => {
  for (const m of ['harika video', 'kavuz', 'kılıf', '', '   ']) {
    assert.ok(!kelimeVarMi(m, ['kılavuz']), m);
  }
});

test('kısa kelimede yalnız tam ya da ekli hali kabul eder', () => {
  assert.ok(kelimeVarMi('linki at', ['link']));
  assert.ok(kelimeVarMi('Link?', ['link']));
  assert.ok(!kelimeVarMi('lin', ['link']));
  assert.ok(!kelimeVarMi('lnk', ['link']));
});

test('metin yoksa ya da dize değilse false döner', () => {
  assert.equal(kelimeVarMi(undefined, ['kılavuz']), false);
  assert.equal(kelimeVarMi(null, ['kılavuz']), false);
});

test('metindenKural ilk eşleşen kuralı döndürür', () => {
  const kurallar = [
    { ad: 'telegram', kelimeler: ['telegram'] },
    { ad: 'kilavuz', kelimeler: ['kılavuz', 'link'] },
  ];
  assert.equal(metindenKural('kılavuz lütfen', kurallar)?.ad, 'kilavuz');
  assert.equal(metindenKural('telegram botu kılavuz', kurallar)?.ad, 'telegram');
  assert.equal(metindenKural('süper', kurallar), null);
});
