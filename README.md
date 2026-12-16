# VAMOLA Doküman ve Kayıt Yönetim Sistemi

VAMOLA'nın kendi ürettiği kurumsal, yönetsel, operasyonel, ürün, teknik, akademik ve eğitim dokümanlarını uçtan uca yönetmek; dış kaynaklı dokümanları sahiplenmeden referans olarak ilişkilendirmek için geliştirilen bağımsız web uygulaması.

## Teknoloji

- Next.js 15 / React 19
- TypeScript
- Prisma ORM
- PostgreSQL
- Node.js 20+

## Yerel geliştirme

1. Bağımlılıkları yükleyin: `npm install`
2. `.env.example` dosyasını `.env` olarak kopyalayın ve PostgreSQL bağlantısını tanımlayın.
3. Prisma istemcisini üretin: `npm run db:generate`
4. Geliştirme veritabanını eşitleyin: `npm run db:push`
5. Uygulamayı başlatın: `npm run dev`

Uygulama varsayılan olarak http://localhost:3000 adresinde açılır.

## Testler

`npm test` birim testlerini ve PostgreSQL üzerinde çalışan API entegrasyon testlerini yürütür. Gerçek HTTP oturum/çerez testleri için uygulamayı başlatıp `API_BASE_URL` ve `DATABASE_URL` değişkenlerini tanımladıktan sonra `npm run test:http` çalıştırılır. CI; bağımlılık denetimi, migration ön koşulları ve kısıt doğrulaması, Prisma şema kontrolü, TypeScript, veritabanı testleri, üretim derlemesi ve gerçek HTTP testlerini çalıştırır.

## Organizasyon yapısı

Onaylanmış kurumsal hiyerarşi, Genel Yönetim merkezi fonksiyonları, EduLabs ürün grupları, Academy fonksiyonları ve Akademik ve Bilimsel Danışma Kurulu'nun konumu [VAMOLA Organizasyon Yapısı](docs/ORGANIZATION-STRUCTURE.md) belgesinde tanımlanır. Uygulamadaki organizasyon birimleri bu tasarıma göre yetkili kullanıcılar tarafından tarihçeli olarak kaydedilir; ürün/çözüm adları otomatik olarak organizasyon birimi kabul edilmez.

## Ürün isimlendirme sicili

Güncel ürün adları SPEDIXIVA, ADEXIVA, ACADIXIVA ve COACHIXIVA olarak esas alınır. Alt ürün/modül adları ve eski ad eşleştirmeleri [Ürün ve Alan Adı İsimlendirme Sicili](docs/PRODUCT-NAMING-REGISTER.md) içinde tutulur. Eski doküman ve envanter kayıtlarındaki adlar tarihsel alias olarak korunur; kayıt kimlikleri ve denetim geçmişi değiştirilmez.

Kimlik doğrulama, oturum yönetimi ve sistem/birim rol kontrolleri [Erişim Kontrolü Matrisi](docs/ACCESS-CONTROL-MATRIX.md) içinde; kurulum adımları [Hesap Güvenliği Kurulum Rehberi](docs/SECURITY-SETUP.md) içinde açıklanır. Bu ilk sürüm üretim güvenlik onayı değildir.

## Hesap güvenliği

Kullanıcılar `/account` ekranından parolalarını değiştirebilir ve etkin oturumlarını yönetebilir. `/forgot-password` tek kullanımlık parola yenileme bağlantısı gönderir; `/users/invite` yönetici tarafından e-posta daveti oluşturur; davet alan kişi `/accept-invitation` üzerinden kendi parolasını belirler. Parola sıfırlama bağlantısı 30 dakika, davet bağlantısı 48 saat geçerlidir; token veritabanında yalnızca SHA-256 özetiyle saklanır. Parola sıfırlamada mevcut oturumlar iptal edilir. Kullanıcılar `/account` ekranından TOTP tabanlı MFA'yı kurabilir; TOTP sırları AES-256-GCM ile şifrelenerek saklanır ve tek kullanımlık kurtarma kodları etkinleştirme sırasında yalnızca bir kez gösterilir. MFA kurulumu için 32 baytlık hex `MFA_ENCRYPTION_KEY` gereklidir; anahtar güvenli sır yöneticisinde tutulmalı ve yedeklenmelidir.

Parola kurtarma ve davet için Resend e-posta hizmeti gerekir. `.env` dosyasında `RESEND_API_KEY`, doğrulanmış gönderici adresi `EMAIL_FROM` ve HTTPS taban adresi `APP_BASE_URL` tanımlanmalıdır. `.env.example` içindeki örnek değerler gerçek kimlik bilgisi değildir. E-posta hizmeti yapılandırılmadıysa işlemler gönderilmiş gibi gösterilmez.

Giriş denemeleri e-posta tanımlayıcısı ve istemci IP özeti üzerinden 15 dakikalık pencerede sınırlandırılır; eski deneme kayıtları giriş akışında temizlenir. IP tabanlı sınırın güvenilir olması için uygulama, istemci tarafından sağlanan yönlendirme başlıklarını temizleyip kendi `x-forwarded-for` değerini yazan güvenilir bir ters vekil arkasında çalıştırılmalıdır. MFA, TOTP ve kurtarma kodlarıyla uygulanmıştır; üretim öncesi authenticator uyumluluk ve MFA negatif testleri ayrıca yürütülmelidir.

## Mevcut geliştirme kapsamı

- Merkezi doküman sicili, kayıt numarası ve arama
- Doküman metadata düzenleme ve sınıflandırma alanları
- Doküman yaşam döngüsü ve izinli durum geçişleri
- Birim bazlı sorumluluk, organizasyon birimi ekleme/düzenleme/pasifleştirme/yeniden etkinleştirme ve değişiklik geçmişi
- Birim sorumluluğunda inceleme ve onay görevleri; sıralı onay kararı
- Sürüm kaydı, dış kaynak referansları ve doküman bazlı denetim geçmişi
- Saklama/tasfiye takip kayıtları (kurumsal süre veya mevzuat varsayımı olmadan)
- Eski envanter kaydı, önerilen kod, kaynak durum ve diğer alanları koruyan aktarım ön izlemesi ve onaylı CSV aktarımı

## Mevcut envanterin aktarılması

1. `VAMOLA_DOKUMAN_ENVANTERI_v1.2.xlsx` dosyasını Excel'de açın.
2. **Doküman Envanteri** sayfasını CSV UTF-8 biçiminde dışa aktarın.
3. Uygulamada **Envanter aktar** alanından CSV dosyasını seçin.
4. Ön izleme sonuçlarını ve hatalı satırları inceleyin; onaylamadan kayıtlar veritabanına yazılmaz.

Aktarım, ENV-001–ENV-061 envanter kimliklerini ayrı bir eski kayıt alanında korur. Kaynakta bulunan doküman kodları da saklanır; yalnızca daha önce resmî olduğu doğrulanmış ENV-001, ENV-002 ve ENV-003 kodları resmî doküman kodu alanına alınır. Diğerleri eski envanter önerisi olarak tutulur. Kaynak birim etiketleri otomatik olarak sorumlu birime çevrilmez; eşleştirme ayrıca gözden geçirilmelidir. Kaynak satırın tamamı denetim/provenans amacıyla JSON olarak saklanır.

## Üretim öncesi zorunlu işler

Bu uygulama henüz üretim ortamına hazır değildir. Gerçek kayıtları veya kişisel verileri yüklemeyin.

- MFA anahtar yönetimi, authenticator uyumluluk/negatif testleri, kalıcı hız sınırlama izleme ve kapsamlı güvenlik testi
- Güvenli dosya yükleme ve kalıcı nesne depolama (S3 uyumlu veya eşdeğer)
- Üretim veritabanı, kontrollü migration planı, yedekleme ve geri yükleme testi
- Mevcut dokümanların dosya/sürüm doğrulaması ve 61 kayıtlık envanter aktarımının kontrollü kabulü
- KVKK ve ilgili sözleşmesel/kurumsal yükümlülükler için güvenlik ve veri koruma değerlendirmesi
- Güvenlik testleri, bağımlılık denetimi ve üretim dağıtımı

Kritik erişim kontrolü akışları için birim, PostgreSQL ve gerçek HTTP oturum testleri bulunmaktadır; bu kapsam tüm API uçlarının bağımsız güvenlik denetiminden geçtiği anlamına gelmez. İlk yönetici hesabı, veritabanında henüz kullanıcı yokken BOOTSTRAP_SECRET başlığıyla /api/auth/bootstrap uç noktasına bir defa gönderilen kurulum isteğiyle oluşturulur. Bu gizli değer en az 32 karakter olmalı, güvenli bir parola yöneticisinde saklanmalı ve ilk kurulumdan sonra ortam değişkeninden kaldırılmalıdır. Kullanıcılar daha sonra yönetici hesabıyla /api/users üzerinden oluşturulur. MFA isteğe bağlıdır; tüm hesaplar için zorunlu kılınmış değildir. Uygulama henüz bağımsız üretim güvenlik denetiminden geçmemiştir. Uygulamayı internete açık hale getirmeyin. Saklama süreleri, imha tarihleri veya hukuki zorunluluklar sistem tarafından kendiliğinden belirlenmez; bunlar onaylı VAMOLA kayıt saklama politikasıyla tanımlanmalıdır.
