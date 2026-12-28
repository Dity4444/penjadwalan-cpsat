-- Add dosen_id to mata_kuliah and backfill from dosen_nama

ALTER TABLE mata_kuliah ADD COLUMN dosen_id INT NULL;
ALTER TABLE mata_kuliah
  ADD CONSTRAINT fk_mk_dosen
    FOREIGN KEY (dosen_id) REFERENCES dosen(id)
    ON DELETE SET NULL;

UPDATE mata_kuliah mk
JOIN dosen d ON LOWER(TRIM(mk.dosen_nama)) = LOWER(TRIM(d.nama))
SET mk.dosen_id = d.id
WHERE mk.dosen_id IS NULL
  AND mk.dosen_nama IS NOT NULL
  AND mk.dosen_nama <> '';
