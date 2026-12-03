#!/usr/bin/env node
// Prova: Instagram'a bağlanmadan, sahte bildirimlerle botun bütün akışını oynatır.
// Kimseye mesaj gitmez. Çalıştır: npm run deneme
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { motorKur } from '../src/motor.mjs';
import { bellekDeposu } from '../src/depo.mjs';
import { ayarDogrula } from '../src/ayar.mjs';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ayarYolu = fs.existsSync(path.join(KOK, 'ayarlar.json')) ? path.join(KOK, 'ayarlar.json') : path.join(KOK, 'ayarlar.ornek.json');
const ayarlar = JSON.parse(fs.readFileSync(ayarYolu, 'utf8'));
const hatalar = ayarDogrula(ayarlar);
if (hatalar.length) {
  console.error(`Ayar hatası:\n- ${hatalar.join('\n- ')}`);
  process.exit(1);
}

const renk = process.stdout.isTTY ? { gri: s => `\x1b[90m${s}\x1b[0m`, yesil: s => `\x1b[32m${s}\x1b[0m`, sari: s => `\x1b[33m${s}\x1b[0m`, mavi: s => `\x1b[36m${s}\x1b[0m` } : { gri: s => s, yesil: s => s, sari: s => s, mavi: s => s };
const IG = 'HESABIM';
let simdi = Date.UTC(2026, 0, 1, 9, 0, 0);
const saat = () => new Date(simdi).toISOString().slice(11, 16);
const takip = {};
const ilkSatir = m => m.split('\n')[0] + (m.includes('\n') ? ' …' : '');
const dugme = d => (d?.length ? '  ' + d.map(x => `[${x.baslik}]`).join(' ') : '');

const api = {
  ozelYanit: async (yorumId, metin, d) => console.log(renk.yesil(`        → özel yanıt: ${ilkSatir(metin)}`) + renk.sari(dugme(d))),
  mesajGonder: async (kisiId, metin, d) => console.log(renk.yesil(`        → DM @${kisiId}: ${ilkSatir(metin)}`) + renk.sari(dugme(d))),
  yorumaCevap: async (yorumId, metin) => console.log(renk.yesil(`        → yoruma cevap: ${metin}`)),
  profil: async id => ({ kullaniciAdi: id, takipEdiyor: takip[id] ?? null }),
};
const motor = motorKur({ igId: IG, ayarlar, depo: bellekDeposu(), api, saat: () => simdi });

let sayac = 0;
const yorum = (kisi, metin) => {
  console.log(`[${saat()}] ${renk.mavi('@' + kisi)} yorum yazdı: "${metin}"`);
  return motor.isle({ object: 'instagram', entry: [{ id: IG, changes: [{ field: 'comments', value: { id: `Y${++sayac}`, text: metin, from: { id: kisi, username: kisi }, media: { id: 'REELS1' } } }] }] });
};
const dm = (kisi, metin, yuk) => {
  console.log(`[${saat()}] ${renk.mavi('@' + kisi)} DM: "${metin}"${yuk ? renk.gri(' (düğmeye bastı)') : ''}`);
  return motor.isle({ object: 'instagram', entry: [{ id: IG, messaging: [{ sender: { id: kisi }, recipient: { id: IG }, message: { mid: `M${++sayac}`, text: metin, ...(yuk ? { quick_reply: { payload: yuk } } : {}) } }] }] });
};
const bekle = async dk => {
  simdi += dk * 60_000;
  await motor.yokla();
};
const baslik = s => console.log('\n' + renk.gri(`— ${s}`));

baslik('1) Takip eden kişi yorum yazıyor (takip bilgisi hemen görünüyor)');
takip.takipci_kisi = true;
await yorum('takipci_kisi', 'Kılavuz lütfen 🙏');

baslik('2) Takip etmeyen kişi: önce cevap, sonra takip ricası, takip edince linkler kendiliğinden');
await yorum('yeni_kisi', 'klavuz');
await bekle(2);
takip.yeni_kisi = false;
await dm('yeni_kisi', 'Kılavuzu gönder', 'GONDER:kilavuz');
await bekle(1);
console.log(renk.gri(`[${saat()}] (bot yokladı: henüz takip yok)`));
takip.yeni_kisi = true;
console.log(renk.gri(`[${saat()}] @yeni_kisi hesabı takip etti`));
await bekle(1);

baslik('3) DM\'den doğrudan anahtar kelime');
takip.dm_kisi = true;
await dm('dm_kisi', 'kılavuzu atar mısın?');

baslik('4) Konuyla ilgisiz yorum ve mesaj: bot karışmaz');
await yorum('baska_kisi', 'Harika olmuş!');
await dm('baska_kisi', 'Merhaba, bir sorum var');
console.log(renk.gri('        (cevap yok, insan cevaplar)'));

console.log('\n' + JSON.stringify(motor.ozet()));
