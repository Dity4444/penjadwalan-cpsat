import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const [rows] = await pool.query('SELECT * FROM ruangan ORDER BY nama');
      res.status(200).json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch ruangan' });
    }
  } else if (req.method === 'POST') {
    try {
      const { nama, kode, kapasitas, tipe, is_aktif } = req.body;

      const [result] = await pool.query(
        'INSERT INTO ruangan (nama, kode, kapasitas, tipe, is_aktif) VALUES (?, ?, ?, ?, ?)',
        [nama, kode, kapasitas, tipe || 'Kelas', is_aktif !== undefined ? is_aktif : 1]
      );

      res.status(201).json({ id: (result as any).insertId, message: 'Ruangan created' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to create ruangan' });
    }
  } else if (req.method === 'PUT') {
    try {
      const { id, nama, kode, kapasitas, tipe, is_aktif } = req.body;
      await pool.query(
        'UPDATE ruangan SET nama = ?, kode = ?, kapasitas = ?, tipe = ?, is_aktif = ? WHERE id = ?',
        [nama, kode, kapasitas, tipe, is_aktif !== undefined ? is_aktif : 1, id]
      );

      res.status(200).json({ message: 'Ruangan updated' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to update ruangan' });
    }
  } else if (req.method === 'DELETE') {
    try {
      const { id } = req.query;
      await pool.query('DELETE FROM ruangan WHERE id = ?', [id]);
      res.status(200).json({ message: 'Ruangan deleted' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to delete ruangan' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
