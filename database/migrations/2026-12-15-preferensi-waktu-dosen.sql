-- Preferensi waktu mengajar dosen (15 Desember 2026). Aman dijalankan ulang (MariaDB).
-- Berisi kode rentang dipisah koma: pagi1 (07.00-09.30), pagi2 (09.30-12.00), siang (12.30-15.00), sore (15.30-18.00).
-- NULL = fleksibel (tidak ada preferensi). Dipakai solver sebagai soft constraint.

ALTER TABLE dosen ADD COLUMN IF NOT EXISTS preferensi_waktu VARCHAR(50) NULL;
