import type { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { getCurrentAkademik } from '@/lib/mahasiswaAngkatan';
import { DaftarPeriode, labelPeriode, PeriodeAkademik, periodeBerikutnya, urutkanPeriode } from '@/lib/periodeAkademik';

async function ambilPeriode(): Promise<DaftarPeriode> {
  const [rows] = await pool.query(
    `SELECT s.tahun_ajaran, s.semester,
            EXISTS (SELECT 1 FROM jadwal j
                     WHERE j.tahun_ajaran = s.tahun_ajaran AND j.semester = s.semester AND j.hari IS NOT NULL) AS ada_jadwal
     FROM semester_akademik s`
  );
  const daftar = urutkanPeriode(
    (rows as Array<PeriodeAkademik & { ada_jadwal: number }>).map(r => ({ ...r, ada_jadwal: Number(r.ada_jadwal) === 1 }))
  );
  const terakhir = daftar[daftar.length - 1];
  if (!terakhir) {
    return { daftar, berikutnya: { tahun_ajaran: getCurrentAkademik().tahunAjaran, semester: 'Ganjil' }, alasan_terkunci: null };
  }
  return {
    daftar,
    berikutnya: periodeBerikutnya(terakhir),
    alasan_terkunci: terakhir.ada_jadwal ? null : `Generate jadwal ${labelPeriode(terakhir)} terlebih dahulu.`
  };
}

/**
 * Daftar periode akademik. POST menambah satu periode berikutnya; tahun ajaran dan semesternya ditentukan
 * di sini (Ganjil -> Genap -> Ganjil tahun berikutnya), sehingga tidak ada periode yang terlompat.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === 'GET') {
      return res.status(200).json(await ambilPeriode());
    }
    if (req.method === 'POST') {
      const { berikutnya, alasan_terkunci } = await ambilPeriode();
      if (alasan_terkunci) return res.status(409).json({ error: alasan_terkunci });
      await pool.query('INSERT INTO semester_akademik (tahun_ajaran, semester) VALUES (?, ?)', [
        berikutnya.tahun_ajaran, berikutnya.semester
      ]);
      return res.status(201).json({ ditambah: berikutnya, ...(await ambilPeriode()) });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    if ((error as { code?: string }).code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Periode ini sudah ditambahkan. Muat ulang halaman.' });
    }
    console.error('[periode]', error);
    return res.status(500).json({ error: 'Gagal memproses periode akademik.' });
  }
}
