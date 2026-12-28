/** Kunci daftar rekap satu periode pada tabel rekap_mk_pilihan */
export const kunciRekap = (tahunAjaran: string, semester: string) => `${tahunAjaran}|${semester}`;

export const KAPASITAS_DARING_MAX = 50;

export type MataKuliahSource = {
  id: number;
  nama: string;
  kode: string;
  semester: number;
  is_pilihan?: boolean | number;
  /** Semester jalur arus cepat; null = belum dikonfigurasi (tabel mk_pilihan_semester) */
  semester_arus_cepat?: number | null;
};

export type RekapSaveEntry = { mata_kuliah_id: number };

export type RekapRow = {
  mata_kuliah_id: number;
  nama: string;
  kode: string;
  semester: number;
  is_pilihan: boolean;
  semester_arus_cepat: number | null;
  /** Jumlah mahasiswa tiap kelas dari jadwal yang sudah di-generate; kosong = belum ada jadwal */
  kelas: Record<string, number>;
};

export type ArusBreakdown = {
  /** Total mahasiswa angkatan yang relevan untuk MK ini */
  total: number;
  /** Mahasiswa IPK > 3.5 pada angkatan itu */
  arusCepat: number;
  /** Total − Arus Cepat: mengambil di semester normal */
  arusNormal: number;
  /** Mahasiswa yang sudah mendapat kelas pada jadwal periode ini */
  terjadwal: number;
};

export function getArusBreakdown(
  mk: RekapRow,
  jumlahPerSemester: Record<number, number>,
  ipkTinggiPerSemester: Record<number, number>
): ArusBreakdown {
  const semester = mk.semester_arus_cepat || mk.semester;
  const total = Number(jumlahPerSemester[semester]) || 0;
  const arusCepat = Math.min(Number(ipkTinggiPerSemester[semester]) || 0, total);
  const terjadwal = Object.values(mk.kelas).reduce((n, isi) => n + isi, 0);
  return { total, arusCepat, arusNormal: total - arusCepat, terjadwal };
}

export function normalizeRekapSaveEntries(raw: unknown): RekapSaveEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(item => ({ mata_kuliah_id: Number((item as Partial<RekapSaveEntry> | null)?.mata_kuliah_id) }))
    .filter(item => Number.isInteger(item.mata_kuliah_id) && item.mata_kuliah_id > 0);
}

export function buatBarisRekap(mk: MataKuliahSource, kelas: Record<string, number> = {}): RekapRow {
  return {
    mata_kuliah_id: mk.id,
    nama: mk.nama,
    kode: mk.kode,
    semester: mk.semester,
    is_pilihan: Number(mk.is_pilihan) === 1,
    semester_arus_cepat: mk.semester_arus_cepat ?? null,
    kelas
  };
}
