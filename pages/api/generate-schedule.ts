import { NextApiRequest, NextApiResponse } from 'next';
import { SchedulingAI } from '@/lib/schedulingAI';
import { MataKuliah, Dosen, Ruangan, ConstraintDosen } from '@/lib/types';
import pool from '@/lib/db';
import { alasanKurangPeserta, buatPenentuPeserta, PesertaPeriode } from '@/lib/pesertaPeriode';
import { ambilDitutup, dibukaOtomatis } from '@/lib/penawaranOtomatis';
import { getCurrentAkademik } from '@/lib/mahasiswaAngkatan';
import { cariRuanganKhususDiabaikan } from '@/lib/ruanganKhusus';
import { bagiKelasDenganPaket, TOLERANSI_KAPASITAS } from '@/lib/pembagianKelas';
import { pastikanSkemaPaket } from '@/lib/jadwalTerkunci';
import { isPeriode, pesanGenapTerkunci } from '@/lib/periodeAkademik';

function normalizeTipeMataKuliah(value: unknown): MataKuliah['tipe'] {
  const tipe = String(value ?? '').trim().toLowerCase();
  if (tipe === 'daring' || tipe === 'online') return 'daring';
  if (tipe === 'bauran' || tipe === 'hybrid') return 'bauran';
  return 'luring';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    const connection = await pool.getConnection();

    try {
      await pastikanSkemaPaket(connection);
      await connection.beginTransaction();

      const { tahun_ajaran, semester } = req.body;
      const currentAkademik = getCurrentAkademik();
      const targetTahunAjaran = tahun_ajaran || currentAkademik.tahunAjaran;
      const targetSemester = semester || currentAkademik.semesterAkademik;
      if (!isPeriode(targetSemester)) {
        await connection.rollback();
        res.status(400).json({ error: 'Semester harus Ganjil atau Genap.' });
        return;
      }

      // Urutan penjadwalan: Genap baru boleh dibuat setelah Ganjil pada tahun ajaran yang sama terjadwal
      if (targetSemester === 'Genap') {
        const [ganjilRows] = await connection.query(
          "SELECT id FROM jadwal WHERE tahun_ajaran = ? AND semester = 'Ganjil' AND hari IS NOT NULL LIMIT 1",
          [targetTahunAjaran]
        );
        if ((ganjilRows as unknown[]).length === 0) {
          await connection.rollback();
          res.status(409).json({ error: pesanGenapTerkunci(targetTahunAjaran) });
          return;
        }
      }
      const [semesterRows] = await connection.query(
        'SELECT id FROM semester_akademik WHERE tahun_ajaran = ? AND semester = ? LIMIT 1',
        [targetTahunAjaran, targetSemester]
      );

      // Periode yang belum pernah diatur di Set Jadwal tidak punya baris semester_akademik, sehingga
      // diperlakukan sama dengan periode tanpa penawaran.
      const semesterId = (semesterRows as Array<{ id: number }>)[0]?.id;
      const [mataKuliahRows] = await connection.query(
        `SELECT mk.*
         FROM mata_kuliah mk
         JOIN mata_kuliah_penawaran mp ON mp.mata_kuliah_id = mk.id
         WHERE mp.semester_akademik_id = ?`,
        [semesterId ?? null]
      );

      // Penawaran lama bisa memuat MK dari periode lain (mis. MK wajib semester 2 di Ganjil); MK itu tidak dijadwalkan
      const penentuPeserta = await buatPenentuPeserta(connection, { tahun_ajaran: targetTahunAjaran, semester: targetSemester });
      const dibuka = mataKuliahRows as MataKuliah[];
      // MK wajib atau Rekap yang ditambahkan setelah Set Jadwal disimpan ikut dibuka, kecuali sengaja ditutup
      let baruDibuka: MataKuliah[] = [];
      if (semesterId && dibuka.length > 0) {
        const [semuaMkRows] = await connection.query('SELECT * FROM mata_kuliah');
        const sudahAda = new Set(dibuka.map(mk => mk.id));
        const ditutup = await ambilDitutup(connection, semesterId);
        baruDibuka = (semuaMkRows as MataKuliah[])
          .filter(mk => !sudahAda.has(mk.id) && !ditutup.has(mk.id) && dibukaOtomatis(penentuPeserta(mk)));
        if (baruDibuka.length > 0) {
          await connection.query(
            'INSERT INTO mata_kuliah_penawaran (semester_akademik_id, mata_kuliah_id, is_default) VALUES ?',
            [baruDibuka.map(mk => [semesterId, mk.id, 0])]
          );
        }
      }
      const penawaran = [...dibuka, ...baruDibuka].map(mk => ({ mk, peserta: penentuPeserta(mk) }));
      const penawaranPeriode = penawaran.filter((p): p is { mk: MataKuliah; peserta: PesertaPeriode } => p.peserta !== null);
      const bedaPeriode = penawaran.filter(p => p.peserta === null).map(p => p.mk);

      if (penawaranPeriode.length === 0) {
        await connection.rollback();
        res.status(400).json({ error: `Belum ada mata kuliah semester ${targetSemester} yang dibuka. Buka mata kuliahnya di halaman Set Jadwal.` });
        return;
      }

      // Fetch all data needed for scheduling
      const [[dosenRows], [semuaRuanganRows], [constraintRows], [mataKuliahDosenRows], [dosenRuanganRows], [terkunciRows]] = await Promise.all([
        connection.query('SELECT * FROM dosen'),
        connection.query('SELECT * FROM ruangan'),
        connection.query('SELECT * FROM constraint_dosen'),
        connection.query('SELECT mata_kuliah_id, dosen_id FROM mata_kuliah_dosen'),
        connection.query('SELECT dosen_id, ruangan_id FROM dosen_ruangan'),
        // Jadwal yang sudah ditetapkan (mis. MKWU dari universitas); solver tidak mengubahnya
        connection.query(
          `SELECT mata_kuliah_id, NULLIF(kelas, '') AS kelas, hari,
                  TIME_FORMAT(jam_mulai, '%H:%i') AS jam_mulai, TIME_FORMAT(jam_selesai, '%H:%i') AS jam_selesai, ruangan_id
           FROM jadwal_terkunci WHERE tahun_ajaran = ? AND semester = ?`,
          [targetTahunAjaran, targetSemester]
        )
      ]);

      // Hanya ruangan berstatus aktif yang boleh dipakai untuk penjadwalan
      const semuaRuangan = semuaRuanganRows as Array<Ruangan & { is_aktif?: number | null }>;
      const ruangan = semuaRuangan.filter(r => (r.is_aktif ?? 1) === 1);

      // Ruangan nonaktif tetap dicatat agar bisa dilaporkan; solver hanya memakai yang ada di "ruangan"
      const dosenRuanganMap = new Map<number, number[]>();
      (dosenRuanganRows as Array<{ dosen_id: number; ruangan_id: number }>).forEach(row => {
        const list = dosenRuanganMap.get(row.dosen_id) || [];
        list.push(row.ruangan_id);
        dosenRuanganMap.set(row.dosen_id, list);
      });

      const semuaMataKuliah = penawaranPeriode.map(({ mk, peserta }) => ({
        ...mk,
        // Gunakan tipe yang tersimpan pada data Mata Kuliah sebagai sumber kebenaran.
        tipe: normalizeTipeMataKuliah(mk.tipe),
        // MK wajib yang dibuka lebih awal bukan bagian kelas paket semester normalnya, jadi diperlakukan seperti pilihan
        is_pilihan: Number(mk.is_pilihan) || peserta.mode === 'arus_cepat' ? 1 : 0,
        is_mkwu: Number(mk.is_mkwu) ? 1 : 0,
        jumlah_mahasiswa: peserta.peserta,
        semester_arus_cepat: peserta.semester_dihindari
      }));
      const tidakDibuka = penawaranPeriode.flatMap(({ mk, peserta }) => {
        const alasan = alasanKurangPeserta(mk, peserta);
        return alasan ? [{ id: mk.id, kode: mk.kode, nama: mk.nama, alasan }] : [];
      });
      const mataKuliahRaw = semuaMataKuliah.filter(mk => !tidakDibuka.some(t => t.id === mk.id));
      if (mataKuliahRaw.length === 0) {
        await connection.rollback();
        res.status(400).json({ error: 'Semua mata kuliah yang dibuka belum memiliki peserta. Periksa halaman Mahasiswa Angkatan dan Peminat MK Pilihan.' });
        return;
      }
      const dosen = (dosenRows as Dosen[]).map(d => ({
        ...d,
        ruangan_ids: dosenRuanganMap.get(d.id) || []
      }));
      const constraints = constraintRows as ConstraintDosen[];
      // Kelas paket: semua MK wajib satu semester dibagi ke jumlah kelas yang sama
      const { kelas: mataKuliah, ringkasan: kelasPaket, kuotaDisesuaikan } = bagiKelasDenganPaket(mataKuliahRaw, ruangan);

      // dosenMataKuliahMap: dosen_id -> [mk.id, ...]
      // Satu mk.id bisa muncul berkali-kali (satu per kelas A/B/C/D) — ini normal.
      // Python solver menangani duplikat ini dengan benar via dedup di mk_to_dosen.
      const dosenMataKuliahMap = new Map<number, number[]>();
      dosen.forEach(d => dosenMataKuliahMap.set(d.id, []));

      // mkDosenMap: mk_id -> [dosen_id, ...] (deduplicated per MK)
      const mkDosenMap = new Map<number, number[]>();
      (mataKuliahDosenRows as Array<{ mata_kuliah_id: number; dosen_id: number }>).forEach(row => {
        const list = mkDosenMap.get(row.mata_kuliah_id) || [];
        if (!list.includes(row.dosen_id)) list.push(row.dosen_id);
        mkDosenMap.set(row.mata_kuliah_id, list);
      });

      mataKuliah.forEach(mk => {
        // Pengampu hanya dari data MK Dosen (tabel mata_kuliah_dosen)
        const dosenIds = mkDosenMap.get(mk.id) || [];
        dosenIds.forEach(dosenId => {
          const list = dosenMataKuliahMap.get(dosenId) || [];
          list.push(mk.id);  // Gunakan mk.id; Python solver akan dedup via mk_to_dosen
          dosenMataKuliahMap.set(dosenId, list);
        });
      });

      // Run AI scheduling
      const ai = new SchedulingAI(mataKuliah, dosen, ruangan, constraints, dosenMataKuliahMap, {
        tahun_ajaran: targetTahunAjaran,
        semester: targetSemester,
        toleransi_kapasitas: TOLERANSI_KAPASITAS,
        sesi_terkunci: terkunciRows as any[]
      });
      const jadwalResult = await ai.generateSchedule();
      const { jadwal: jadwalList, gagal, solver } = jadwalResult;

      // Clear old schedule for the same tahun_ajaran and semester
      await connection.query('DELETE FROM jadwal WHERE tahun_ajaran = ? AND semester = ?', [
        targetTahunAjaran,
        targetSemester
      ]);

      // Insert new schedule
      for (const jadwal of jadwalList) {
        await connection.query(
          `INSERT INTO jadwal 
            (mata_kuliah_id, dosen_id, ruangan_id, hari, jam_mulai, jam_selesai, tahun_ajaran, semester, kelas, jumlah_mahasiswa, kuota)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            jadwal.mata_kuliah_id,
            jadwal.dosen_id,
            jadwal.ruangan_id ?? null,
            jadwal.hari,
            jadwal.jam_mulai,
            jadwal.jam_selesai,
            targetTahunAjaran,
            targetSemester,
            jadwal.kelas || null,
            jadwal.jumlah_mahasiswa ?? 0,
            jadwal.kuota ?? null
          ]
        );
      }

      await connection.commit();

      res.status(200).json({
        count: jadwalList.length,
        unscheduled: gagal,
        kelas_paket: kelasPaket,
        kuota_disesuaikan: kuotaDisesuaikan,
        pilihan_tidak_dibuka: tidakDibuka,
        // Dasar jumlah peserta MK yang punya jalur arus cepat, agar pembagian kelasnya dapat ditelusuri
        peserta_arus_cepat: penawaranPeriode
          .filter(({ peserta }) => peserta.mode === 'arus_cepat' || peserta.sudah_arus_cepat > 0)
          .map(({ mk, peserta }) => ({
            kode: mk.kode, nama: mk.nama, mode: peserta.mode, semester: peserta.semester,
            total: peserta.total, sudah_arus_cepat: peserta.sudah_arus_cepat, peserta: peserta.peserta
          })),
        dibuka_otomatis: baruDibuka.map(mk => ({ kode: mk.kode, nama: mk.nama })),
        mk_beda_periode: bedaPeriode.map(mk => ({ kode: mk.kode, nama: mk.nama, semester: mk.semester })),
        mkwu_belum_terkunci: solver?.mkwu_belum_terkunci ?? [],
        sesi_terkunci_tidak_cocok: solver?.sesi_terkunci_tidak_cocok ?? [],
        ruangan_khusus_diabaikan: cariRuanganKhususDiabaikan(
          jadwalList, dosen, mataKuliah, semuaRuangan, TOLERANSI_KAPASITAS
        )
      });
    } catch (error: any) {
      await connection.rollback();
      console.error('Error generating schedule:', error);
      const errorMessage = error instanceof Error ? error.message : (error?.message || 'Failed to generate schedule');
      res.status(500).json({ error: errorMessage });
    } finally {
      connection.release();
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
