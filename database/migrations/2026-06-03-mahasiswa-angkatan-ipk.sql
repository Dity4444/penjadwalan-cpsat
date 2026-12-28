-- Tambah kolom jumlah mahasiswa IPK > 3.5 per angkatan

ALTER TABLE mahasiswa_angkatan
  ADD COLUMN jumlah_ipk_tinggi INT NOT NULL DEFAULT 0 AFTER jumlah_mahasiswa;
