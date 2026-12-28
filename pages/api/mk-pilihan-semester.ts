import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import type { RowDataPacket } from 'mysql2';

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS mk_pilihan_semester (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mata_kuliah_id INT NOT NULL,
    semester INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_mk_sem (mata_kuliah_id, semester),
    FOREIGN KEY (mata_kuliah_id) REFERENCES mata_kuliah(id) ON DELETE CASCADE
  )
`;

async function ensureTable() {
  await pool.query(CREATE_TABLE_SQL);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await ensureTable();
  } catch (error) {
    console.error('[mk-pilihan-semester] ensureTable error', error);
    return res.status(500).json({ error: 'Failed to initialize table' });
  }

  // GET — ambil semua mapping mk_pilihan → semester (satu per MK)
  if (req.method === 'GET') {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        'SELECT mata_kuliah_id, semester FROM mk_pilihan_semester ORDER BY mata_kuliah_id'
      );

      // Record<mk_id, semester_number>
      const map: Record<number, number> = {};
      for (const row of rows) {
        map[Number(row.mata_kuliah_id)] = Number(row.semester);
      }

      return res.status(200).json(map);
    } catch (error) {
      console.error('[mk-pilihan-semester] GET error', error);
      return res.status(500).json({ error: 'Failed to fetch data' });
    }
  }

  // POST — simpan/perbarui semester arus cepat untuk satu MK pilihan
  // Body: { mata_kuliah_id: number, semester: number }
  if (req.method === 'POST') {
    try {
      const { mata_kuliah_id, semester } = req.body as {
        mata_kuliah_id: number;
        semester: number;
      };

      if (!mata_kuliah_id || !semester) {
        return res.status(400).json({ error: 'mata_kuliah_id dan semester wajib diisi' });
      }

      const semesterNum = Number(semester);
      if (!Number.isFinite(semesterNum) || semesterNum < 1 || semesterNum > 8) {
        return res.status(400).json({ error: 'semester harus antara 1–8' });
      }

      const [mkRows] = await pool.query<RowDataPacket[]>('SELECT semester FROM mata_kuliah WHERE id = ?', [mata_kuliah_id]);
      const semesterNormal = Number(mkRows[0]?.semester) || 0;
      if (semesterNormal > 0 && semesterNum >= semesterNormal) {
        return res.status(400).json({ error: `Semester arus cepat harus lebih awal dari semester normal (${semesterNormal}).` });
      }
      // Bila Ganjil/Genap-nya sama, kelas arus cepat dan kelas normal jatuh di periode yang sama dan tidak dapat dibedakan
      if (semesterNormal > 0 && (semesterNormal - semesterNum) % 2 === 0) {
        return res.status(400).json({ error: 'Semester arus cepat harus berada di periode yang berbeda dari semester normal.' });
      }

      // Upsert: hapus lama, insert baru
      await pool.query('DELETE FROM mk_pilihan_semester WHERE mata_kuliah_id = ?', [mata_kuliah_id]);
      await pool.query(
        'INSERT INTO mk_pilihan_semester (mata_kuliah_id, semester) VALUES (?, ?)',
        [mata_kuliah_id, semesterNum]
      );

      return res.status(200).json({
        message: 'Semester arus cepat disimpan.',
        mata_kuliah_id,
        semester: semesterNum
      });
    } catch (error) {
      console.error('[mk-pilihan-semester] POST error', error);
      return res.status(500).json({ error: 'Failed to save data' });
    }
  }

  // DELETE — hapus mapping semester arus cepat untuk MK tertentu
  // Query: ?mata_kuliah_id=<id>
  if (req.method === 'DELETE') {
    try {
      const mkId = Number(req.query.mata_kuliah_id);
      if (!Number.isFinite(mkId)) {
        return res.status(400).json({ error: 'mata_kuliah_id tidak valid' });
      }

      await pool.query('DELETE FROM mk_pilihan_semester WHERE mata_kuliah_id = ?', [mkId]);

      return res.status(200).json({ message: 'Semester arus cepat dihapus.', mata_kuliah_id: mkId });
    } catch (error) {
      console.error('[mk-pilihan-semester] DELETE error', error);
      return res.status(500).json({ error: 'Failed to delete data' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}

