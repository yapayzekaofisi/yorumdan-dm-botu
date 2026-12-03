// Instagram API (Instagram ile Giriş) istemcisi. Sadece botun kullandığı beş çağrı var.
// Belgeler: developers.facebook.com/docs/instagram-platform

export class InstagramHatasi extends Error {
  constructor(mesaj, durum, kod) {
    super(mesaj);
    this.name = 'InstagramHatasi';
    this.durum = durum;
    this.kod = kod;
  }
}

export function instagramIstemcisi({ igId, anahtar, surum = 'v23.0', fetch = globalThis.fetch, taban = 'https://graph.instagram.com' }) {
  async function istek(yol, { method = 'GET', govde } = {}) {
    const headers = { Authorization: `Bearer ${anahtar()}` };
    if (govde) headers['Content-Type'] = 'application/json';
    const cevap = await fetch(`${taban}/${surum}/${yol}`, { method, headers, body: govde ? JSON.stringify(govde) : undefined });
    const veri = await cevap.json().catch(() => ({}));
    if (!cevap.ok || veri?.error) {
      throw new InstagramHatasi(veri?.error?.message ?? `HTTP ${cevap.status}`, cevap.status, veri?.error?.code ?? null);
    }
    return veri;
  }

  const mesajGovdesi = (metin, dugmeler = []) => {
    const message = { text: metin };
    if (dugmeler.length) message.quick_replies = dugmeler.map(d => ({ content_type: 'text', title: d.baslik, payload: d.yuk }));
    return message;
  };

  return {
    // Yorum yapan kişiye tek seferlik özel yanıt (yorumdan sonraki 7 gün içinde).
    ozelYanit: (yorumId, metin, dugmeler) =>
      istek(`${igId}/messages`, { method: 'POST', govde: { recipient: { comment_id: yorumId }, message: mesajGovdesi(metin, dugmeler) } }),

    // DM. Kişinin son mesajından sonraki 24 saat içinde gönderilebilir.
    mesajGonder: (kisiId, metin, dugmeler) =>
      istek(`${igId}/messages`, { method: 'POST', govde: { recipient: { id: kisiId }, message: mesajGovdesi(metin, dugmeler) } }),

    // Kişi bize yazdıktan sonra çalışır; takip bilgisi is_user_follow_business alanında.
    async profil(kisiId) {
      const v = await istek(`${kisiId}?fields=${encodeURIComponent('username,is_user_follow_business')}`);
      return { kullaniciAdi: v.username ?? null, takipEdiyor: typeof v.is_user_follow_business === 'boolean' ? v.is_user_follow_business : null };
    },

    yorumaCevap: (yorumId, metin) => istek(`${yorumId}/replies`, { method: 'POST', govde: { message: metin } }),

    // Uzun süreli anahtar 60 gün geçerli; en az 24 saatlikken yenilenebilir.
    async anahtarYenile() {
      const url = `${taban}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(anahtar())}`;
      const cevap = await fetch(url);
      const veri = await cevap.json().catch(() => ({}));
      if (!cevap.ok || !veri.access_token) throw new InstagramHatasi(veri?.error?.message ?? `HTTP ${cevap.status}`, cevap.status, veri?.error?.code ?? null);
      return { anahtar: veri.access_token, sureSn: veri.expires_in ?? null };
    },
  };
}
