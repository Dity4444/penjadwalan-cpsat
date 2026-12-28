-- Migration: Add jumlah_mahasiswa to jadwal table
ALTER TABLE jadwal ADD COLUMN jumlah_mahasiswa INT DEFAULT 0;
