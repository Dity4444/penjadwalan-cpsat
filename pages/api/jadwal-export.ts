import type { NextApiRequest, NextApiResponse } from 'next';
import ExcelJS from 'exceljs';
import pool from '@/lib/db';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import { kirimExcel } from '@/lib/templateExcel';
import { type ColorPalette, getFallbackColor, kunciWarna, petaWarna, tipeWarna } from '@/lib/warnaJadwal';

type Baris = {
  kode: string; nama: string; sks: number; tipe: string; semester_mk: number; is_mkwu: number;
  kelas: string | null; dosen: string | null; id_dosen: string | null; ruang: string | null;
  hari: string | null; jam_mulai: string | null; jam_selesai: string | null; kuota: number | null; jumlah_mahasiswa: number | null;
};

const KOLOM: Array<[string, number]> = [
  ['No', 6], ['Kode Mata Kuliah', 18], ['Nama Mata Kuliah', 42], ['Semester', 10], ['SKS Mata Kuliah', 12],
  ['Kelas', 8], ['Pertemuan', 11], ['SKS Pertemuan', 12], ['Tipe', 10], ['Dosen', 34], ['ID Dosen', 16], ['Ruang', 24],
  ['Hari', 10], ['Jam Mulai', 11], ['Jam Selesai', 12], ['Kuota', 9], ['Jumlah Mahasiswa', 12]
];
const SLOT_MENIT = 50;
const menit = (jam: string) => Number(jam.slice(0, 2)) * 60 + Number(jam.slice(3, 5));

// Sama dengan grid halaman Jadwal (pages/jadwal.tsx): 12 slot resmi, kolom = ruangan, Daring di kolom terakhir
const SLOT_KULIAH = [
  ['07:00', '07:50'], ['07:50', '08:40'], ['08:40', '09:30'], ['09:30', '10:20'], ['10:20', '11:10'], ['11:10', '12:00'],
  ['12:30', '13:20'], ['13:20', '14:10'], ['14:10', '15:00'], ['15:30', '16:20'], ['16:20', '17:10'], ['17:10', '18:00']
];
const HARI_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const DARING = 'Daring (Online)';
const BARIS_JUDUL = 3; // judul, keterangan, header ruangan
const BIRU = 'FF1E3A8A';
const argb = (hex: string) => `FF${hex}`;
const tipis = (hex: string): Partial<ExcelJS.Border> => ({ style: 'thin', color: { argb: argb(hex) } });
const kotak = (hex: string): Partial<ExcelJS.Borders> => ({ top: tipis(hex), left: tipis(hex), bottom: tipis(hex), right: tipis(hex) });

/**
 * Bagi sesi satu kolom ruangan ke beberapa lajur agar sesi yang waktunya tumpang tindih tidak menimpa sel
 * yang sama. Kolom ruangan fisik selalu satu lajur (tidak ada bentrok ruangan); kolom Daring bisa lebih.
 */
function bagiLajur(sesi: Baris[]): Baris[][] {
  const lajur: Baris[][] = [];
  [...sesi].sort((a, b) => menit(a.jam_mulai!) - menit(b.jam_mulai!)).forEach(s => {
    const kosong = lajur.find(l => menit(l[l.length - 1].jam_selesai!) <= menit(s.jam_mulai!));
    if (kosong) kosong.push(s);
    else lajur.push([s]);
  });
  return lajur.length ? lajur : [[]];
}

/** Satu sheet per hari, meniru tampilan grid halaman Jadwal. */
function sheetHari(workbook: ExcelJS.Workbook, hari: string, data: Baris[], warna: Map<string, ColorPalette>, periode: string) {
  const sesiHari = data.filter(j => j.hari === hari && j.jam_mulai && j.jam_selesai);
  const ruangFisik = Array.from(new Set(sesiHari.filter(j => j.ruang).map(j => j.ruang!))).sort();
  const ruangan = [...ruangFisik, ...(sesiHari.some(j => !j.ruang) ? [DARING] : [])];
  const kolom = ruangan.flatMap(r => bagiLajur(sesiHari.filter(j => (r === DARING ? !j.ruang : j.ruang === r)))
    .map((sesi, i, semua) => ({ ruang: r, sesi, pertama: i === 0, lebar: semua.length })));
  const jumlahKolom = kolom.length + 1;

  const sheet = workbook.addWorksheet(hari, {
    views: [{ state: 'frozen', xSplit: 1, ySplit: BARIS_JUDUL, showGridLines: false }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${BARIS_JUDUL}:${BARIS_JUDUL}` }
  });
  sheet.columns = [{ width: 15 }, ...kolom.map(() => ({ width: 30 }))];

  // Judul dan keterangan
  sheet.mergeCells(1, 1, 1, jumlahKolom);
  sheet.getCell(1, 1).value = `Jadwal Perkuliahan Hari ${hari}`;
  sheet.getCell(1, 1).font = { name: 'Calibri', size: 14, bold: true, color: { argb: BIRU } };
  sheet.getRow(1).height = 24;
  sheet.mergeCells(2, 1, 2, jumlahKolom);
  const abu = { size: 9, color: { argb: 'FF4B5563' } };
  sheet.getCell(2, 1).value = {
    richText: [
      { text: `${periode}   |   Tipe: `, font: abu },
      ...['luring', 'daring', 'bauran'].map(t => (
        { text: `■ ${tipeWarna(t).label}  `, font: { size: 9, bold: true, color: { argb: argb(tipeWarna(t).hex) } } }
      )),
      { text: '  |   Istirahat 12:00–12:30 & 15:00–15:30 (Jumat 11:30–13:00)   |   1 baris = 50 menit (1 SKS)', font: abu }
    ]
  };
  sheet.getRow(2).height = 18;

  // Header: Jam + ruangan (lajur Daring digabung di bawah satu judul)
  const gayaKepala = (cell: ExcelJS.Cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF374151' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = kotak('D1D5DB');
  };
  const header = sheet.getRow(BARIS_JUDUL);
  header.height = 26;
  header.getCell(1).value = 'Jam';
  gayaKepala(header.getCell(1));
  kolom.forEach((k, i) => {
    gayaKepala(header.getCell(i + 2));
    if (k.pertama) {
      header.getCell(i + 2).value = k.ruang;
      if (k.lebar > 1) sheet.mergeCells(BARIS_JUDUL, i + 2, BARIS_JUDUL, i + 1 + k.lebar);
    }
  });

  // Kolom jam dan sel kosong
  SLOT_KULIAH.forEach(([mulai, selesai], s) => {
    const row = sheet.getRow(BARIS_JUDUL + 1 + s);
    row.height = 46;
    row.getCell(1).value = `${mulai} - ${selesai}`;
    gayaKepala(row.getCell(1));
    row.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1F2937' } };
    for (let c = 2; c <= jumlahKolom; c++) row.getCell(c).border = kotak('E5E7EB');
  });

  // Jumat: baris jam salat (slot 11:10 dan 12:30) diarsir seperti di halaman
  if (hari === 'Jumat') {
    const awal = BARIS_JUDUL + 1 + SLOT_KULIAH.findIndex(([m]) => m === '11:10');
    for (let r = awal; r <= awal + 1; r++) {
      for (let c = 2; c <= jumlahKolom; c++) sheet.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
    }
    const bebas = sesiHari.every(j => !(menit(j.jam_mulai!) < menit('13:20') && menit(j.jam_selesai!) > menit('11:10')));
    if (bebas && jumlahKolom > 1) {
      sheet.mergeCells(awal, 2, awal + 1, jumlahKolom);
      const cell = sheet.getCell(awal, 2);
      cell.value = 'Istirahat Sholat Jumat (11:30–13:00)';
      cell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF9CA3AF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    }
  }

  // Kartu mata kuliah: sel digabung sepanjang durasinya, berwarna sesuai palet mata kuliah
  kolom.forEach((k, i) => {
    k.sesi.forEach(j => {
      const awal = SLOT_KULIAH.findIndex(([m]) => m === j.jam_mulai);
      const akhir = SLOT_KULIAH.findIndex(([, s]) => s === j.jam_selesai);
      if (awal === -1) return;
      const barisAwal = BARIS_JUDUL + 1 + awal;
      const barisAkhir = BARIS_JUDUL + 1 + (akhir >= awal ? akhir : awal);
      if (barisAkhir > barisAwal) sheet.mergeCells(barisAwal, i + 2, barisAkhir, i + 2);

      const key = kunciWarna(j.kode, j.nama);
      const w = (warna.get(key) || getFallbackColor(key)).hex;
      const tipe = tipeWarna(j.tipe);
      const sks = Math.round((menit(j.jam_selesai!) - menit(j.jam_mulai!)) / SLOT_MENIT);
      const dosen: ExcelJS.RichText = j.dosen
        ? { text: j.dosen, font: { size: 9, color: { argb: 'FF4B5563' } } }
        : Number(j.is_mkwu)
          ? { text: 'Ditentukan universitas', font: { size: 9, italic: true, color: { argb: 'FF6B7280' } } }
          : { text: '— Belum memiliki dosen pengajar', font: { size: 9, italic: true, color: { argb: 'FFF87171' } } };

      const cell = sheet.getCell(barisAwal, i + 2);
      cell.value = {
        richText: [
          { text: `${j.nama}${j.kelas ? ` — ${j.kelas}` : ''}\n`, font: { size: 10, bold: true, color: { argb: argb(w.teks) } } },
          { ...dosen, text: `${dosen.text}\n` },
          { text: tipe.label, font: { size: 9, bold: true, color: { argb: argb(tipe.hex) } } },
          { text: `  ·  ${sks} SKS  ·  ${j.jam_mulai}–${j.jam_selesai}`, font: { size: 9, color: { argb: 'FF6B7280' } } }
        ]
      };
      cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
      // Garis tepi sel gabungan diambil dari tiap sel di dalamnya, jadi dipasang di semua baris kartu
      for (let b = barisAwal; b <= barisAkhir; b++) {
        const bagian = sheet.getCell(b, i + 2);
        bagian.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(w.bg) } };
        bagian.border = {
          left: { style: 'thick', color: { argb: argb(w.aksen) } },
          right: tipis(w.border),
          ...(b === barisAwal ? { top: tipis(w.border) } : {}),
          ...(b === barisAkhir ? { bottom: tipis(w.border) } : {})
        };
      }
    });
  });

  // Daftar mata kuliah pada hari ini, sama seperti referensi warna di halaman
  const mkHari = new Map<string, Baris>();
  sesiHari.forEach(j => {
    const k = kunciWarna(j.kode, j.nama);
    if (k && !mkHari.has(k)) mkHari.set(k, j);
  });
  let r = BARIS_JUDUL + SLOT_KULIAH.length + 2;
  sheet.getCell(r, 1).value = `Mata Kuliah pada Hari ${hari} (${mkHari.size}):`;
  sheet.getCell(r, 1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF4B5563' } };
  const lebarDaftar = Math.min(3, Math.max(1, jumlahKolom - 1));
  Array.from(mkHari.entries()).forEach(([key, j]) => {
    r++;
    const w = (warna.get(key) || getFallbackColor(key)).hex;
    if (lebarDaftar > 1) sheet.mergeCells(r, 2, r, 1 + lebarDaftar);
    const cell = sheet.getCell(r, 2);
    cell.value = {
      richText: [
        { text: j.nama, font: { size: 10, bold: true, color: { argb: argb(w.teks) } } },
        { text: j.kode ? `  (${j.kode})` : '', font: { size: 9, color: { argb: argb(w.teks) } } }
      ]
    };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(w.bg) } };
    cell.border = { ...kotak(w.border), left: { style: 'thick', color: { argb: argb(w.aksen) } } };
    cell.alignment = { vertical: 'middle' };
  });
}

/** Sheet daftar seluruh sesi (format sebelumnya), untuk bahan input ke UII Gateway. */
function sheetDaftar(workbook: ExcelJS.Workbook, data: Baris[]) {
  const sheet = workbook.addWorksheet('Daftar Jadwal', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = KOLOM.map(([header, width]) => ({ header, width }));
  data.forEach((j, i) => {
    // Label kelas di database: "A - Sesi 2" (kelas paralel dan pertemuan), "Sesi 2" (kelas tunggal), "A", atau kosong
    const [, kelas, sesi] = (j.kelas || '').match(/^(.*?)(?: - )?(?:Sesi (\d+))?$/) || [];
    sheet.addRow([
      i + 1, j.kode, j.nama, j.semester_mk > 0 ? j.semester_mk : 'Pilihan', j.sks,
      kelas || 'A', Number(sesi || 1),
      j.jam_mulai && j.jam_selesai ? (menit(j.jam_selesai) - menit(j.jam_mulai)) / SLOT_MENIT : null,
      j.tipe.charAt(0).toUpperCase() + j.tipe.slice(1),
      j.dosen || (Number(j.is_mkwu) ? 'Ditentukan universitas' : 'Belum ditugaskan'), j.id_dosen,
      j.ruang || 'Daring', j.hari, j.jam_mulai, j.jam_selesai, j.kuota ?? j.jumlah_mahasiswa, j.jumlah_mahasiswa
    ]);
  });
  sheet.getRow(1).eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BIRU } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: KOLOM.length } };
}

/** Unduh jadwal satu periode: satu sheet per hari (seperti halaman Jadwal) dan sheet daftar untuk UII Gateway. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const tahunAjaran = String(req.query.tahun_ajaran || '');
  const semester = String(req.query.semester || '');
  if (!/^\d{4}\/\d{4}$/.test(tahunAjaran) || !['Ganjil', 'Genap'].includes(semester)) {
    return res.status(400).json({ error: 'Tahun ajaran (YYYY/YYYY) dan semester (Ganjil/Genap) wajib diisi.' });
  }

  try {
    await pastikanSkemaPaket(pool);
    const [rows] = await pool.query(
      `SELECT mk.kode, mk.nama, mk.sks, mk.tipe, mk.semester AS semester_mk, mk.is_mkwu, j.kelas,
              d.nama AS dosen, d.id_dosen, r.nama AS ruang, j.hari,
              TIME_FORMAT(j.jam_mulai, '%H:%i') AS jam_mulai, TIME_FORMAT(j.jam_selesai, '%H:%i') AS jam_selesai,
              j.kuota, j.jumlah_mahasiswa
       FROM jadwal j
       JOIN mata_kuliah mk ON mk.id = j.mata_kuliah_id
       LEFT JOIN dosen d ON d.id = j.dosen_id
       LEFT JOIN ruangan r ON r.id = j.ruangan_id
       WHERE j.tahun_ajaran = ? AND j.semester = ?
       ORDER BY mk.kode, j.kelas`,
      [tahunAjaran, semester]
    );
    const data = (rows as Baris[]).map(j => ({ ...j, tipe: String(j.tipe || 'luring').toLowerCase() }));
    if (data.length === 0) return res.status(404).json({ error: 'Belum ada jadwal untuk periode ini.' });

    const workbook = new ExcelJS.Workbook();
    // Warna per mata kuliah dihitung dari seluruh jadwal periode, sama seperti halaman Jadwal tanpa filter
    const warna = petaWarna(data.map(j => kunciWarna(j.kode, j.nama)));
    const periode = `Semester ${semester} ${tahunAjaran}`;
    HARI_ORDER.filter(h => data.some(j => j.hari === h)).forEach(h => sheetHari(workbook, h, data, warna, periode));
    sheetDaftar(workbook, data);

    return kirimExcel(
      res,
      Buffer.from(await workbook.xlsx.writeBuffer()),
      `jadwal-${semester.toLowerCase()}-${tahunAjaran.replace('/', '-')}.xlsx`
    );
  } catch (error) {
    console.error('[jadwal-export]', error);
    return res.status(500).json({ error: 'Gagal membuat file jadwal.' });
  }
}
