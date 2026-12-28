import type { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { CONTOH_MK, KATEGORI_EXCEL, KOLOM_EXCEL, RUANGAN_EXCEL, hurufAwalBesar, periodeSemester, tipeTersedia } from '@/lib/mataKuliahExcel';
import { buatTemplate, daftarPilihan, hurufKolom, kirimExcel } from '@/lib/templateExcel';

// Kolom Semester di sheet data, dasar rumus kolom Periode
const SEMESTER = hurufKolom(KOLOM_EXCEL.indexOf('Semester'));

/** Unduh template Excel import mata kuliah beserta baris contoh. Judul kolom harus sama dengan KOLOM_EXCEL. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const tipe = (await tipeTersedia(pool)).map(hurufAwalBesar);
    const isi = await buatTemplate('Mata Kuliah', [
      { judul: 'Kode', lebar: 18, teks: true, petunjuk: 'Wajib dan tidak boleh sama dengan baris lain.', contoh: 'IF505' },
      { judul: 'Nama', lebar: 48, rataKiri: true, petunjuk: 'Wajib. Nama lengkap mata kuliah.', contoh: 'Fundamen Informatika' },
      {
        judul: 'SKS', lebar: 11, petunjuk: 'Wajib. Bilangan bulat 1 sampai 6.', contoh: 3,
        validasi: {
          type: 'whole', operator: 'between', formulae: [1, 6], allowBlank: true,
          showErrorMessage: true, errorTitle: 'SKS', error: 'SKS harus bilangan bulat 1 sampai 6.'
        }
      },
      { judul: 'Tipe', lebar: 14, petunjuk: `Wajib. Pilih ${tipe.join(' atau ')}.`, contoh: 'Luring', validasi: daftarPilihan(tipe, 'Tipe') },
      {
        judul: 'Ruangan', lebar: 16, contoh: 'Kelas', validasi: daftarPilihan([...RUANGAN_EXCEL, '-'], 'Ruangan'),
        petunjuk: 'Wajib selain untuk Daring. Pilih Kelas (ruang kelas) atau Lab (laboratorium). Untuk Daring isi "-".'
      },
      {
        judul: 'Kategori', lebar: 18, contoh: 'Wajib', validasi: daftarPilihan(KATEGORI_EXCEL, 'Kategori'),
        petunjuk: 'Wajib. Pilih Wajib, Wajib MKWU (dosen ditentukan universitas), atau Pilihan.'
      },
      {
        judul: 'Semester', lebar: 16, contoh: 1, validasi: daftarPilihan([1, 2, 3, 4, 5, 6, 7, 8, '-'], 'Semester'),
        petunjuk: 'Wajib untuk kategori Wajib dan Wajib MKWU, 1 sampai 8. Untuk Pilihan isi "-".'
      },
      {
        judul: 'Periode', lebar: 12, contoh: 'Ganjil',
        petunjuk: 'Otomatis dari kolom Semester: 1, 3, 5, 7 = Ganjil; 2, 4, 6, 8 = Genap; Pilihan = "-". Tidak perlu diisi.',
        rumus: {
          excel: n => `IF(${SEMESTER}${n}="","",IF(${SEMESTER}${n}="-","-",IFERROR(IF(MOD(${SEMESTER}${n},2)=1,"Ganjil","Genap"),"")))`,
          nilai: c => periodeSemester(c.Semester)
        }
      }
    ], [
      'Isi data di sheet "Mata Kuliah". Jangan mengubah nama kolom di baris pertama.',
      'Hanya mata kuliah baru yang ditambahkan. Mata kuliah yang kode atau namanya sudah ada di sistem tidak disimpan dan data lamanya tidak diubah; daftarnya ditampilkan setelah import.',
      'Jika ada satu baris yang salah, seluruh import dibatalkan dan nomor barisnya ditampilkan.'
    ], CONTOH_MK);
    return kirimExcel(res, isi, 'template-mata-kuliah.xlsx');
  } catch (error) {
    console.error('[mata-kuliah-template]', error);
    return res.status(500).json({ error: 'Gagal membuat template Excel.' });
  }
}
