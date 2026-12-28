import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';

type AngkatanEntry = {
  angkatan: number;
  jumlah_mahasiswa: number;
  jumlah_ipk_tinggi: number;
  status_aktif: number;
};

function normalizeCount(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function normalizeStatusAktif(value: unknown): number {
  if (value === false || value === 0 || value === '0' || value === 'tidak_aktif') {
    return 0;
  }
  return 1;
}

function normalizeEntries(raw: unknown): AngkatanEntry[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .map(item => {
      const angkatan = Number((item as { angkatan?: unknown }).angkatan);
      return {
        angkatan,
        jumlah_mahasiswa: normalizeCount((item as { jumlah_mahasiswa?: unknown }).jumlah_mahasiswa),
        jumlah_ipk_tinggi: normalizeCount((item as { jumlah_ipk_tinggi?: unknown }).jumlah_ipk_tinggi),
        status_aktif: normalizeStatusAktif((item as { status_aktif?: unknown }).status_aktif)
      };
    })
    .filter(item => Number.isFinite(item.angkatan));
}

function isMissingColumnError(error: unknown, column: string): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      ('code' in error ? (error as { code?: string }).code === 'ER_BAD_FIELD_ERROR' : false) &&
      ('sqlMessage' in error
        ? String((error as { sqlMessage?: string }).sqlMessage || '').includes(column)
        : true)
  );
}

const SELECT_FULL =
  'SELECT id, angkatan, jumlah_mahasiswa, jumlah_ipk_tinggi, status_aktif FROM mahasiswa_angkatan ORDER BY angkatan';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const [rows] = await pool.query(SELECT_FULL);
      res.status(200).json(rows);
    } catch (error) {
      if (isMissingColumnError(error, 'status_aktif')) {
        try {
          const [rows] = await pool.query(
            'SELECT id, angkatan, jumlah_mahasiswa, jumlah_ipk_tinggi, 1 AS status_aktif FROM mahasiswa_angkatan ORDER BY angkatan'
          );
          res.status(200).json(rows);
          return;
        } catch (fallbackError) {
          console.error(fallbackError);
        }
      }
      if (isMissingColumnError(error, 'jumlah_ipk_tinggi')) {
        try {
          const [rows] = await pool.query(
            'SELECT id, angkatan, jumlah_mahasiswa, 0 AS jumlah_ipk_tinggi, 1 AS status_aktif FROM mahasiswa_angkatan ORDER BY angkatan'
          );
          res.status(200).json(rows);
          return;
        } catch (fallbackError) {
          console.error(fallbackError);
        }
      }
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch mahasiswa angkatan' });
    }
    return;
  }

  if (req.method === 'POST') {
    try {
      const entries = normalizeEntries((req.body as { entries?: unknown }).entries);
      if (entries.length === 0) {
        res.status(400).json({ error: 'Entries tidak valid.' });
        return;
      }

      const values = entries.map(item => [
        item.angkatan,
        item.jumlah_mahasiswa,
        item.jumlah_ipk_tinggi,
        item.status_aktif
      ]);

      try {
        await pool.query(
          `INSERT INTO mahasiswa_angkatan (angkatan, jumlah_mahasiswa, jumlah_ipk_tinggi, status_aktif)
           VALUES ?
           ON DUPLICATE KEY UPDATE
             jumlah_mahasiswa = VALUES(jumlah_mahasiswa),
             jumlah_ipk_tinggi = VALUES(jumlah_ipk_tinggi),
             status_aktif = VALUES(status_aktif)`,
          [values]
        );
      } catch (error) {
        if (isMissingColumnError(error, 'status_aktif')) {
          const legacyValues = entries.map(item => [
            item.angkatan,
            item.jumlah_mahasiswa,
            item.jumlah_ipk_tinggi
          ]);
          await pool.query(
            `INSERT INTO mahasiswa_angkatan (angkatan, jumlah_mahasiswa, jumlah_ipk_tinggi)
             VALUES ?
             ON DUPLICATE KEY UPDATE
               jumlah_mahasiswa = VALUES(jumlah_mahasiswa),
               jumlah_ipk_tinggi = VALUES(jumlah_ipk_tinggi)`,
            [legacyValues]
          );
        } else if (isMissingColumnError(error, 'jumlah_ipk_tinggi')) {
          const legacyValues = entries.map(item => [item.angkatan, item.jumlah_mahasiswa]);
          await pool.query(
            'INSERT INTO mahasiswa_angkatan (angkatan, jumlah_mahasiswa) VALUES ? ON DUPLICATE KEY UPDATE jumlah_mahasiswa = VALUES(jumlah_mahasiswa)',
            [legacyValues]
          );
        } else {
          throw error;
        }
      }

      // Sinkronkan penuh: hapus angkatan yang dihapus/diganti tahunnya di UI,
      // supaya tidak tetap ikut terhitung di halaman lain (mis. rekap MK).
      const keptAngkatan = entries.map(item => item.angkatan);
      await pool.query('DELETE FROM mahasiswa_angkatan WHERE angkatan NOT IN (?)', [keptAngkatan]);

      res.status(200).json({ message: 'Data angkatan tersimpan.' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to save mahasiswa angkatan' });
    }
    return;
  }

  if (req.method === 'PUT') {
    try {
      const { angkatan, jumlah_mahasiswa, jumlah_ipk_tinggi, status_aktif } = req.body as {
        angkatan?: number;
        jumlah_mahasiswa?: number;
        jumlah_ipk_tinggi?: number;
        status_aktif?: boolean | number;
      };

      const normalizedAngkatan = Number(angkatan);
      if (!Number.isFinite(normalizedAngkatan)) {
        res.status(400).json({ error: 'Angkatan tidak valid.' });
        return;
      }

      const normalizedJumlah = normalizeCount(jumlah_mahasiswa);
      const normalizedIpk = normalizeCount(jumlah_ipk_tinggi);
      const normalizedStatus = normalizeStatusAktif(status_aktif);

      try {
        await pool.query(
          `INSERT INTO mahasiswa_angkatan (angkatan, jumlah_mahasiswa, jumlah_ipk_tinggi, status_aktif)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             jumlah_mahasiswa = VALUES(jumlah_mahasiswa),
             jumlah_ipk_tinggi = VALUES(jumlah_ipk_tinggi),
             status_aktif = VALUES(status_aktif)`,
          [normalizedAngkatan, normalizedJumlah, normalizedIpk, normalizedStatus]
        );
      } catch (error) {
        if (!isMissingColumnError(error, 'status_aktif') && !isMissingColumnError(error, 'jumlah_ipk_tinggi')) {
          throw error;
        }
        await pool.query(
          'INSERT INTO mahasiswa_angkatan (angkatan, jumlah_mahasiswa) VALUES (?, ?) ON DUPLICATE KEY UPDATE jumlah_mahasiswa = VALUES(jumlah_mahasiswa)',
          [normalizedAngkatan, normalizedJumlah]
        );
      }

      res.status(200).json({ message: 'Data angkatan diperbarui.' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to update mahasiswa angkatan' });
    }
    return;
  }

  if (req.method === 'DELETE') {
    try {
      const { id, angkatan } = req.query;
      if (id) {
        await pool.query('DELETE FROM mahasiswa_angkatan WHERE id = ?', [id]);
      } else if (angkatan) {
        await pool.query('DELETE FROM mahasiswa_angkatan WHERE angkatan = ?', [angkatan]);
      } else {
        res.status(400).json({ error: 'Harus menyertakan id atau angkatan.' });
        return;
      }

      res.status(200).json({ message: 'Data angkatan dihapus.' });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to delete mahasiswa angkatan' });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}
