# Meta (Instagram) tarafının kurulumu

Bu adımları hesabın sahibi yapar: giriş, şifre, doğrulama kodu ve erişim anahtarı sana aittir, kimseyle paylaşma. Hepsi ücretsiz.

## Gerekenler

- Instagram **profesyonel** hesap (İşletme ya da İçerik Üreticisi).
- [developers.facebook.com](https://developers.facebook.com) hesabı.
- Botun çalışacağı bir sunucu ve internete açık bir HTTPS adresi (bkz. README, "İnternete aç").

## 1. Instagram'da mesaj erişimini aç

Instagram uygulaması → Ayarlar → **Mesajlar ve hikâye yanıtları** → **Mesaj kontrolleri** → **Bağlı araçlar** → **Mesajlara erişime izin ver**'i aç. Kapalıysa bot DM gönderemez.

## 2. Uygulamayı oluştur

1. developers.facebook.com → **Uygulamalarım** → **Uygulama oluştur**.
2. Kullanım durumu olarak **"Instagram'daki mesajları ve içeriği yönet"** (Instagram API) seçeneğini seç.
3. Uygulama panelinde **Instagram** → **Instagram girişi ile API kurulumu** bölümüne gir.

## 3. Erişim anahtarı ve kimlikler

1. **Erişim anahtarları oluştur** kısmında **Hesap ekle** ile kendi Instagram hesabına giriş yap ve izinleri onayla.
2. Hesabın yanında çıkan **Instagram kullanıcı kimliğini** `.env` içindeki `IG_KULLANICI_ID`'ye yaz.
3. **Anahtar oluştur** ile çıkan uzun anahtarı `IG_ERISIM_ANAHTARI`'na yaz. 60 gün geçerli; bot her hafta kendisi yeniler.
4. Aynı sayfadaki **Instagram uygulama sırrını** `UYGULAMA_SIRRI`'na yaz.
   - Bildirimlerin imzası tutmazsa (günlükte `imza-gecersiz`), **Uygulama ayarları → Temel → Uygulama sırrı** değerini dene.

## 4. Webhook (bildirim) bağlantısı

1. Önce botu sunucuda çalıştır ve HTTPS adresini aç (README). `curl https://<adresin>/ig/saglik` cevap vermeli.
2. Aynı sayfada **Webhook'ları yapılandır**:
   - **Geri arama URL'si:** `https://<adresin>/ig/webhook`
   - **Doğrulama belirteci:** `.env` içindeki `DOGRULAMA_KELIMESI` ile aynı
   - **Doğrula ve kaydet**
3. Abone olunacak alanlar: **comments**, **messages**, **messaging_postbacks**.
4. Hesabın yanındaki webhook aboneliği anahtarını aç.

## 5. Önce kendinle dene

Uygulama **Geliştirme** modundayken bot yalnız uygulamada rolü olan hesaplardan gelen yorum ve mesajları görür. **Uygulama rolleri → Roller → Instagram test kullanıcısı** olarak ikinci bir hesabını ekle, o hesapla bir gönderine "kılavuz" yaz ve akışı izle.

İlk günler `.env` içinde `KURU_CALISMA=1` ile çalıştırmak en güvenlisi: bot hiçbir şey göndermez, ne yapacağını `veri/gunluk.jsonl`'a yazar.

## 6. Herkes için açmak (App Review)

Yabancı hesapların yorumlarına cevap verebilmek için uygulamanın şu izinler için **Gelişmiş Erişim** alması gerekir: `instagram_business_basic`, `instagram_business_manage_comments`, `instagram_business_manage_messages`.

App Review'da istenenler:
- **Gizlilik politikası adresi:** [GIZLILIK-POLITIKASI.md](GIZLILIK-POLITIKASI.md) metnini kendi sitende yayınla.
- **Veri silme talimatı:** aynı sayfadaki "Verilerin silinmesi" bölümü yeter.
- **Ekran kaydı:** test hesabıyla yorum yaz → özel yanıt → düğmeye bas → linkler gelsin. Kaydı yaparken kendi bilgilerini gizle.
- **Kullanım açıklaması:** "Gönderilerimize anahtar kelimeyle yorum yapan kişilere, istedikleri ücretsiz kılavuz linklerini DM'den gönderiyoruz. Yalnız kendisi yazan kişiye, Instagram'ın izin verdiği süre içinde cevap verilir; toplu mesaj gönderilmez."
- Meta isterse işletme doğrulaması.

## 7. Eski otomatik yanıtları kapat

Meta Business Suite ya da Instagram uygulamasında aynı kelimeye (ör. "kılavuz") kurulu bir **otomatik yanıt** varsa kapat; yoksa kişiye iki mesaj gider.
