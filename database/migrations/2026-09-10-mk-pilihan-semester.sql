-- Tabel relasi MK Pilihan ↔ Semester yang tersedia
-- Satu MK pilihan bisa ditawarkan di beberapa semester (misal: 3, 6, 7)
CREATE TABLE IF NOT EXISTS mk_pilihan_semester (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    semester INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mk_sem (mata_kuliah_id, semester),
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
);
