-- Migration: Tambah kolom is_aktif ke tabel ruangan
-- Date: 2026-07-22

ALTER TABLE ruangan
ADD COLUMN is_aktif TINYINT(1) NOT NULL DEFAULT 1
  COMMENT 'Status aktif ruangan: 1=Aktif, 0=Nonaktif (tidak dipakai saat generate jadwal)'
AFTER tipe;
