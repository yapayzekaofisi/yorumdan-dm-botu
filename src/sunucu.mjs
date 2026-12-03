// Meta'nın bildirim (webhook) gönderdiği küçük web sunucusu. Yalnız 127.0.0.1'de dinler;
// internete bir tünel (ör. Tailscale Funnel, Cloudflare Tunnel) üzerinden açılır.
//   GET  .../webhook  : Meta'nın abonelik doğrulaması
//   POST .../webhook  : bildirimler (imza zorunlu)
//   GET  .../saglik   : çalışıyor mu
import http from 'node:http';
import { imzaDogru } from './imza.mjs';

const GOVDE_EN_FAZLA = 1_000_000;

export function sunucuKur({ motor, dogrulamaKelimesi, uygulamaSirri, durumBilgisi = () => ({}), gunluk = () => {} }) {
  return http.createServer((istek, cevap) => {
    const url = new URL(istek.url, 'http://yerel');
    const yol = url.pathname.replace(/\/+$/, '');
    const bitir = (kod, metin = '', tur = 'text/plain; charset=utf-8') => {
      cevap.writeHead(kod, { 'Content-Type': tur });
      cevap.end(metin);
    };

    if (istek.method === 'GET' && yol.endsWith('/saglik')) {
      return bitir(200, JSON.stringify({ durum: 'calisiyor', ...durumBilgisi() }), 'application/json');
    }
    if (!yol.endsWith('/webhook')) return bitir(404, 'yok');

    if (istek.method === 'GET') {
      const p = url.searchParams;
      if (p.get('hub.mode') === 'subscribe' && dogrulamaKelimesi && p.get('hub.verify_token') === dogrulamaKelimesi) {
        return bitir(200, p.get('hub.challenge') ?? '');
      }
      return bitir(403, 'dogrulama basarisiz');
    }
    if (istek.method !== 'POST') return bitir(405, 'izin yok');

    const parcalar = [];
    let boy = 0;
    let asti = false;
    istek.on('data', p => {
      if (asti) return;
      boy += p.length;
      if (boy > GOVDE_EN_FAZLA) {
        asti = true;
        bitir(413, 'cok buyuk');
        istek.resume();
        return;
      }
      parcalar.push(p);
    });
    istek.on('end', () => {
      if (asti) return;
      const ham = Buffer.concat(parcalar);
      if (!imzaDogru(ham, istek.headers['x-hub-signature-256'], uygulamaSirri)) {
        gunluk({ tur: 'imza-gecersiz' });
        return bitir(401, 'imza gecersiz');
      }
      let govde;
      try {
        govde = JSON.parse(ham.toString('utf8'));
      } catch {
        return bitir(400, 'gecersiz json');
      }
      // Meta hızlı cevap ister; işi cevaptan sonra yaparız.
      bitir(200, 'EVENT_RECEIVED');
      Promise.resolve(motor.isle(govde)).catch(e => gunluk({ tur: 'hata', yer: 'isle', hata: e.message }));
    });
  });
}
