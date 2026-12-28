import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { dosen_id } = req.query;
      const sql = dosen_id
        ? 'SELECT * FROM constraint_dosen WHERE dosen_id = ? ORDER BY dosen_id, hari, jam_mulai'
        : 'SELECT * FROM constraint_dosen ORDER BY dosen_id, hari, jam_mulai';
      const params = dosen_id ? [dosen_id] : [];

      const [rows] = await pool.query(sql, params);
      res.status(200).json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch constraints' });
    }
  } else if (req.method === 'POST') {
    try {
      const { dosen_id, hari, jam_mulai, jam_selesai, keterangan } = req.body;

      const [result] = await pool.query(
        'INSERT INTO constraint_dosen (dosen_id, hari, jam_mulai, jam_selesai, keterangan) VALUES (?, ?, ?, ?, ?)',
        [dosen_id, hari, jam_mulai, jam_selesai, keterangan || '']
      );

      res.status(201).json({ id: (result as any).insertId, message: 'Constraint created' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to create constraint' });
    }
  } else if (req.method === 'PUT') {
    try {
      const { id, hari, jam_mulai, jam_selesai, keterangan } = req.body;

      await pool.query(
        'UPDATE constraint_dosen SET hari = ?, jam_mulai = ?, jam_selesai = ?, keterangan = ? WHERE id = ?',
        [hari, jam_mulai, jam_selesai, keterangan || '', id]
      );

      res.status(200).json({ message: 'Constraint updated' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to update constraint' });
    }
  } else if (req.method === 'DELETE') {
    try {
      const { id } = req.query;
      await pool.query('DELETE FROM constraint_dosen WHERE id = ?', [id]);
      res.status(200).json({ message: 'Constraint deleted' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to delete constraint' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
