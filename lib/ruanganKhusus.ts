import { Dosen, Jadwal, MataKuliah, Ruangan } from './types';
import { butuhLab } from './pembagianKelas';

export type RuanganKhususDiabaikan = {
  dosen: string;
  nama: string;
  kelas: string | null;
  ruangan: string;
  alasan: string;
};

type RuanganDenganStatus = Ruangan & { is_aktif?: number | null };

/**
 * Sesi yang ditempatkan di luar ruangan khusus dosennya, beserta alasannya.
 * dosen.ruangan_ids harus berisi semua pilihan dosen, termasuk ruangan nonaktif.
 */
export function cariRuanganKhususDiabaikan(
  jadwalList: Jadwal[],
  dosenList: Dosen[],
  mataKuliahList: MataKuliah[],
  ruanganList: RuanganDenganStatus[],
  toleransi: number
): RuanganKhususDiabaikan[] {
  const dosenById = new Map(dosenList.map(d => [d.id, d]));
  const mkById = new Map(mataKuliahList.map(mk => [mk.id, mk]));
  const ruanganById = new Map(ruanganList.map(r => [r.id, r]));
  const hasil: RuanganKhususDiabaikan[] = [];

  for (const jadwal of jadwalList) {
    if (!jadwal.dosen_id || !jadwal.ruangan_id) continue;
    const dosen = dosenById.get(jadwal.dosen_id);
    const pilihan = dosen?.ruangan_ids || [];
    if (!dosen || pilihan.length === 0 || pilihan.includes(jadwal.ruangan_id)) continue;

    const mk = mkById.get(jadwal.mata_kuliah_id);
    const mahasiswa = Math.max(jadwal.jumlah_mahasiswa ?? 0, jadwal.kuota ?? 0);
    const alasan = pilihan.map(id => {
      const ruang = ruanganById.get(id);
      if (!ruang) return `ruangan #${id} tidak ditemukan`;
      if (ruang.is_aktif === 0) return `${ruang.nama} berstatus nonaktif`;
      if (ruang.kapasitas + toleransi < mahasiswa) {
        return `${ruang.nama} hanya menampung ${ruang.kapasitas} dari ${mahasiswa} mahasiswa`;
      }
      if (mk && (ruang.tipe === 'Lab') !== butuhLab(mk)) {
        return butuhLab(mk) ? `${ruang.nama} bukan laboratorium` : `${ruang.nama} bukan ruang kelas`;
      }
      return `${ruang.nama} tidak dapat dipakai`;
    });

    hasil.push({
      dosen: dosen.nama,
      nama: mk?.nama ?? `Mata kuliah #${jadwal.mata_kuliah_id}`,
      kelas: jadwal.kelas || null,
      ruangan: ruanganById.get(jadwal.ruangan_id)?.nama ?? '-',
      alasan: alasan.join(', ')
    });
  }
  return hasil;
}