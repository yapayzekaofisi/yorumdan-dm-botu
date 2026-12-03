# Yorumdan DM Botu

Instagram'da gönderinin altına **"kılavuz"** (ya da senin belirlediğin bir kelime) yazan kişiye linkleri **DM'den otomatik** gönderen küçük bir bot.

Ben mobilyacıyım ama yapay zekâyla aktif uğraşıyorum. Videolarımın altına "kılavuz" yazan çok kişi oluyor, hepsine tek tek yetişemiyorum. Bu botu bunun için yazdım ve sizinle paylaşıyorum. Ücretli bir otomasyon aracına gerek yok, kendi sunucunda çalışır.

**Bilerek yapay zekâ kullanmıyor.** Bütün kararlar sabit kurallarla veriliyor: aynı durumda hep aynı şeyi yapar, kotası dolmaz, ücreti yoktur. Bakımını herhangi bir yapay zekâ (Claude, Codex, Gemini...) ya da bir insan kolayca yapabilir; kurallar [AGENTS.md](AGENTS.md) dosyasında.

## Ne yapar?

```
Yoruma "kılavuz" yazıldı
   │
   ├─ Takip ettiği görünüyorsa ─────────────► Özel yanıtla linkler gider
   │
   └─ Takip bilgisi görünmüyorsa ───────────► Özel yanıt: "Bu mesaja yaz ya da düğmeye bas"
                                                 │
                                   Kişi yazdı / düğmeye bastı
                                                 │
                       ┌─────────────────────────┴───────────────────────┐
                 Takip ediyor                                       Takip etmiyor
                       │                                                 │
                 Linkler gider                    "Takip edersen linkler kendiliğinden gelecek"
                                                                         │
                                         Bot belli aralıklarla takibi yoklar (24 saat boyunca)
                                                                         │
                                                Takip görülünce linkler kendiliğinden gider
```

- Yoruma ayrıca herkese açık kısa bir cevap yazar ("DM'den gönderdim 📩"); istersen kapatırsın.
- DM'den doğrudan "kılavuz" yazana da aynı akış işler.
- Konuyla ilgisi olmayan yorum ve mesajlara **karışmaz**; onları sen cevaplarsın.
- Yazım hatalarını ve ekleri tanır: *klavuz, kılavuzu, KILAVUZ, kılavız...*
- Birden fazla kelime-mesaj kuralı tanımlayabilirsin (ör. "telegram" yazana başka link).

Neden ilk mesajda takip sorulamıyor? Instagram, yorumu yapan kişiye **tek bir** özel yanıt göndermene ve takip bilgisini ancak o kişi sana bir kez yazdıktan sonra görmene izin veriyor. Akış bu kurala göre kuruldu.

## Hemen dene (Instagram'a bağlanmadan)

Node.js 18 veya üstü yeter, başka paket yok.

```
npm test        # bütün testler
npm run deneme  # sahte yorum ve mesajlarla bütün akışı ekranda oynatır
```

## Kurulum

1. **Meta uygulaması:** [docs/META-KURULUM.md](docs/META-KURULUM.md) adım adım anlatıyor (erişim anahtarı, webhook, izinler).
2. **Ayarlar:** `.env.ornek` dosyasını `.env` adıyla kopyala ve doldur. `ayarlar.ornek.json` dosyasını `ayarlar.json` adıyla kopyala; hesap adını, kelimeleri ve linkleri kendine göre değiştir.
3. **Sunucu:** Linux sunucuda `sudo sh kur/sunucuya-kur.sh` çalıştır. Bot `systemd` servisi olarak açılır, sadece `127.0.0.1:8790` adresini dinler.
4. **İnternete aç:** Meta'nın bildirim gönderebilmesi için HTTPS bir adres gerekiyor. Ücretsiz yollar: Tailscale Funnel ya da Cloudflare Tunnel. Webhook adresin `https://<adresin>/ig/webhook` olur.

Önce `.env` içinde `KURU_CALISMA=1` ile aç: bot hiçbir şey göndermez, ne yapacağını günlüğe yazar. Doğru çalıştığını görünce `0` yap.

## Ayarlar (`ayarlar.json`)

| Alan | Ne işe yarar |
|---|---|
| `hesapAdi` | Mesajlardaki `{hesap}` yerine yazılır |
| `takipSarti` | `true`: linkler takip edene gider. `false`: herkese hemen gider |
| `takipKontrolHatasinda` | Takip bilgisi alınamazsa: `gonder` (linki yine gönder) ya da `bekle` |
| `herkeseAcikCevap` / `herkeseAcikCevaplar` | Yoruma yazılacak kısa cevaplar (anahtar kelime içeremez) |
| `kurallar` | Her biri: `ad`, `kelimeler`, `mesaj` (gönderilecek linkler) |
| `mesajlar` | Akıştaki diğer mesajlar ve düğme yazıları (en fazla 20 karakter) |
| `sinirlar` | Hatırlatma sayısı, kişi başı günlük gönderim, saatlik toplam işlem |
| `yoklamaDakikalari` | Takip bekleyen kişinin son mesajından kaç dakika sonra takibin yeniden sorulacağı |

Bot açılırken ayarları denetler; hatalı ayarla çalışmaz ve neyin yanlış olduğunu yazar.

## Günlük kullanım

- **Durdurmak:** `veri/KAPALI` adında boş bir dosya oluştur (`touch veri/KAPALI`). Silince devam eder. Servisi durdurmaya gerek yok.
- **Kayıtlar:** `veri/gunluk.jsonl` ya da `journalctl -u yorumdan-dm-botu`. Mesaj metni ve kullanıcı adı kaydedilmez.
- **Sağlık:** `curl -s 127.0.0.1:8790/saglik`
- **Mesajı değiştirmek:** `ayarlar.json`'u düzenle, `systemctl restart yorumdan-dm-botu`.

## Bilmen gerekenler

- Instagram kuralları: yorumdan sonra 7 gün içinde **bir** özel yanıt; kişinin son mesajından sonra 24 saat boyunca DM. Bot bu sınırların dışına çıkmaz.
- **Takip şartı hakkında:** "takip edersen gönderirim" kurgusu Meta'nın teşvik kurallarına göre tartışmalı bir alan. Mesajlar bu yüzden rica diliyle yazıldı. Risk almak istemezsen `takipSarti: false` yap.
- Herkese açık hale gelmesi için Meta uygulamasının **App Review** (uygulama incelemesi) sürecinden geçmesi gerekir; o zamana kadar sadece uygulamada rolü olan hesaplarla test edilir. Ayrıntı: [docs/META-KURULUM.md](docs/META-KURULUM.md).
- Otomatik mesajlarda otomatik olduğu yazıyor. Toplu DM, spam ya da sahte hesap için kullanma.

## Lisans

MIT. Kullan, değiştir, paylaş.
