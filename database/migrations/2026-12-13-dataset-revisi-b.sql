-- Revisi dataset penelitian (bagian B). Aman dijalankan ulang.
-- Cadangkan database sebelum menjalankan berkas ini.
START TRANSACTION;

-- 1. Hapus data percobaan "Coba 1" (IF423) beserta semua rujukannya
DELETE j FROM jadwal j JOIN mata_kuliah mk ON mk.id = j.mata_kuliah_id WHERE mk.kode = 'IF423' AND mk.nama = 'Coba 1';
DELETE x FROM mata_kuliah_penawaran x JOIN mata_kuliah mk ON mk.id = x.mata_kuliah_id WHERE mk.kode = 'IF423' AND mk.nama = 'Coba 1';
DELETE x FROM mata_kuliah_dosen x JOIN mata_kuliah mk ON mk.id = x.mata_kuliah_id WHERE mk.kode = 'IF423' AND mk.nama = 'Coba 1';
DELETE x FROM mata_kuliah_kelas x JOIN mata_kuliah mk ON mk.id = x.mata_kuliah_id WHERE mk.kode = 'IF423' AND mk.nama = 'Coba 1';
DELETE FROM mata_kuliah WHERE kode = 'IF423' AND nama = 'Coba 1';

-- 2. Waktu berhalangan dosen. DATA SIMULASI, bukan jadwal dosen yang sebenarnya.
--    Semua baris simulasi diawali "Simulasi:" agar mudah diganti dengan data aktual.
DELETE FROM constraint_dosen WHERE keterangan LIKE 'Simulasi:%';
INSERT INTO constraint_dosen (dosen_id, hari, jam_mulai, jam_selesai, keterangan) VALUES
  (67, 'Senin',  '07:00', '09:30', 'Simulasi: rapat'),
  (68, 'Rabu',   '13:20', '18:00', 'Simulasi: mengajar S2'),
  (70, 'Jumat',  '13:00', '18:00', 'Simulasi: kegiatan luar kampus'),
  (71, 'Kamis',  '15:30', '18:00', 'Simulasi: mengajar S2'),
  (72, 'Rabu',   '07:00', '12:00', 'Simulasi: penelitian'),
  (74, 'Jumat',  '07:00', '11:30', 'Simulasi: pengabdian masyarakat'),
  (75, 'Senin',  '12:30', '15:00', 'Simulasi: rapat'),
  (78, 'Kamis',  '07:00', '12:00', 'Simulasi: tugas struktural'),
  (81, 'Senin',  '07:00', '12:00', 'Simulasi: tugas struktural'),
  (83, 'Kamis',  '12:30', '18:00', 'Simulasi: mengajar S2'),
  (84, 'Rabu',   '15:30', '18:00', 'Simulasi: kegiatan keluarga'),
  (86, 'Jumat',  '13:00', '18:00', 'Simulasi: kegiatan luar kampus'),
  (89, 'Senin',  '07:00', '18:00', 'Simulasi: tugas luar kampus'),
  (90, 'Rabu',   '07:00', '09:30', 'Simulasi: rapat'),
  (92, 'Jumat',  '07:00', '11:30', 'Simulasi: penelitian'),
  (95, 'Rabu',   '07:00', '18:00', 'Simulasi: tugas struktural'),
  (99, 'Senin',  '12:30', '18:00', 'Simulasi: mengajar S2'),
  (101, 'Kamis', '07:00', '09:30', 'Simulasi: rapat');

-- 3. Preferensi ruang dosen. DATA SIMULASI: ruang aktif pada lantai yang sama.
--    Baris lama (dosen 65 -> R 02.11) menunjuk ruang nonaktif sehingga tidak pernah berpengaruh.
INSERT INTO dosen_ruangan (dosen_id, ruangan_id)
SELECT p.dosen_id, r.id
FROM (
  SELECT 65 AS dosen_id, '02' AS lantai UNION ALL SELECT 69, '03' UNION ALL SELECT 72, '03'
  UNION ALL SELECT 76, '04' UNION ALL SELECT 77, '03' UNION ALL SELECT 82, '04'
  UNION ALL SELECT 87, '03' UNION ALL SELECT 91, '04' UNION ALL SELECT 93, '04' UNION ALL SELECT 97, '03'
) p
JOIN ruangan r ON COALESCE(r.is_aktif, 1) = 1
  AND (r.nama LIKE CONCAT('R ', p.lantai, '.%') OR r.nama LIKE CONCAT('Laboratorium ', CAST(p.lantai AS UNSIGNED), '.%'))
WHERE NOT EXISTS (SELECT 1 FROM dosen_ruangan x WHERE x.dosen_id = p.dosen_id AND x.ruangan_id = r.id);

COMMIT;
