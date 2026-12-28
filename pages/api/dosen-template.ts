import type { NextApiRequest, NextApiResponse } from 'next';
import { CONTOH_DOSEN, buatTemplate, kirimExcel } from '@/lib/templateExcel';

/** Unduh template Excel import dosen beserta baris contoh. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const isi = await buatTemplate('Dosen', [
      { judul: 'Nama', lebar: 48, rataKiri: true, petunjuk: 'Wajib. Nama lengkap dosen beserta gelar.', contoh: CONTOH_DOSEN[0].Nama },
      { judul: 'NIP', lebar: 28, teks: true, petunjuk: 'Wajib dan tidak boleh sama dengan dosen lain.', contoh: CONTOH_DOSEN[0].NIP }
    ], [
      'Isi data di sheet "Dosen". Jangan mengubah nama kolom di baris pertama.',
      'Hanya dosen baru yang ditambahkan. Dosen yang NIP atau namanya sudah ada di sistem tidak disimpan dan data lamanya tidak diubah; daftarnya ditampilkan setelah import.',
      'Baris yang nama atau NIP-nya kosong akan dilewati.'
    ], CONTOH_DOSEN);
    return kirimExcel(res, isi, 'template-dosen.xlsx');
  } catch (error) {
    console.error('[dosen-template]', error);
    return res.status(500).json({ error: 'Gagal membuat template Excel.' });
  }
}
