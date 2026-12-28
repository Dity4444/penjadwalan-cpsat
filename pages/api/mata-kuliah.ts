import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import { galatPola, rapikanPola } from '@/lib/polaPertemuan';

/** Pola pertemuan, dan kuota kelas dari form, beserta pesan galat bila tidak sah. */
function bacaPengaturanKelas(body: NextApiRequest['body']) {
  const pola = rapikanPola(body.pola_pertemuan);
  const kuotaKosong = body.kuota_kelas === null || body.kuota_kelas === undefined || body.kuota_kelas === '';
  const kuota = kuotaKosong ? null : Number(body.kuota_kelas);
  const galat = galatPola(Number(body.sks), pola)
    ?? (kuota !== null && (!Number.isInteger(kuota) || kuota < 1) ? 'Kuota per kelas harus bilangan bulat minimal 1.' : null);
  return {
    galat,
    nilai: {
      pola_pertemuan: pola,
      pertemuan_hari_berbeda: [0, 1].find(n => String(n) === String(body.pertemuan_hari_berbeda)) ?? null,
      kuota_kelas: kuota
    }
  };
}

/** MK luring/bauran wajib menetapkan jenis ruangan; tidak boleh diam-diam dianggap Kelas. */
const tipeRuanganBelumValid = (tipe: unknown, tipeRuangan: unknown) =>
  tipe !== 'daring' && tipeRuangan !== 'Kelas' && tipeRuangan !== 'Lab';
const PESAN_TIPE_RUANGAN = 'Pilih tipe ruangan: Ruang Kelas atau Laboratorium.';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    await pastikanSkemaPaket(pool);
  } catch (error) {
    console.error('[mata-kuliah] skema is_mkwu', error);
  }

  if (req.method === 'GET') {
    try {
      // Coba dengan JOIN dosen dan mk_pilihan_semester
      try {
        const [rows] = await pool.query(
          `SELECT 
            mk.id, mk.nama, mk.kode, mk.sks, mk.tipe, mk.semester,
            mk.jumlah_mahasiswa, mk.tipe_ruangan,
            CAST(mk.is_pilihan AS UNSIGNED) AS is_pilihan,
            CAST(mk.is_mkwu AS UNSIGNED) AS is_mkwu,
            mk.kapasitas_kelas,
            mk.pola_pertemuan, mk.pertemuan_hari_berbeda, mk.kuota_kelas,
            mk.dosen_id,
            d.nama AS dosen_nama,
            d.id_dosen AS dosen_nip,
            mks.semester AS semester_arus_cepat
          FROM mata_kuliah mk
          LEFT JOIN dosen d ON d.id = mk.dosen_id
          LEFT JOIN mk_pilihan_semester mks ON mks.mata_kuliah_id = mk.id
          ORDER BY (CASE WHEN mk.semester <= 0 THEN 99 ELSE mk.semester END), mk.kode`
        );
        return res.status(200).json(rows);
      } catch {
        // Fallback tanpa dosen_id / mk_pilihan_semester
        const [rows] = await pool.query(
          `SELECT 
            mk.id, mk.nama, mk.kode, mk.sks, mk.tipe, mk.semester,
            mk.jumlah_mahasiswa, mk.tipe_ruangan,
            CAST(mk.is_pilihan AS UNSIGNED) AS is_pilihan,
            mk.kapasitas_kelas
          FROM mata_kuliah mk
          ORDER BY (CASE WHEN mk.semester <= 0 THEN 99 ELSE mk.semester END), mk.kode`
        );
        return res.status(200).json(rows);
      }
    } catch (error) {
      console.error('[GET mata-kuliah]', error);
      res.status(500).json({ error: 'Failed to fetch mata kuliah' });
    }

  } else if (req.method === 'POST') {
    try {
      const {
        nama, kode, dosen_id, sks, tipe, semester,
        jumlah_mahasiswa, tipe_ruangan, is_pilihan, kapasitas_kelas,
        semester_arus_cepat, is_mkwu
      } = req.body;

      if (tipeRuanganBelumValid(tipe, tipe_ruangan)) {
        return res.status(400).json({ error: PESAN_TIPE_RUANGAN });
      }
      const pengaturan = bacaPengaturanKelas(req.body);
      if (pengaturan.galat) {
        return res.status(400).json({ error: pengaturan.galat });
      }

      const isPilihanVal = is_pilihan ? 1 : 0;
      const isMkwuVal = !isPilihanVal && Number(is_mkwu) ? 1 : 0;
      const kapasitasVal = tipe === 'daring' ? null : (kapasitas_kelas !== undefined ? kapasitas_kelas : 40);

      let insertId: number | null = null;
      // Coba dengan dosen_id dan is_pilihan
      try {
        const [result] = await pool.query(
          `INSERT INTO mata_kuliah
            (nama, kode, dosen_id, sks, tipe, semester, jumlah_mahasiswa, tipe_ruangan, is_pilihan, kapasitas_kelas)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [nama, kode, dosen_id || null, sks, tipe, semester, jumlah_mahasiswa || 0, tipe_ruangan || 'Kelas', isPilihanVal, kapasitasVal]
        );
        insertId = (result as any).insertId;
      } catch {
        // Fallback tanpa dosen_id
        const [result] = await pool.query(
          `INSERT INTO mata_kuliah
            (nama, kode, sks, tipe, semester, jumlah_mahasiswa, tipe_ruangan, is_pilihan, kapasitas_kelas)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [nama, kode, sks, tipe, semester, jumlah_mahasiswa || 0, tipe_ruangan || 'Kelas', isPilihanVal, kapasitasVal]
        );
        insertId = (result as any).insertId;
      }

      if (insertId) {
        await pool.query('UPDATE mata_kuliah SET ? WHERE id = ?', [{ is_mkwu: isMkwuVal, ...pengaturan.nilai }, insertId]);
      }

      // Simpan semester_arus_cepat jika MK Pilihan
      if (insertId && isPilihanVal === 1 && semester_arus_cepat) {
        const sNum = Number(semester_arus_cepat);
        if (sNum >= 1 && sNum <= 8) {
          try {
            await pool.query(
              'INSERT INTO mk_pilihan_semester (mata_kuliah_id, semester) VALUES (?, ?)',
              [insertId, sNum]
            );
          } catch (e) {
            console.error('[POST mk_pilihan_semester]', e);
          }
        }
      }

      return res.status(201).json({ id: insertId, message: 'Mata kuliah created' });
    } catch (error) {
      console.error('[POST mata-kuliah]', error);
      res.status(500).json({
        error: 'Failed to create mata kuliah',
        detail: error && typeof error === 'object'
          ? {
            code: (error as any).code,
            message: (error as any).message,
            sqlMessage: (error as any).sqlMessage
          }
          : null
      });
    }

  } else if (req.method === 'PUT') {
    try {
      const {
        id, nama, kode, dosen_id, sks, tipe, semester: semesterInput,
        jumlah_mahasiswa, tipe_ruangan, is_pilihan, kapasitas_kelas,
        semester_arus_cepat, is_mkwu
      } = req.body;

      if (tipeRuanganBelumValid(tipe, tipe_ruangan)) {
        return res.status(400).json({ error: PESAN_TIPE_RUANGAN });
      }
      const pengaturan = bacaPengaturanKelas(req.body);
      if (pengaturan.galat) {
        return res.status(400).json({ error: pengaturan.galat });
      }

      const isPilihanVal = is_pilihan ? 1 : 0;
      const isMkwuVal = !isPilihanVal && Number(is_mkwu) ? 1 : 0;
      const kapasitasVal = tipe === 'daring' ? null : (kapasitas_kelas !== undefined ? kapasitas_kelas : 40);

      // MK paket (wajib): semester ditetapkan prodi dan tidak dapat diubah lewat form
      let semester = semesterInput;
      const [lamaRows] = await pool.query('SELECT semester, is_pilihan FROM mata_kuliah WHERE id = ?', [id]);
      const lama = (lamaRows as Array<{ semester: number; is_pilihan: number }>)[0];
      if (lama && !Number(lama.is_pilihan) && Number(lama.semester) > 0 && !isPilihanVal) {
        semester = lama.semester;
      }

      // Coba dengan dosen_id
      try {
        await pool.query(
          `UPDATE mata_kuliah
           SET nama = ?, kode = ?, dosen_id = ?, sks = ?, tipe = ?,
               semester = ?, jumlah_mahasiswa = ?, tipe_ruangan = ?, is_pilihan = ?, kapasitas_kelas = ?
           WHERE id = ?`,
          [nama, kode, dosen_id || null, sks, tipe, semester, jumlah_mahasiswa, tipe_ruangan || 'Kelas', isPilihanVal, kapasitasVal, id]
        );
      } catch {
        // Fallback tanpa dosen_id
        await pool.query(
          `UPDATE mata_kuliah
           SET nama = ?, kode = ?, sks = ?, tipe = ?,
               semester = ?, jumlah_mahasiswa = ?, tipe_ruangan = ?, is_pilihan = ?, kapasitas_kelas = ?
           WHERE id = ?`,
          [nama, kode, sks, tipe, semester, jumlah_mahasiswa, tipe_ruangan || 'Kelas', isPilihanVal, kapasitasVal, id]
        );
      }

      await pool.query('UPDATE mata_kuliah SET ? WHERE id = ?', [{ is_mkwu: isMkwuVal, ...pengaturan.nilai }, id]);

      // Sync ke tabel mk_pilihan_semester
      if (id) {
        try {
          if (isPilihanVal === 1 && semester_arus_cepat) {
            const sNum = Number(semester_arus_cepat);
            if (sNum >= 1 && sNum <= 8) {
              await pool.query('DELETE FROM mk_pilihan_semester WHERE mata_kuliah_id = ?', [id]);
              await pool.query(
                'INSERT INTO mk_pilihan_semester (mata_kuliah_id, semester) VALUES (?, ?)',
                [id, sNum]
              );
            }
          } else {
            await pool.query('DELETE FROM mk_pilihan_semester WHERE mata_kuliah_id = ?', [id]);
          }
        } catch (e) {
          console.error('[PUT mk_pilihan_semester]', e);
        }
      }

      return res.status(200).json({ message: 'Mata kuliah updated' });
    } catch (error) {
      console.error('[PUT mata-kuliah]', error);
      res.status(500).json({ error: 'Failed to update mata kuliah' });
    }

  } else if (req.method === 'DELETE') {
    try {
      const { id } = req.query;
      await pool.query('DELETE FROM mata_kuliah WHERE id = ?', [id]);
      res.status(200).json({ message: 'Mata kuliah deleted' });
    } catch (error) {
      console.error('[DELETE mata-kuliah]', error);
      res.status(500).json({ error: 'Failed to delete mata kuliah' });
    }

  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
