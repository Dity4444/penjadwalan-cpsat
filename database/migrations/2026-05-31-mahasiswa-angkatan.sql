-- Add mahasiswa_angkatan table

CREATE TABLE IF NOT EXISTS mahasiswa_angkatan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    angkatan INT NOT NULL,
    jumlah_mahasiswa INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_angkatan (angkatan)
);
