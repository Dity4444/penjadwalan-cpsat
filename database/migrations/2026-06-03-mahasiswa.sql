-- Tabel data mahasiswa per angkatan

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
