-- Add kelas label to jadwal for class sections (A, B, C, ...)

ALTER TABLE jadwal ADD COLUMN kelas VARCHAR(5) DEFAULT NULL;
