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
| ADMIN | Kullanıcı hesabı ve üyelik yönetimi; PUBLIC/INTERNAL dokümanlarda global işlem yetkisi; genel denetim görünümü ve organizasyon yapısını görüntüleme. Birim yapısını değiştiremez; CONFIDENTIAL/RESTRICTED kayıtlara açık yetki olmadan erişemez. |
| GOVERNANCE_ADMIN | PUBLIC/INTERNAL dokümanlarda global işlem yetkisi; envanter aktarımı; organizasyon birimlerini oluşturma/değiştirme; gizlilik erişim yetkilerini yönetme ve genel denetim görünümü. CONFIDENTIAL/RESTRICTED kayıtlara açık yetki olmadan erişemez. |
| USER | Varsayılan hesap rolü; erişim birim üyelikleriyle belirlenir |

Birim sorumlulukları (UNIT_MANAGER, DOCUMENT_OWNER, EDITOR, REVIEWER, VIEWER) sistem rolü değildir; yalnızca ilgili organizasyon birimine ait, geçerlilik tarihleri bulunan üyeliklerde atanır.

## 3. Birim rolleri

| Birim rolü | Görüntüleme | Doküman düzenleme | İnceleme/onay |
|---|---:|---:|---:|
| UNIT_MANAGER | Evet | Evet | Evet |
| DOCUMENT_OWNER | Evet | Evet | Hayır |
| EDITOR | Evet | Evet | Hayır |
| REVIEWER | Evet | Hayır | Evet |
| VIEWER | Evet | Hayır | Hayır |

ADMIN ve GOVERNANCE_ADMIN, PUBLIC ve INTERNAL kayıtları birim üyeliğinden bağımsız görüntüleyebilir. CONFIDENTIAL ve RESTRICTED kayıtlar için bu roller de açık doküman yetkisine tabiidir. Diğer rollerin INTERNAL erişimi etkin birim üyeliğiyle sınırlıdır. Birime atanmamış INTERNAL dokümanlar yalnızca global yetkili roller tarafından görüntülenebilir.

## 4. Uygulanan kontroller

- Uygulama sayfaları oturum çerezi yoksa giriş ekranına yönlendirilir.
- Tüm doküman, birim, aktarım ve denetim API uçları sunucu tarafında oturum doğrular.
- Doküman listesi ve detayları gizlilik sınıfına göre sunucu tarafında filtrelenir: PUBLIC tüm oturum açmış kullanıcılara, INTERNAL sorumlu birim üyelerine ve global rollere, CONFIDENTIAL/RESTRICTED ise yalnızca açık erişim yetkisi bulunan kullanıcılara/birim üyelerine açıktır.
- CONFIDENTIAL ve RESTRICTED için kullanıcı veya birim bazlı DocumentAccessGrant kayıtları tutulur. ADMIN ve GOVERNANCE_ADMIN dahil hiçbir rol bu sınıflara otomatik erişemez.
- Gizlilik erişim yetkilerini yalnızca GOVERNANCE_ADMIN tanımlar ve kaldırır; her işlem denetim kaydına yazılır. Yetki hedefi etkin kullanıcı veya etkin organizasyon birimi olmalıdır.
- CONFIDENTIAL/RESTRICTED sınıfına geçiş yalnızca GOVERNANCE_ADMIN tarafından yapılabilir.
- Doküman düzenleme, sürüm, dış kaynak ve saklama kaydı işlemleri birim düzenleme yetkisi ister.
- Birim editörleri dokümanın sorumlu birim atamasını kaldıramaz; atamayı yalnızca ADMIN veya GOVERNANCE_ADMIN kaldırabilir. Birim değiştirme işleminde hedef birim üzerinde de düzenleme yetkisi aranır.
- Onay görevleri mutlaka sorumlu organizasyon birimine bağlanır.
- Atanmış onaylayıcı, ilgili birimde etkin UNIT_MANAGER veya REVIEWER üyeliğine sahip olmalıdır; karar anında üyelik yeniden doğrulanır.
- Atanmamış birim onay görevi, yalnızca ilgili birimin etkin UNIT_MANAGER veya REVIEWER üyeleri tarafından karara bağlanabilir.
- Görev ataması tek başına yetki oluşturmaz; görev sorumluluğu ve güncel birim rolü birlikte kontrol edilir.
- Doküman ve onay yetkilendirme kuralları için otomatik negatif testler; sistem rolü/birim rolü ayrımı, kullanıcı ve birim yönetimi, envanter aktarımı yetkisi için PostgreSQL ve gerçek HTTP oturum testleri eklenmiştir.
- Kullanıcı hesabı ve üyelik yönetimi yalnızca ADMIN rolüne açıktır. Sistem hesabı rolleri USER, ADMIN ve GOVERNANCE_ADMIN ile sınırlıdır; UNIT_MANAGER, DOCUMENT_OWNER, EDITOR, REVIEWER ve VIEWER yalnızca birim üyeliğinde atanabilir.
- Birim organizasyon yapısı ADMIN ve GOVERNANCE_ADMIN tarafından görüntülenebilir; oluşturma, değiştirme, pasifleştirme ve yeniden etkinleştirme işlemleri yalnızca GOVERNANCE_ADMIN rolüne açıktır.
- Envanter aktarımı ve gizlilik erişim yönetimi yalnızca GOVERNANCE_ADMIN rolüne açıktır. Genel denetim görünümü ADMIN ve GOVERNANCE_ADMIN tarafından kullanılabilir.
- Hassas işlemlerde denetim kaydına oturum açmış aktörün kullanıcı kimliği yazılır.

## 5. Gizlilik sınıfları erişim matrisi

| Gizlilik sınıfı | Erişim kuralı |
|---|---|
| PUBLIC | Oturum açmış tüm kullanıcılar |
| INTERNAL | Sorumlu birimin etkin üyeleri; ADMIN ve GOVERNANCE_ADMIN |
| CONFIDENTIAL | Yalnızca açıkça yetkilendirilmiş kullanıcı veya birim üyeleri |
| RESTRICTED | Yalnızca açıkça yetkilendirilmiş kullanıcı veya birim üyeleri |

CONFIDENTIAL ve RESTRICTED için erişim yetkisi doküman bazında verilir. Kullanıcıya doğrudan verilen yetki yalnızca o kullanıcıyı; birime verilen yetki o birimin etkin üyelerini kapsar. Kullanıcının sistem rolü veya sorumlu birimdeki üyeliği tek başına bu iki sınıfa erişim sağlamaz. Yetkiler DocumentAccessGrant kayıtlarında saklanır; ekleme ve kaldırma işlemleri denetim izine alınır.

Gizlilik erişim yönetimi API'si yalnızca GOVERNANCE_ADMIN rolüne açıktır. Bu rolün kendisi de açık erişim yetkisi olmadan CONFIDENTIAL/RESTRICTED dokümanı okuyamaz. Bir dokümanın gizlilik seviyesi bu iki sınıfa yalnızca GOVERNANCE_ADMIN tarafından yükseltilebilir. Sınıf yükseltildikten sonra erişim, ilgili açık yetkiler tanımlanana kadar kapalıdır.

CONFIDENTIAL/RESTRICTED sınıfından PUBLIC/INTERNAL sınıfına geçişte eski açık erişim yetkileri veritabanında korunur; sınıf yeniden yükseltilirse tekrar etkili olurlar. Bu nedenle gizlilik seviyesi düşürüldüğünde erişim yetkilerinin ayrıca gözden geçirilmesi gerekir.

DocumentAccessGrant veritabanı migration'ı, kullanıcı/birim bazlı yetki yönetimi API'si ve GOVERNANCE_ADMIN için erişim yönetimi ekranı eklenmiştir. Doküman listesi, detay, onay görevleri/kararları, denetim geçmişi, sürüm, dış kaynak ve saklama API'lerinde gizlilik kontrolü uygulanmıştır. CI, migration ön koşullarını ve kısıt/indeksleri PostgreSQL üzerinde doğrular; API için birim, PostgreSQL ve gerçek HTTP oturum testleri çalıştırır. Bununla birlikte bu testler tüm API uçlarının ve tüm rol/birim kombinasyonlarının eksiksiz bağımsız güvenlik denetimi yerine geçmez.

INTERNAL varsayılan sınıftır. PUBLIC olarak sınıflandırma, dokümanın tüm oturum açmış kullanıcılara açık olmasının uygun olduğu teyit edilerek yapılmalıdır.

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
