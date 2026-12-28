import axios from 'axios';
import type { Pool, PoolConnection } from 'mysql2/promise';
import { TOLERANSI_KAPASITAS } from '@/lib/pembagianKelas';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import type { Periode } from '@/lib/periodeAkademik';
import { buatPenentuPeserta } from '@/lib/pesertaPeriode';

const DEFAULT_SERVICE_URL = 'http://127.0.0.1:8001/solve';

export type Rencana = { hari: string; jam_mulai: string; ruangan_id: number | null };

export type HasilCek = { sah: boolean; jam_selesai: string | null; pelanggaran: string[]; catatan: string[] };

export type RuangSlot = { id: number; nama: string; kapasitas: number; tipe: string; bukan_ruangan_khusus: boolean };

export type SlotSah = {
  hari: string;
  jam_mulai: string;
  jam_selesai: string;
  saat_ini: boolean;
  catatan: string[];
  ruangan: RuangSlot[];
};

export type HasilRencana = {
  sesi: { id: number; label: string; durasi_slot: number; tipe: string; terkunci: boolean };
  pilihan: {
    hari: string[];
    jam_mulai: Record<string, string[]>;
    ruangan: Array<{ id: number; nama: string; kapasitas: number; tipe: string }>;
  };
  slot_sah: SlotSah[];
  cek: HasilCek | null;
};

/** Galat yang pesannya aman ditampilkan ke pengguna, beserta kode HTTP. */
export class GalatRencana extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/**
 * Muat seluruh jadwal periode sesi tersebut beserta data pendukungnya, lalu minta service Python
 * memeriksa rencana (jika ada) dan mencari slot sah. Aturan yang dipakai sama dengan solver.
 */
export async function periksaRencana(db: Pool | PoolConnection, jadwalId: number, rencana?: Rencana): Promise<HasilRencana> {
  await pastikanSkemaPaket(db);
  const [targetRows] = await db.query('SELECT tahun_ajaran, semester FROM jadwal WHERE id = ?', [jadwalId]);
  const target = (targetRows as Array<{ tahun_ajaran: string; semester: Periode }>)[0];
  if (!target) throw new GalatRencana('Sesi jadwal tidak ditemukan.', 404);

  const penentuPeserta = await buatPenentuPeserta(db, target);
  const [[jadwalRows], [dosenRows], [ruanganRows], [constraintRows], [dosenRuanganRows], [terkunciRows]] = await Promise.all([
    db.query(
      `SELECT j.id, j.mata_kuliah_id, mk.kode, mk.nama, NULLIF(j.kelas, '') AS kelas, j.dosen_id, j.ruangan_id, j.hari,
              TIME_FORMAT(j.jam_mulai, '%H:%i') AS jam_mulai, TIME_FORMAT(j.jam_selesai, '%H:%i') AS jam_selesai,
              mk.tipe, mk.tipe_ruangan, mk.semester, CAST(mk.is_pilihan AS UNSIGNED) AS is_pilihan,
              CAST(mk.is_mkwu AS UNSIGNED) AS is_mkwu, mk.pertemuan_hari_berbeda, mk.sks AS sks_mk,
              j.jumlah_mahasiswa, j.kuota
       FROM jadwal j JOIN mata_kuliah mk ON mk.id = j.mata_kuliah_id
       WHERE j.tahun_ajaran = ? AND j.semester = ? AND j.hari IS NOT NULL`,
      [target.tahun_ajaran, target.semester]
    ),
    db.query('SELECT * FROM dosen'),
    db.query('SELECT * FROM ruangan'),
    db.query('SELECT id, dosen_id, hari, jam_mulai, jam_selesai, keterangan FROM constraint_dosen'),
    db.query('SELECT dosen_id, ruangan_id FROM dosen_ruangan'),
    db.query(
      `SELECT mata_kuliah_id, NULLIF(kelas, '') AS kelas FROM jadwal_terkunci WHERE tahun_ajaran = ? AND semester = ?`,
      [target.tahun_ajaran, target.semester]
    )
  ]);

  const ruanganDosen = new Map<number, number[]>();
  (dosenRuanganRows as Array<{ dosen_id: number; ruangan_id: number }>).forEach(r => {
    ruanganDosen.set(r.dosen_id, [...(ruanganDosen.get(r.dosen_id) || []), r.ruangan_id]);
  });
  const terkunci = new Set((terkunciRows as Array<{ mata_kuliah_id: number; kelas: string | null }>)
    .map(t => `${t.mata_kuliah_id}|${t.kelas ?? ''}`));

  const payload = {
    sesi_id: jadwalId,
    rencana: rencana ?? null,
    jadwal: (jadwalRows as Array<Record<string, any>>).map(j => ({ j, peserta: penentuPeserta({
      id: j.mata_kuliah_id, semester: j.semester, is_pilihan: j.is_pilihan, jumlah_mahasiswa: 0
    }) })).map(({ j, peserta }) => ({
      ...j,
      tipe: String(j.tipe || 'luring').toLowerCase(),
      // Sama seperti saat generate: MK wajib yang dibuka lebih awal diperlakukan seperti pilihan
      is_pilihan: Number(j.is_pilihan) || peserta?.mode === 'arus_cepat' ? 1 : 0,
      is_mkwu: Number(j.is_mkwu) ? 1 : 0,
      semester: Number(j.semester) || 0,
      jumlah_mahasiswa: Number(j.jumlah_mahasiswa) || 0,
      semester_arus_cepat: peserta?.semester_dihindari ?? null,
      terkunci: terkunci.has(`${j.mata_kuliah_id}|${j.kelas ?? ''}`)
    })),
    dosen: (dosenRows as Array<Record<string, any>>).map(d => ({
      ...d,
      id_dosen: String(d.id_dosen ?? ''),
      ruangan_ids: ruanganDosen.get(d.id) || []
    })),
    ruangan: ruanganRows,
    constraints: (constraintRows as Array<Record<string, any>>).map(c => ({
      ...c,
      jam_mulai: String(c.jam_mulai).slice(0, 5),
      jam_selesai: String(c.jam_selesai).slice(0, 5)
    })),
    toleransi_kapasitas: TOLERANSI_KAPASITAS
  };

  const url = (process.env.ORTOOLS_SERVICE_URL || DEFAULT_SERVICE_URL).replace(/\/solve\/?$/, '') + '/rencana-perubahan';
  try {
    const { data } = await axios.post<HasilRencana>(url, payload, { timeout: 60000 });
    return data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.code === 'ECONNREFUSED') {
      throw new GalatRencana('Service solver (python-ortools-service) belum dijalankan, sehingga rencana belum dapat diperiksa.', 503);
    }
    if (axios.isAxiosError(error) && error.response?.status === 404 && error.response.data?.detail === 'Not Found') {
      // Service masih versi lama yang belum memiliki endpoint /rencana-perubahan
      throw new GalatRencana('Service solver perlu di-restart (jalankan ulang app.py) agar fitur rencana pindah jadwal tersedia.', 503);
    }
    if (axios.isAxiosError(error) && error.response?.data?.detail) {
      const detail = error.response.data.detail;
      throw new GalatRencana(typeof detail === 'string' ? detail : JSON.stringify(detail), error.response.status);
    }
    throw error;
  }
}
