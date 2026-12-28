import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { buatPenentuPeserta, MkPeserta } from '@/lib/pesertaPeriode';

const CREATE_COUNTS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS mk_pilihan_peminat (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    tahun_ajaran VARCHAR(20) NOT NULL,
    semester ENUM('Ganjil', 'Genap') NOT NULL,
    jumlah_peminat INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mk_peminat_periode (mata_kuliah_id, tahun_ajaran, semester)
  )
`;

function normalizeSemester(value: unknown): 'Ganjil' | 'Genap' | null {
  return value === 'Ganjil' || value === 'Genap' ? value : null;
}

function normalizeIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(Number).filter(id => Number.isInteger(id) && id > 0))];
}

function normalizeCount(value: unknown): number {
  const count = Number(value);
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const tahunAjaran = String(req.query.tahun_ajaran || req.body?.tahun_ajaran || '').trim();
  const semester = normalizeSemester(req.query.semester || req.body?.semester);

  if (!tahunAjaran || !semester) {
    res.status(400).json({ error: 'tahun_ajaran dan semester wajib diisi.' });
    return;
  }

  try {
    await pool.query(CREATE_COUNTS_TABLE_SQL);
    if (req.method === 'GET') {
      const mataKuliahId = Number(req.query.mata_kuliah_id);
      if (!req.query.mata_kuliah_id) {
        const [rows] = await pool.query(
          `SELECT DISTINCT mk.id, mk.kode, mk.nama, mk.tipe, mk.kapasitas_kelas, mk.semester, mk.is_pilihan,
                  COALESCE(mp.jumlah_peminat, 0) AS jumlah_peminat
           FROM mata_kuliah mk
           INNER JOIN mata_kuliah_penawaran penawaran
             ON penawaran.mata_kuliah_id = mk.id
           INNER JOIN semester_akademik sa
             ON sa.id = penawaran.semester_akademik_id
            AND sa.tahun_ajaran = ?
            AND sa.semester = ?
           LEFT JOIN mk_pilihan_peminat mp
             ON mp.mata_kuliah_id = mk.id
            AND mp.tahun_ajaran = sa.tahun_ajaran
            AND mp.semester = sa.semester
           WHERE mk.is_pilihan = 1
           ORDER BY mk.kode`,
          [tahunAjaran, semester]
        );
        // Hanya MK yang pesertanya memang ditentukan oleh peminat; MK rekap dihitung dari data angkatan
        const penentuPeserta = await buatPenentuPeserta(pool, { tahun_ajaran: tahunAjaran, semester });
        res.status(200).json((rows as MkPeserta[]).filter(mk => penentuPeserta(mk)?.mode === 'umum'));
        return;
      }
      if (!Number.isInteger(mataKuliahId) || mataKuliahId <= 0) {
        res.status(400).json({ error: 'mata_kuliah_id tidak valid.' });
        return;
      }

      const [rows] = await pool.query(
        `SELECT m.id, m.nim, m.nama, m.angkatan, m.status,
                CASE WHEN mp.id IS NULL THEN 0 ELSE 1 END AS memilih
         FROM mahasiswa m
         LEFT JOIN mahasiswa_pilihan mp
           ON mp.mahasiswa_id = m.id
          AND mp.mata_kuliah_id = ?
          AND mp.tahun_ajaran = ?
          AND mp.semester = ?
         WHERE m.status = 'aktif'
         ORDER BY m.angkatan DESC, m.nim`,
        [mataKuliahId, tahunAjaran, semester]
      );
      res.status(200).json(rows);
      return;
    }

    if (req.method === 'PUT') {
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : null;
      if (entries) {
        const values = entries
          .map((entry: { mata_kuliah_id?: unknown; jumlah_peminat?: unknown }) => [
            Number(entry.mata_kuliah_id), tahunAjaran, semester, normalizeCount(entry.jumlah_peminat)
          ])
          .filter((entry: number[]) => Number.isInteger(entry[0]) && entry[0] > 0);

        if (values.length > 0) {
          await pool.query(
            `INSERT INTO mk_pilihan_peminat
             (mata_kuliah_id, tahun_ajaran, semester, jumlah_peminat)
             VALUES ?
             ON DUPLICATE KEY UPDATE jumlah_peminat = VALUES(jumlah_peminat)`,
            [values]
          );
        }
        res.status(200).json({ total: values.length });
        return;
      }
      const mataKuliahId = Number(req.body?.mata_kuliah_id);
      const mahasiswaIds = normalizeIds(req.body?.mahasiswa_ids);
      if (!Number.isInteger(mataKuliahId) || mataKuliahId <= 0) {
        res.status(400).json({ error: 'mata_kuliah_id tidak valid.' });
        return;
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query(
          'DELETE FROM mahasiswa_pilihan WHERE mata_kuliah_id = ? AND tahun_ajaran = ? AND semester = ?',
          [mataKuliahId, tahunAjaran, semester]
        );
        if (mahasiswaIds.length > 0) {
          await connection.query(
            `INSERT INTO mahasiswa_pilihan
             (mahasiswa_id, mata_kuliah_id, tahun_ajaran, semester)
             VALUES ?`,
            [mahasiswaIds.map(mahasiswaId => [mahasiswaId, mataKuliahId, tahunAjaran, semester])]
          );
        }
        await connection.commit();
        res.status(200).json({ total_peminat: mahasiswaIds.length });
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
      return;
    }

    res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('[mahasiswa-pilihan]', error);
    res.status(500).json({ error: 'Gagal memproses pilihan mahasiswa.' });
  }
}