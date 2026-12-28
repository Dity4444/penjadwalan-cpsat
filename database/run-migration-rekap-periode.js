/**
 * Rekap MK Pilihan per periode (19 Desember 2026). Aman dijalankan ulang.
 *
 * 1. Koreksi data: semester arus cepat harus lebih awal dari semester normal.
 * 2. mata_kuliah_kelas (isian kelas A-G) mendapat kolom tahun_ajaran dan semester.
 * 3. Daftar rekap lama (config_key 'default') dibagi ke 2026/2027 Ganjil dan Genap menurut semester arus cepat.
 *
 * Jalankan dari folder PenjadwalanAI:  node database/run-migration-rekap-periode.js
 * Cadangkan database lebih dahulu. DB_NAME dapat diisi lewat environment untuk menguji di salinan.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const TAHUN_AJARAN = '2026/2027';
/** kode -> [semester normal, semester arus cepat] */
const KOREKSI = {
  SIF403: [4, 3],     // Fundamen Sains Data
  IF0001123: [5, 4],  // Kewirausahaan Syariah
  IF1818: [5, 4]      // Islam Rahmatan lil Alamin
};

const env = {};
fs.readFileSync(path.join(__dirname, '..', '.env.local'), 'utf8').split(/\r?\n/).forEach(baris => {
  const cocok = baris.match(/^(\w+)=(.*)$/);
  if (cocok) env[cocok[1]] = cocok[2].trim();
});
const ambil = (nama, bawaan) => process.env[nama] ?? env[nama] ?? bawaan;

(async () => {
  const db = await mysql.createConnection({
    host: ambil('DB_HOST', '127.0.0.1'), port: Number(ambil('DB_PORT', 3307)), user: ambil('DB_USER', 'root'),
    password: ambil('DB_PASSWORD', ''), database: ambil('DB_NAME', 'penjadwalan_ai')
  });
  try {
    await db.query(`
      ALTER TABLE mata_kuliah_kelas
        ADD COLUMN IF NOT EXISTS tahun_ajaran VARCHAR(20) NOT NULL DEFAULT '' AFTER mata_kuliah_id,
        ADD COLUMN IF NOT EXISTS semester ENUM('Ganjil','Genap') NOT NULL DEFAULT 'Ganjil' AFTER tahun_ajaran,
        ADD UNIQUE KEY IF NOT EXISTS uniq_mk_kelas_periode (mata_kuliah_id, tahun_ajaran, semester, kelas),
        DROP INDEX IF EXISTS uniq_mk_kelas`);

    await db.beginTransaction();
    const [[lama]] = await db.query("SELECT payload_json FROM rekap_mk_pilihan WHERE config_key = 'default'");
    if (!lama) {
      console.log("Tidak ada rekap lama ('default'); data sudah dipindahkan.");
      await db.rollback();
      return;
    }

    for (const [kode, [normal, arusCepat]] of Object.entries(KOREKSI)) {
      const [[mk]] = await db.query('SELECT id, nama FROM mata_kuliah WHERE kode = ?', [kode]);
      if (!mk) continue;
      await db.query('UPDATE mata_kuliah SET semester = ? WHERE id = ?', [normal, mk.id]);
      await db.query('DELETE FROM mk_pilihan_semester WHERE mata_kuliah_id = ?', [mk.id]);
      await db.query('INSERT INTO mk_pilihan_semester (mata_kuliah_id, semester) VALUES (?, ?)', [mk.id, arusCepat]);
      console.log(`Koreksi ${mk.nama}: semester ${normal}, arus cepat ${arusCepat}`);
    }

    const [semesterRows] = await db.query(
      `SELECT mk.id, COALESCE((SELECT MIN(x.semester) FROM mk_pilihan_semester x WHERE x.mata_kuliah_id = mk.id), mk.semester) AS s
       FROM mata_kuliah mk`);
    const periode = new Map(semesterRows.map(r => [r.id, r.s % 2 === 1 ? 'Ganjil' : 'Genap']));
    const entri = JSON.parse(lama.payload_json);
    for (const semester of ['Ganjil', 'Genap']) {
      const milik = entri.filter(e => (periode.get(Number(e.mata_kuliah_id)) ?? 'Ganjil') === semester);
      await db.query('INSERT INTO rekap_mk_pilihan (config_key, payload_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json)',
        [`${TAHUN_AJARAN}|${semester}`, JSON.stringify(milik)]);
      const ids = [...periode].filter(([, p]) => p === semester).map(([id]) => id);
      const [hasil] = ids.length
        ? await db.query("UPDATE mata_kuliah_kelas SET tahun_ajaran = ?, semester = ? WHERE tahun_ajaran = '' AND mata_kuliah_id IN (?)", [TAHUN_AJARAN, semester, ids])
        : [{ affectedRows: 0 }];
      console.log(`${TAHUN_AJARAN} ${semester}: ${milik.length} mata kuliah, ${hasil.affectedRows} isian kelas`);
    }
    await db.query("DELETE FROM rekap_mk_pilihan WHERE config_key = 'default'");
    await db.commit();
    console.log('Selesai.');
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    await db.end();
  }
})().catch(error => { console.error('GAGAL:', error.message); process.exitCode = 1; });
