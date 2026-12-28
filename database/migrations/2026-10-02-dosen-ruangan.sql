-- Tabel relasi Dosen ↔ Ruangan Khusus (Many-to-Many)
-- Dosen hanya akan dijadwalkan mengajar pada ruangan-ruangan khusus yang dipilih (2 atau lebih ruangan)
CREATE TABLE IF NOT EXISTS dosen_ruangan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dosen_id INT NOT NULL,
    ruangan_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_dosen_ruangan (dosen_id, ruangan_id),
    FOREIGN KEY (dosen_id) REFERENCES dosen(id) ON DELETE CASCADE,
    FOREIGN KEY (ruangan_id) REFERENCES ruangan(id) ON DELETE CASCADE
);
