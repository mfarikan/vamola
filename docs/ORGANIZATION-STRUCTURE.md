# VAMOLA Organizasyon Yapısı

**Belge durumu:** Onaylanmış organizasyon tasarımının uygulama referansı  
**Kapsam:** Kurumsal hiyerarşi, merkezi yönetim fonksiyonları, EduLabs ürün organizasyonu, Academy fonksiyonları ve danışma organı.

## 1. Temel hiyerarşi

VAMOLA, tüzel kişilik ve kurumsal çatı olarak en üstte yer alır. Genel Yönetim, VAMOLA'nın merkezi yönetim katmanıdır. VAMOLA EduLabs ve VAMOLA Academy, Genel Yönetim altında **eş düzeyde** konumlanır; aralarında ast-üst ilişkisi bulunmaz.

```text
VAMOLA
└── Genel Yönetim
    ├── Merkezi kurumsal fonksiyonlar
    ├── VAMOLA EduLabs
    │   ├── SPEDIXIVA
    │   │   └── ADEXIVA
    │   │       ├── Cognixa
    │   │       ├── Assistixa
    │   │       ├── Scholixa
    │   │       └── Counselixa
    │   ├── ACADIXIVA
    │   │   ├── Etudixa
    │   │   └── Studixa
    │   └── COACHIXIVA
    │       ├── LGS
    │       │   ├── Prepixa
    │       │   └── Stratixa
    │       └── YKS
    │           ├── Prepixa
    │           └── Stratixa
    └── VAMOLA Academy
        ├── Eğitim ve Program Geliştirme
        ├── Sertifikasyon ve Akreditasyon
        ├── Kurumsal Eğitim ve Danışmanlık
        ├── Dijital Eğitim ve Öğrenme Teknolojileri
        └── İş Geliştirme ve Ticarileştirme

Akademik ve Bilimsel Danışma Kurulu
└── VAMOLA Genel Yönetimi, EduLabs ve Academy'ye bağımsız danışmanlık
```

## 2. Genel Yönetim ve merkezi kurumsal fonksiyonlar

Aşağıdaki fonksiyonlar başlangıç organizasyonunda ayrı müdürlükler olarak değil, Genel Yönetim bünyesinde yürütülür. İş hacmi ve kurumsal ihtiyaç oluştuğunda ayrı birimlere dönüştürülmeleri ayrıca kararlaştırılabilir.

- **Strateji:** Kurumsal yön, hedefler, planlama ve performans takibi.
- **Finans:** Bütçe, muhasebe, nakit akışı, mali raporlama ve finansal kontrol.
- **İnsan Kaynakları:** İş gücü planlama, işe alım, özlük, gelişim ve performans süreçleri.
- **Hukuk ve Uyum:** Hukuki işler, sözleşmeler, kurumsal yükümlülükler ve uyum koordinasyonu.
- **Kurumsal İletişim ve Marka:** Kurumsal kimlik, marka yönetimi, iletişim ve itibar.
- **Genel Operasyonlar:** İdari işler, kurum içi koordinasyon ve ortak operasyonel hizmetler.

Bu fonksiyonlar EduLabs veya Academy'nin altında konumlandırılmaz; her iki ana yapıya da kurumsal hizmet ve koordinasyon sağlar.

## 3. VAMOLA EduLabs

EduLabs; araştırma-geliştirme, ürün, yazılım, platform ve teknoloji geliştirme faaliyetlerinin yürütüldüğü ana organizasyon alanıdır. Ürün grupları EduLabs altında konumlanır.

### 3.1 SPEDIXIVA

SPEDIXIVA ürün grubu altında, DEHB ve özgül öğrenme güçlüğü (ÖÖG) odağındaki ADEXIVA ürün ailesi yer alır.

ADEXIVA çözümleri:
- **Cognixa**
- **Assistixa**
- **Scholixa**
- **Counselixa**

Bu çözüm adları ADEXIVA ailesinin işlevsel/ürün bileşenleridir; birbirinden bağımsız ana departmanlar olarak değerlendirilmez.

### 3.2 ACADIXIVA

ACADIXIVA akademik öğrenme ve öğrenme desteği alanındaki ürün grubudur.

- **Etudixa**
- **Studixa**

### 3.3 COACHIXIVA

COACHIXIVA akademik koçluk alanındaki ürün grubudur. Sınav segmentleri LGS ve YKS olarak ayrılır; her segmentte aşağıdaki çözüm türleri bulunur:

- **Prepixa:** Merkez/kurum odaklı çözüm.
- **Stratixa:** Birey/öğrenci odaklı çözüm.

```text
COACHIXIVA
├── LGS
│   ├── Prepixa
│   └── Stratixa
└── YKS
    ├── Prepixa
    └── Stratixa
```

## 4. VAMOLA Academy

Academy; eğitim ve program geliştirme, sertifikasyon, akreditasyon, kurumsal eğitim, danışmanlık, dijital eğitim uygulamaları ve ticarileştirme fonksiyonlarını yürütür.

1. **Eğitim ve Program Geliştirme**
2. **Sertifikasyon ve Akreditasyon**
3. **Kurumsal Eğitim ve Danışmanlık**
4. **Dijital Eğitim ve Öğrenme Teknolojileri**
5. **İş Geliştirme ve Ticarileştirme**

Academy, EduLabs'in ast birimi değildir. EduLabs ile ürün geliştirme, bilimsel/teknolojik bilgi transferi ve uygulama geri bildirimi üzerinden iş birliği yapar; bu iş birliği hiyerarşik bağlılık oluşturmaz.

## 5. Akademik ve Bilimsel Danışma Kurulu

Akademik ve Bilimsel Danışma Kurulu, yürütme organizasyonunun dışında ve bağımsız danışma organı olarak konumlanır. Genel Yönetim, EduLabs ve Academy'ye bilimsel, akademik, pedagojik ve etik konularda görüş ve öneri sunar.

- Kurulun icrai/yürütme yetkisi yoktur.
- Genel Yönetim, EduLabs veya Academy'nin hiyerarşik üstü ya da altı değildir.
- Kurul görüşleri, karar yetkisi bulunan yönetim ve ilgili birimler tarafından değerlendirilir.

## 6. Organizasyon şeması ile uygulama veri modelinin ilişkisi

VAMOLA uygulamasındaki `OrgUnit` yapısı organizasyon birimlerini ve birimler arası ebeveyn-çocuk ilişkisini temsil eder. Kullanıcı hesapları organizasyon şemasının kendisi değildir; kişiler, geçerlilik tarihleri bulunan birim üyelikleri ve görev/rol atamaları üzerinden birimlerle ilişkilendirilir.

- Organizasyon sorumluluğu mümkün olduğunca kişi yerine birim üzerinde tutulur.
- Birim adları, kodları, üst birim ilişkileri ve etkinlik durumları tarihçeli olarak yönetilir.
- Organizasyon değişiklikleri geçmiş kayıtların sorumluluk bağlamını kaybettirmemelidir.
- Ürün/çözüm adları tek başına kurumsal birim veya çalışan pozisyonu olarak yorumlanmaz.
- Bu şema, birimlerin uygulama veritabanında otomatik oluşturulduğu anlamına gelmez. Canlı birim kayıtları, yetkili kullanıcı tarafından onaylanmış birim kodları ve geçerlilik tarihleriyle ayrıca tanımlanmalıdır.

## 7. İsimlendirme ve geçiş ilkesi

Bu belgede güncel adlar esas alınır: SPEDIXIVA, ADEXIVA, Cognixa, Assistixa, Scholixa, Counselixa, ACADIXIVA, Etudixa, Studixa, COACHIXIVA, Prepixa ve Stratixa. Önceki adlar yalnızca tarihsel kayıt ve alias eşleştirmelerinde korunur; eski adlar güncel organizasyon etiketleri olarak yeniden kullanılmaz.

Bu belge organizasyon tasarımını tanımlar; hukuki temsil, imza yetkisi, işveren vekilliği veya mevzuattan doğan yetkileri tek başına tesis etmez.
