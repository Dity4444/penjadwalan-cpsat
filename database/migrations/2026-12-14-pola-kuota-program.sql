-- Pola pertemuan, kuota kelas, dan program Reguler/IP (14 Desember 2026). Aman dijalankan ulang (MariaDB).
-- Kolom-kolom ini juga dibuat otomatis oleh aplikasi (pastikanSkemaPaket di lib/jadwalTerkunci.ts).
ALTER TABLE mata_kuliah
  ADD COLUMN IF NOT EXISTS program ENUM('Reguler','IP') NOT NULL DEFAULT 'Reguler',
  ADD COLUMN IF NOT EXISTS pola_pertemuan VARCHAR(20) NULL COMMENT 'Bobot SKS tiap pertemuan, mis. 3+2. NULL = pola bawaan',
  ADD COLUMN IF NOT EXISTS pertemuan_hari_berbeda TINYINT(1) NULL COMMENT '1 = hari berbeda, 0 = boleh satu hari dan langsung berurutan, NULL = bawaan (boleh satu hari; 6 SKS diutamakan hari berbeda)',
  ADD COLUMN IF NOT EXISTS kuota_kelas INT NULL COMMENT 'Kuota per kelas dari pengguna. NULL = otomatis';
ALTER TABLE jadwal ADD COLUMN IF NOT EXISTS kuota INT NULL;

-- Kelas bauran sudah didukung solver, tetapi kolom tipe belum menerimanya
ALTER TABLE mata_kuliah MODIFY tipe ENUM('daring','luring','bauran') NOT NULL;

-- Pola yang dikonfirmasi dosen pembimbing: Pemikiran Desain 2+2. Fundamen Matematika (6 SKS) memakai pola bawaan 3+3.
UPDATE mata_kuliah SET pola_pertemuan = '2+2', updated_at = updated_at WHERE kode = 'IF303' AND sks = 4 AND pola_pertemuan IS NULL;
