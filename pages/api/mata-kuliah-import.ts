import type { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';
import formidable from 'formidable';
import * as XLSX from 'xlsx';
import pool from '@/lib/db';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import { CONTOH_MK, KOLOM_EXCEL, hurufAwalBesar, tipeTersedia } from '@/lib/mataKuliahExcel';
import { samaDenganContoh } from '@/lib/templateExcel';

export const config = {
  api: {
    bodyParser: false
  }
};

type Kolom = (typeof KOLOM_EXCEL)[number];

const ALIAS_KOLOM: Record<string, Kolom> = {
  kode: 'Kode',
  'kode mata kuliah': 'Kode',
  nama: 'Nama',
  'nama mata kuliah': 'Nama',
  sks: 'SKS',
  tipe: 'Tipe',
  ruangan: 'Ruangan',
  'tipe ruangan': 'Ruangan',
  kategori: 'Kategori',
  semester: 'Semester',
  'sem.': 'Semester'
};

const TIPE: Record<string, string> = {
  daring: 'daring', online: 'daring',
  luring: 'luring', offline: 'luring',
  bauran: 'bauran', hybrid: 'bauran'
};

const RUANGAN: Record<string, 'Kelas' | 'Lab'> = {
  kelas: 'Kelas', 'ruang kelas': 'Kelas',
  lab: 'Lab', laboratorium: 'Lab'
};

const KATEGORI: Record<string, { is_pilihan: number; is_mkwu: number }> = {
  wajib: { is_pilihan: 0, is_mkwu: 0 },
  'wajib mkwu': { is_pilihan: 0, is_mkwu: 1 },
  'wajib · mkwu': { is_pilihan: 0, is_mkwu: 1 },
  mkwu: { is_pilihan: 0, is_mkwu: 1 },
  pilihan: { is_pilihan: 1, is_mkwu: 0 }
};

type BarisImport = {
  baris: number;
  kode: string;
  nama: string;
  sks: number;
  tipe: string;
  tipe_ruangan: 'Kelas' | 'Lab' | null;
  is_pilihan: number;
  is_mkwu: number;
  semester: number;
};

type MkLama = { kode: string; nama: string };

const teks = (value: unknown) => String(value ?? '').trim();
const normal = (value: unknown) => teks(value).toLowerCase().replace(/[_\s]+/g, ' ');

/** Ubah isi sheet menjadi baris siap simpan. Semua kesalahan dikumpulkan beserta nomor barisnya. */
function bacaSheet(sheet: XLSX.WorkSheet, tipeDb: string[]): { data: BarisImport[]; galat: string[]; contoh: number } {
  const isi = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: true });
  const header = (isi[0] || []).map(h => ALIAS_KOLOM[normal(h)]);
  const kurang = KOLOM_EXCEL.filter(k => !header.includes(k));
  if (kurang.length > 0) {
    return { data: [], galat: [`Kolom tidak ditemukan di baris pertama: ${kurang.join(', ')}. Gunakan template yang disediakan.`], contoh: 0 };
  }

  const data: BarisImport[] = [];
  const galat: string[] = [];
  const kodeBaris = new Map<string, number>();
  const namaBaris = new Map<string, number>();
  let contoh = 0;

  isi.slice(1).forEach((nilai, i) => {
    const ambil = (kolom: Kolom) => nilai[header.indexOf(kolom)];
    if (KOLOM_EXCEL.every(k => teks(ambil(k)) === '')) return;
    // Baris contoh dari template yang tidak diubah tidak ikut disimpan
    if (samaDenganContoh(k => ambil(k as Kolom), CONTOH_MK)) {
      contoh++;
      return;
    }

    const baris = i + 2;
    const salah: string[] = [];
    const kode = teks(ambil('Kode'));
    const nama = teks(ambil('Nama'));
    const sks = Number(teks(ambil('SKS')) || NaN);
    const tipe = TIPE[normal(ambil('Tipe'))];
    const tipeRuangan = RUANGAN[normal(ambil('Ruangan'))] ?? null;
    const kategori = KATEGORI[normal(ambil('Kategori'))];
    const semester = Number(teks(ambil('Semester')) || NaN);

    if (!kode) salah.push('Kode kosong');
    else if (kode.length > 50) salah.push('Kode lebih dari 50 karakter');
    else if (kodeBaris.has(kode.toLowerCase())) salah.push(`Kode ${kode} sama dengan baris ${kodeBaris.get(kode.toLowerCase())}`);
    else kodeBaris.set(kode.toLowerCase(), baris);
    if (!nama) salah.push('Nama kosong');
    else if (nama.length > 255) salah.push('Nama lebih dari 255 karakter');
    else if (namaBaris.has(normal(nama))) salah.push(`Nama ${nama} sama dengan baris ${namaBaris.get(normal(nama))}`);
    else namaBaris.set(normal(nama), baris);
    if (!Number.isInteger(sks) || sks < 1 || sks > 6) salah.push('SKS harus 1 sampai 6');
    if (!tipe || !tipeDb.includes(tipe)) salah.push(`Tipe harus ${tipeDb.map(hurufAwalBesar).join(' atau ')}`);
    else if (tipe !== 'daring' && !tipeRuangan) salah.push('Ruangan harus Kelas atau Lab');
    if (!kategori) salah.push('Kategori harus Wajib, Wajib MKWU, atau Pilihan');
    else if (!kategori.is_pilihan && (!Number.isInteger(semester) || semester < 1 || semester > 8)) {
      salah.push('Semester harus 1 sampai 8');
    }

    if (salah.length > 0) {
      galat.push(`Baris ${baris}${kode ? ` (${kode})` : ''}: ${salah.join('; ')}`);
      return;
    }
    data.push({
      baris, kode, nama, sks, tipe, tipe_ruangan: tipeRuangan, ...kategori,
      semester: kategori.is_pilihan ? 0 : semester
    });
  });

  return { data, galat, contoh };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let tempPath: string | null = null;
  try {
    const form = formidable({ multiples: false, maxFiles: 1, allowEmptyFiles: false });
    const files = await new Promise<formidable.Files>((resolve, reject) => {
      form.parse(req, (err, _fields, parsed) => (err ? reject(err) : resolve(parsed)));
    });
    const uploaded = files?.file;
    const file = Array.isArray(uploaded) ? uploaded[0] : uploaded;
    if (!file) {
      return res.status(400).json({ error: 'File Excel tidak ditemukan.' });
    }
    tempPath = file.filepath;

    const ext = path.extname(file.originalFilename || '').toLowerCase();
    if (ext !== '.xlsx' && ext !== '.xls') {
      return res.status(400).json({ error: 'Format file harus .xlsx atau .xls.' });
    }

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(fs.readFileSync(tempPath), { type: 'buffer' });
    } catch {
      return res.status(400).json({ error: 'File tidak dapat dibaca sebagai Excel.' });
    }
    const sheet = workbook.Sheets['Mata Kuliah'] || workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) {
      return res.status(400).json({ error: 'Sheet Excel tidak ditemukan.' });
    }

    await pastikanSkemaPaket(pool);
    const { data, galat, contoh } = bacaSheet(sheet, await tipeTersedia(pool));
    if (galat.length > 0) {
      const sisa = galat.length - 10;
      return res.status(400).json({
        error: ['Import dibatalkan, tidak ada data yang berubah.', ...galat.slice(0, 10), ...(sisa > 0 ? [`dan ${sisa} baris lain.`] : [])].join('\n')
      });
    }
    if (data.length === 0) {
      return res.status(400).json({
        error: contoh > 0
          ? 'Tidak ada data mata kuliah di file. Baris contoh dari template dilewati; isi data Anda di bawah atau menimpa baris contoh.'
          : 'Tidak ada data mata kuliah di file.'
      });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      // Data lama tidak pernah ditimpa: MK yang kode atau namanya sudah ada dilewati dan dilaporkan
      const [lamaRows] = await connection.query('SELECT kode, nama FROM mata_kuliah FOR UPDATE');
      const lamaByKode = new Map((lamaRows as MkLama[]).map(mk => [normal(mk.kode), mk]));
      const lamaByNama = new Map((lamaRows as MkLama[]).map(mk => [normal(mk.nama), mk]));
      let ditambah = 0;
      const sudahAda: Array<{ label: string; keterangan: string }> = [];

      for (const row of data) {
        const samaKode = lamaByKode.get(normal(row.kode));
        const samaNama = lamaByNama.get(normal(row.nama));
        if (samaKode || samaNama) {
          const lama = (samaKode || samaNama)!;
          sudahAda.push({
            label: `${row.kode} - ${row.nama}`,
            keterangan: `Baris ${row.baris}: ${samaKode ? 'kode' : 'nama'} sudah dipakai mata kuliah ${lama.kode} - ${lama.nama}`
          });
          continue;
        }
        await connection.query(
          `INSERT INTO mata_kuliah
             (nama, kode, sks, tipe, semester, jumlah_mahasiswa, tipe_ruangan, is_pilihan, is_mkwu, kapasitas_kelas)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
          [row.nama, row.kode, row.sks, row.tipe, row.semester, row.tipe_ruangan ?? 'Kelas', row.is_pilihan, row.is_mkwu,
            row.tipe === 'daring' ? null : 40]
        );
        ditambah++;
      }

      await connection.commit();
      return res.status(200).json({ ditambah, sudah_ada: sudahAda, contoh_dilewati: contoh });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('[mata-kuliah-import]', error);
    return res.status(500).json({ error: 'Gagal import mata kuliah.' });
  } finally {
    if (tempPath) fs.unlink(tempPath, () => undefined);
  }
}
