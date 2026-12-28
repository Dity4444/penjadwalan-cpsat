import type { Pool, PoolConnection } from 'mysql2/promise';

/** Slot resmi (sama dengan app.py). Jumat 11.30–13.00 dikosongkan untuk salat Jumat. */
export const SLOT_RESMI: Array<[string, string]> = [
  ['07:00', '07:50'], ['07:50', '08:40'], ['08:40', '09:30'], ['09:30', '10:20'], ['10:20', '11:10'], ['11:10', '12:00'],
  ['12:30', '13:20'], ['13:20', '14:10'], ['14:10', '15:00'],
  ['15:30', '16:20'], ['16:20', '17:10'], ['17:10', '18:00']
];
export const HARI_AKTIF = ['Senin', 'Rabu', 'Kamis', 'Jumat'];

const menit = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

function slotHari(hari: string): Array<[string, string]> {
  if (hari !== 'Jumat') return SLOT_RESMI;
  return SLOT_RESMI.filter(([a, b]) => !(menit(a) < menit('13:00') && menit('11:30') < menit(b)));
}

/**
 * Jam selesai untuk sesi yang dimulai pada `jamMulai` selama `durasi` slot tanpa melintasi jeda.
 * Mengembalikan null jika jam mulai bukan awal slot resmi atau sesi melintasi jeda.
 */
export function hitungJamSelesai(hari: string, jamMulai: string, durasi: number): string | null {
  if (!HARI_AKTIF.includes(hari)) return null;
  const slots = slotHari(hari);
  const awal = slots.findIndex(([a]) => a === jamMulai.slice(0, 5));
  if (awal < 0 || awal + durasi > slots.length) return null;
  for (let i = awal; i < awal + durasi - 1; i++) {
    if (slots[i][1] !== slots[i + 1][0]) return null;
  }
  return slots[awal + durasi - 1][1];
}

/** Kolom dan tabel yang ditambahkan Desember 2026 dibuat otomatis bila belum ada (MariaDB). */
export async function pastikanSkemaPaket(db: Pool | PoolConnection) {
  await db.query(`
    ALTER TABLE mata_kuliah
      ADD COLUMN IF NOT EXISTS is_mkwu TINYINT(1) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS pola_pertemuan VARCHAR(20) NULL,
      ADD COLUMN IF NOT EXISTS pertemuan_hari_berbeda TINYINT(1) NULL,
      ADD COLUMN IF NOT EXISTS kuota_kelas INT NULL`);
  await db.query('ALTER TABLE jadwal ADD COLUMN IF NOT EXISTS kuota INT NULL');
  // Preferensi waktu mengajar dosen (lib/preferensiWaktu.ts); NULL = fleksibel
  await db.query('ALTER TABLE dosen ADD COLUMN IF NOT EXISTS preferensi_waktu VARCHAR(50) NULL');
  await db.query(`
    CREATE TABLE IF NOT EXISTS mk_pilihan_peminat (
      id INT AUTO_INCREMENT PRIMARY KEY,
      mata_kuliah_id INT NOT NULL,
      tahun_ajaran VARCHAR(20) NOT NULL,
      semester ENUM('Ganjil', 'Genap') NOT NULL,
      jumlah_peminat INT NOT NULL DEFAULT 0,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_mk_peminat_periode (mata_kuliah_id, tahun_ajaran, semester)
    )`);
  // MK yang sengaja ditutup di Set Jadwal, agar tidak dibuka otomatis lagi (lib/penawaranOtomatis.ts)
  await db.query(`
    CREATE TABLE IF NOT EXISTS mk_penawaran_ditutup (
      semester_akademik_id INT NOT NULL,
      mata_kuliah_id INT NOT NULL,
      PRIMARY KEY (semester_akademik_id, mata_kuliah_id),
      CONSTRAINT fk_ditutup_semester FOREIGN KEY (semester_akademik_id) REFERENCES semester_akademik(id) ON DELETE CASCADE,
      CONSTRAINT fk_ditutup_mk FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
    )`);
  await db.query(`
    CREATE TABLE IF NOT EXISTS jadwal_terkunci (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tahun_ajaran VARCHAR(20) NOT NULL,
      semester ENUM('Ganjil','Genap') NOT NULL,
      mata_kuliah_id INT NOT NULL,
      kelas VARCHAR(30) NULL,
      hari VARCHAR(10) NOT NULL,
      jam_mulai TIME NOT NULL,
      jam_selesai TIME NOT NULL,
      ruangan_id INT NULL,
      keterangan VARCHAR(255) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uniq_kunci (tahun_ajaran, semester, mata_kuliah_id, kelas),
      CONSTRAINT fk_kunci_mk FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE,
      CONSTRAINT fk_kunci_ruang FOREIGN KEY (ruangan_id) REFERENCES ruangan(id) ON DELETE SET NULL
    )`);
}
