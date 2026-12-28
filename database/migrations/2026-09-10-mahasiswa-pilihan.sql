-- Mahasiswa yang memilih mata kuliah pilihan pada periode akademik tertentu.
CREATE TABLE IF NOT EXISTS mahasiswa_pilihan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mahasiswa_id INT NOT NULL,
    mata_kuliah_id INT NOT NULL,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester ENUM('Ganjil', 'Genap') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mahasiswa_mk_periode (mahasiswa_id, mata_kuliah_id, tahun_ajaran, semester),
    INDEX idx_mk_periode (mata_kuliah_id, tahun_ajaran, semester),
    FOREIGN KEY (mahasiswa_id) REFERENCES mahasiswa(id) ON DELETE CASCADE,
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
);