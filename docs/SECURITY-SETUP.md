# Kimlik ve Hesap Güvenliği Kurulum Rehberi

Bu belge geliştirme ortamındaki ilk kimlik doğrulama kurulumunu açıklar. Üretim dağıtımı veya güvenlik onayı değildir.

## 1. Gerekli ortam değişkenleri

- DATABASE_URL: PostgreSQL bağlantısı.
- BOOTSTRAP_SECRET: İlk yönetici hesabı için tek kullanımlık, en az 32 karakterli gizli değer.
- RESEND_API_KEY: Resend API anahtarı.
- EMAIL_FROM: Resend üzerinde doğrulanmış gönderici adresi.
- APP_BASE_URL: Uygulamanın HTTPS taban adresi.
- MFA_ENCRYPTION_KEY: TOTP sırlarının AES-256-GCM ile şifrelenmesi için 32 baytlık hex anahtar.

Anahtarları kaynak koduna, .env.example dosyasına veya Git deposuna koymayın. Sunucu ortamının gizli değişken yöneticisinde saklayın.

Üretim ortamı için örnek üretim komutları:

```bash
openssl rand -base64 48
openssl rand -hex 32
```

İlk çıktı BOOTSTRAP_SECRET, ikinci çıktı MFA_ENCRYPTION_KEY için kullanılabilir.

## 2. E-posta gönderimi

1. Resend hesabı oluşturun.
2. Gönderim yapacağınız alan adını doğrulayın.
3. API anahtarını üretin.
4. RESEND_API_KEY ve doğrulanmış EMAIL_FROM değerlerini sunucu ortamına ekleyin.
5. APP_BASE_URL değerini son kullanıcıların erişeceği HTTPS adresi olarak tanımlayın.

E-posta hizmeti hazır değilse parola kurtarma ve davet uçları 503 döndürür; e-postanın gönderildiğini varsaymaz.

## 3. İlk yönetici hesabı

1. PostgreSQL veritabanını oluşturun.
2. Geliştirme ortamında npm run db:push ile şemayı eşitleyin.
3. BOOTSTRAP_SECRET değişkenini tanımlayın.
4. /api/auth/bootstrap adresine x-bootstrap-secret başlığı ve yönetici e-posta/ad/parola bilgileriyle bir defa POST isteği gönderin.
5. İlk yönetici oluşturulduktan sonra BOOTSTRAP_SECRET değerini ortamdan kaldırın.
6. /login üzerinden giriş yapın.

İlk yönetici kurulum uç noktası, kullanıcı tablosu boş değilse ikinci kez hesap oluşturmaz.

## 4. MFA kurulumu

1. MFA_ENCRYPTION_KEY değerini tanımlayın.
2. Yönetici hesabıyla oturum açın.
3. /account ekranında MFA kurulumunu başlatın.
4. Gösterilen gizli anahtarı Authenticator uygulamasına manuel olarak ekleyin.
5. Uygulamanın ürettiği altı haneli kodla kurulumu doğrulayın.
6. Gösterilen kurtarma kodlarını parola yöneticisi veya başka güvenli çevrimdışı ortamda saklayın.

Kurtarma kodları etkinleştirme sırasında yalnızca bir kez gösterilir. Kod kaybı halinde TOTP erişimi devam ediyorsa MFA kapatılıp yeniden kurulabilir. MFA_ENCRYPTION_KEY kaybedilirse kayıtlı TOTP sırları çözülemez; anahtarın güvenli yedeği zorunludur.

MFA şu an kullanıcı tarafından isteğe bağlı etkinleştirilir; tüm hesaplar için zorunlu kılınmış değildir.

## 5. Kullanıcı daveti

1. ADMIN rolündeki kullanıcı /users/invite ekranını açar.
2. E-posta, ad, sistem rolü ve birim üyeliklerini tanımlar.
3. Davet e-postası gönderilir.
4. Davet alan kişi 48 saat içinde bağlantıyı açıp kendi parolasını belirler.

E-posta bağlantısı davet edilen adrese erişimi doğrular. Davet süresi dolmuşsa yönetici yeni davet oluşturmalıdır.

## 6. Güvenlik sınırları

- Giriş denemesi sınırı veritabanı tabanlıdır; çoklu uygulama örnekleri ve güvenilir proxy yapılandırmasıyla yük testi yapılmalıdır.
- x-forwarded-for başlığı yalnızca güvenilir ters vekil tarafından yeniden yazılmalıdır. İstemcinin gönderdiği başlığa güvenilmemelidir.
- MFA zorunluluğu, parola politikası, rol matrisi ve davet akışları üretim öncesinde bağımsız güvenlik testlerinden geçirilmelidir.
- Uygulama henüz kurumsal kimlik sağlayıcı, gelişmiş hesap kurtarma veya kapsamlı oturum cihaz yönetimi sunmaz.
- Üretim veritabanı için Prisma migration dosyaları, geri alma stratejisi, yedekleme ve geri yükleme testleri ayrıca hazırlanmalıdır.
- Gerçek kullanıcı verisi yüklemeden önce KVKK ve kurumsal veri koruma değerlendirmesi yapılmalıdır.
