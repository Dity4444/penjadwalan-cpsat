-- Migration: Create mata_kuliah_kelas table
CREATE TABLE IF NOT EXISTS mata_kuliah_kelas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    kelas VARCHAR(5) NOT NULL,
    jumlah_mahasiswa INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mk_kelas (mata_kuliah_id, kelas),
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
);
