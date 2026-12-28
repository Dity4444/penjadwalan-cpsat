import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { PesertaPeriode } from '@/lib/pesertaPeriode';

/**
 * Sinkronisasi data Mata Kuliah ke Set Jadwal: MK yang punya semester tetap pada suatu periode (MK wajib
 * dan MK Rekap, termasuk arus cepat) dibuka otomatis, kecuali yang ditutup sendiri di Set Jadwal.
 * MK pilihan umum tetap dibuka secara manual.
 */
export const dibukaOtomatis = (peserta: PesertaPeriode | null) => peserta !== null && peserta.mode !== 'umum';

/** MK yang sengaja ditutup di Set Jadwal pada satu periode. */
export async function ambilDitutup(db: Pool | PoolConnection, semesterAkademikId?: number): Promise<Set<number>> {
  if (!semesterAkademikId) return new Set();
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT mata_kuliah_id FROM mk_penawaran_ditutup WHERE semester_akademik_id = ?', [semesterAkademikId]
  );
  return new Set(rows.map(r => Number(r.mata_kuliah_id)));
}