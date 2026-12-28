-- Tambah kolom status aktif per angkatan

ALTER TABLE mahasiswa_angkatan
  ADD COLUMN status_aktif TINYINT(1) NOT NULL DEFAULT 1 AFTER jumlah_ipk_tinggi;
