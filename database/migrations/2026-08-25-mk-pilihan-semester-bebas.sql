-- Migrasi: Set semester = 0 untuk semua mata kuliah pilihan yang ada
-- MK Pilihan tidak terikat semester tertentu (bebas)
-- Kecualikan Fundamen Sains Data agar tetap bisa berada di semester 3
UPDATE mata_kuliah
SET semester = 0
WHERE is_pilihan = 1
	AND LOWER(nama) <> 'fundamen sains data';

UPDATE mata_kuliah
SET semester = 3,
		is_pilihan = 1
WHERE LOWER(nama) = 'fundamen sains data';
