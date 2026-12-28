import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import { GalatRencana, periksaRencana } from '@/lib/rencanaJadwal';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      await pastikanSkemaPaket(pool);
      const { tahun_ajaran, semester, dosen_id } = req.query;
      const whereConditions: string[] = [];
      const params: any[] = [];

      if (tahun_ajaran) {
        whereConditions.push('j.tahun_ajaran = ?');
        params.push(tahun_ajaran);
      }

      if (semester) {
        whereConditions.push('j.semester = ?');
        params.push(semester);
      }

      if (dosen_id) {
        whereConditions.push('j.dosen_id = ?');
        params.push(dosen_id);
      }

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
      const [rows] = await pool.query(
        `SELECT 
          j.id,
          j.mata_kuliah_id,
          j.dosen_id,
          j.ruangan_id,
          j.kelas,
          j.hari,
          j.jam_mulai,
          j.jam_selesai,
          j.tahun_ajaran,
          j.semester,
          j.jumlah_mahasiswa,
          mk.nama AS mata_kuliah_nama,
          mk.kode AS mata_kuliah_kode,
          mk.sks,
          mk.tipe,
          mk.semester AS mata_kuliah_semester,
          CAST(mk.is_mkwu AS UNSIGNED) AS is_mkwu,
          d.nama AS dosen_nama,
          d.id_dosen,
          r.nama AS ruangan_nama,
          r.kode AS ruangan_kode
        FROM jadwal j
        JOIN mata_kuliah mk ON mk.id = j.mata_kuliah_id
        LEFT JOIN dosen d ON d.id = j.dosen_id
        LEFT JOIN ruangan r ON r.id = j.ruangan_id
        ${whereClause}
        ORDER BY ISNULL(j.hari), j.hari, j.jam_mulai`,
        params
      );

      res.status(200).json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch jadwal' });
    }
  } else if (req.method === 'PUT') {
    // Pindah satu sesi. Rencana selalu diperiksa ulang di sini dengan aturan solver, sehingga
    // perubahan yang melanggar hard constraint tidak pernah tersimpan. Jam selesai dihitung dari durasi sesi.
    try {
      const { id, hari, jam_mulai, ruangan_id } = req.body;
      if (!id || !hari || !jam_mulai) {
        return res.status(400).json({ error: 'ID jadwal, hari, dan jam mulai wajib diisi.' });
      }
      const hasil = await periksaRencana(pool, Number(id), {
        hari: String(hari), jam_mulai: String(jam_mulai), ruangan_id: ruangan_id ? Number(ruangan_id) : null
      });
      const cek = hasil.cek!;
      if (!cek.sah) {
        return res.status(409).json({ error: 'Perubahan tidak dapat diterapkan.', pelanggaran: cek.pelanggaran });
      }
      await pool.query(
        'UPDATE jadwal SET hari = ?, jam_mulai = ?, jam_selesai = ?, ruangan_id = ? WHERE id = ?',
        [hari, jam_mulai, cek.jam_selesai, hasil.sesi.tipe === 'daring' ? null : ruangan_id ?? null, id]
      );
      res.status(200).json({ message: 'Jadwal diperbarui', catatan: cek.catatan });
    } catch (error) {
      if (error instanceof GalatRencana) return res.status(error.status).json({ error: error.message });
      console.error(error);
      res.status(500).json({ error: 'Gagal memperbarui jadwal' });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
