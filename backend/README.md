# Yayasan Bina Harapan — SPP Payment Backend API

Backend REST API untuk manajemen pembayaran SPP **Yayasan Bina Harapan (800 siswa)** yang dibangun menggunakan **Laravel 13**, **Laravel Sanctum**, dan **PostgreSQL** dengan model aktor **Orang Tua / Wali (`1:N` Siswa)**.

---

## Ringkasan Arsitektur & Keamanan

- **3 Role Terpisah (RBAC + Policy):**
  - `parent` (Orang Tua / Wali) — memiliki 1 atau lebih anak (`students.parent_id`), cek status SPP per anak per periode, ajukan pembayaran dengan upload bukti bayar (JPG/PNG/WEBP/PDF max 2MB), lihat riwayat pembayaran anak-anaknya.
  - `admin` — verifikasi (`verify`) atau tolak (`reject` + alasan wajib) pembayaran berstatus `pending`.
  - `treasurer` (Bendahara / Sub-Admin) — akses *read-only* untuk melihat daftar & riwayat pembayaran dengan filter lengkap serta ringkasan kolektibilitas 800 siswa.
- **Anti Pembayaran Ganda (2 Lapis) per Siswa & Periode:**
  1. Validasi layanan di `PaymentService::submit()` untuk pesan error yang spesifik (`409 Conflict`).
  2. **PostgreSQL Partial Unique Index** pada `(student_id, billing_period) WHERE status IN ('pending', 'verified')` untuk mencegah *race condition* / *double click*. Pembayaran berstatus `rejected` tetap tersimpan sebagai *audit trail* dan memungkinkan orang tua mengunggah ulang bukti pembayaran.
- **Kepemilikan Anak Ketat (Ownership Guard):** Orang tua hanya dapat melihat status, mengajukan pembayaran, dan mengakses bukti transfer untuk anak yang terdaftar di bawah `parent_id`-nya (`403 Forbidden` jika mengakses anak lain).
- **Atomic Verification (`lockForUpdate`):** Aksi `verify` dan `reject` berjalan di dalam `DB::transaction()` dengan *row locking* sehingga status final tidak bisa diubah ulang.
- **Anti Manipulasi Nominal:** Nominal SPP (`amount`) selalu diambil dari `students.monthly_fee` di sisi server, bukan dari input client.
- **Private Proof Storage:** Bukti transfer disimpan di disk privat (`storage/app/private/payment-proofs/...`) dan hanya dapat diakses melalui `GET /api/payments/{payment}/proof` oleh orang tua pemilik siswa, Admin, atau Bendahara (`PaymentPolicy::view`).

---

## Akun Demo Hasil Seeder

Semua akun menggunakan password: `password`

| Role | Email | Keterangan |
|---|---|---|
| Admin | `admin@binaharapan.sch.id` | Verifikasi & penolakan pembayaran |
| Bendahara | `bendahara@binaharapan.sch.id` | Monitoring, filter riwayat, & ringkasan |
| Orang Tua Demo | `orangtua@binaharapan.sch.id` | **Hendra Santoso** — memiliki **2 anak** (`Budi Santoso` XII-IPA-1 & `Siti Santoso` X-IPA-2), keduanya belum bayar bulan berjalan |
| 699 Orang Tua Lain | `orangtua0002@binaharapan.sch.id` s/d `orangtua0700@binaharapan.sch.id` | Mencakup 798 siswa lainnya (total tepat **800 siswa**) |

---

## Daftar Endpoint API

### Autentikasi
- `POST /api/auth/login` — Login (`email`, `password`, opsional `device_name`)
- `GET /api/auth/me` — Profil user & daftar `children` (jika role `parent`)
- `POST /api/auth/logout` — Revoke token aktif

### Orang Tua / Wali (`role:parent`)
- `GET /api/parent/children` — Daftar anak milik orang tua yang login
- `GET /api/parent/payments` — Riwayat pembayaran anak-anaknya (mendukung filter `student_id`, `status`, `billing_period`, `per_page`)
- `GET /api/parent/payments/status?student_id={id}&billing_period=2026-12` — Cek kelayakan bayar anak pada periode tertentu (`can_pay: true/false`)
- `POST /api/parent/payments` — Ajukan pembayaran (`multipart/form-data`: `student_id`, `billing_period`, `proof` file, opsional `payment_method`, `reference_number`, `student_notes`)

### Admin (`role:admin`)
- `GET /api/admin/payments` — Daftar semua pembayaran dengan filter
- `GET /api/admin/payments/{payment}` — Detail pembayaran
- `PATCH /api/admin/payments/{payment}/verify` — Verifikasi pembayaran `pending` → `verified`
- `PATCH /api/admin/payments/{payment}/reject` — Tolak pembayaran `pending` → `rejected` (wajib `rejection_reason`)

### Bendahara / Sub-Admin (`role:treasurer,admin` — Read-Only)
- `GET /api/treasurer/payments` — Daftar & riwayat pembayaran dengan filter lengkap (`status`, `billing_period`, `class_name`, `payment_method`, `search` nama siswa/orang tua/NIS/ref, `date_field`, `date_from`, `date_to`, `sort_by`, `sort_dir`, `per_page`)
- `GET /api/treasurer/payments/{payment}` — Detail pembayaran
- `GET /api/treasurer/summary?billing_period=2026-12&class_name=XII-IPA-1` — Ringkasan agregat 800 siswa
- `GET /api/treasurer/classes` — Daftar kelas unik untuk dropdown filter

### Bukti Pembayaran Privat (Orang Tua pemilik / Admin / Bendahara)
- `GET /api/payments/{payment}/proof` — Tampilkan bukti pembayaran (`?download=1` untuk unduh)
