// Meta her bildirimi uygulama sırrıyla imzalar (X-Hub-Signature-256). İmzası tutmayan istek sahtedir.
import crypto from 'node:crypto';

export function imzaDogru(hamGovde, baslik, sir) {
  if (!sir || typeof baslik !== 'string' || !baslik.startsWith('sha256=')) return false;
  const beklenen = Buffer.from('sha256=' + crypto.createHmac('sha256', sir).update(hamGovde).digest('hex'));
  const gelen = Buffer.from(baslik);
  return gelen.length === beklenen.length && crypto.timingSafeEqual(gelen, beklenen);
}
