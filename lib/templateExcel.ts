import type { NextApiResponse } from 'next';
import ExcelJS from 'exceljs';

export type KolomTemplate = {
  judul: string;
  lebar: number;
  rataKiri?: boolean;
  teks?: boolean; // simpan sebagai teks, agar angka nol di depan dan angka panjang tidak berubah
  validasi?: ExcelJS.DataValidation;
  petunjuk: string;
  contoh: string | number;
  /** Kolom otomatis: rumus Excel (tanpa "=") untuk baris ke-n beserta nilainya untuk baris contoh. Tidak dibaca saat import. */
  rumus?: { excel: (baris: number) => string; nilai: (contoh: Record<string, string | number>) => string | number };
};

/** Baris contoh di template import dosen (data fiktif). Baris yang persis sama dilewati saat import. */
export const CONTOH_DOSEN = [
  { Nama: 'Budi Santoso, S.Kom., M.Kom.', NIP: '198501012015041001' },
  { Nama: 'Siti Rahmawati, S.T., M.Cs.', NIP: '199002152018032002' }
];

/** Huruf kolom Excel untuk kolom ke-i (dari 0), cukup untuk A sampai Z. */
export const hurufKolom = (i: number) => String.fromCharCode(65 + i);

/** Apakah baris berisi persis sama dengan salah satu baris contoh (huruf besar/kecil dan spasi diabaikan). */
export function samaDenganContoh(
  ambil: (kolom: string) => unknown,
  contoh: Array<Record<string, string | number>>
): boolean {
  const normal = (v: unknown) => String(v ?? '').trim().toLowerCase();
  return contoh.some(c => Object.keys(c).every(k => normal(ambil(k)) === normal(c[k])));
}

const BARIS_KOSONG = 100;
const ABU = 'FF6B7280';
const BIRU = 'FF1E3A8A';
const GARIS: Partial<ExcelJS.Borders> = Object.fromEntries(
  ['top', 'left', 'bottom', 'right'].map(sisi => [sisi, { style: 'thin', color: { argb: 'FFD1D5DB' } }])
);

/** Validasi dropdown Excel. */
export const daftarPilihan = (pilihan: readonly (string | number)[], judul: string): ExcelJS.DataValidation => ({
  type: 'list',
  allowBlank: true,
  formulae: [`"${pilihan.join(',')}"`],
  showErrorMessage: true,
  errorTitle: judul,
  error: `Pilih salah satu: ${pilihan.join(', ')}`
});

function gayaHeader(row: ExcelJS.Row) {
  row.height = 26;
  row.eachCell(cell => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BIRU } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = GARIS;
  });
}

/**
 * Template siap isi: sheet pertama untuk data, sheet kedua berisi petunjuk.
 * Baris contoh (abu-abu, miring) diletakkan di atas sheet data, diikuti baris kosong.
 */
export async function buatTemplate(
  namaSheet: string,
  kolom: KolomTemplate[],
  catatan: string[],
  contoh: Array<Record<string, string | number>> = []
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.calcProperties.fullCalcOnLoad = true;
  const sheet = workbook.addWorksheet(namaSheet, {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' }
  });
  sheet.columns = kolom.map(k => ({ header: k.judul, width: k.lebar }));
  gayaHeader(sheet.getRow(1));

  for (let n = 2; n <= contoh.length + BARIS_KOSONG + 1; n++) {
    const row = sheet.getRow(n);
    const barisContoh = contoh[n - 2];
    row.height = 18;
    kolom.forEach((k, i) => {
      const cell = row.getCell(i + 1);
      cell.font = barisContoh
        ? { name: 'Calibri', size: 11, italic: true, color: { argb: ABU } }
        : { name: 'Calibri', size: 11, color: k.rumus ? { argb: ABU } : undefined };
      cell.border = GARIS;
      cell.alignment = { vertical: 'middle', horizontal: k.rataKiri ? 'left' : 'center' };
      if (barisContoh) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
      else if (k.rumus) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
      else if (n % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F6FC' } };
      if (k.teks) cell.numFmt = '@';
      if (k.rumus) {
        cell.value = { formula: k.rumus.excel(n), result: barisContoh ? k.rumus.nilai(barisContoh) : '' };
      } else {
        if (barisContoh) cell.value = barisContoh[k.judul];
        if (k.validasi) cell.dataValidation = k.validasi;
      }
    });
  }
  if (contoh.length > 0) {
    sheet.getCell(2, 1).note = `Baris ${contoh.length > 1 ? `2-${contoh.length + 1}` : '2'} (abu-abu) adalah contoh pengisian. `
      + 'Hapus atau timpa dengan data Anda. Baris contoh yang tidak diubah dilewati saat import.';
  }

  const petunjuk = workbook.addWorksheet('Petunjuk', { views: [{ showGridLines: false }] });
  petunjuk.columns = [{ width: 16 }, { width: 62 }, { width: 34 }];
  petunjuk.mergeCells('A1:C1');
  petunjuk.getRow(1).height = 28;
  const judul = petunjuk.getCell('A1');
  judul.value = `Petunjuk Pengisian Data ${namaSheet}`;
  judul.font = { name: 'Calibri', size: 14, bold: true, color: { argb: BIRU } };
  judul.alignment = { vertical: 'middle' };

  petunjuk.getRow(3).values = ['Kolom', 'Cara mengisi', 'Contoh'];
  gayaHeader(petunjuk.getRow(3));
  kolom.forEach(k => {
    const row = petunjuk.addRow([k.judul, k.petunjuk, k.contoh]);
    row.height = 32;
    if (k.teks) row.getCell(3).numFmt = '@';
    row.eachCell((cell, i) => {
      cell.font = { name: 'Calibri', size: 11, bold: i === 1 };
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      cell.border = GARIS;
    });
  });

  petunjuk.addRow([]);
  const catatanContoh = contoh.length > 0
    ? [`Baris 2 sampai ${contoh.length + 1} di sheet "${namaSheet}" (abu-abu, miring) adalah contoh pengisian. Hapus atau timpa dengan data Anda; baris contoh yang tidak diubah dilewati saat import.`]
    : [];
  const catatanRumus = kolom.filter(k => k.rumus).map(k => `Kolom ${k.judul} terisi otomatis dan tidak perlu diisi.`);
  ['Catatan', ...[...catatanContoh, ...catatanRumus, ...catatan].map(c => `• ${c}`)].forEach((teks, i) => {
    const row = petunjuk.addRow([teks]);
    petunjuk.mergeCells(row.number, 1, row.number, 3);
    row.getCell(1).font = { name: 'Calibri', size: 11, bold: i === 0 };
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export function kirimExcel(res: NextApiResponse, isi: Buffer, namaFile: string) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${namaFile}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(isi);
}
