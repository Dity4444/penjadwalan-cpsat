import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { buildJumlahIpkTinggiPerSemester, buildJumlahMahasiswaPerSemester } from '@/lib/mahasiswaAngkatan';
import { geserPeriode, labelPeriode, Periode, PeriodeAkademik, periodeSemester, SEMESTER_PILIHAN_UMUM, urutkanPeriode } from '@/lib/periodeAkademik';
import { kunciRekap, normalizeRekapSaveEntries, RekapSaveEntry } from '@/lib/rekapMkPilihan';

/**
 * Siapa yang mengambil sebuah mata kuliah pada satu periode, dan berapa jumlahnya. Dipakai bersama oleh
 * Set Jadwal, generate, pindah jadwal, dan Rekap agar aturannya selalu sama.
 */

type Db = Pool | PoolConnection;

/** Kelas dasar ("A - Sesi 2" -> "A", "Sesi 1" atau kosong -> "A"), ditulis sebagai ekspresi SQL */
const KELAS_DASAR = "COALESCE(NULLIF(REGEXP_REPLACE(COALESCE(kelas, ''), '( - )?Sesi [0-9]+$', ''), ''), 'A')";

export type KelasTerjadwal = { mata_kuliah_id: number; tahun_ajaran: string; semester: Periode; kelas: string; jumlah_mahasiswa: number };

/** Isi tiap kelas menurut jadwal yang sudah di-generate. Kelas dengan beberapa pertemuan dihitung sekali. */
export async function ambilKelasTerjadwal(db: Db, periode?: PeriodeAkademik): Promise<KelasTerjadwal[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT mata_kuliah_id, tahun_ajaran, semester, ${KELAS_DASAR} AS kelas_dasar, MAX(jumlah_mahasiswa) AS jumlah
     FROM jadwal
     WHERE hari IS NOT NULL ${periode ? 'AND tahun_ajaran = ? AND semester = ?' : ''}
     GROUP BY mata_kuliah_id, tahun_ajaran, semester, kelas_dasar`,
    periode ? [periode.tahun_ajaran, periode.semester] : []
  );
  return rows.map(r => ({
    mata_kuliah_id: Number(r.mata_kuliah_id), tahun_ajaran: r.tahun_ajaran, semester: r.semester,
    kelas: String(r.kelas_dasar), jumlah_mahasiswa: Number(r.jumlah) || 0
  }));
}

/**
 * Daftar rekap satu periode. Periode yang belum pernah diisi memakai daftar mata kuliah dari periode
 * sejenis terakhir sebelumnya (mis. Ganjil tahun lalu); baru tersimpan bila diubah.
 */
export async function bacaRekap(db: Db, tahunAjaran: string, semester: Periode) {
  const [rows] = await db.query<RowDataPacket[]>('SELECT config_key, payload_json, updated_at FROM rekap_mk_pilihan');
  const urai = (payload?: string): RekapSaveEntry[] => {
    try {
      return normalizeRekapSaveEntries(JSON.parse(payload || '[]'));
    } catch {
      return [];
    }
  };
  const row = rows.find(r => r.config_key === kunciRekap(tahunAjaran, semester));
  if (row) return { entries: urai(row.payload_json), updatedAt: row.updated_at ?? null, disalinDari: null };

  const sebelumnya = urutkanPeriode(
    rows.map(r => {
      const [tahun_ajaran, smt] = String(r.config_key).split('|');
      return { tahun_ajaran, semester: smt as Periode, payload: r.payload_json as string };
    }).filter(r => r.semester === semester && r.tahun_ajaran < tahunAjaran)
  ).pop();
  const entries = urai(sebelumnya?.payload);
  return { entries, updatedAt: null, disalinDari: sebelumnya && entries.length > 0 ? labelPeriode(sebelumnya) : null };
}

/** Jumlah mahasiswa dan mahasiswa IPK > 3.5 per semester, dari angkatan berstatus aktif. */
export async function ambilAngkatan(db: Db) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT angkatan, jumlah_mahasiswa, COALESCE(jumlah_ipk_tinggi, 0) AS jumlah_ipk_tinggi
     FROM mahasiswa_angkatan WHERE COALESCE(status_aktif, 1) = 1`
  );
  return rows.map(r => ({
    angkatan: Number(r.angkatan), jumlah_mahasiswa: Number(r.jumlah_mahasiswa) || 0, jumlah_ipk_tinggi: Number(r.jumlah_ipk_tinggi) || 0
  }));
}

export type MkPeserta = { id: number; semester: number; is_pilihan?: number | boolean | null; jumlah_mahasiswa: number };

/** MK pilihan (termasuk arus cepat) dibuka bila diambil minimal enam mahasiswa (Panduan Key-In) */
export const PESERTA_MINIMUM_PILIHAN = 6;

const ALASAN_KOSONG = {
  umum: 'peminat belum diisi di halaman Peminat MK Pilihan',
  arus_cepat: 'jumlah IPK > 3.5 belum diisi di halaman Mahasiswa Angkatan',
  normal: 'semua mahasiswa sudah mengambil lewat arus cepat'
};

/** Alasan MK tidak dijadwalkan karena pesertanya kurang; null = cukup. */
export function alasanKurangPeserta(mk: Pick<MkPeserta, 'is_pilihan'>, p: PesertaPeriode): string | null {
  if (p.peserta <= 0) return ALASAN_KOSONG[p.mode];
  const pilihan = Number(mk.is_pilihan) === 1 || p.mode === 'arus_cepat';
  return pilihan && p.peserta < PESERTA_MINIMUM_PILIHAN ? `hanya ${p.peserta} mahasiswa, minimal ${PESERTA_MINIMUM_PILIHAN}` : null;
}

export type PesertaPeriode = {
  /**
   * arus_cepat: dibuka lebih awal untuk mahasiswa IPK > 3.5.
   * normal: dibuka di semester normalnya untuk seluruh angkatan yang belum mengambil lewat arus cepat.
   * umum: MK pilihan tanpa semester tetap, sebanyak isian halaman Peminat MK Pilihan.
   */
  mode: 'arus_cepat' | 'normal' | 'umum';
  /** Semester mahasiswa yang mengambil; 0 untuk pilihan umum */
  semester: number;
  /** Jumlah mahasiswa yang dijadwalkan */
  peserta: number;
  /** Seluruh mahasiswa angkatan itu; null untuk pilihan umum */
  total: number | null;
  /** Mahasiswa yang sudah terjadwal lewat arus cepat pada periode sebelumnya */
  sudah_arus_cepat: number;
  /** Semester paket wajib yang tidak boleh bentrok dengan MK ini (C13 di solver) */
  semester_dihindari: number | null;
};

/** Kembalikan fungsi penentu peserta untuk satu periode; hasil null berarti MK tidak dibuka pada periode itu. */
export async function buatPenentuPeserta(db: Db, periode: PeriodeAkademik) {
  const { tahun_ajaran, semester } = periode;
  const [[arusRows], [peminatRows], angkatan, rekap, terjadwal] = await Promise.all([
    db.query<RowDataPacket[]>('SELECT mata_kuliah_id, MIN(semester) AS semester FROM mk_pilihan_semester GROUP BY mata_kuliah_id'),
    db.query<RowDataPacket[]>(
      'SELECT mata_kuliah_id, jumlah_peminat FROM mk_pilihan_peminat WHERE tahun_ajaran = ? AND semester = ?', [tahun_ajaran, semester]
    ),
    ambilAngkatan(db),
    bacaRekap(db, tahun_ajaran, semester),
    ambilKelasTerjadwal(db)
  ]);
  const arusCepat = new Map(arusRows.map(r => [Number(r.mata_kuliah_id), Number(r.semester)]));
  const peminat = new Map(peminatRows.map(r => [Number(r.mata_kuliah_id), Number(r.jumlah_peminat) || 0]));
  const total = buildJumlahMahasiswaPerSemester(angkatan, tahun_ajaran, semester);
  const ipkTinggi = buildJumlahIpkTinggiPerSemester(angkatan, tahun_ajaran, semester);
  const diRekap = new Set(rekap.entries.map(e => e.mata_kuliah_id));
  const jumlahTerjadwal = (mkId: number, p: PeriodeAkademik) => terjadwal
    .filter(k => k.mata_kuliah_id === mkId && k.tahun_ajaran === p.tahun_ajaran && k.semester === p.semester)
    .reduce((n, k) => n + k.jumlah_mahasiswa, 0);

  return (mk: MkPeserta): PesertaPeriode | null => {
    const normal = Number(mk.semester) || 0;
    const arus = arusCepat.get(mk.id) ?? 0;
    const pilihan = Number(mk.is_pilihan) === 1;

    if (normal > 0 && periodeSemester(normal) === semester) {
      const seluruh = total.get(normal) || Number(mk.jumlah_mahasiswa) || 0;
      // Angkatan yang sama mengambil lewat arus cepat (normal - arus) semester sebelum periode ini
      const sudah = arus > 0 && arus < normal ? jumlahTerjadwal(mk.id, geserPeriode(periode, arus - normal)) : 0;
      return {
        mode: 'normal', semester: normal, total: seluruh, sudah_arus_cepat: sudah,
        // MK pilihan bukan bagian kelas paket (C12), jadi bentrok dengan paket semesternya dijaga lewat C13
        peserta: Math.max(seluruh - sudah, 0), semester_dihindari: pilihan ? normal : null
      };
    }
    // MK wajib hanya dibuka lebih awal bila tercantum di Rekap periode ini
    if (arus > 0 && periodeSemester(arus) === semester && (pilihan || diRekap.has(mk.id))) {
      const seluruh = total.get(arus) ?? 0;
      return {
        mode: 'arus_cepat', semester: arus, total: seluruh, sudah_arus_cepat: 0,
        peserta: Math.min(ipkTinggi.get(arus) ?? 0, seluruh), semester_dihindari: arus
      };
    }
    if (normal <= 0) {
      return {
        mode: 'umum', semester: 0, total: null, sudah_arus_cepat: 0, peserta: peminat.get(mk.id) ?? 0,
        semester_dihindari: SEMESTER_PILIHAN_UMUM.find(s => periodeSemester(s) === semester) ?? null
      };
    }
    return null;
  };
}
