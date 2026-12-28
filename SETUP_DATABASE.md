# 🗄️ Setup Database dengan phpMyAdmin

## Langkah-langkah Setup Database:

### 1. Pastikan XAMPP/WAMP Sudah Running

**Untuk XAMPP:**
- Buka XAMPP Control Panel
- Start **Apache** dan **MySQL**
- Tunggu hingga kedua service berwarna hijau

**Untuk WAMP:**
- Buka WAMP Server
- Pastikan icon di system tray berwarna hijau

### 2. Akses phpMyAdmin

Buka browser dan akses salah satu URL berikut:
- **XAMPP**: `http://localhost/phpmyadmin`
- **WAMP**: `http://localhost/phpmyadmin`

### 3. Buat Database Baru

1. Di phpMyAdmin, klik tab **"Databases"** atau **"Basis Data"**
2. Di kolom "Create database", ketik: `penjadwalan_ai`
3. Pilih Collation: `utf8mb4_general_ci`
4. Klik tombol **"Create"** atau **"Buat"**

### 4. Import Database Schema

**Cara 1: Manual Copy-Paste (Rekomendasi)**

1. Klik database `penjadwalan_ai` yang baru dibuat
2. Klik tab **"SQL"**
3. Buka file `database/schema.sql` di editor
4. Copy seluruh isi file
5. Paste di textarea SQL di phpMyAdmin
6. Klik tombol **"Go"** atau **"Kirim"**
7. Anda akan melihat pesan sukses dan tabel-tabel telah dibuat

    Jika database lama sudah terlanjur dibuat, jalankan migrasi berikut:
    ```sql
    ALTER TABLE mata_kuliah ADD COLUMN dosen_nama VARCHAR(255) DEFAULT NULL AFTER kode;
    ALTER TABLE mata_kuliah ADD COLUMN dosen_id INT NULL;
    ALTER TABLE mata_kuliah
       ADD CONSTRAINT fk_mk_dosen
          FOREIGN KEY (dosen_id) REFERENCES dosen(id)
          ON DELETE SET NULL;

    UPDATE mata_kuliah mk
    JOIN dosen d ON LOWER(TRIM(mk.dosen_nama)) = LOWER(TRIM(d.nama))
    SET mk.dosen_id = d.id
    WHERE mk.dosen_id IS NULL
       AND mk.dosen_nama IS NOT NULL
       AND mk.dosen_nama <> '';
    ```

**Cara 2: Import File (Alternatif)**

1. Klik database `penjadwalan_ai`
2. Klik tab **"Import"**
3. Klik **"Choose File"** atau **"Pilih File"**
4. Pilih file `database/schema.sql`
5. Klik **"Go"** atau **"Kirim"**

### 5. Verifikasi Tabel Sudah Dibuat

Setelah import, di sidebar kiri Anda akan melihat tabel-tabel berikut:
- ✅ `constraint_dosen`
- ✅ `dosen`
- ✅ `jadwal`
- ✅ `mata_kuliah`
- ✅ `ruangan`
- ✅ `users`

### 6. Konfigurasi Koneksi di Aplikasi

Edit file `.env.local` di root project:

```env
DB_HOST=127.0.0.1
DB_USER=root
DB_PASSWORD=
DB_NAME=penjadwalan_ai
DB_PORT=3306
```

**Catatan Penting:**
- Untuk **XAMPP**, password default MySQL biasanya **kosong** (tidak ada password)
- Untuk **WAMP**, password default MySQL biasanya **kosong** atau **"root"**
- Jika Anda sudah set password MySQL, masukkan password tersebut di `DB_PASSWORD`

### 7. Test Koneksi Database

Setelah setup selesai, test koneksi dengan:

1. Pastikan Next.js development server sudah running:
   ```bash
   npm run dev
   ```

2. Buka browser dan akses:
   ```
   http://localhost:3000/api/test-connection
   ```

3. Jika berhasil, Anda akan melihat:
   ```json
   {
     "status": "success",
     "message": "Database connected successfully",
     "database": "penjadwalan_ai"
   }
   ```

### 8. Mulai Gunakan Aplikasi

Setelah koneksi berhasil, Anda bisa:
1. Akses `http://localhost:3000`
2. Mulai input data mata kuliah, dosen, dan ruangan
3. Generate jadwal dengan AI

## 🐛 Troubleshooting

### Error: "Access denied for user 'root'@'localhost'"
**Solusi:**
- Cek password MySQL di phpMyAdmin
- Update `DB_PASSWORD` di file `.env.local`

### Error: "Unknown database 'penjadwalan_ai'"
**Solusi:**
- Pastikan database sudah dibuat di phpMyAdmin
- Cek nama database tidak typo

### Error: "Can't connect to MySQL server"
**Solusi:**
- Pastikan MySQL service di XAMPP/WAMP sudah running (hijau)
- Restart MySQL service jika perlu

### Error: "Port 3306 already in use"
**Solusi:**
- Cek apakah ada MySQL lain yang running
- Ganti port di XAMPP/WAMP config jika perlu

### Tabel tidak muncul setelah import
**Solusi:**
- Refresh browser (F5)
- Klik nama database di sidebar kiri
- Coba import ulang dengan cara manual copy-paste

## 📝 Catatan Tambahan

- Backup database secara berkala dari phpMyAdmin (Export)
- Gunakan password yang kuat untuk production
- Jangan expose database credentials di repository public

## ✅ Checklist Setup

- [ ] XAMPP/WAMP sudah running
- [ ] phpMyAdmin bisa diakses
- [ ] Database `penjadwalan_ai` sudah dibuat
- [ ] Tabel sudah di-import
- [ ] File `.env.local` sudah dikonfigurasi
- [ ] Test connection berhasil
- [ ] Aplikasi bisa diakses di browser
