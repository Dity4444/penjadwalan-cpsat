-- Kelas paket, MKWU, dan jadwal terkunci (13 Desember 2026). Aman dijalankan ulang (MariaDB).
-- Kolom dan tabel ini juga dibuat otomatis oleh aplikasi (lib/jadwalTerkunci.ts) bila belum ada.

-- 1. Penanda mata kuliah wajib universitas (MKWU): dosen dan jadwal ditentukan universitas
ALTER TABLE mata_kuliah ADD COLUMN IF NOT EXISTS is_mkwu TINYINT(1) NOT NULL DEFAULT 0;

-- 2. Jadwal yang sudah ditetapkan (jadwal MKWU dari universitas). Solver tidak mengubahnya.
CREATE TABLE IF NOT EXISTS jadwal_terkunci (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tahun_ajaran VARCHAR(20) NOT NULL,
  semester ENUM('Ganjil','Genap') NOT NULL,
  mata_kuliah_id INT NOT NULL,
  kelas VARCHAR(30) NULL,
  hari VARCHAR(10) NOT NULL,
  jam_mulai TIME NOT NULL,
  jam_selesai TIME NOT NULL,
  ruangan_id INT NULL,
  keterangan VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_kunci (tahun_ajaran, semester, mata_kuliah_id, kelas),
  CONSTRAINT fk_kunci_mk FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE,
  CONSTRAINT fk_kunci_ruang FOREIGN KEY (ruangan_id) REFERENCES ruangan(id) ON DELETE SET NULL
);

-- 3. Tandai MKWU pada dataset penelitian. PERIKSA daftar ini terhadap ketentuan universitas;
--    MK lain dapat ditandai lewat halaman Mata Kuliah (centang "MKWU").
UPDATE mata_kuliah SET is_mkwu = 1
WHERE kode IN ('PAI001', 'IF202', 'IF1010', 'IF1515', 'IF1818')   -- PAI, Pancasila, PKn, Islam Ulil Albab, Islam Rahmatan lil Alamin
  AND is_pilihan = 0;
