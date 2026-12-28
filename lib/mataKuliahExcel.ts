import type { Pool, PoolConnection } from 'mysql2/promise';

/** Kolom template dan import Excel, sama dengan kolom tabel di halaman Mata Kuliah. */
export const KOLOM_EXCEL = ['Kode', 'Nama', 'SKS', 'Tipe', 'Ruangan', 'Kategori', 'Semester'] as const;

export const RUANGAN_EXCEL = ['Kelas', 'Lab'] as const;
export const KATEGORI_EXCEL = ['Wajib', 'Wajib MKWU', 'Pilihan'] as const;

/** Periode semester paket: semester ganjil (1, 3, 5, 7) atau genap (2, 4, 6, 8); "-" untuk MK pilihan. */
export function periodeSemester(semester: unknown): 'Ganjil' | 'Genap' | '-' {
  const s = Number(semester);
  if (!Number.isInteger(s) || s <= 0) return '-';
  return s % 2 === 1 ? 'Ganjil' : 'Genap';
}

/**
 * Baris contoh di template import. Baris yang isinya persis sama dengan contoh dilewati saat import,
 * sehingga contoh yang lupa dihapus tidak ikut tersimpan.
 */
export const CONTOH_MK: Array<Record<(typeof KOLOM_EXCEL)[number], string | number>> = [
  { Kode: 'IF505', Nama: 'Fundamen Informatika', SKS: 3, Tipe: 'Luring', Ruangan: 'Kelas', Kategori: 'Wajib', Semester: 1 },
  { Kode: 'SIF203', Nama: 'Algoritme dan Struktur Data', SKS: 3, Tipe: 'Luring', Ruangan: 'Lab', Kategori: 'Wajib', Semester: 2 },
  { Kode: 'PAI001', Nama: 'Pendidikan Agama Islam', SKS: 2, Tipe: 'Daring', Ruangan: '-', Kategori: 'Wajib MKWU', Semester: 1 },
  { Kode: 'IF2121', Nama: 'Deep Learning', SKS: 3, Tipe: 'Luring', Ruangan: 'Kelas', Kategori: 'Pilihan', Semester: '-' }
];

/** Nilai tipe yang benar-benar diterima kolom mata_kuliah.tipe (mis. ['daring', 'luring']). */
export async function tipeTersedia(db: Pool | PoolConnection): Promise<string[]> {
  const [rows] = await db.query("SHOW COLUMNS FROM mata_kuliah LIKE 'tipe'");
  const definisi = String((rows as Array<{ Type: string }>)[0]?.Type || '');
  return Array.from(definisi.matchAll(/'([^']+)'/g), m => m[1]);
}

export const hurufAwalBesar = (teks: string) => teks.charAt(0).toUpperCase() + teks.slice(1);
