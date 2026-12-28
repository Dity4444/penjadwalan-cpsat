import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { isPeriode } from '@/lib/periodeAkademik';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import { buatPenentuPeserta, MkPeserta } from '@/lib/pesertaPeriode';
import { ambilDitutup, dibukaOtomatis } from '@/lib/penawaranOtomatis';

function isMissingDosenNamaColumnError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      ('code' in error ? (error as { code?: string }).code === 'ER_BAD_FIELD_ERROR' : false) &&
      ('sqlMessage' in error
        ? ['dosen_nama', 'dosen_id'].some(column =>
            String((error as { sqlMessage?: string }).sqlMessage || '').includes(column)
          )
        : true)
  );
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const { tahun_ajaran, semester } = req.query;

      if (!tahun_ajaran || !semester) {
        res.status(400).json({ error: 'tahun_ajaran and semester are required' });
        return;
      }
      if (!isPeriode(semester)) {
        res.status(400).json({ error: 'Semester harus Ganjil atau Genap.' });
        return;
      }

      const [semesterRows] = await pool.query(
        'SELECT * FROM semester_akademik WHERE tahun_ajaran = ? AND semester = ? LIMIT 1',
        [tahun_ajaran, semester]
      );

      const semesterRow = Array.isArray(semesterRows) && semesterRows.length > 0 ? (semesterRows[0] as any) : null;

      let mataKuliahRows;
      try {
        [mataKuliahRows] = await pool.query(
          `SELECT 
            mk.*, 
            d.nama AS dosen_nama, 
            d.id_dosen AS dosen_nip
          FROM mata_kuliah mk
          LEFT JOIN dosen d ON d.id = mk.dosen_id
          ORDER BY mk.semester, mk.nama`
        );
      } catch (error) {
        if (!isMissingDosenNamaColumnError(error)) {
          throw error;
        }

        [mataKuliahRows] = await pool.query(
          `SELECT 
            mk.*
          FROM mata_kuliah mk
          ORDER BY mk.semester, mk.nama`
        );
      }

      let penawaranMap = new Map<number, { is_default: boolean }>();
      if (semesterRow?.id) {
        const [penawaranRows] = await pool.query(
          'SELECT mata_kuliah_id, is_default FROM mata_kuliah_penawaran WHERE semester_akademik_id = ?',
          [semesterRow.id]
        );

        (penawaranRows as Array<{ mata_kuliah_id: number; is_default: number }>).forEach(row => {
          penawaranMap.set(row.mata_kuliah_id, { is_default: row.is_default === 1 });
        });
      }

      await pastikanSkemaPaket(pool);
      const penentuPeserta = await buatPenentuPeserta(pool, { tahun_ajaran: String(tahun_ajaran), semester });
      const ditutup = await ambilDitutup(pool, semesterRow?.id);
      const semuaMataKuliah = (mataKuliahRows as Array<any>).map(row => {
        const peserta = penentuPeserta(row);
        const tersimpan = penawaranMap.has(row.id);
        // Belum tersimpan, tetapi seharusnya dibuka pada periode ini
        const otomatis = !tersimpan && dibukaOtomatis(peserta) && !ditutup.has(row.id);
        return {
          ...row,
          peserta_periode: peserta,
          selected: tersimpan || otomatis,
          otomatis,
          is_default: penawaranMap.get(row.id)?.is_default ?? false
        };
      });

      // Hanya MK yang semesternya berjalan pada periode ini yang dapat dibuka. Penawaran lama yang
      // tidak sesuai dilaporkan terpisah dan hilang saat penawaran disimpan ulang.
      const cocok = (mk: { peserta_periode: unknown }) => mk.peserta_periode !== null;

      res.status(200).json({
        semester: semesterRow,
        mata_kuliah: semuaMataKuliah.filter(cocok),
        beda_periode: semuaMataKuliah
          .filter(mk => mk.selected && !cocok(mk))
          .map(mk => ({ id: mk.id, kode: mk.kode, nama: mk.nama, semester: mk.semester }))
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch semester penawaran' });
    }
  } else if (req.method === 'POST') {
    const connection = await pool.getConnection();

    try {
      const { tahun_ajaran, semester, selections, mode, ditutup } = req.body;

      if (!tahun_ajaran || !semester) {
        res.status(400).json({ error: 'tahun_ajaran and semester are required' });
        return;
      }

      if (!isPeriode(semester)) {
        res.status(400).json({ error: 'Semester harus Ganjil atau Genap.' });
        return;
      }

      await pastikanSkemaPaket(connection);

      // MK yang semesternya tidak berjalan pada periode ini tidak disimpan, tetapi dilaporkan
      type Pilihan = { mata_kuliah_id: number; is_default?: boolean };
      const diminta: Pilihan[] = Array.isArray(selections) ? selections : [];
      let diterima = diminta;
      let dilewati: Array<{ kode: string; nama: string; semester: number }> = [];
      if (diminta.length > 0) {
        const penentuPeserta = await buatPenentuPeserta(connection, { tahun_ajaran, semester });
        const [mkRows] = await connection.query(
          'SELECT id, kode, nama, semester, jumlah_mahasiswa, CAST(is_pilihan AS UNSIGNED) AS is_pilihan FROM mata_kuliah WHERE id IN (?)',
          [diminta.map(item => item.mata_kuliah_id)]
        );
        const tidakCocok = (mkRows as Array<MkPeserta & { kode: string; nama: string }>).filter(mk => penentuPeserta(mk) === null);
        const idTidakCocok = new Set(tidakCocok.map(mk => mk.id));
        diterima = diminta.filter(item => !idTidakCocok.has(Number(item.mata_kuliah_id)));
        dilewati = tidakCocok.map(mk => ({ kode: mk.kode, nama: mk.nama, semester: mk.semester }));
      }

      await connection.beginTransaction();

      const [existingRows] = await connection.query(
        'SELECT id FROM semester_akademik WHERE tahun_ajaran = ? AND semester = ? LIMIT 1',
        [tahun_ajaran, semester]
      );

      let semesterId: number;
      if (Array.isArray(existingRows) && existingRows.length > 0) {
        semesterId = (existingRows[0] as { id: number }).id;
      } else {
        const [insertResult] = await connection.query(
          'INSERT INTO semester_akademik (tahun_ajaran, semester) VALUES (?, ?)',
          [tahun_ajaran, semester]
        );
        semesterId = (insertResult as { insertId: number }).insertId;
      }

      const isReplace = mode === 'replace';

      if (isReplace) {
        await connection.query('DELETE FROM mata_kuliah_penawaran WHERE semester_akademik_id = ?', [
          semesterId
        ]);
      }

      if (diterima.length > 0) {
        const values = diterima.map(item => [
          semesterId,
          item.mata_kuliah_id,
          item.is_default ? 1 : 0
        ]);

        if (!isReplace) {
          await connection.query(
            `INSERT INTO mata_kuliah_penawaran (semester_akademik_id, mata_kuliah_id, is_default)
             VALUES ?
             ON DUPLICATE KEY UPDATE is_default = VALUES(is_default)`,
            [values]
          );
        } else {
          await connection.query(
            'INSERT INTO mata_kuliah_penawaran (semester_akademik_id, mata_kuliah_id, is_default) VALUES ?',
            [values]
          );
        }
      }

      // Catat MK yang ditutup sendiri oleh pengguna; MK yang dibuka kembali dihapus dari catatan
      if (isReplace) {
        await connection.query('DELETE FROM mk_penawaran_ditutup WHERE semester_akademik_id = ?', [semesterId]);
        if (Array.isArray(ditutup) && ditutup.length > 0) {
          await connection.query(
            'INSERT INTO mk_penawaran_ditutup (semester_akademik_id, mata_kuliah_id) SELECT ?, id FROM mata_kuliah WHERE id IN (?)',
            [semesterId, ditutup.map(Number)]
          );
        }
      } else if (diterima.length > 0) {
        await connection.query(
          'DELETE FROM mk_penawaran_ditutup WHERE semester_akademik_id = ? AND mata_kuliah_id IN (?)',
          [semesterId, diterima.map(item => item.mata_kuliah_id)]
        );
      }

      await connection.commit();

      res.status(200).json({ message: 'Penawaran semester updated', disimpan: diterima.length, dilewati });
    } catch (error) {
      await connection.rollback();
      console.error(error);
      res.status(500).json({ error: 'Failed to update semester penawaran' });
    } finally {
      connection.release();
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
