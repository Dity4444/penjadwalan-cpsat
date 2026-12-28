import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { buatBarisRekap, kunciRekap, MataKuliahSource, normalizeRekapSaveEntries } from '@/lib/rekapMkPilihan';
import { buildJumlahIpkTinggiPerSemester, buildJumlahMahasiswaPerSemester, mapToRecord } from '@/lib/mahasiswaAngkatan';
import { isPeriode } from '@/lib/periodeAkademik';
import { ambilAngkatan, ambilKelasTerjadwal, bacaRekap } from '@/lib/pesertaPeriode';
import type { RowDataPacket } from 'mysql2';

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS rekap_mk_pilihan (
    config_key VARCHAR(50) NOT NULL PRIMARY KEY,
    payload_json LONGTEXT NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )
`;

async function fetchMataKuliahRows(): Promise<MataKuliahSource[]> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT mk.id, mk.nama, mk.kode, mk.semester, CAST(mk.is_pilihan AS UNSIGNED) AS is_pilihan,
            (SELECT MIN(x.semester) FROM mk_pilihan_semester x WHERE x.mata_kuliah_id = mk.id) AS semester_arus_cepat
     FROM mata_kuliah mk
     ORDER BY (CASE WHEN mk.is_pilihan = 1 THEN 6.5 ELSE mk.semester END), mk.kode`
  );
  return rows.map(row => ({
    id: Number(row.id),
    nama: String(row.nama || ''),
    kode: String(row.kode || ''),
    semester: Number(row.semester) || 0,
    is_pilihan: Number(row.is_pilihan) === 1,
    semester_arus_cepat: row.semester_arus_cepat != null ? Number(row.semester_arus_cepat) : null
  }));
}

/**
 * Rekap mata kuliah arus cepat per periode. Yang disimpan hanya daftar mata kuliahnya; isi kelas A, B, C, ...
 * selalu dibaca dari jadwal yang sudah di-generate.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const sumber = req.method === 'GET' ? req.query : (req.body ?? {});
  const tahunAjaran = String(sumber.tahun_ajaran || '');
  const semester = sumber.semester;
  if (!/^\d{4}\/\d{4}$/.test(tahunAjaran) || !isPeriode(semester)) {
    return res.status(400).json({ error: 'Periode (tahun_ajaran dan semester) wajib diisi.' });
  }

  try {
    await pool.query(CREATE_TABLE_SQL);

    if (req.method === 'GET') {
      const [mataKuliah, rekap, angkatan, terjadwal] = await Promise.all([
        fetchMataKuliahRows(),
        bacaRekap(pool, tahunAjaran, semester),
        ambilAngkatan(pool),
        ambilKelasTerjadwal(pool, { tahun_ajaran: tahunAjaran, semester })
      ]);
      const kelasPerMk = new Map<number, Record<string, number>>();
      terjadwal.forEach(k => {
        kelasPerMk.set(k.mata_kuliah_id, { ...kelasPerMk.get(k.mata_kuliah_id), [k.kelas]: k.jumlah_mahasiswa });
      });
      const diRekap = new Set(rekap.entries.map(e => e.mata_kuliah_id));
      // Angkatan yang belum masuk pada tahun ajaran ini tidak dihitung
      const tahunMulai = Number(tahunAjaran.slice(0, 4));

      return res.status(200).json({
        data: mataKuliah.filter(mk => diRekap.has(mk.id)).map(mk => buatBarisRekap(mk, kelasPerMk.get(mk.id))),
        mata_kuliah: mataKuliah,
        ada_jadwal: terjadwal.length > 0,
        jumlah_per_semester: mapToRecord(buildJumlahMahasiswaPerSemester(angkatan, tahunAjaran, semester)),
        jumlah_ipk_tinggi_per_semester: mapToRecord(buildJumlahIpkTinggiPerSemester(angkatan, tahunAjaran, semester)),
        total_mahasiswa_aktif: angkatan.filter(a => a.angkatan <= tahunMulai).reduce((n, a) => n + a.jumlah_mahasiswa, 0),
        disalin_dari: rekap.disalinDari
      });
    }

    if (req.method === 'PUT') {
      if (!Array.isArray(req.body.entries)) {
        return res.status(400).json({ error: 'Daftar mata kuliah (entries) wajib diisi.' });
      }
      const entries = normalizeRekapSaveEntries(req.body.entries);
      await pool.query(
        `INSERT INTO rekap_mk_pilihan (config_key, payload_json) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), updated_at = CURRENT_TIMESTAMP`,
        [kunciRekap(tahunAjaran, semester), JSON.stringify(entries)]
      );
      return res.status(200).json({ message: 'Daftar rekap tersimpan.', total_courses: entries.length });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('[rekap-mk-pilihan]', error);
    return res.status(500).json({ error: 'Gagal memproses rekap mata kuliah.' });
  }
}
