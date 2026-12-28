-- Migration: Add kapasitas_kelas to mata_kuliah table
ALTER TABLE mata_kuliah ADD COLUMN kapasitas_kelas INT DEFAULT 40;
