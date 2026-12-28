-- Add semester_akademik and mata_kuliah_penawaran tables

CREATE TABLE IF NOT EXISTS semester_akademik (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester ENUM('Ganjil', 'Genap') NOT NULL,
    status_aktif TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_semester (tahun_ajaran, semester)
);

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
