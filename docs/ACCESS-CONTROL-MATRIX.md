# Kimlik, Oturum ve Erişim Kontrolü

**Durum:** İlk uygulama katmanı  
**Kapsam:** Kullanıcı hesabı, oturum, sistem rolü ve organizasyon birimi üyeliği

## 1. Kimlik doğrulama

- Parolalar bcrypt ile maliyet faktörü 12 kullanılarak özetlenir; düz parola saklanmaz.
- Oturum belirteci kriptografik güvenli rastgele 256 bit değerden üretilir.
- Veritabanında oturum belirtecinin kendisi değil SHA-256 özeti saklanır.
- Oturum 8 saat geçerlidir; çıkışta sunucu tarafında iptal edilir.
- Tarayıcı çerezi HttpOnly, SameSite=Strict ve üretimde Secure olarak ayarlanır.
- Pasif kullanıcıya ait oturumlar geçersiz kabul edilir.
- İsteğe bağlı TOTP MFA uygulanır; TOTP sırları AES-256-GCM ile şifrelenir. Kabul edilmiş zaman adımı saklanarak TOTP tekrar kullanımı önlenir.
- MFA kurtarma kodları tek kullanımlıktır ve veritabanında yalnızca SHA-256 özeti saklanır.
- Parola kurtarma bağlantısı 30 dakika, yönetici daveti 48 saat geçerlidir; tokenlar tek kullanımlıdır.
- Başarısız giriş denemeleri e-posta özeti ve istemci IP özetiyle 15 dakikalık pencerede sınırlandırılır.
- İlk yönetici yalnızca kullanıcı tablosu boşken ve en az 32 karakterlik BOOTSTRAP_SECRET doğrulandığında kurulabilir. Kurulumdan sonra bu değişken kaldırılmalıdır.

## 2. Sistem rolleri

| Rol | Kapsam |
|---|---|
| ADMIN | Tüm sistem kayıtları, kullanıcılar, roller, birimler ve denetim kayıtları |
| GOVERNANCE_ADMIN | Kurumsal/genel doküman erişimi, envanter aktarımı, birim yönetimi ve genel denetim görünümü |
| UNIT_MANAGER | Tek başına global yetki vermez; birim üyeliğiyle birim kapsamı içinde yönetim |
| EDITOR | Tek başına global yetki vermez; birim üyeliğiyle doküman düzenleme |
| REVIEWER | Tek başına global yetki vermez; birim üyeliğiyle inceleme/onay |
| VIEWER | Tek başına global yetki vermez; birim üyeliğiyle salt okunur erişim |
| USER | Birim üyeliğiyle tanımlanan erişim |

## 3. Birim rolleri

| Birim rolü | Görüntüleme | Doküman düzenleme | İnceleme/onay |
|---|---:|---:|---:|
| UNIT_MANAGER | Evet | Evet | Evet |
| DOCUMENT_OWNER | Evet | Evet | Hayır |
| EDITOR | Evet | Evet | Hayır |
| REVIEWER | Evet | Hayır | Evet |
| VIEWER | Evet | Hayır | Hayır |

Sistem yöneticisi ve yönetişim yöneticisi birim üyeliğinden bağımsız olarak global doküman erişimine sahiptir. Diğer rollerin yetkisi, etkin birim üyeliğiyle sınırlıdır. Birime atanmamış dokümanlar yalnızca global yetkili roller tarafından görüntülenebilir.

## 4. Uygulanan kontroller

- Uygulama sayfaları oturum çerezi yoksa giriş ekranına yönlendirilir.
- Tüm doküman, birim, aktarım ve denetim API uçları sunucu tarafında oturum doğrular.
- Doküman listesi ve detayları birim üyeliği kapsamına göre filtrelenir.
- Doküman düzenleme, sürüm, dış kaynak ve saklama kaydı işlemleri birim düzenleme yetkisi ister.
- Birim editörleri dokümanın sorumlu birim atamasını kaldıramaz; atamayı yalnızca ADMIN veya GOVERNANCE_ADMIN kaldırabilir. Birim değiştirme işleminde hedef birim üzerinde de düzenleme yetkisi aranır.
- Onay görevleri mutlaka sorumlu organizasyon birimine bağlanır.
- Atanmış onaylayıcı, ilgili birimde etkin UNIT_MANAGER veya REVIEWER üyeliğine sahip olmalıdır; karar anında üyelik yeniden doğrulanır.
- Atanmamış birim onay görevi, yalnızca ilgili birimin etkin UNIT_MANAGER veya REVIEWER üyeleri tarafından karara bağlanabilir.
- Görev ataması tek başına yetki oluşturmaz; görev sorumluluğu ve güncel birim rolü birlikte kontrol edilir.
- Doküman ve onay yetkilendirme kuralları için otomatik negatif testler eklenmiştir.
- Kullanıcı hesabı ve üyelik yönetimi yalnızca ADMIN rolüne açıktır.
- Birim organizasyon yapısı ve genel denetim görünümü ADMIN veya GOVERNANCE_ADMIN rolüne açıktır.
- Hassas işlemlerde denetim kaydına oturum açmış aktörün kullanıcı kimliği yazılır.

## 5. Gizlilik sınıfları için açık karar

Doküman kaydında `PUBLIC`, `INTERNAL`, `CONFIDENTIAL` ve `RESTRICTED` sınıfları tutulur. Ancak bu sınıfları sistem rollerine ve birim rollerine bağlayan onaylanmış bir erişim/clearance matrisi henüz tanımlanmamıştır. Mevcut uygulamadaki birim erişim kontrolü, gizlilik sınıfı bazlı yetkilendirmenin yerine geçmez. Bu nedenle `CONFIDENTIAL` ve `RESTRICTED` kayıtlar için üretim kullanımından önce erişim matrisi karara bağlanmalı ve API düzeyinde zorunlu kılınmalıdır. Bu belirsizlikte hiçbir rolün bu sınıflara erişim hakkı olduğu varsayılmamalıdır.

## 6. Açık güvenlik işleri

Bu katman ilk uygulamadır; üretim güvenlik onayı değildir. Üretim öncesinde en az aşağıdakiler tamamlanmalıdır:

1. Giriş denemesi sayacı uygulandı; dağıtık ve proxy güven sınırlarıyla doğrulanmış hız sınırlama, hesap kilitleme politikası ve operasyonel izleme ayrıca test edilmelidir.
2. Kurumsal kimlik sağlayıcı entegrasyonu ve MFA’nın zorunlu tutulacağı hesap/politika kapsamının belirlenmesi.
3. E-posta üzerinden parola sıfırlama ve yönetici daveti uygulandı; hesap kurtarma, e-posta sağlayıcı teslim edilebilirliği ve abuse korumaları ayrıca test edilmelidir.
4. Her API uç noktası için otomatik rol/birim negatif testleri ve yatay yetki yükseltme testleri.
5. Oturum yenileme, yönetici tarafından tüm oturumları iptal etme ve cihaz/oturum görünürlüğü.
6. CSRF, güvenlik başlıkları, bağımlılık ve penetrasyon testleri.
7. Üretim migration, yedekleme, geri yükleme ve olay müdahale prosedürleri.

Bu uygulama TOTP MFA ve veritabanı tabanlı giriş denemesi sayacı sunar; dağıtık hız sınırlama, kurumsal kimlik sağlayıcı, kapsamlı otomatik güvenlik testleri ve bağımsız güvenlik denetimi henüz tamamlanmamıştır. Bu nedenle internete açık üretim sistemi olarak kullanılmamalıdır.
