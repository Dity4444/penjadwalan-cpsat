/**
 * Preferensi waktu mengajar dosen (soft constraint): rentang jam yang diutamakan solver.
 * Tiap rentang berisi 3 slot kuliah 50 menit dan mengikuti jam istirahat kampus, sehingga
 * keempatnya menutup seluruh slot tanpa celah. Harus sama dengan RENTANG_PREFERENSI di app.py.
 * Disimpan di dosen.preferensi_waktu sebagai daftar kode dipisah koma; kosong = fleksibel.
 */
export const PREFERENSI_WAKTU = [
  { kode: 'pagi1', label: 'Pagi 1', mulai: '07:00', selesai: '09:30' },
  { kode: 'pagi2', label: 'Pagi 2', mulai: '09:30', selesai: '12:00' },
  { kode: 'siang', label: 'Siang', mulai: '12:30', selesai: '15:00' },
  { kode: 'sore', label: 'Sore', mulai: '15:30', selesai: '18:00' }
] as const;

export type KodePreferensi = (typeof PREFERENSI_WAKTU)[number]['kode'];

const SEMUA_KODE: readonly string[] = PREFERENSI_WAKTU.map(p => p.kode);

/** Baca nilai tersimpan menjadi daftar kode yang sah, berurutan. Kosong berarti fleksibel. */
export function bacaPreferensi(nilai: unknown): KodePreferensi[] {
  const dipilih = new Set(String(nilai ?? '').split(',').map(s => s.trim()));
  return PREFERENSI_WAKTU.filter(p => dipilih.has(p.kode)).map(p => p.kode);
}

/**
 * Nilai untuk disimpan: null bila fleksibel. Mencentang semua rentang sama artinya dengan fleksibel,
 * sehingga juga disimpan sebagai null.
 */
export function simpanPreferensi(nilai: unknown): string | null {
  const kode = Array.isArray(nilai) ? bacaPreferensi(nilai.join(',')) : bacaPreferensi(nilai);
  return kode.length === 0 || kode.length === SEMUA_KODE.length ? null : kode.join(',');
}

/** Teks ringkas untuk tabel, mis. "Pagi 1 (07.00-09.30), Sore (15.30-18.00)" atau "Fleksibel". */
export function teksPreferensi(nilai: unknown): string {
  const kode = bacaPreferensi(nilai);
  if (kode.length === 0) return 'Fleksibel';
  return PREFERENSI_WAKTU.filter(p => kode.includes(p.kode))
    .map(p => `${p.label} (${p.mulai.replace(':', '.')}-${p.selesai.replace(':', '.')})`)
    .join(', ');
}
