# Yayasan Bina Harapan — Portal SPP Frontend (Next.js 16)

Frontend web app full-stack untuk manajemen pembayaran SPP **Yayasan Bina Harapan (800 siswa)** yang dibangun dengan **Next.js 16 (App Router + Turbopack + `proxy.ts`)**, **React 19**, dan **Tailwind CSS v4**, terhubung aman ke backend **Laravel 13 + PostgreSQL** dengan model aktor **Orang Tua / Wali (`1:N` Siswa)**.

---

## Arsitektur Integrasi (BFF + `HttpOnly` Cookie)

- **Keamanan Token:** Sanctum Bearer Token dari Laravel disimpan di cookie `HttpOnly; SameSite=Lax` oleh Route Handler Next.js (`/api/auth/login`), tidak pernah terekspos ke `localStorage` atau JavaScript browser.
- **Tanpa Masalah CORS & Bukti Privat Langsung Tampil:** Seluruh permintaan API (JSON, upload `multipart/form-data`, hingga streaming gambar/PDF bukti bayar privat `/api/payments/{id}/proof`) dilewatkan melalui `/api/backend/[...path]`.
- **Route & Role Guard (`src/proxy.ts`):** Memastikan rute `/parent`, `/admin`, dan `/treasurer` hanya dapat diakses oleh role yang berwenang.

---

## Fitur Per Role

1. **Orang Tua / Wali (`/parent`):**
   - **Child Switcher:** Mendukung 1 atau lebih anak (kakak-beradik) dalam satu akun orang tua.
   - Cek status tagihan SPP per anak per periode (`YYYY-MM`).
   - Upload bukti transfer (JPG/PNG/WEBP/PDF max 2 MB) dengan pratinjau lokal.
   - Form otomatis terkunci per `(anak, periode)` bila status `pending` atau `verified`, dan menampilkan alasan penolakan Admin bila `rejected` untuk upload ulang.
   - Tabel riwayat pembayaran dengan filter anak & status + pratinjau bukti.
2. **Admin (`/admin`):**
   - Antrean verifikasi pembayaran (default filter `pending`), pencarian nama siswa/wali/NIS/referensi, filter periode & kelas.
   - Modal tinjau *side-by-side* (bukti transfer + metadata siswa & wali) dengan aksi **Verifikasi (Lunas)** dan **Tolak (alasan wajib)**.
3. **Bendahara / Sub-Admin (`/treasurer` — Read-Only):**
   - Ringkasan kolektibilitas 800 siswa (total dana masuk, jumlah lunas, pending, belum bayar, riwayat ditolak, dan persentase kolektibilitas).
   - Filter lengkap tersinkronisasi ke URL: periode, status, kelas, metode bayar, pencarian siswa/wali/NIS/ref, rentang tanggal ajuan/verifikasi, sorting, dan pagination.

---

## Cara Menjalankan Full-Stack Lokal

1. **Terminal 1 — Jalankan Backend Laravel 13:**
   ```powershell
   cd C:\Users\SARPRA\.gemini\antigravity\scratch\bina-harapan-spp-api
   php artisan serve
   ```
2. **Terminal 2 — Jalankan Frontend Next.js 16:**
   ```powershell
   cd C:\Users\SARPRA\.gemini\antigravity\scratch\bina-harapan-spp-web
   npm run dev
   ```
   Buka `http://localhost:3000` di browser.

---

## Akun Demo (Hasil Seeder Backend)

Password untuk semua akun: `password`

- **Orang Tua Demo (2 Anak — Budi Santoso & Siti Santoso):** `orangtua@binaharapan.sch.id`
- **Admin:** `admin@binaharapan.sch.id`
- **Bendahara:** `bendahara@binaharapan.sch.id`
