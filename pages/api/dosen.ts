import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import { simpanPreferensi } from '@/lib/preferensiWaktu';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await pastikanSkemaPaket(pool);
  } catch (error) {
    console.error('[dosen] skema preferensi_waktu', error);
  }

  if (req.method === 'GET') {
    try {
      const [rows] = await pool.query(`
        SELECT d.*,
          COALESCE(SUM(mk.sks), 0) AS total_sks_diampu
        FROM dosen d
        LEFT JOIN mata_kuliah_dosen mkd ON mkd.dosen_id = d.id
        LEFT JOIN mata_kuliah mk ON mk.id = mkd.mata_kuliah_id
        GROUP BY d.id
        ORDER BY d.nama
      `);

      const [drRows] = await pool.query(`
        SELECT dosen_id, ruangan_id FROM dosen_ruangan
      `);

      const ruanganMap: Record<number, number[]> = {};
      (drRows as Array<{ dosen_id: number; ruangan_id: number }>).forEach(r => {
        if (!ruanganMap[r.dosen_id]) ruanganMap[r.dosen_id] = [];
        ruanganMap[r.dosen_id].push(r.ruangan_id);
      });

      const result = (rows as any[]).map(d => ({
        ...d,
        ruangan_ids: ruanganMap[d.id] || []
      }));

      res.status(200).json(result);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Gagal mengambil data dosen' });
    }
  } else if (req.method === 'POST') {
    try {
      const { nama, id_dosen, status_aktif, min_sks, max_sks, ruangan_ids, preferensi_waktu } = req.body;

      const [result] = await pool.query(
        'INSERT INTO dosen (nama, id_dosen, status_aktif, min_sks, max_sks, preferensi_waktu) VALUES (?, ?, ?, ?, ?, ?)',
        [
          nama,
          id_dosen,
          status_aktif !== undefined ? status_aktif : 1,
          min_sks !== undefined ? min_sks : 0,
          max_sks !== undefined ? max_sks : 15,
          simpanPreferensi(preferensi_waktu)
        ]
      );

      const insertId = (result as any).insertId;

      if (Array.isArray(ruangan_ids) && ruangan_ids.length > 0) {
        for (const rId of ruangan_ids) {
          if (rId) {
            await pool.query('INSERT IGNORE INTO dosen_ruangan (dosen_id, ruangan_id) VALUES (?, ?)', [
              insertId,
              Number(rId)
            ]);
          }
        }
      }

      res.status(201).json({ id: insertId, message: 'Dosen created' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to create dosen' });
    }
  } else if (req.method === 'PUT') {
    try {
      const { id, nama, id_dosen, status_aktif, min_sks, max_sks, ruangan_ids, preferensi_waktu } = req.body;
      await pool.query(
        'UPDATE dosen SET nama = ?, id_dosen = ?, status_aktif = ?, min_sks = ?, max_sks = ? WHERE id = ?',
        [
          nama,
          id_dosen,
          status_aktif !== undefined ? status_aktif : 1,
          min_sks !== undefined ? min_sks : 0,
          max_sks !== undefined ? max_sks : 15,
          id
        ]
      );
      // Hanya diubah bila dikirim, agar permintaan lain (mis. ubah status aktif) tidak menghapus preferensi
      if (preferensi_waktu !== undefined) {
        await pool.query('UPDATE dosen SET preferensi_waktu = ? WHERE id = ?', [simpanPreferensi(preferensi_waktu), id]);
      }

      if (Array.isArray(ruangan_ids)) {
        await pool.query('DELETE FROM dosen_ruangan WHERE dosen_id = ?', [id]);
        for (const rId of ruangan_ids) {
          if (rId) {
            await pool.query('INSERT IGNORE INTO dosen_ruangan (dosen_id, ruangan_id) VALUES (?, ?)', [
              id,
              Number(rId)
            ]);
          }
        }
      }
      
      res.status(200).json({ message: 'Dosen updated' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to update dosen' });
    }
  } else if (req.method === 'DELETE') {
    try {
      const { id } = req.query;
      await pool.query('DELETE FROM dosen WHERE id = ?', [id]);
      res.status(200).json({ message: 'Dosen deleted' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to delete dosen' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
