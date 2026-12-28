/**
 * Aturan periode penjadwalan. Dalam satu tahun ajaran, jadwal Ganjil dibuat lebih dahulu, baru Genap.
 * Mata kuliah hanya boleh dibuka pada periode tempat semesternya berjalan (Ganjil = 1, 3, 5, 7; Genap = 2, 4, 6, 8).
 */

export type Periode = 'Ganjil' | 'Genap';

/** MK pilihan umum (tanpa semester tetap) dapat diambil mahasiswa semester 6 (Genap) dan 7 (Ganjil). */
export const SEMESTER_PILIHAN_UMUM = [6, 7];

export const isPeriode = (nilai: unknown): nilai is Periode => nilai === 'Ganjil' || nilai === 'Genap';

export const periodeSemester = (semester: number): Periode => (semester % 2 === 1 ? 'Ganjil' : 'Genap');

export type PeriodeAkademik = { tahun_ajaran: string; semester: Periode };

/** Respons /api/periode, urut dari periode paling lama */
export type DaftarPeriode = {
  daftar: Array<PeriodeAkademik & { ada_jadwal: boolean }>;
  berikutnya: PeriodeAkademik;
  /** Alasan periode berikutnya belum boleh ditambahkan; null = boleh */
  alasan_terkunci: string | null;
};

export const labelPeriode = (p: PeriodeAkademik) => `${p.tahun_ajaran} ${p.semester}`;

const tahunAwal = (tahunAjaran: string) => Number(tahunAjaran.split('/')[0]) || 0;

export function urutkanPeriode<T extends PeriodeAkademik>(daftar: T[]): T[] {
  const nilai = (p: PeriodeAkademik) => tahunAwal(p.tahun_ajaran) * 2 + (p.semester === 'Genap' ? 1 : 0);
  return [...daftar].sort((a, b) => nilai(a) - nilai(b));
}

/** Maju (positif) atau mundur (negatif) sekian semester */
export function geserPeriode(p: PeriodeAkademik, semester: number): PeriodeAkademik {
  const urutan = tahunAwal(p.tahun_ajaran) * 2 + (p.semester === 'Genap' ? 1 : 0) + semester;
  const awal = Math.floor(urutan / 2);
  return { tahun_ajaran: `${awal}/${awal + 1}`, semester: urutan % 2 === 1 ? 'Genap' : 'Ganjil' };
}

/** 2026/2027 Ganjil -> 2026/2027 Genap -> 2027/2028 Ganjil */
export const periodeBerikutnya = (p: PeriodeAkademik) => geserPeriode(p, 1);

export const pesanGenapTerkunci = (tahunAjaran: string) =>
  `Jadwal Ganjil ${tahunAjaran} belum dibuat. Generate jadwal semester Ganjil terlebih dahulu, lalu lanjutkan ke semester Genap.`;
