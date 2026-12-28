-- Backfill mata_kuliah_dosen from mata_kuliah.dosen_id

INSERT INTO mata_kuliah_dosen (mata_kuliah_id, dosen_id)
SELECT mk.id, mk.dosen_id
FROM mata_kuliah mk
WHERE mk.dosen_id IS NOT NULL
ON DUPLICATE KEY UPDATE dosen_id = VALUES(dosen_id);
