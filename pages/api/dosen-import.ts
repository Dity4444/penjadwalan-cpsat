import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';
import formidable from 'formidable';
import * as XLSX from 'xlsx';
import pool from '@/lib/db';
import { CONTOH_DOSEN, samaDenganContoh } from '@/lib/templateExcel';

export const config = {
  api: {
    bodyParser: false
  }
};

const REQUIRED_HEADERS = ['nama', 'nip'];

type ImportRow = {
  nama: string;
  nip: string;
};

function normalizeHeader(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const form = formidable({
    multiples: false,
    maxFiles: 1,
    allowEmptyFiles: false
  });

  try {
    const { files } = await new Promise<{ files: formidable.Files }>((resolve, reject) => {
      form.parse(req, (err, _fields, parsedFiles) => {
        if (err) return reject(err);
        resolve({ files: parsedFiles });
      });
    });

    const uploaded = (files as formidable.Files)?.file;
    const file = Array.isArray(uploaded) ? uploaded[0] : uploaded;

    if (!file) {
      res.status(400).json({ error: 'File Excel tidak ditemukan.' });
      return;
    }

    const tempPath = file.filepath;
    try {
      const ext = path.extname(file.originalFilename || '').toLowerCase();
      if (ext !== '.xlsx' && ext !== '.xls') {
        res.status(400).json({ error: 'Format file harus .xlsx atau .xls.' });
        return;
      }

      const buffer = fs.readFileSync(tempPath);
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];

      if (!sheet) {
        res.status(400).json({ error: 'Sheet Excel tidak ditemukan.' });
        return;
      }

      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: ''
      });
      const barisTerisi = rawRows.filter(raw => Object.values(raw).some(nilai => String(nilai).trim() !== ''));
      if (barisTerisi.length === 0) {
        res.status(400).json({ error: 'Tidak ada data dosen di file.' });
        return;
      }

      const headers = Object.keys(barisTerisi[0]).map(normalizeHeader);
      const hasNama = headers.includes('nama');
      const hasNip = headers.includes('nip') || headers.includes('id_dosen');
      const missingHeaders = [
        ...(hasNama ? [] : ['nama']),
        ...(hasNip ? [] : ['nip'])
      ];

      if (missingHeaders.length > 0) {
        res.status(400).json({
          error: `Header tidak lengkap. Wajib ada: ${REQUIRED_HEADERS.join(', ')}`
        });
        return;
      }

      const rows: ImportRow[] = barisTerisi.map(raw => {
        const normalized: Record<string, unknown> = {};
        Object.keys(raw).forEach(key => {
          normalized[normalizeHeader(key)] = raw[key];
        });

        return {
          nama: String(normalized.nama || '').trim(),
          nip: String(normalized.nip ?? normalized.id_dosen ?? '').trim()
        };
      });

      // Baris contoh dari template yang tidak diubah tidak ikut disimpan
      const bukanContoh = rows.filter(row =>
        !samaDenganContoh(k => (k === 'Nama' ? row.nama : row.nip), CONTOH_DOSEN)
      );
      const contohDilewati = rows.length - bukanContoh.length;
      const validRows = bukanContoh.filter(row => row.nama && row.nip);
      const skipped = bukanContoh.length - validRows.length;

      if (validRows.length === 0) {
        res.status(400).json({
          error: contohDilewati > 0
            ? 'Tidak ada data valid untuk diimport. Baris contoh dari template dilewati; isi data dosen Anda di bawah atau menimpa baris contoh.'
            : 'Tidak ada data valid untuk diimport.'
        });
        return;
      }

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();

        // Data lama tidak pernah ditimpa: dosen yang NIP atau namanya sudah ada dilewati dan dilaporkan.
        // Baris berikutnya di file dengan NIP/nama yang sama juga dianggap sudah ada.
        const [lamaRows] = await connection.query('SELECT nama, id_dosen FROM dosen FOR UPDATE');
        const kunci = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
        const byNip = new Map<string, string>();
        const byNama = new Map<string, string>();
        (lamaRows as Array<{ nama: string; id_dosen: string }>).forEach(d => {
          byNip.set(kunci(String(d.id_dosen)), `${d.nama} (${d.id_dosen})`);
          byNama.set(kunci(d.nama), `${d.nama} (${d.id_dosen})`);
        });

        let ditambah = 0;
        const sudahAda: Array<{ label: string; keterangan: string }> = [];
        for (const row of validRows) {
          const samaNip = byNip.get(kunci(row.nip));
          const samaNama = byNama.get(kunci(row.nama));
          if (samaNip || samaNama) {
            sudahAda.push({
              label: `${row.nama} (${row.nip})`,
              keterangan: `${samaNip ? 'NIP' : 'Nama'} sudah dipakai dosen ${samaNip || samaNama}`
            });
            continue;
          }
          await connection.query('INSERT INTO dosen (nama, id_dosen) VALUES (?, ?)', [row.nama, row.nip]);
          byNip.set(kunci(row.nip), `${row.nama} (${row.nip})`);
          byNama.set(kunci(row.nama), `${row.nama} (${row.nip})`);
          ditambah++;
        }

        await connection.commit();

        res.status(200).json({
          message: 'Import dosen selesai.',
          ditambah,
          sudah_ada: sudahAda,
          skipped,
          contoh_dilewati: contohDilewati
        });
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    } finally {
      fs.unlink(tempPath, () => undefined);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Gagal import dosen.' });
  }
}
