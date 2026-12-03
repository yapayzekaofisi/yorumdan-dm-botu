// Instagram webhook gövdesini sade olaylara çevirir. Kendi hesabımızdan gelenler,
// yankılar (bizim gönderdiğimiz mesajlar), okundu bilgisi ve tepkiler atlanır.

export function webhookOlaylari(govde, igId) {
  if (!govde || govde.object !== 'instagram' || !Array.isArray(govde.entry)) return [];
  const olaylar = [];
  for (const kayit of govde.entry) {
    for (const degisim of kayit?.changes ?? []) {
      const o = yorumOlayi(degisim, igId);
      if (o) olaylar.push(o);
    }
    for (const m of kayit?.messaging ?? []) {
      const o = mesajOlayi(m, igId);
      if (o) olaylar.push(o);
    }
  }
  return olaylar;
}

function yorumOlayi(degisim, igId) {
  if (!['comments', 'live_comments'].includes(degisim?.field)) return null;
  const v = degisim.value;
  if (!v?.id || !v.from?.id || v.from.id === igId) return null;
  return {
    tur: 'yorum',
    olayId: `yorum:${v.id}`,
    yorumId: v.id,
    kisiId: v.from.id,
    kullaniciAdi: v.from.username ?? null,
    metin: v.text ?? '',
    medyaId: v.media?.id ?? null,
  };
}

function mesajOlayi(m, igId) {
  const kisiId = m?.sender?.id;
  if (!kisiId || kisiId === igId) return null;
  if (m.message) {
    const msj = m.message;
    if (!msj.mid || msj.is_echo || msj.is_deleted || msj.is_unsupported) return null;
    return { tur: 'mesaj', olayId: `mesaj:${msj.mid}`, kisiId, metin: msj.text ?? '', yuk: msj.quick_reply?.payload ?? null };
  }
  if (m.postback?.mid) {
    return { tur: 'mesaj', olayId: `mesaj:${m.postback.mid}`, kisiId, metin: m.postback.title ?? '', yuk: m.postback.payload ?? null };
  }
  return null;
}
