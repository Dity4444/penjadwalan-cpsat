-- Buat database
CREATE DATABASE IF NOT EXISTS penjadwalan_ai;
USE penjadwalan_ai;

-- Tabel Dosen
CREATE TABLE IF NOT EXISTS dosen (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(255) NOT NULL,
    id_dosen VARCHAR(50) UNIQUE NOT NULL,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1,
    min_sks INT NOT NULL DEFAULT 0,
    max_sks INT NOT NULL DEFAULT 15 COMMENT 'Batas maksimal SKS yang boleh diampu dosen per semester (digunakan constraint generate jadwal)',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Tabel Ruangan
CREATE TABLE IF NOT EXISTS ruangan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(255) NOT NULL,
    kode VARCHAR(50) UNIQUE NOT NULL,
    kapasitas INT NOT NULL,
    tipe ENUM('Kelas', 'Lab') DEFAULT 'Kelas',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Tabel Mata Kuliah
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
    tipe_ruangan ENUM('Kelas', 'Lab') NOT NULL DEFAULT 'Kelas',
    is_pilihan TINYINT(4) NOT NULL DEFAULT 0,
    kapasitas_kelas INT DEFAULT 40,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE SET NULL
);

-- Tabel Jumlah Mahasiswa per Angkatan
CREATE TABLE IF NOT EXISTS mahasiswa_angkatan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    angkatan INT NOT NULL,
    jumlah_mahasiswa INT NOT NULL DEFAULT 0,
    jumlah_ipk_tinggi INT NOT NULL DEFAULT 0,
    status_aktif TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_angkatan (angkatan)
);

-- Tabel Mahasiswa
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
);

-- Tabel Relasi Mata Kuliah - Dosen (Many-to-Many)
CREATE TABLE IF NOT EXISTS mata_kuliah_dosen (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    dosen_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mk_dosen (mata_kuliah_id, dosen_id),
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE,
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE CASCADE
);

-- Tabel Semester Akademik
CREATE TABLE IF NOT EXISTS semester_akademik (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester ENUM('Ganjil', 'Genap') NOT NULL,
    status_aktif TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_semester (tahun_ajaran, semester)
);

-- Tabel Penawaran Mata Kuliah per Semester Akademik
CREATE TABLE IF NOT EXISTS mata_kuliah_penawaran (
    id INT AUTO_INCREMENT PRIMARY KEY,
    semester_akademik_id INT NOT NULL,
    mata_kuliah_id INT NOT NULL,
    is_default TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_penawaran (semester_akademik_id, mata_kuliah_id),
    FOREIGN KEY (semester_akademik_id) REFERENCES semester_akademik(id) ON DELETE CASCADE,
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
);

-- Tabel MK yang sengaja ditutup di Set Jadwal (tidak dibuka otomatis lagi)
CREATE TABLE IF NOT EXISTS mk_penawaran_ditutup (
    semester_akademik_id INT NOT NULL,
    mata_kuliah_id INT NOT NULL,
    PRIMARY KEY (semester_akademik_id, mata_kuliah_id),
    CONSTRAINT fk_ditutup_semester FOREIGN KEY (semester_akademik_id) REFERENCES semester_akademik(id) ON DELETE CASCADE,
    CONSTRAINT fk_ditutup_mk FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
);

-- Tabel Jadwal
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
);

-- Tabel Constraint Dosen
CREATE TABLE IF NOT EXISTS constraint_dosen (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dosen_id INT NOT NULL,
    hari ENUM('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu') NOT NULL,
    jam_mulai TIME NOT NULL,
    jam_selesai TIME NOT NULL,
    keterangan VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE CASCADE
);

-- Tabel Relasi Dosen - Ruangan Khusus (Many-to-Many)
CREATE TABLE IF NOT EXISTS dosen_ruangan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dosen_id INT NOT NULL,
    ruangan_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_dosen_ruangan (dosen_id, ruangan_id),
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE CASCADE,
    FOREIGN KEY (ruangan_id) REFERENCES ruangan(id) ON DELETE CASCADE
);

-- Tabel Jumlah Peminat MK Pilihan per Periode (dipakai saat generate jadwal)
CREATE TABLE IF NOT EXISTS mk_pilihan_peminat (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester ENUM('Ganjil', 'Genap') NOT NULL,
    jumlah_peminat INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mk_peminat_periode (mata_kuliah_id, tahun_ajaran, semester)
);

-- Tabel Detail Kelas Mata Kuliah (Manual Enrollment)
CREATE TABLE IF NOT EXISTS mata_kuliah_kelas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    tahun_ajaran VARCHAR(20) NOT NULL DEFAULT '',
    semester ENUM('Ganjil','Genap') NOT NULL DEFAULT 'Ganjil',
    kelas VARCHAR(5) NOT NULL,
    jumlah_mahasiswa INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mk_kelas_periode (mata_kuliah_id, tahun_ajaran, semester, kelas),
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
);

-- Tabel Users (Autentikasi)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Index untuk performa
CREATE INDEX idx_jadwal_dosen ON jadwal(dosen_id, hari, jam_mulai);
CREATE INDEX idx_jadwal_ruangan ON jadwal(ruangan_id, hari, jam_mulai);
CREATE INDEX idx_jadwal_matkul ON jadwal(mata_kuliah_id);
