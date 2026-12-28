import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';

function isMissingDosenNamaColumnError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      ('code' in error ? (error as { code?: string }).code === 'ER_BAD_FIELD_ERROR' : false) &&
      ('sqlMessage' in error
        ? String((error as { sqlMessage?: string }).sqlMessage || '').includes('dosen_nama')
        : true)
  );
}

const sampleMataKuliah = [
  { nama: 'Pemrograman Web', kode: 'PTI301', sks: 3, tipe: 'luring', semester: 3, jumlah_mahasiswa: 40 },
  { nama: 'Basis Data', kode: 'PTI302', sks: 3, tipe: 'luring', semester: 3, jumlah_mahasiswa: 35 },
  { nama: 'Kecerdasan Buatan', kode: 'PTI303', sks: 3, tipe: 'bauran', semester: 5, jumlah_mahasiswa: 30 },
  { nama: 'Pemrograman Mobile', kode: 'PTI304', sks: 3, tipe: 'luring', semester: 4, jumlah_mahasiswa: 38 },
  { nama: 'Jaringan Komputer', kode: 'PTI305', sks: 3, tipe: 'luring', semester: 4, jumlah_mahasiswa: 42 },
  { nama: 'Sistem Operasi', kode: 'PTI306', sks: 3, tipe: 'luring', semester: 3, jumlah_mahasiswa: 45 },
  { nama: 'Algoritma dan Struktur Data', kode: 'PTI307', sks: 4, tipe: 'luring', semester: 2, jumlah_mahasiswa: 50 },
  { nama: 'Matematika Diskrit', kode: 'MTK201', sks: 3, tipe: 'luring', semester: 2, jumlah_mahasiswa: 48 },
  { nama: 'Statistika Komputasi', kode: 'MTK202', sks: 3, tipe: 'bauran', semester: 3, jumlah_mahasiswa: 32 },
  { nama: 'Machine Learning', kode: 'PTI501', sks: 3, tipe: 'daring', semester: 6, jumlah_mahasiswa: 28 },
  { nama: 'Cloud Computing', kode: 'PTI502', sks: 3, tipe: 'daring', semester: 6, jumlah_mahasiswa: 25 },
  { nama: 'Keamanan Informasi', kode: 'PTI401', sks: 3, tipe: 'luring', semester: 5, jumlah_mahasiswa: 36 },
];

const sampleDosen = [
  { nama: 'Dr. Ahmad Santoso, M.Kom', id_dosen: 'D001' },
  { nama: 'Prof. Siti Nurhaliza, Ph.D', id_dosen: 'D002' },
  { nama: 'Dr. Budi Hartono, M.T', id_dosen: 'D003' },
  { nama: 'Ir. Dewi Lestari, M.Kom', id_dosen: 'D004' },
  { nama: 'Dr. Eko Prasetyo, S.Kom, M.Sc', id_dosen: 'D005' },
  { nama: 'Prof. Fitri Rahmawati, Ph.D', id_dosen: 'D006' },
  { nama: 'Dr. Gunawan Wijaya, M.Kom', id_dosen: 'D007' },
  { nama: 'Hendra Kurniawan, S.Kom, M.T', id_dosen: 'D008' },
];

const sampleRuangan = [
  { nama: 'Lab Komputer 1', kode: 'LAB-K1', kapasitas: 40, tipe: 'Lab' },
  { nama: 'Lab Komputer 2', kode: 'LAB-K2', kapasitas: 35, tipe: 'Lab' },
  { nama: 'Ruang Kelas A101', kode: 'RKL-A101', kapasitas: 50, tipe: 'Kelas' },
  { nama: 'Ruang Kelas A102', kode: 'RKL-A102', kapasitas: 50, tipe: 'Kelas' },
  { nama: 'Ruang Kelas A103', kode: 'RKL-A103', kapasitas: 45, tipe: 'Kelas' },
  { nama: 'Ruang Kelas B201', kode: 'RKL-B201', kapasitas: 48, tipe: 'Kelas' },
  { nama: 'Ruang Kelas B202', kode: 'RKL-B202', kapasitas: 45, tipe: 'Kelas' },
  { nama: 'Ruang Kelas B203', kode: 'RKL-B203', kapasitas: 50, tipe: 'Kelas' },
];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();

      // Clear existing data
      await connection.query('DELETE FROM jadwal');
      await connection.query('DELETE FROM constraint_dosen');
      await connection.query('DELETE FROM mata_kuliah');
      await connection.query('DELETE FROM dosen');
      await connection.query('DELETE FROM ruangan');

      // Reset auto increment
      await connection.query('ALTER TABLE mata_kuliah AUTO_INCREMENT = 1');
      await connection.query('ALTER TABLE dosen AUTO_INCREMENT = 1');
      await connection.query('ALTER TABLE ruangan AUTO_INCREMENT = 1');

      let mataKuliahCount = 0;
      let dosenCount = 0;
      let ruanganCount = 0;

      // Insert mata kuliah
      for (const mk of sampleMataKuliah) {
        try {
          await connection.query(
            'INSERT INTO mata_kuliah (nama, kode, dosen_nama, sks, tipe, semester, jumlah_mahasiswa) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [mk.nama, mk.kode, null, mk.sks, mk.tipe, mk.semester, mk.jumlah_mahasiswa]
          );
        } catch (error) {
          if (!isMissingDosenNamaColumnError(error)) {
            throw error;
          }

          await connection.query(
            'INSERT INTO mata_kuliah (nama, kode, sks, tipe, semester, jumlah_mahasiswa) VALUES (?, ?, ?, ?, ?, ?)',
            [mk.nama, mk.kode, mk.sks, mk.tipe, mk.semester, mk.jumlah_mahasiswa]
          );
        }
        mataKuliahCount++;
      }

      // Insert dosen
      for (const dosen of sampleDosen) {
        await connection.query(
          'INSERT INTO dosen (nama, id_dosen) VALUES (?, ?)',
          [dosen.nama, dosen.id_dosen]
        );
        dosenCount++;
      }

      // Insert ruangan
      for (const ruangan of sampleRuangan) {
        await connection.query(
          'INSERT INTO ruangan (nama, kode, kapasitas, tipe) VALUES (?, ?, ?, ?)',
          [ruangan.nama, ruangan.kode, ruangan.kapasitas, ruangan.tipe]
        );
        ruanganCount++;
      }

      await connection.commit();
      connection.release();

      res.status(200).json({
        status: 'success',
        message: 'Data contoh berhasil dimuat! 🎉',
        data: {
          mata_kuliah: mataKuliahCount,
          dosen: dosenCount,
          ruangan: ruanganCount
        }
      });
    } catch (error: any) {
      await connection.rollback();
      connection.release();
      console.error('Error loading sample data:', error);
      res.status(500).json({
        status: 'error',
        message: 'Gagal memuat data contoh',
        error: error.message
      });
    }
  } else if (req.method === 'GET') {
    // Return info about sample data
    res.status(200).json({
      mata_kuliah: sampleMataKuliah.length,
      dosen: sampleDosen.length,
      ruangan: sampleRuangan.length,
      total: sampleMataKuliah.length + sampleDosen.length + sampleRuangan.length
    });
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
