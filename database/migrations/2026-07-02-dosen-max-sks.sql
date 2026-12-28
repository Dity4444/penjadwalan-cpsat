-- Migration: Tambah kolom max_sks dan min_sks ke tabel dosen
-- Kolom ini digunakan sebagai constraint saat generate jadwal AI
-- agar total SKS yang diampu dosen tidak melebihi batas yang ditentukan.

-- Tambah kolom status_aktif (jika belum ada)
ALTER TABLE dosen
  ADD COLUMN IF NOT EXISTS status_aktif TINYINT(1) NOT NULL DEFAULT 1;

-- Tambah kolom min_sks (jika belum ada)
ALTER TABLE dosen
  ADD COLUMN IF NOT EXISTS min_sks INT NOT NULL DEFAULT 0;

-- Tambah kolom max_sks (jika belum ada)
ALTER TABLE dosen
  ADD COLUMN IF NOT EXISTS max_sks INT NOT NULL DEFAULT 15;

-- Set nilai default max_sks = 15 untuk semua dosen yang sudah ada (jika max_sks = 0)
UPDATE dosen SET max_sks = 15 WHERE max_sks = 0 OR max_sks IS NULL;
