# Portal Pembayaran SPP — Yayasan Bina Harapan

Monorepo aplikasi web full-stack untuk manajemen pembayaran SPP **Yayasan Bina Harapan (800 siswa)** dengan pemisahan 3 peran (**Orang Tua / Wali**, **Admin**, dan **Bendahara / Sub-Admin**), aturan anti-pembayaran ganda per siswa per periode (dikunci hingga level *Partial Unique Index* PostgreSQL), unggah bukti pembayaran privat, verifikasi atomik oleh Admin, serta monitoring *read-only* dan filter riwayat lengkap oleh Bendahara.

```text
pro-monorepo-BinaHarapan/
├── backend/          # Laravel 13 + Sanctum 4.5 + PostgreSQL 18 REST API
├── frontend/         # Next.js 16.5 + React 19 + Tailwind CSS v4 (BFF + UI)
├── scripts/
│   └── dev-all.mjs   # Runner untuk menjalankan backend & frontend bersamaan
├── package.json      # Skrip monorepo (`npm run dev:all`, `test:backend`, dll.)
└── README.md
```

---

## Tech Stack

| Layer | Teknologi | Keterangan |
|---|---|---|
| **Backend API** | **Laravel 13** (PHP 8.3+, terverifikasi di PHP 8.5) | REST API, FormRequest validation, Policy & RBAC Middleware, Service Layer |
| **Autentikasi API** | **Laravel Sanctum 4.5** | Bearer token dengan masa kedaluwarsa terkonfigurasi (`SANCTUM_EXPIRATION`, default 7 hari) & rate limiting per `email\|ip` |
| **Database** | **PostgreSQL 18** | *Partial Unique Index* anti *double payment*, *composite indexes*, `FOR UPDATE` *row locking*, `ILIKE` ter-escape |
| **Frontend Web** | **Next.js 16.5** (App Router + Turbopack + `proxy.ts`) | React 19.3, TypeScript 5, Tailwind CSS v4, Lucide React |
| **Integrasi FE ↔ BE** | **Next.js BFF Route Handlers + `HttpOnly` Cookie** | Proxy `/api/auth/*` & `/api/backend/[...path]` untuk JSON, `multipart/form-data`, dan streaming bukti privat dengan header keamanan ketat |
| **Automated Testing** | **PHPUnit 12** | 24 Feature & Security Regression Tests (181 assertions) |

---

## Cara Menjalankan Program

### Prasyarat
- **PHP >= 8.3** (dengan ekstensi `pdo_pgsql`, `pgsql`, `fileinfo`, `gd`) & **Composer 2**
- **PostgreSQL** (disarankan PostgreSQL 16–18) berjalan di `127.0.0.1:5432`
- **Node.js >= 20.9** & **npm**

### 1. Persiapan Database PostgreSQL
Buat database baru bernama `bina_harapan_spp` (melalui `psql` atau pgAdmin):
```sql
CREATE DATABASE bina_harapan_spp;
```

### 2. Jalankan Backend (Laravel 13)
```powershell
cd backend
composer install
copy .env.example .env
php artisan key:generate
```
Sesuaikan kredensial PostgreSQL pada file `backend/.env` (`DB_HOST`, `DB_PORT`, `DB_DATABASE=bina_harapan_spp`, `DB_USERNAME`, `DB_PASSWORD`), lalu jalankan migrasi, seeder (800 siswa), dan server:
```powershell
php artisan migrate:fresh --seed
php artisan serve
```
Backend API akan aktif di `http://127.0.0.1:8000`.

Untuk menjalankan *automated test suite* backend:
```powershell
php artisan test
```

### 3. Jalankan Frontend (Next.js 16)
Buka terminal baru:
```powershell
cd frontend
npm install
copy .env.example .env.local
```
Pastikan `frontend/.env.local` berisi konfigurasi berikut (set `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true` hanya di lokal jika ingin menampilkan tombol isi cepat akun demo):
```dotenv
LARAVEL_API_URL=http://127.0.0.1:8000
NEXT_PUBLIC_APP_NAME="Yayasan Bina Harapan — Portal SPP"
NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true
```
Jalankan server pengembangan secara terpisah, **atau jalankan backend & frontend sekaligus dalam 1 terminal dari root monorepo**:
```powershell
# Dari root folder pro-monorepo-BinaHarapan/
npm run dev:all
```
Perintah `npm run dev:all` otomatis mengecek kesiapan `.env`/dependencies & koneksi PostgreSQL, menyalakan Laravel (`http://127.0.0.1:8000`) dan Next.js (`http://localhost:3000`) bersamaan dengan label log `[API]` & `[WEB]`, serta menghentikan keduanya secara bersih saat menekan `Ctrl+C`.

Perintah monorepo lain yang tersedia di root:
- `npm run dev:backend` — hanya menjalankan backend Laravel
- `npm run dev:frontend` — hanya menjalankan frontend Next.js
- `npm run test:backend` — menjalankan *automated test suite* PHPUnit
- `npm run lint:frontend` & `npm run build:frontend` — lint & build produksi Next.js

Akses aplikasi di `http://localhost:3000`.

### Akun Demo Hasil Seeder
Semua akun demo menggunakan password: `password`

| Role | Email | Keterangan |
|---|---|---|
| **Orang Tua / Wali** | `orangtua@binaharapan.sch.id` | Hendra Santoso — memiliki 2 anak (`Budi Santoso` XII-IPA-1 & `Siti Santoso` X-IPA-2) untuk menguji fitur *Child Switcher* |
| **Admin** | `admin@binaharapan.sch.id` | Verifikasi dan penolakan pengajuan pembayaran SPP |
| **Bendahara** | `bendahara@binaharapan.sch.id` | Monitoring *read-only*, filter riwayat, ringkasan 800 siswa, dan daftar siswa belum bayar |

---

## Trade-Off Arsitektur

Dalam membangun sistem ini secara pragmatis untuk skala 800 siswa, kami sengaja memilih pola **Next.js BFF Proxy dengan cookie `HttpOnly`** alih-alih pemanggilan API langsung dari browser menggunakan `localStorage`; keputusan ini menambah satu lompatan (*hop*) ringan di server Next.js, namun memberikan perlindungan jauh lebih kuat terhadap XSS, menghilangkan kerumitan CORS, serta memungkinkan pratinjau file bukti transfer privat (`<img>` dan `<iframe sandbox>`) tampil mulus dengan header keamanan `nosniff` dan `Content-Security-Policy` yang ketat. Di sisi backend, pembayaran diproses melalui **unggah bukti manual dan verifikasi Admin** dengan penyimpanan disk lokal privat ketimbang integrasi *payment gateway* pihak ketiga maupun *cloud object storage* (S3/R2) agar sesuai dengan spesifikasi studi kasus sederhana tanpa ketergantungan layanan eksternal, walaupun konsekuensinya memerlukan replikasi *shared storage* apabila suatu saat di-deploy ke lebih dari satu instance server. Terakhir, kami menggunakan *offset pagination*, *composite B-tree index*, *Partial Unique Index*, dan *row-level locking* (`FOR UPDATE`) langsung pada PostgreSQL secara sinkron tanpa *message queue* atau *caching* eksternal seperti Redis, karena volume transaksi 800 siswa (~9.600 baris per tahun) masih sangat ringan bagi PostgreSQL sekaligus menjaga konsistensi data finansial secara *real-time* tanpa kompleksitas operasional tambahan.

---

## Asumsi Program

1. **Aktor Pembayar & Relasi 800 Siswa (`1:N`):** Pihak yang login untuk membayar SPP adalah **Orang Tua / Wali** (`role = parent`), sedangkan **800 siswa** adalah entitas subjek tagihan di tabel `students`. Satu akun Orang Tua dapat menaungi 1 atau lebih siswa (kakak-beradik) melalui `students.parent_id`, sehingga seeder menghasilkan tepat **800 siswa aktif** yang terhubung ke **700 akun Orang Tua** (100 keluarga beranak 2 dan 600 keluarga beranak 1).
2. **Tidak Ada Registrasi Publik:** Data 800 siswa dan akun Orang Tua, Admin, serta Bendahara diasumsikan dikelola secara resmi oleh administrasi yayasan (disediakan melalui seeder pada studi kasus ini) untuk mencegah pihak luar mendaftar dan mengklaim data siswa lain.
3. **Aturan Anti-Pembayaran Ganda per `(Siswa, Periode)`:** Larangan membayar lebih dari satu kali berlaku per kombinasi `(student_id, billing_period)` format `YYYY-MM` untuk status `pending` dan `verified`—bukan per akun Orang Tua—agar orang tua dengan lebih dari satu anak tetap dapat membayar SPP masing-masing anaknya di bulan yang sama.
4. **Mekanisme Penolakan & Jejak Audit:** Jika Admin menolak pengajuan (`rejected` dengan alasan wajib), catatan penolakan tetap disimpan sebagai *audit trail* sementara *Partial Unique Index* PostgreSQL secara otomatis membuka izin bagi Orang Tua untuk mengunggah ulang bukti pembayaran yang benar.
5. **Nominal SPP & Rentang Periode:** Nominal tagihan SPP (`amount`) selalu diambil dari sisi server (`students.monthly_fee` dalam bilangan bulat rupiah, default Rp 350.000/bulan) untuk mencegah manipulasi nominal dari sisi client, dengan jendela periode pembayaran wajar ±12 bulan dari bulan berjalan.
6. **Pemisahan Wewenang (*Separation of Duties*):** Hanya **Admin** yang dapat memverifikasi atau menolak pembayaran (status `verified` bersifat final), sedangkan **Bendahara** hanya memiliki akses *read-only* untuk melihat ringkasan kolektibilitas, memfilter riwayat transaksi, dan memantau daftar siswa yang belum membayar.
7. **Zona Waktu Operasional:** Database menyimpan timestamp dalam UTC, namun seluruh perhitungan periode berjalan dan filter rentang tanggal Bendahara (`date_from` – `date_to`) diasumsikan mengikuti zona waktu operasional sekolah **WIB (`Asia/Jakarta`)**.
