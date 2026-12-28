/**
 * Uji mutasi untuk validasi_jadwal.js: merusak jadwal dengan sengaja di dalam transaksi,
 * memastikan pelanggaran terdeteksi, lalu ROLLBACK. Database tidak berubah.
 *
 * Jalankan:  node uji_validator.js <folder log_eksekusi/...>
 */
const { validasi, koneksi, baca, INFORMATIF } = require('./validasi_jadwal');

(async () => {
  const [input, output] = baca(process.argv[2]);
  const P = [input.tahun_ajaran, input.semester];
  const conn = await koneksi();
  const satu = async (syarat, gabung = '') => (await conn.query(
    `SELECT j.* FROM jadwal j JOIN mata_kuliah mk ON mk.id=j.mata_kuliah_id LEFT JOIN ruangan r ON r.id=j.ruangan_id ${gabung}
     WHERE j.tahun_ajaran=? AND j.semester=? AND ${syarat} ORDER BY j.id LIMIT 1`, P))[0][0];
  const set = (id, kolom) => conn.query('UPDATE jadwal SET ? WHERE id=?', [kolom, id]);
  const waktu = j => ({ hari: j.hari, jam_mulai: j.jam_mulai, jam_selesai: j.jam_selesai });

  // Semester paket yang punya minimal dua MK wajib (Ganjil: 1, Genap: 2)
  const mkWajib = input.mata_kuliah.filter(m => !m.is_pilihan && m.semester > 0);
  const smtPaket = Math.min(...mkWajib.filter(m => mkWajib.some(x => x.semester === m.semester && x.id !== m.id)).map(m => m.semester));
  const kelasA = "j.kelas IN ('A','A - Sesi 1')";

  const mutasi = {
    'C1 sesi input hilang': async () => conn.query('DELETE FROM jadwal WHERE id=?', [(await satu('1=1')).id]),
    'C1 sesi di luar input': async () => set((await satu('1=1')).id, { kelas: 'Z' }),
    'C1 sesi ganda': async () => { const a = await satu("j.kelas='A'"); delete a.id; await conn.query('INSERT INTO jadwal SET ?', [a]); },
    'Jumlah mahasiswa jadwal': async () => set((await satu('1=1')).id, { jumlah_mahasiswa: 1 }),
    'C2 bentrok dosen': async () => { const a = await satu('j.dosen_id IS NOT NULL'); const b = await satu(`j.dosen_id IS NOT NULL AND j.id<>${a.id}`); await set(b.id, { ...waktu(a), dosen_id: a.dosen_id }); },
    'C3 bentrok ruang': async () => { const a = await satu('j.ruangan_id IS NOT NULL'); const b = await satu(`j.ruangan_id IS NOT NULL AND j.id<>${a.id}`); await set(b.id, { ...waktu(a), ruangan_id: a.ruangan_id }); },
    // Sesi 2 dipindah ke waktu yang sama persis dengan sesi 1
    'C4 pertemuan satu kelas': async () => { const a = await satu("j.kelas LIKE '%Sesi 1'"); await conn.query('UPDATE jadwal SET hari=?, jam_mulai=?, jam_selesai=? WHERE mata_kuliah_id=? AND kelas=? AND tahun_ajaran=? AND semester=?', [a.hari, a.jam_mulai, a.jam_selesai, a.mata_kuliah_id, a.kelas.replace('Sesi 1', 'Sesi 2'), ...P]); },
    // MK yang boleh satu hari: sesi 2 dipindah ke hari sesi 1 tetapi dengan jeda
    'C4 pertemuan satu kelas di hari sama dan tidak bersambung': async () => {
      const boleh = input.mata_kuliah.filter(m => (m.pola_pertemuan || m.sks === 5) && m.sks !== 6 && !Number(m.pertemuan_hari_berbeda ?? 0)).map(m => m.id);
      const a = await satu(`j.kelas LIKE '%Sesi 1' AND j.mata_kuliah_id IN (${boleh.join(',')})`);
      const [[b]] = await conn.query('SELECT * FROM jadwal WHERE mata_kuliah_id=? AND kelas=? AND tahun_ajaran=? AND semester=?', [a.mata_kuliah_id, a.kelas.replace('Sesi 1', 'Sesi 2'), ...P]);
      await set(a.id, { hari: 'Senin', jam_mulai: '07:00', jam_selesai: a.jam_selesai });
      await set(b.id, { hari: 'Senin', jam_mulai: '16:20', jam_selesai: '18:00', ruangan_id: a.ruangan_id });
    },
    'C5 pertemuan': async () => set((await satu("j.kelas LIKE '%Sesi 2'")).id, { dosen_id: null }),
    // Kelas tunggal (kelas NULL) harus ikut dihitung: batas dosen dibuat 1 SKS di bawah totalnya
    'C6 total SKS': async () => {
      const a = await satu('j.kelas IS NULL AND j.dosen_id IS NOT NULL');
      const [[t]] = await conn.query(`SELECT SUM(mk.sks) t FROM jadwal j JOIN mata_kuliah mk ON mk.id=j.mata_kuliah_id
        WHERE j.dosen_id=? AND j.tahun_ajaran=? AND j.semester=? AND COALESCE(j.kelas,'') NOT LIKE '%Sesi 2'`, [a.dosen_id, ...P]);
      await conn.query('UPDATE dosen SET max_sks=? WHERE id=?', [Number(t.t) - 1, a.dosen_id]);
    },
    'C8 waktu berhalangan': async () => { const a = await satu('j.dosen_id IS NOT NULL'); await conn.query('INSERT INTO constraint_dosen (dosen_id, hari, jam_mulai, jam_selesai, keterangan) VALUES (?,?,?,?,?)', [a.dosen_id, a.hari, a.jam_mulai, a.jam_selesai, 'uji']); },
    'C9 hari di luar': async () => set((await satu('1=1')).id, { hari: 'Selasa' }),
    'C9 melintasi jeda': async () => set((await satu('mk.sks=3')).id, { jam_mulai: '11:10', jam_selesai: '13:40' }),
    'C10 Jumat': async () => set((await satu('mk.sks=3')).id, { hari: 'Jumat', jam_mulai: '10:20', jam_selesai: '12:50' }),
    'C11 luring/bauran tanpa ruang': async () => set((await satu("mk.tipe='luring'")).id, { ruangan_id: null }),
    'C11 mata kuliah lab bukan di lab': async () => set((await satu("mk.tipe_ruangan='Lab'")).id, { ruangan_id: (await satu("r.tipe='Kelas'")).ruangan_id }),
    'C11 mata kuliah kelas bukan di ruang kelas': async () => set((await satu("mk.tipe<>'daring' AND mk.tipe_ruangan='Kelas'")).id, { ruangan_id: (await satu("r.tipe='Lab'")).ruangan_id }),
    'C11 kapasitas': async () => set((await satu("r.tipe='Kelas' AND j.jumlah_mahasiswa>30")).id, { ruangan_id: (await conn.query("SELECT id FROM ruangan WHERE tipe='Kelas' AND is_aktif=1 ORDER BY kapasitas LIMIT 1"))[0][0].id }),
    'C12 bentrok kelas paket': async () => { const a = await satu(`${kelasA} AND mk.semester=${smtPaket}`); const b = await satu(`${kelasA} AND mk.semester=${smtPaket} AND j.mata_kuliah_id<>${a.mata_kuliah_id}`); await set(b.id, waktu(a)); },
    'Kuota jadwal': async () => set((await satu('1=1')).id, { kuota: 777 }),
    // Semua kelas MK tambahan dipindah ke waktu sesi paket kelas A, sehingga kelompok A kehabisan alternatif
    'C13 kelompok paket': async () => {
      const mkArus = input.mata_kuliah.find(m => m.is_pilihan && m.semester_arus_cepat);
      const b = await satu(`mk.is_pilihan=0 AND mk.semester=${mkArus.semester_arus_cepat} AND j.kelas IN ('A','A - Sesi 1')`);
      await conn.query('UPDATE jadwal SET ? WHERE mata_kuliah_id=? AND tahun_ajaran=? AND semester=?', [waktu(b), mkArus.id, ...P]);
    },
    'MKWU diberi dosen': async () => set((await satu('mk.is_mkwu=1')).id, { dosen_id: (await satu('j.dosen_id IS NOT NULL')).dosen_id }),
    'Jadwal terkunci diubah': async () => {
      const t = input.sesi_terkunci[0];
      const a = await satu(`j.mata_kuliah_id=${t.mata_kuliah_id} AND j.kelas ${t.kelas ? `='${t.kelas}'` : 'IS NULL'}`);
      await set(a.id, { jam_mulai: '17:10', jam_selesai: t.hari === 'Jumat' ? '18:00' : '18:00', hari: t.hari === 'Senin' ? 'Rabu' : 'Senin' });
    }
  };

  if (!(input.sesi_terkunci || []).length) {
    delete mutasi['Jadwal terkunci diubah'];
    console.log('DILEWATI mutasi "Jadwal terkunci diubah": eksekusi ini tidak memiliki jadwal terkunci');
  }

  if (!input.mata_kuliah.some(m => m.is_mkwu)) {
    delete mutasi['MKWU diberi dosen'];
    console.log('DILEWATI mutasi "MKWU diberi dosen": eksekusi ini tidak memiliki MKWU');
  }


  let lulus = 0;
  for (const [target, ubah] of Object.entries(mutasi)) {
    await conn.beginTransaction();
    try {
      await ubah();
      const { hasil } = await validasi(conn, input, output);
      const kena = Object.entries(hasil).filter(([k, r]) => r.length && !INFORMATIF.has(k)).map(([k]) => k);
      const ok = kena.some(k => k.startsWith(target));
      lulus += ok;
      console.log(`${ok ? 'LULUS' : 'GAGAL'} mutasi "${target}" -> terdeteksi: ${kena.join('; ') || '-'}`);
    } finally {
      await conn.rollback();
    }
  }
  const total = Object.keys(mutasi).length;
  console.log(`\nLulus ${lulus}/${total}`);
  await conn.end();
  process.exitCode = lulus === total ? 0 : 1;
})().catch(e => { console.error(e); process.exit(2); });
