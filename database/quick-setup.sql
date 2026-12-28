-- Quick Setup untuk phpMyAdmin
-- Copy dan paste semua query ini di phpMyAdmin tab SQL

-- 1. Buat database
CREATE DATABASE IF NOT EXISTS penjadwalan_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

-- 2. Pilih database
USE penjadwalan_ai;

-- 3. Buat tabel mata_kuliah
CREATE TABLE IF NOT EXISTS mata_kuliah (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(255) NOT NULL,
    kode VARCHAR(50) UNIQUE NOT NULL,
    dosen_nama VARCHAR(255) DEFAULT NULL,
    dosen_id INT DEFAULT NULL,
    sks INT NOT NULL,
    tipe ENUM('daring', 'luring', 'bauran') NOT NULL,
    semester INT NOT NULL,
    jumlah_mahasiswa INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 3b. Buat tabel mahasiswa_angkatan
CREATE TABLE IF NOT EXISTS mahasiswa_angkatan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    angkatan INT NOT NULL,
    jumlah_mahasiswa INT NOT NULL DEFAULT 0,
    jumlah_ipk_tinggi INT NOT NULL DEFAULT 0,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_angkatan (angkatan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 3c. Buat tabel mahasiswa
CREATE TABLE IF NOT EXISTS mahasiswa (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nim VARCHAR(50) NOT NULL,
    nama VARCHAR(255) NOT NULL,
    angkatan INT NOT NULL,
    ipk DECIMAL(4, 2) NOT NULL DEFAULT 0.00,
    status ENUM('aktif', 'tidak_aktif') NOT NULL DEFAULT 'aktif',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_nim (nim),
    INDEX idx_angkatan (angkatan),
    INDEX idx_status (status),
    INDEX idx_ipk (ipk)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 4. Buat tabel dosen
CREATE TABLE IF NOT EXISTS dosen (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(255) NOT NULL,
    id_dosen VARCHAR(50) UNIQUE NOT NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1,
    min_sks INT NOT NULL DEFAULT 0,
    max_sks INT NOT NULL DEFAULT 15 COMMENT 'Batas maksimal SKS yang boleh diampu dosen per semester',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 5. Buat tabel ruangan
CREATE TABLE IF NOT EXISTS ruangan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(255) NOT NULL,
    kode VARCHAR(50) UNIQUE NOT NULL,
    kapasitas INT NOT NULL,
    tipe ENUM('Kelas', 'Lab') DEFAULT 'Kelas',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 6. Buat tabel constraint_dosen
CREATE TABLE IF NOT EXISTS constraint_dosen (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dosen_id INT NOT NULL,
    hari ENUM('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu') NOT NULL,
    jam_mulai TIME NOT NULL,
    jam_selesai TIME NOT NULL,
    keterangan VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 7. Buat tabel jadwal
CREATE TABLE IF NOT EXISTS jadwal (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    dosen_id INT NOT NULL,
    ruangan_id INT,
    kelas VARCHAR(5) DEFAULT NULL,
    hari ENUM('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu') NOT NULL,
    jam_mulai TIME NOT NULL,
    jam_selesai TIME NOT NULL,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester ENUM('Ganjil', 'Genap') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE,
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE CASCADE,
    FOREIGN KEY (ruangan_id) REFERENCES ruangan(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 8. Buat index untuk performa
CREATE INDEX idx_jadwal_dosen ON jadwal(dosen_id, hari, jam_mulai);
CREATE INDEX idx_jadwal_ruangan ON jadwal(ruangan_id, hari, jam_mulai);
CREATE INDEX idx_jadwal_matkul ON jadwal(mata_kuliah_id);

-- 9. Insert data sample (opsional)
INSERT INTO mata_kuliah (nama, kode, dosen_nama, sks, tipe, semester, jumlah_mahasiswa) VALUES
('Pemrograman Web', 'PTI301', NULL, 3, 'luring', 3, 40),
('Basis Data', 'PTI302', NULL, 3, 'luring', 3, 35),
('Kecerdasan Buatan', 'PTI303', NULL, 3, 'bauran', 5, 30),
('Pemrograman Mobile', 'PTI304', NULL, 3, 'luring', 4, 38),
('Jaringan Komputer', 'PTI305', NULL, 3, 'luring', 4, 42),
('Sistem Operasi', 'PTI306', NULL, 3, 'luring', 3, 45),
('Algoritma dan Struktur Data', 'PTI307', NULL, 4, 'luring', 2, 50),
('Matematika Diskrit', 'MTK201', NULL, 3, 'luring', 2, 48),
('Statistika Komputasi', 'MTK202', NULL, 3, 'bauran', 3, 32),
('Machine Learning', 'PTI501', NULL, 3, 'daring', 6, 28),
('Cloud Computing', 'PTI502', NULL, 3, 'daring', 6, 25),
('Keamanan Informasi', 'PTI401', NULL, 3, 'luring', 5, 36);

-- Selesai! Cek tabel yang sudah dibuat
SHOW TABLES;
