# VAMOLA Doküman ve Kayıt Yönetim Sistemi

VAMOLA'nın kendi ürettiği kurumsal, yönetsel, operasyonel, ürün, teknik, akademik ve eğitim dokümanlarını uçtan uca yönetmek; dış kaynaklı dokümanları referans olarak ilişkilendirmek için geliştirilen bağımsız web uygulaması.

## Geliştirme ortamı

- Next.js 15 / React 19
- TypeScript
- Prisma ORM
- PostgreSQL

## Çalıştırma

1. Node.js 20 veya üzerini kurun.
2. Bağımlılıkları yükleyin: `npm install`
3. `.env.example` dosyasını `.env` olarak kopyalayıp PostgreSQL bağlantısını girin.
4. Prisma istemcisini üretin: `npm run db:generate`
5. Veritabanı şemasını uygulayın: `npm run db:push`
6. Geliştirme sunucusunu başlatın: `npm run dev`

Uygulama varsayılan olarak http://localhost:3000 adresinde açılır.

## İlk geliştirme dilimi

- Doküman kayıt ekranı ve arama
- Sistem kayıt numarası üretimi
- Birim bazlı doküman sahipliği
- Organizasyon birimleri için veri modeli
- Doküman sürümleri, dış kaynak referansları ve denetim olayları için veri modeli
- Doküman ve birim kayıt API uçları

## Güvenlik notu

Bu sürüm geliştirme temelidir. Kimlik doğrulama, ayrıntılı rol/yetki kontrolü, dosya depolama, onay iş akışları, dış kaynak referans ekranı ve üretim ortamı güvenlik sertleştirmesi tamamlanmadan internete açık üretim ortamında kullanılmamalıdır. Gerçek VAMOLA dokümanları ve kişisel veriler bu geliştirme sürümüne aktarılmamalıdır.
