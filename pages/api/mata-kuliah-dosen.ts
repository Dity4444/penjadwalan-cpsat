import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const [[mataKuliahRows], [dosenRows], [assignmentRows]] = await Promise.all([
        pool.query('SELECT id, nama, kode, sks, tipe, semester, jumlah_mahasiswa, is_pilihan FROM mata_kuliah ORDER BY semester, nama'),
        pool.query('SELECT id, nama, id_dosen, status_aktif FROM dosen ORDER BY nama'),
        pool.query('SELECT mata_kuliah_id, dosen_id FROM mata_kuliah_dosen')
      ]);

      res.status(200).json({
        mata_kuliah: mataKuliahRows,
        dosen: dosenRows,
        assignments: assignmentRows
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch mata kuliah dosen' });
    }
  } else if (req.method === 'POST') {
    const connection = await pool.getConnection();

    try {
      const { mata_kuliah_id, dosen_ids } = req.body;

      if (!mata_kuliah_id || !Array.isArray(dosen_ids)) {
        res.status(400).json({ error: 'mata_kuliah_id and dosen_ids are required' });
        return;
      }

      await connection.beginTransaction();

      await connection.query('DELETE FROM mata_kuliah_dosen WHERE mata_kuliah_id = ?', [
        mata_kuliah_id
      ]);

      if (dosen_ids.length > 0) {
        const values = dosen_ids.map((dosenId: number) => [mata_kuliah_id, dosenId]);
        await connection.query(
          'INSERT INTO mata_kuliah_dosen (mata_kuliah_id, dosen_id) VALUES ?',
          [values]
        );
      }

      await connection.commit();
      res.status(200).json({ message: 'Mata kuliah dosen updated' });
    } catch (error) {
      await connection.rollback();
      console.error(error);
      res.status(500).json({ error: 'Failed to update mata kuliah dosen' });
    } finally {
      connection.release();
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
