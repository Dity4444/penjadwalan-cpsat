import { MataKuliah, Ruangan } from './types';
import { KAPASITAS_DARING_MAX } from './rekapMkPilihan';
import { polaSesi } from './polaPertemuan';

/**
 * Kelebihan mahasiswa yang masih boleh di atas kapasitas ruangan (C11).
 * 0 = kelas harus muat di kapasitas ruangan sebenarnya (bawaan). Atur lewat env TOLERANSI_KAPASITAS.
 */
export const TOLERANSI_KAPASITAS = (() => {
  const nilai = Number(process.env.TOLERANSI_KAPASITAS ?? 0);
  return Number.isInteger(nilai) && nilai >= 0 ? nilai : 0;
})();

// Panjang blok slot tanpa jeda per minggu: Senin, Rabu, Kamis (6+3+3) dan Jumat (5+2+3).
const BLOK_SLOT = [6, 3, 3, 6, 3, 3, 6, 3, 3, 5, 2, 3];

// Bagian waktu ruang yang direncanakan terisi; sisanya ruang gerak bagi constraint lain.
const BATAS_BEBAN_RUANG = 0.8;

function getKelasLabel(index: number): string {
  let label = '';
  let current = index + 1;

  while (current > 0) {
    const mod = (current - 1) % 26;
    label = String.fromCharCode(65 + mod) + label;
    current = Math.floor((current - 1) / 26);
  }

  return label;
}

/** Kuota per kelas yang ditentukan pengguna, atau null bila pembagian kelas otomatis. */
export function kuotaMk(mk: MataKuliah): number | null {
  const kuota = Number(mk.kuota_kelas);
  return Number.isInteger(kuota) && kuota > 0 ? kuota : null;
}

/** Bagi mahasiswa satu mata kuliah serata mungkin ke kelas berukuran maksimal `maks`. */
function bagiMataKuliah(mkAwal: MataKuliah, maks: number): MataKuliah[] {
  const mk = { ...mkAwal, kuota: kuotaMk(mkAwal) };
  if (mk.jumlah_mahasiswa <= 0 || maks <= 0) return [mk];
  const jumlahKelas = Math.ceil(mk.jumlah_mahasiswa / maks);
  if (jumlahKelas === 1) return [mk];

  let sisa = mk.jumlah_mahasiswa;
  return Array.from({ length: jumlahKelas }, (_, i) => {
    const isi = Math.ceil(sisa / (jumlahKelas - i));
    sisa -= isi;
    return { ...mk, jumlah_mahasiswa: isi, kelas: getKelasLabel(i) };
  });
}

/** Bagian waktu mingguan satu ruang yang dipakai satu kelas. */
function bebanRuang(mk: MataKuliah): number {
  return polaSesi(mk).reduce((beban, durasi) => {
    const sesiMaks = BLOK_SLOT.reduce((n, blok) => n + Math.floor(blok / durasi), 0);
    return beban + (sesiMaks > 0 ? 1 / sesiMaks : Infinity);
  }, 0);
}

/** Kursi yang dibutuhkan satu kelas: kuota pengguna bila ada, minimal jumlah mahasiswanya. */
const kursi = (k: MataKuliah) => Math.max(k.jumlah_mahasiswa, k.kuota || 0);

/** Beban tertinggi (0–1, >1 = mustahil) di antara semua ambang ukuran kelas. */
function bebanTertinggi(kelas: MataKuliah[], ruangan: Ruangan[], toleransi: number): number {
  const ukuran = Array.from(new Set(kelas.map(kursi)));
  return ukuran.reduce((maks, u) => {
    const muat = ruangan.filter(r => r.kapasitas + toleransi >= u).length;
    const butuh = kelas
      .filter(k => kursi(k) >= u)
      .reduce((n, k) => n + bebanRuang(k), 0);
    return Math.max(maks, muat > 0 ? butuh / muat : Infinity);
  }, 0);
}

/**
 * Cari ukuran kelas terbesar yang masih dapat ditampung ruangan sejenis. Jika kelas besar
 * hanya muat di sedikit ruang sehingga ruang itu jenuh, kelas dibagi ulang lebih kecil.
 */
function ukuranKelasMaks(mataKuliah: MataKuliah[], ruangan: Ruangan[], toleransi: number): number {
  const kapasitas = Array.from(new Set(ruangan.map(r => r.kapasitas))).sort((a, b) => b - a);
  let terbaik = { maks: 0, beban: Infinity };

  for (const maks of kapasitas) {
    // MK dengan kuota dari pengguna tetap memakai kuotanya, tetapi ikut dihitung sebagai beban ruang
    const beban = bebanTertinggi(mataKuliah.flatMap(mk => bagiMataKuliah(mk, kuotaMk(mk) ?? maks)), ruangan, toleransi);
    if (beban <= BATAS_BEBAN_RUANG) return maks;
    if (beban < terbaik.beban) terbaik = { maks, beban };
  }
  return terbaik.maks;
}

/**
 * Kuota pengguna yang tidak muat di ruang diturunkan ke kapasitas ruang berikutnya, sehingga kelasnya dibagi lagi:
 * - kuota melebihi ruang terbesar yang sejenis; atau
 * - ruang sebesar itu terlalu sedikit untuk menampung semua kelas dalam satu minggu (beban lebih dari 100%).
 */
function sesuaikanKuota(mataKuliah: MataKuliah[], ruangan: Ruangan[], toleransi: number): MataKuliah[] {
  const kapasitas = Array.from(new Set(ruangan.map(r => r.kapasitas))).sort((a, b) => b - a);
  if (kapasitas.length === 0) return mataKuliah;
  const batasi = (mk: MataKuliah, maks: number) => ({ ...mk, kuota_kelas: Math.min(kuotaMk(mk) ?? maks, maks) });
  const awal = mataKuliah.map(mk => (kuotaMk(mk) ? batasi(mk, kapasitas[0]) : mk));

  const kelebihan = (daftar: MataKuliah[]) => {
    const maks = ukuranKelasMaks(daftar, ruangan, toleransi);
    return bebanTertinggi(daftar.flatMap(mk => bagiMataKuliah(mk, kuotaMk(mk) ?? maks)), ruangan, toleransi) > 1;
  };
  let hasil = awal;
  while (kelebihan(hasil)) {
    const terbesar = Math.max(...hasil.map(mk => kuotaMk(mk) ?? 0));
    const berikutnya = kapasitas.find(k => k < terbesar);
    // Tetap tidak cukup walaupun semua kuota diturunkan: pakai kuota semula, sesi yang tidak muat dilaporkan solver
    if (!berikutnya) return awal;
    const i = hasil.findIndex(mk => kuotaMk(mk) === terbesar);
    hasil = hasil.map((mk, n) => (n === i ? batasi(mk, berikutnya) : mk));
  }
  return hasil;
}

export function butuhLab(mk: MataKuliah): boolean {
  if (mk.tipe_ruangan) return mk.tipe_ruangan.toLowerCase() === 'lab';
  return /praktikum|lab/i.test(`${mk.nama} ${mk.kode}`);
}

/** Daftar mata kuliah yang sama dengan kuota yang sudah disesuaikan agar muat di ruang (daring tidak berubah). */
function kuotaYangMuat(mataKuliah: MataKuliah[], ruangan: Ruangan[], toleransi: number): MataKuliah[] {
  const fisik = mataKuliah.filter(mk => mk.tipe !== 'daring');
  const sesuai = new Map([
    ...sesuaikanKuota(fisik.filter(butuhLab), ruangan.filter(r => r.tipe === 'Lab'), toleransi),
    ...sesuaikanKuota(fisik.filter(mk => !butuhLab(mk)), ruangan.filter(r => r.tipe !== 'Lab'), toleransi)
  ].map(mk => [mk.id, mk]));
  return mataKuliah.map(mk => sesuai.get(mk.id) ?? mk);
}

/**
 * Bagi mata kuliah menjadi kelas paralel:
 * - daring: maksimal KAPASITAS_DARING_MAX, tanpa ruang;
 * - luring dan bauran: mengikuti kapasitas ruang dengan jenis yang dibutuhkan (Lab atau Kelas);
 * - mata kuliah yang kuotanya ditentukan pengguna memakai kuota itu, dan dibagi lagi bila tidak muat di ruang.
 */
export function bagiKelasParalel(
  mataKuliahAwal: MataKuliah[],
  ruangan: Ruangan[],
  toleransi: number = TOLERANSI_KAPASITAS
): MataKuliah[] {
  const mataKuliah = kuotaYangMuat(mataKuliahAwal, ruangan, toleransi);
  const fisik = mataKuliah.filter(mk => mk.tipe !== 'daring');
  const maksLab = ukuranKelasMaks(fisik.filter(butuhLab), ruangan.filter(r => r.tipe === 'Lab'), toleransi);
  const maksKelas = ukuranKelasMaks(
    fisik.filter(mk => !butuhLab(mk)),
    ruangan.filter(r => r.tipe !== 'Lab'),
    toleransi
  );

  return mataKuliah.flatMap(mk =>
    bagiMataKuliah(mk, kuotaMk(mk) ?? (mk.tipe === 'daring' ? KAPASITAS_DARING_MAX : butuhLab(mk) ? maksLab : maksKelas))
  );
}

/** MK paket: mata kuliah wajib (termasuk MKWU) yang sudah ditetapkan prodi pada semester tertentu. */
export function isMkPaket(mk: MataKuliah): boolean {
  return !Number(mk.is_pilihan) && Number(mk.semester) > 0;
}

/** Bagi satu mata kuliah menjadi tepat `jumlahKelas` kelas berlabel A, B, C, ... dengan isi serata mungkin. */
function bagiRata(mk: MataKuliah, jumlahKelas: number): MataKuliah[] {
  const paket = (label: string) => `S${mk.semester}${label ? '-' + label : ''}`;
  if (jumlahKelas <= 1 || mk.jumlah_mahasiswa <= 1) {
    return [{ ...mk, kelas_paket: paket('') }];
  }
  let sisa = mk.jumlah_mahasiswa;
  return Array.from({ length: jumlahKelas }, (_, i) => {
    const isi = Math.ceil(sisa / (jumlahKelas - i));
    sisa -= isi;
    const label = getKelasLabel(i);
    return { ...mk, jumlah_mahasiswa: isi, kelas: label, kelas_paket: paket(label) };
  });
}

/** Kuota pengguna yang diturunkan karena tidak muat di ruang. */
export type KuotaDisesuaikan = { kode: string; nama: string; kuota: number; menjadi: number; jumlah_kelas: number };

export type RingkasanKelasPaket = { semester: number; jumlah_kelas: number; jumlah_mahasiswa: number; penentu: string };

/**
 * Pembagian kelas dengan kelas paket.
 * - MK paket satu semester memakai jumlah kelas yang SAMA, sehingga kelas A di semua MK paket
 *   semester itu berisi kelompok mahasiswa yang sama (dasar constraint C12).
 * - Jumlah kelas = jumlah terbesar yang dibutuhkan MK paket di semester itu, mengikuti jumlah
 *   mahasiswa angkatan dan kapasitas ruang sejenis (Lab/Kelas) atau batas kelas daring.
 * - MK dengan kuota dari pengguna memakai jumlah kelas sesuai kuotanya dan tidak mengubah jumlah kelas MK lain.
 *   Bila jumlah kelasnya berbeda, solver menganggap kelas yang bagian mahasiswanya beririsan sebagai satu kelompok.
 * - MK pilihan dibagi seperti sebelumnya (bagiKelasParalel).
 */
export function bagiKelasDenganPaket(
  mataKuliahAwal: MataKuliah[],
  ruangan: Ruangan[],
  toleransi: number = TOLERANSI_KAPASITAS
): { kelas: MataKuliah[]; ringkasan: RingkasanKelasPaket[]; kuotaDisesuaikan: KuotaDisesuaikan[] } {
  const mataKuliah = kuotaYangMuat(mataKuliahAwal, ruangan, toleransi);
  const awal = bagiKelasParalel(mataKuliah, ruangan, toleransi);
  const jumlahPerMk = new Map<number, number>();
  awal.forEach(k => jumlahPerMk.set(k.id, (jumlahPerMk.get(k.id) || 0) + 1));

  const kunci = (mk: MataKuliah) => mk.semester;
  const perSemester = new Map<number, RingkasanKelasPaket>();
  mataKuliah.filter(mk => isMkPaket(mk) && !kuotaMk(mk)).forEach(mk => {
    const n = jumlahPerMk.get(mk.id) || 1;
    const r = perSemester.get(kunci(mk));
    if (!r || n > r.jumlah_kelas) {
      perSemester.set(kunci(mk), {
        semester: mk.semester,
        jumlah_kelas: n,
        jumlah_mahasiswa: Math.max(mk.jumlah_mahasiswa, r?.jumlah_mahasiswa || 0),
        penentu: `${mk.kode} ${mk.nama}`
      });
    } else if (mk.jumlah_mahasiswa > r.jumlah_mahasiswa) {
      r.jumlah_mahasiswa = mk.jumlah_mahasiswa;
    }
  });

  const kelas = mataKuliah.flatMap(mk =>
    isMkPaket(mk)
      ? bagiRata({ ...mk, kuota: kuotaMk(mk) }, kuotaMk(mk) ? jumlahPerMk.get(mk.id) || 1 : perSemester.get(kunci(mk))?.jumlah_kelas || 1)
      : awal.filter(k => k.id === mk.id)
  );
  const ringkasan = Array.from(perSemester.values()).sort((a, b) => a.semester - b.semester);
  const kuotaDisesuaikan = mataKuliahAwal.flatMap((mk, i) => {
    const kuota = kuotaMk(mk), menjadi = kuotaMk(mataKuliah[i]);
    return kuota && menjadi && menjadi < kuota
      ? [{ kode: mk.kode, nama: mk.nama, kuota, menjadi, jumlah_kelas: jumlahPerMk.get(mk.id) || 1 }]
      : [];
  });
  return { kelas, ringkasan, kuotaDisesuaikan };
}
