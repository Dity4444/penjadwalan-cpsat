/**
 * Utility functions untuk menghitung jumlah mahasiswa per semester
 * berdasarkan data angkatan dan tahun ajaran.
 *
 * Logika mapping angkatan → semester:
 *   Angkatan 2024, tahun ajaran 2024/2025, Ganjil → semester 1
 *   Angkatan 2024, tahun ajaran 2024/2025, Genap  → semester 2
 *   Angkatan 2023, tahun ajaran 2024/2025, Ganjil → semester 3
 *   Angkatan 2023, tahun ajaran 2024/2025, Genap  → semester 4
 *   dst.
 */

export type AngkatanData = {
  angkatan: number;
  jumlah_mahasiswa: number;
  jumlah_ipk_tinggi: number;
};

/**
 * Parse tahun ajaran string (e.g. "2024/2025") dan kembalikan tahun awal.
 */
function parseTahunAjaranStart(tahunAjaran: string): number {
  const parts = tahunAjaran.split('/');
  return Number(parts[0]) || 2024;
}

/**
 * Hitung semester ke-berapa bagi suatu angkatan pada tahun ajaran & semester tertentu.
 *
 * Contoh: angkatan 2024, tahun ajaran "2025/2026", Ganjil
 *   tahunStart = 2025, selisih = 2025 - 2024 = 1
 *   baseSemester = 1 * 2 = 2
 *   Ganjil → semester = 2 + 1 = 3
 *   Genap  → semester = 2 + 2 = 4
 */
function computeSemester(
  angkatan: number,
  tahunAjaranStart: number,
  semesterType: 'Ganjil' | 'Genap'
): number {
  const selisih = tahunAjaranStart - angkatan;
  if (selisih < 0) return -1; // angkatan belum masuk
  const baseSemester = selisih * 2;
  return semesterType === 'Ganjil' ? baseSemester + 1 : baseSemester + 2;
}

/**
 * Buat Map<semester, jumlah_mahasiswa> dari data angkatan.
 * Setiap angkatan dipetakan ke semester yang sesuai berdasarkan tahun ajaran.
 */
export function buildJumlahMahasiswaPerSemester(
  angkatanData: AngkatanData[],
  tahunAjaran: string,
  semesterType: 'Ganjil' | 'Genap'
): Map<number, number> {
  const tahunStart = parseTahunAjaranStart(tahunAjaran);
  const result = new Map<number, number>();

  for (const row of angkatanData) {
    const semester = computeSemester(row.angkatan, tahunStart, semesterType);
    if (semester < 1) continue; // skip angkatan yang belum masuk
    // Accumulate (in case multiple angkatan map to same semester — shouldn't happen, but safe)
    result.set(semester, (result.get(semester) || 0) + row.jumlah_mahasiswa);
  }

  return result;
}

/**
 * Buat Map<semester, jumlah_ipk_tinggi> dari data angkatan.
 * Digunakan untuk menghitung jumlah mahasiswa IPK > 3.5 yang eligible untuk MK pilihan (arus cepat).
 */
export function buildJumlahIpkTinggiPerSemester(
  angkatanData: AngkatanData[],
  tahunAjaran: string,
  semesterType: 'Ganjil' | 'Genap'
): Map<number, number> {
  const tahunStart = parseTahunAjaranStart(tahunAjaran);
  const result = new Map<number, number>();

  for (const row of angkatanData) {
    const semester = computeSemester(row.angkatan, tahunStart, semesterType);
    if (semester < 1) continue;
    result.set(semester, (result.get(semester) || 0) + row.jumlah_ipk_tinggi);
  }

  return result;
}

/**
 * Konversi Map<number, number> ke Record<number, number> agar bisa di-serialize ke JSON.
 */
export function mapToRecord(map: Map<number, number>): Record<number, number> {
  const record: Record<number, number> = {};
  map.forEach((value, key) => {
    record[key] = value;
  });
  return record;
}

/**
 * Dapatkan tahun ajaran dan semester akademik saat ini berdasarkan tanggal.
 * - Semester Ganjil: September – Februari (bulan 9-12, 1-2)
 * - Semester Genap: Maret – Agustus (bulan 3-8)
 */
export function getCurrentAkademik(): { tahunAjaran: string; semesterAkademik: 'Ganjil' | 'Genap' } {
  const now = new Date();
  const month = now.getMonth() + 1; // 1-12
  const year = now.getFullYear();

  if (month >= 9) {
    // September – Desember → Ganjil, tahun ajaran tahun_ini/tahun_depan
    return {
      tahunAjaran: `${year}/${year + 1}`,
      semesterAkademik: 'Ganjil'
    };
  } else if (month <= 2) {
    // Januari – Februari → masih Ganjil, tahun ajaran tahun_lalu/tahun_ini
    return {
      tahunAjaran: `${year - 1}/${year}`,
      semesterAkademik: 'Ganjil'
    };
  } else {
    // Maret – Agustus → Genap, tahun ajaran tahun_lalu/tahun_ini
    return {
      tahunAjaran: `${year - 1}/${year}`,
      semesterAkademik: 'Genap'
    };
  }
}
