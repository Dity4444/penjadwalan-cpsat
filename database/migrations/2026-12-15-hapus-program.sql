-- Hapus kolom program (Reguler/IP) dari mata_kuliah (15 Desember 2026).
-- Batasan sistem: hanya penjadwalan program Reguler, sehingga kolom ini tidak dipakai lagi oleh kode.
-- Aman dijalankan ulang (MariaDB).
--
-- Periksa dulu bahwa tidak ada MK berprogram IP; hasilnya harus 0:
--   SELECT COUNT(*) FROM mata_kuliah WHERE program = 'IP';

ALTER TABLE mata_kuliah DROP COLUMN IF EXISTS program;
