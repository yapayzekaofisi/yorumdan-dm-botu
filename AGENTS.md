# Bu depoda çalışacak yapay zekâlar ve insanlar için

Bu bot bilerek **yapay zekâsız** yazıldı. Her kararı sabit kurallarla verir; Claude, Codex, Gemini ya da bir insan aynı kurallarla bakımını yapabilir.

## Kesin kurallar

1. **Bota yapay zekâ ekleme.** Cevap üretmek için bir dil modeli çağrılmaz. Yeni davranış = yeni kural + yeni test.
2. **Gizli bilgiye dokunma.** `.env`, `veri/anahtar.json` ve `veri/durum.json` dosyalarını okuma, ekrana yazdırma, commit etme, bir yere gönderme. `.gitignore` bunları dışarıda tutar; `test/gizlilik.test.mjs` depoda anahtar, e-posta, IP ya da kişisel yol kalmadığını denetler.
3. **Önce test.** Her değişiklikten önce ve sonra `npm test`. Davranış değişikliğinde önce başarısız olan testi yaz, sonra kodu.
4. **Dış bağımlılık ekleme.** Sadece Node.js'in kendi modülleri (Node 18+). `npm install` gerektiren bir şey eklenmez.
5. **Toplu mesaj, spam, takip/beğeni otomasyonu yok.** Bot yalnız kendisine yazan ya da yorum yapan kişiye, Instagram'ın izin verdiği süre içinde cevap verir.

## Dosyalar

| Dosya | Görevi |
|---|---|
| `src/akis.mjs` | **Bütün kararlar.** Saf işlevler: girdi (olay, kişinin durumu, ayarlar, saat, takip bilgisi) → yapılacaklar + yeni durum |
| `src/metin.mjs` | Anahtar kelime eşleştirme (Türkçe harf, ek, tek harflik yazım hatası) |
| `src/olaylar.mjs` | Meta webhook gövdesini sade olaylara çevirir; yankı/okundu/tepki atlanır |
| `src/motor.mjs` | Olayları sırayla işler, tekrarı önler, sınırları uygular, kararı Instagram'a uygular |
| `src/instagram.mjs` | Instagram API çağrıları (özel yanıt, DM, profil/takip, yoruma cevap, anahtar yenileme) |
| `src/sunucu.mjs` | Web sunucusu: `/webhook` doğrulama + imzalı bildirim, `/saglik` |
| `src/ayar.mjs` | `ayarlar.json` denetimi ve `.env` okuma |
| `src/depo.mjs` | Durum dosyası (atomik yazım) |
| `bin/calistir.mjs` | Servis girişi: zamanlayıcılar (30 sn yoklama, 6 saatte temizlik, saatlik anahtar kontrolü) |
| `bin/deneme.mjs` | Instagram'a bağlanmadan akış provası |

## Kişinin aşamaları

`yok` → `yanit_bekleniyor` (özel yanıt gitti, kişinin yazması bekleniyor) → `takip_bekleniyor` (takip rica edildi, bot yokluyor) → `gonderildi`.

## Sık işler

- **Mesaj ya da kelime değiştirmek:** sadece `ayarlar.json`. Kod değişmez. Sonra `systemctl restart yorumdan-dm-botu`.
- **Yeni kelime-link kuralı:** `kurallar` listesine `{ "ad": "telegram", "kelimeler": ["telegram"], "mesaj": "..." }` ekle. Kurallar sırayla denenir, ilk eşleşen kazanır.
- **Botu durdurmak:** `veri/KAPALI` dosyası oluştur; silince devam eder.
- **Sorun bakmak:** `veri/gunluk.jsonl` (ya da `journalctl -u yorumdan-dm-botu -n 100`). `tur: "hata"` satırlarındaki `kod`:
  - `190`: erişim anahtarı geçersiz ya da süresi dolmuş → kullanıcı Meta panelinden yeni anahtar alır, `.env`'e yazar, servis yeniden başlatılır.
  - `10`, `200`, `230`: izin eksik ya da kişi henüz yazmadığı için profil okunamıyor (takip bilgisi alınamadı; akış bunu bekler).
  - `4`, `17`, `32`, `613`: Instagram hız sınırı → bekle; `sinirlar.saatlikIslem` değerini düşür.
- **Takip şartını kapatmak:** `ayarlar.json` içinde `"takipSarti": false`.

## Instagram kuralları (değişmez)

- Yorum yapana yorumdan sonraki 7 gün içinde **tek** özel yanıt.
- DM yalnız kişinin son mesajından sonraki 24 saat içinde (bot 23,5 saatte keser).
- Takip bilgisi (`is_user_follow_business`) kişi bize yazdıktan sonra okunabilir.
- Hızlı yanıt düğmesi yazısı en fazla 20 karakter.
