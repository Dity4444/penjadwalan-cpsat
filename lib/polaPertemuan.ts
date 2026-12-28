/** Pola pertemuan mingguan: bobot SKS tiap pertemuan, mis. "3+2". Aturannya sama dengan pola_sesi() di app.py. */

// Pola bawaan bila tidak diisi pengguna. SKS lain berupa satu pertemuan.
const POLA_BAWAAN: Record<number, number[]> = { 6: [3, 3], 5: [3, 2] };
// Blok slot terpanjang tanpa jeda istirahat
const MAKS_SLOT_PERTEMUAN = 6;

type SumberPola = { sks: number; pola_pertemuan?: string | null };

export function polaSesi({ sks, pola_pertemuan }: SumberPola): number[] {
  if (!pola_pertemuan) return POLA_BAWAAN[sks] || [sks];
  return pola_pertemuan.split('+').map(Number);
}

/** Rapikan masukan pengguna menjadi "3+2"; null berarti memakai pola bawaan. */
export function rapikanPola(nilai: unknown): string | null {
  const teks = String(nilai ?? '').replace(/\s+/g, '');
  return teks === '' ? null : teks;
}

/** Pesan kesalahan bila pola tidak cocok dengan SKS, atau null bila sah. */
export function galatPola(sks: number, pola: string | null): string | null {
  if (!pola) return null;
  const bobot = pola.split('+');
  const sah = bobot.every(b => /^\d+$/.test(b) && Number(b) >= 1 && Number(b) <= MAKS_SLOT_PERTEMUAN);
  if (!sah) return 'Pola pertemuan ditulis sebagai bobot SKS tiap pertemuan, misalnya 2+2 atau 3+2.';
  const jumlah = bobot.reduce((n, b) => n + Number(b), 0);
  return jumlah === Number(sks) ? null : `Pola pertemuan ${pola} berjumlah ${jumlah} SKS, sedangkan mata kuliah ini ${sks} SKS.`;
}
