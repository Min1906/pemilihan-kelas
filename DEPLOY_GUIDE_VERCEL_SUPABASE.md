# Panduan Lengkap: Deployment EduPath XI ke Vercel & Database Supabase (PostgreSQL)

Dokumen ini memandu Anda langkah demi langkah untuk melakukan deployment sistem **EduPath XI** (Frontend Next.js & Backend NestJS) ke platform **Vercel** dengan database **Supabase (PostgreSQL)**.

---

## 📋 Daftar Isi
1. [Arsitektur & Kebutuhan](#1-arsitektur--kebutuhan)
2. [Langkah 1: Persiapan Database di Supabase](#langkah-1-persiapan-database-di-supabase)
3. [Langkah 2: Migrasi Schema & Seeding Data ke Supabase](#langkah-2-migrasi-schema--seeding-data-ke-supabase)
4. [Langkah 3: Deploy Backend NestJS ke Vercel](#langkah-3-deploy-backend-nestjs-ke-vercel)
5. [Langkah 4: Deploy Frontend Next.js ke Vercel](#langkah-4-deploy-frontend-nextjs-ke-vercel)
6. [Langkah 5: Konfirmasi & Pengujian Sistem](#langkah-5-konfirmasi--pengujian-sistem)
7. [Akun Default & Troubleshooting](#akun-default--troubleshooting)

---

## 1. Arsitektur & Kebutuhan

| Komponen | Platform / Layanan | Deskripsi |
| :--- | :--- | :--- |
| **Database** | [Supabase](https://supabase.com) | PostgreSQL Serverless dengan Connection Pooler (Supavisor) |
| **Backend API** | [Vercel](https://vercel.com) | NestJS Serverless Function (`backend/api/index.ts`) |
| **Frontend UI** | [Vercel](https://vercel.com) | Next.js 16 App Router |
| **Source Control** | GitHub / GitLab | Repository proyek yang terhubung ke Vercel |

---

## Langkah 1: Persiapan Database di Supabase

1. Buka [https://supabase.com](https://supabase.com) dan login ke akun Anda.
2. Klik tombol **New Project**:
   - **Name**: `edupath-xi-db` (atau sesuai keinginan)
   - **Database Password**: Buat password yang kuat dan **simpan password ini**!
   - **Region**: Pilih region terdekat (misal: *Singapore (ap-southeast-1)*).
   - Klik **Create new project**.
3. Ambil Connection String Database:
   - Di dashboard Supabase, buka menu **Project Settings** (ikon gerigi) $\rightarrow$ **Database**.
   - Scroll ke bagian **Connection String**:
     - Pilih tab **URI**.
     - Ubah mode ke **Transaction** (Port `6543`) $\rightarrow$ Salin URL ini sebagai `DATABASE_URL`.
     - Ubah mode ke **Session** atau **Direct** (Port `5432`) $\rightarrow$ Salin URL ini sebagai `DIRECT_URL`.
   - *Catatan: Ganti `[YOUR-PASSWORD]` pada URI dengan password database yang Anda buat tadi.*

Contoh format URI:
```env
# Mode Transaction Pooler (Port 6543 dengan pgbouncer=true):
DATABASE_URL="postgresql://postgres.xxxxxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true"

# Mode Direct Connection (Port 5432):
DIRECT_URL="postgresql://postgres.xxxxxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
```

---

## Langkah 2: Migrasi Schema & Seeding Data ke Supabase

Jalankan perintah berikut di komputer lokal Anda dari folder proyek:

1. Masuk ke folder `backend`:
   ```bash
   cd backend
   ```
2. Buat / perbarui file `.env` di dalam folder `backend` dengan mengisi connection string Supabase:
   ```env
   DATABASE_URL="postgresql://postgres.xxxxxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
   DIRECT_URL="postgresql://postgres.xxxxxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
   PORT=4000
   FRONTEND_URL="http://localhost:3000"
   JWT_SECRET="ganti-string-rahasia-minimal-32-karakter-acak-12345"
   JWT_EXPIRES_IN="8h"
   STUDENT_DEFAULT_PASSWORD="Siswa123!"
   ADMIN_DEFAULT_PASSWORD="Admin123!"
   ```
3. Push struktur tabel (schema) ke Supabase:
   ```bash
   npx prisma db push
   ```
   *(Semua tabel, relasi, enum, dan indeks akan otomatis dibuat di Supabase).*

4. Jalankan Seeding Data Awal (Admin, Guru BK, Mapel, Rombel, Paket Kelas XI, Nilai):
   ```bash
   npm run prisma:seed
   ```
   *(Data awal berhasil tersimpan ke database Supabase).*

---

## Langkah 3: Deploy Backend NestJS ke Vercel

1. Push seluruh kode proyek Anda ke repository GitHub.
2. Buka [https://vercel.com/dashboard](https://vercel.com/dashboard) dan klik **Add New...** $\rightarrow$ **Project**.
3. Pilih repository GitHub Anda, lalu klik **Import**.
4. Konfigurasi Proyek Backend di Vercel:
   - **Project Name**: `edupath-xi-backend` (atau nama pilihan Anda).
   - **Framework Preset**: `Other`.
   - **Root Directory**: Klik **Edit** dan pilih folder `backend`.
   - **Build and Output Settings**:
     - *Build Command*: `npm run build`
     - *Output Directory*: default
     - *Install Command*: `npm install`
   - **Environment Variables**: Tambahkan variabel berikut:
     | Key | Value (Contoh) |
     | :--- | :--- |
     | `DATABASE_URL` | `postgresql://postgres.xxxxxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true` |
     | `DIRECT_URL` | `postgresql://postgres.xxxxxx:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres` |
     | `JWT_SECRET` | `string-rahasia-acak-minimal-32-karakter` |
     | `JWT_EXPIRES_IN` | `8h` |
     | `STUDENT_DEFAULT_PASSWORD` | `Siswa123!` |
     | `ADMIN_DEFAULT_PASSWORD` | `Admin123!` |
     | `FRONTEND_URL` | Kosongkan dulu atau isi URL frontend Vercel (bisa diupdate nanti) |

5. Klik tombol **Deploy**.
6. Setelah deployment selesai, salin URL domain backend Anda, misalnya:  
   `https://edupath-xi-backend.vercel.app`

---

## Langkah 4: Deploy Frontend Next.js ke Vercel

1. Kembali ke Dashboard Vercel, klik **Add New...** $\rightarrow$ **Project**.
2. Pilih repository GitHub yang sama, lalu klik **Import**.
3. Konfigurasi Proyek Frontend di Vercel:
   - **Project Name**: `edupath-xi` (atau nama pilihan Anda).
   - **Framework Preset**: `Next.js`.
   - **Root Directory**: Klik **Edit** dan pilih folder `frontend`.
   - **Environment Variables**:
     | Key | Value |
     | :--- | :--- |
     | `NEXT_PUBLIC_API_URL` | `https://edupath-xi-backend.vercel.app/api/v1` |
     *(Pastikan diakhiri dengan `/api/v1` dan menggunakan URL backend Anda dari Langkah 3).*

4. Klik tombol **Deploy**.
5. Setelah selesai, Anda akan mendapatkan URL aplikasi publik (misalnya: `https://edupath-xi.vercel.app`).
6. *(Opsional - Penyempurnaan CORS)*: Kembali ke project backend di Vercel $\rightarrow$ **Settings** $\rightarrow$ **Environment Variables**, isi / perbarui `FRONTEND_URL` dengan `https://edupath-xi.vercel.app`, lalu lakukan **Redeploy** backend.

---

## Langkah 5: Konfirmasi & Pengujian Sistem

Buka URL frontend Anda di browser:
1. Akses halaman `/login`.
2. Login menggunakan akun Super Admin:
   - **Username**: `admin`
   - **Password**: `Admin123!`
3. Periksa halaman:
   - **Dashboard**: Menampilkan total statistik siswa, kelas, mapel dari Supabase.
   - **Mata Pelajaran (`/admin/subjects`)**: Menampilkan daftar mapel dan agregasi nilai.
   - **Pengaturan (`/admin/settings`)**: Menampilkan kebijakan dan akun aktif.
4. Coba login sebagai Siswa:
   - **Username (NIS)**: `10001`
   - **Password**: `Siswa123!`
   - Sistem akan langsung membuka **Portal Siswa** dengan data pilihan paket kelas & rekomendasi aktif.

---

## Akun Default

| Peran | Username | Password | Keterangan |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin` | `Admin123!` | Akses penuh ke seluruh fitur dan pengaturan |
| **Guru BK / Admin** | `guru.bk` | `GuruBK123!` | Akses operasional siswa, nilai, seleksi, dan penempatan |
| **Siswa Contoh 1** | `10001` | `Siswa123!` | Siswa kelas X-1 |
| **Siswa Contoh 2** | `10002` | `Siswa123!` | Siswa kelas X-1 |
| **Siswa Contoh 3** | `10005` | `Siswa123!` | Siswa kelas X-2 |

---

## Troubleshooting

1. **Error `P1001: Can't reach database server` saat `prisma db push`**:
   - Pastikan Anda menggunakan `DIRECT_URL` (Port `5432`) untuk migrasi.
   - Periksa apakah password database tidak mengandung karakter spesial yang belum di-encode jika terjadi kegagalan parsing URI.
2. **Error `Origin tidak diizinkan oleh CORS`**:
   - Backend sudah dilengkapi whitelist otomatis untuk seluruh domain `*.vercel.app` dan `localhost`.
   - Pastikan variabel `FRONTEND_URL` pada backend Vercel sudah sesuai jika menggunakan custom domain (misal: `https://edupath.sekolah.sch.id`).
3. **Penyimpanan Session Pooler Supabase**:
   - Pada Vercel Serverless yang bersifat stateless, pastikan `DATABASE_URL` menggunakan port pooler `6543` dengan parameter `?pgbouncer=true` agar koneksi database tidak habis (*connection exhaustion*).
