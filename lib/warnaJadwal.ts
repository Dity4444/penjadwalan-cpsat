/**
 * Palet warna kartu mata kuliah, dipakai bersama oleh halaman Jadwal (kelas Tailwind) dan
 * export Excel (kode hex), sehingga warna setiap mata kuliah sama di keduanya.
 * Hex = warna Tailwind v3: bg = -50, border = -200, aksen (garis kiri) = -500, teks = -950.
 * Folder lib ikut dipindai Tailwind (tailwind.config.js), jadi kelas di bawah tidak terbuang.
 */
export interface ColorPalette {
  bg: string;
  border: string;
  borderL: string;
  text: string;
  hex: { bg: string; border: string; aksen: string; teks: string };
}

export const MK_PALETTES: ColorPalette[] = [
  { bg: 'bg-indigo-50', border: 'border-indigo-200', borderL: 'border-l-indigo-500', text: 'text-indigo-950', hex: { bg: 'EEF2FF', border: 'C7D2FE', aksen: '6366F1', teks: '1E1B4B' } },
  { bg: 'bg-emerald-50', border: 'border-emerald-200', borderL: 'border-l-emerald-500', text: 'text-emerald-950', hex: { bg: 'ECFDF5', border: 'A7F3D0', aksen: '10B981', teks: '022C22' } },
  { bg: 'bg-amber-50', border: 'border-amber-200', borderL: 'border-l-amber-500', text: 'text-amber-950', hex: { bg: 'FFFBEB', border: 'FDE68A', aksen: 'F59E0B', teks: '451A03' } },
  { bg: 'bg-purple-50', border: 'border-purple-200', borderL: 'border-l-purple-500', text: 'text-purple-950', hex: { bg: 'FAF5FF', border: 'E9D5FF', aksen: 'A855F7', teks: '3B0764' } },
  { bg: 'bg-rose-50', border: 'border-rose-200', borderL: 'border-l-rose-500', text: 'text-rose-950', hex: { bg: 'FFF1F2', border: 'FECDD3', aksen: 'F43F5E', teks: '4C0519' } },
  { bg: 'bg-sky-50', border: 'border-sky-200', borderL: 'border-l-sky-500', text: 'text-sky-950', hex: { bg: 'F0F9FF', border: 'BAE6FD', aksen: '0EA5E9', teks: '082F49' } },
  { bg: 'bg-teal-50', border: 'border-teal-200', borderL: 'border-l-teal-500', text: 'text-teal-950', hex: { bg: 'F0FDFA', border: '99F6E4', aksen: '14B8A6', teks: '042F2E' } },
  { bg: 'bg-orange-50', border: 'border-orange-200', borderL: 'border-l-orange-500', text: 'text-orange-950', hex: { bg: 'FFF7ED', border: 'FED7AA', aksen: 'F97316', teks: '431407' } },
  { bg: 'bg-cyan-50', border: 'border-cyan-200', borderL: 'border-l-cyan-500', text: 'text-cyan-950', hex: { bg: 'ECFEFF', border: 'A5F3FC', aksen: '06B6D4', teks: '083344' } },
  { bg: 'bg-pink-50', border: 'border-pink-200', borderL: 'border-l-pink-500', text: 'text-pink-950', hex: { bg: 'FDF2F8', border: 'FBCFE8', aksen: 'EC4899', teks: '500724' } },
  { bg: 'bg-lime-50', border: 'border-lime-200', borderL: 'border-l-lime-500', text: 'text-lime-950', hex: { bg: 'F7FEE7', border: 'D9F99D', aksen: '84CC16', teks: '1A2E05' } },
  { bg: 'bg-violet-50', border: 'border-violet-200', borderL: 'border-l-violet-500', text: 'text-violet-950', hex: { bg: 'F5F3FF', border: 'DDD6FE', aksen: '8B5CF6', teks: '2E1065' } },
  { bg: 'bg-fuchsia-50', border: 'border-fuchsia-200', borderL: 'border-l-fuchsia-500', text: 'text-fuchsia-950', hex: { bg: 'FDF4FF', border: 'F5D0FE', aksen: 'D946EF', teks: '4A044E' } },
  { bg: 'bg-blue-50', border: 'border-blue-200', borderL: 'border-l-blue-500', text: 'text-blue-950', hex: { bg: 'EFF6FF', border: 'BFDBFE', aksen: '3B82F6', teks: '172554' } },
  { bg: 'bg-yellow-50', border: 'border-yellow-200', borderL: 'border-l-yellow-500', text: 'text-yellow-950', hex: { bg: 'FEFCE8', border: 'FEF08A', aksen: 'EAB308', teks: '422006' } },
  { bg: 'bg-green-50', border: 'border-green-200', borderL: 'border-l-green-500', text: 'text-green-950', hex: { bg: 'F0FDF4', border: 'BBF7D0', aksen: '22C55E', teks: '052E16' } },
];

/** Badge tipe perkuliahan: kelas Tailwind dan warna teks hex (-800) untuk Excel. */
export const TIPE_WARNA: Record<string, { kelas: string; hex: string; label: string }> = {
  luring: { kelas: 'bg-emerald-100 text-emerald-800 border border-emerald-200', hex: '065F46', label: 'Luring' },
  daring: { kelas: 'bg-blue-100 text-blue-800 border border-blue-200', hex: '1E40AF', label: 'Daring' },
  bauran: { kelas: 'bg-amber-100 text-amber-800 border border-amber-200', hex: '92400E', label: 'Bauran' },
};

export const tipeWarna = (tipe: string) => TIPE_WARNA[tipe] || TIPE_WARNA.luring;

/** Kunci warna sebuah mata kuliah: kode, atau nama bila kode kosong. */
export const kunciWarna = (kode?: string | null, nama?: string | null) => (kode || nama || '').trim();

export function getFallbackColor(identifier: string): ColorPalette {
  if (!identifier) return MK_PALETTES[0];
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = (hash << 5) - hash + identifier.charCodeAt(i);
    hash |= 0;
  }
  return MK_PALETTES[Math.abs(hash) % MK_PALETTES.length];
}

/** Warna per mata kuliah: kunci unik diurutkan, lalu diberi palet bergiliran. */
export function petaWarna(kunci: string[]): Map<string, ColorPalette> {
  const map = new Map<string, ColorPalette>();
  Array.from(new Set(kunci.filter(Boolean))).sort().forEach((k, i) => map.set(k, MK_PALETTES[i % MK_PALETTES.length]));
  return map;
}
