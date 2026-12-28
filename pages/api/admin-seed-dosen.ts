import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    // Ambil semua MK yang dibuka di semester penawaran
    const [mkRows] = await pool.query(`
      SELECT DISTINCT mk.id, mk.nama, mk.kode
      FROM mata_kuliah mk
      JOIN mata_kuliah_penawaran mp ON mp.mata_kuliah_id = mk.id
    `);

    // Ambil semua dosen aktif
    const [dosenRows] = await pool.query(`SELECT id, nama FROM dosen WHERE status_aktif != 0`);

    const mkList = mkRows as Array<{ id: number; nama: string; kode: string }>;
    const dosenList = dosenRows as Array<{ id: number; nama: string }>;

    if (dosenList.length < 3) {
      return res.status(400).json({ error: 'Dosen aktif kurang dari 3.' });
    }

    // Cek assignment yang sudah ada
    const [existingRows] = await pool.query(`SELECT mata_kuliah_id, dosen_id FROM mata_kuliah_dosen`);
    const existing = existingRows as Array<{ mata_kuliah_id: number; dosen_id: number }>;

    // Buat map: mkId -> Set of dosen_ids yang sudah ada
    const existingMap = new Map<number, Set<number>>();
    for (const row of existing) {
      if (!existingMap.has(row.mata_kuliah_id)) existingMap.set(row.mata_kuliah_id, new Set());
      existingMap.get(row.mata_kuliah_id)!.add(row.dosen_id);
    }

    // Fungsi shuffle acak
    function shuffleArray<T>(arr: T[]): T[] {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    const MIN_DOSEN_PER_MK = 3;
    let totalInserted = 0;
    let mkUpdated = 0;

    for (const mk of mkList) {
      const currentDosen = existingMap.get(mk.id) || new Set<number>();
      const currentCount = currentDosen.size;

      if (currentCount >= MIN_DOSEN_PER_MK) continue; // Sudah cukup

      // Dosen yang belum diassign ke MK ini
      const available = shuffleArray(dosenList.filter(d => !currentDosen.has(d.id)));
      const needed = MIN_DOSEN_PER_MK - currentCount;
      const toAssign = available.slice(0, needed);

      for (const dosen of toAssign) {
        await pool.query(
          'INSERT IGNORE INTO mata_kuliah_dosen (mata_kuliah_id, dosen_id) VALUES (?, ?)',
          [mk.id, dosen.id]
        );
        totalInserted++;
      }
      mkUpdated++;
    }

    return res.status(200).json({
      message: `Selesai. ${mkUpdated} mata kuliah diupdate, ${totalInserted} assignment dosen ditambahkan.`,
      total_mk: mkList.length,
      total_dosen: dosenList.length,
    });
  } catch (error: any) {
    console.error('[admin-seed-dosen]', error);
    return res.status(500).json({ error: error?.message || 'Gagal seed dosen.' });
  }
}
