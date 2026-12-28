/**
 * Validasi independen C1–C13 dan jadwal terkunci terhadap tabel `jadwal` (hanya membaca database).
 * C7 (batas SKS per hari) sudah dihapus karena bukan ketentuan program studi; nomor lain tetap.
 *
 * Jalankan:  node validasi_jadwal.js <folder log_eksekusi/...>
 * Folder berisi input.json dan output.json dari eksekusi yang menghasilkan jadwal.
 * Koneksi: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME. Kode keluar 1 jika ada pelanggaran.
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const kunci = (id, kelas) => `${id}|${kelas || ''}`;
const fpb = (a, b) => (b ? fpb(b, a % b) : a);
/** Bobot SKS tiap pertemuan; ditulis terpisah dari pola_sesi() solver. */
const pola = mk => (mk.pola_pertemuan ? mk.pola_pertemuan.split('+').map(Number) : { 6: [3, 3], 5: [3, 2] }[mk.sks] || [mk.sks]);
const program = mk => mk.program || 'Reguler';
const beririsan = (a, b) => a.hari === b.hari && a.jam_mulai < b.jam_selesai && b.jam_mulai < a.jam_selesai;

/**
 * Identitas seluruh sesi yang harus dijadwalkan, diturunkan dari input (bukan dari output solver).
 * Kelas ke-i dari c kelas menampung bagian [i/c, (i+1)/c) kelompok program dan semesternya; awal dan akhir
 * dinyatakan dalam satuan KPK jumlah kelas agar berupa bilangan bulat.
 */
function sesiDariInput(input) {
  const jumlahKelas = {}, urutan = {};
  input.mata_kuliah.forEach(mk => { jumlahKelas[mk.id] = (jumlahKelas[mk.id] || 0) + 1; });
  const satuan = Object.values(jumlahKelas).reduce((n, c) => (n * c) / fpb(n, c), 1);
  return input.mata_kuliah.flatMap(mk => {
    const ke = urutan[mk.id] || 0, lebar = satuan / jumlahKelas[mk.id], bobot = pola(mk);
    urutan[mk.id] = ke + 1;
    return bobot.map((b, i) => ({
      mk, awal: ke * lebar, akhir: (ke + 1) * lebar, n: mk.jumlah_mahasiswa, bobot: b, nomor: i + 1, jumlahPertemuan: bobot.length,
      kelas: bobot.length === 1 ? mk.kelas || null : mk.kelas ? `${mk.kelas} - Sesi ${i + 1}` : `Sesi ${i + 1}`
    }));
  });
}

async function validasi(conn, input, output) {
  const param = [input.tahun_ajaran, input.semester];
  const W = a => `${a}.tahun_ajaran=? AND ${a}.semester=?`;
  const hasil = {};
  const sql = async (nama, q, p = param) => { const [rows] = await conn.query(q, p); hasil[nama] = rows; };

  const [jadwal] = await conn.query(
    `SELECT j.id, j.mata_kuliah_id, j.kelas, j.hari, j.jam_mulai, j.jam_selesai, j.jumlah_mahasiswa, j.kuota, j.dosen_id, j.ruangan_id, mk.kode
     FROM jadwal j JOIN mata_kuliah mk ON mk.id=j.mata_kuliah_id WHERE ${W('j')}`, param);

  // ── C1: identitas sesi input vs output ─────────────────────────────────────
  const harus = sesiDariInput(input);
  const harusMap = new Map(harus.map(s => [kunci(s.mk.id, s.kelas), s]));
  const ada = new Map();
  jadwal.forEach(j => { const k = kunci(j.mata_kuliah_id, j.kelas); ada.set(k, (ada.get(k) || 0) + 1); });
  const dilaporkan = new Set(output.jadwal.filter(j => j.unscheduled).map(j => kunci(j.mata_kuliah_id, j.kelas)));
  const hilang = [...harusMap.keys()].filter(k => !ada.has(k));
  hasil['C1 sesi input hilang tanpa dilaporkan'] = hilang.filter(k => !dilaporkan.has(k));
  hasil['C1 sesi tidak terjadwal (dilaporkan)'] = hilang.filter(k => dilaporkan.has(k));
  hasil['C1 sesi di luar input'] = [...ada.keys()].filter(k => !harusMap.has(k));
  hasil['C1 sesi ganda'] = [...ada].filter(([, n]) => n > 1).map(([k]) => k);
  hasil['C1 sesi tanpa hari/jam'] = jadwal.filter(j => !j.hari || !j.jam_mulai || !j.jam_selesai);

  // ── Ketertelusuran jumlah mahasiswa: master data -> input -> jadwal ────────
  hasil['Jumlah mahasiswa jadwal != input'] = jadwal.filter(j => {
    const s = harusMap.get(kunci(j.mata_kuliah_id, j.kelas));
    return !s || s.n !== j.jumlah_mahasiswa;
  });
  const [penawaran] = await conn.query(
    `SELECT mk.id FROM mata_kuliah_penawaran p JOIN mata_kuliah mk ON mk.id=p.mata_kuliah_id
     JOIN semester_akademik s ON s.id=p.semester_akademik_id WHERE s.tahun_ajaran=? AND s.semester=?`, param);
  // Jumlah peserta dihitung per periode dari data angkatan (lib/pesertaPeriode.ts), bukan dari mata_kuliah.jumlah_mahasiswa
  const diInput = new Set(input.mata_kuliah.map(mk => mk.id));
  hasil['MK di input tanpa penawaran'] = [...diInput].filter(id => !penawaran.some(p => p.id === id));
  hasil['Penawaran tidak dijadwalkan (kurang peserta atau beda periode)'] = penawaran.filter(p => !diInput.has(p.id)).map(p => p.id);
  const [angkatan] = await conn.query('SELECT angkatan, jumlah_mahasiswa n FROM mahasiswa_angkatan WHERE COALESCE(status_aktif,1)=1');
  const totalInput = new Map();
  input.mata_kuliah.filter(mk => !Number(mk.is_pilihan)).forEach(mk => {
    const x = totalInput.get(mk.id) || { semester: mk.semester, n: 0 };
    totalInput.set(mk.id, { ...x, n: x.n + mk.jumlah_mahasiswa });
  });
  hasil['Peserta MK wajib melebihi jumlah angkatan'] = [...totalInput].filter(([, x]) => {
    const a = angkatan.find(r => r.angkatan === Number(input.tahun_ajaran.slice(0, 4)) - Math.floor((x.semester - 1) / 2));
    return a && x.n > a.n;
  }).map(([id]) => id);
  hasil['Kuota jadwal != input'] = jadwal.filter(j => {
    const s = harusMap.get(kunci(j.mata_kuliah_id, j.kelas));
    return s && (s.mk.kuota ?? null) !== (j.kuota ?? null);
  });

  // ── C2–C10 ────────────────────────────────────────────────────────────────
  const bentrok = kolom => `SELECT a.id, b.id id2 FROM jadwal a JOIN jadwal b ON a.id<b.id AND a.${kolom}=b.${kolom} AND a.hari=b.hari
    AND a.jam_mulai<b.jam_selesai AND b.jam_mulai<a.jam_selesai WHERE ${W('a')} AND ${W('b')}`;
  await sql('C2 bentrok dosen', bentrok('dosen_id'), [...param, ...param]);
  await sql('C3 bentrok ruang', bentrok('ruangan_id'), [...param, ...param]);
  // Pertemuan satu kelas: dosen sama, dan hari berbeda (wajib bila diminta pengguna) atau bersambung langsung
  // di ruang yang sama. MK 6 SKS yang jatuh di satu hari hanya dicatat, karena hari berbeda adalah preferensi.
  const perKelas = new Map();
  jadwal.forEach(j => {
    const s = harusMap.get(kunci(j.mata_kuliah_id, j.kelas));
    if (!s || s.jumlahPertemuan < 2) return;
    const k = kunci(s.mk.id, s.mk.kelas);
    perKelas.set(k, [...(perKelas.get(k) || []), { ...j, mk: s.mk, nomor: s.nomor }]);
  });
  const pasanganKelas = [...perKelas.values()].flatMap(p => [...p].sort((a, b) => a.nomor - b.nomor)
    .flatMap((a, i, urut) => urut.slice(i + 1).map(b => [a, b, urut])));
  const tetap = new Set((input.sesi_terkunci || []).map(t => kunci(t.mata_kuliah_id, t.kelas)));
  const terkunci = j => tetap.has(kunci(j.mata_kuliah_id, j.kelas));
  hasil['C4 pertemuan satu kelas di hari sama dan tidak bersambung'] = pasanganKelas.filter(([a, b, semua]) => {
    if (a.hari !== b.hari) return false;
    if (Number(a.mk.pertemuan_hari_berbeda ?? 0) || beririsan(a, b)) return true;
    if (terkunci(a) && terkunci(b)) return false; // ketetapan universitas
    if (b.nomor === a.nomor + 1) return a.jam_selesai !== b.jam_mulai || a.ruangan_id !== b.ruangan_id;
    return semua.some(x => x.nomor > a.nomor && x.nomor < b.nomor && x.hari !== a.hari);
  }).map(([a, b]) => [a.id, b.id]);
  hasil['Preferensi: MK 6 SKS di satu hari'] = pasanganKelas
    .filter(([a, b]) => a.mk.sks === 6 && a.hari === b.hari).map(([a, b]) => [a.id, b.id]);
  hasil['C5 pertemuan satu kelas beda dosen'] = pasanganKelas.filter(([a, b]) => a.dosen_id !== b.dosen_id).map(([a, b]) => [a.id, b.id]);
  // Tiap kelas dihitung satu kali berapa pun jumlah pertemuannya. COALESCE wajib karena kelas tunggal bernilai NULL.
  await sql('C6 total SKS dosen > batas', `SELECT d.id, SUM(x.sks) total, COALESCE(NULLIF(d.max_sks,0),15) maks
    FROM (SELECT DISTINCT j.dosen_id, j.mata_kuliah_id, mk.sks, REGEXP_REPLACE(COALESCE(j.kelas,''),'( - )?Sesi [0-9]+$','') kelas
          FROM jadwal j JOIN mata_kuliah mk ON mk.id=j.mata_kuliah_id WHERE ${W('j')}) x
    JOIN dosen d ON d.id=x.dosen_id GROUP BY d.id, d.max_sks HAVING total>maks`);
  await sql('C8 waktu berhalangan dosen', `SELECT j.id, cd.id id2 FROM jadwal j JOIN constraint_dosen cd ON cd.dosen_id=j.dosen_id
    AND cd.hari=j.hari AND j.jam_mulai<cd.jam_selesai AND cd.jam_mulai<j.jam_selesai WHERE ${W('j')}`);
  await sql('C9 hari di luar hari aktif', `SELECT j.id FROM jadwal j WHERE ${W('j')} AND j.hari NOT IN ('Senin','Rabu','Kamis','Jumat')`);
  await sql('C9 melintasi jeda', `SELECT j.id FROM jadwal j WHERE ${W('j')} AND ((j.jam_mulai<'12:30' AND j.jam_selesai>'12:00')
    OR (j.jam_mulai<'15:30' AND j.jam_selesai>'15:00'))`);
  const menit = t => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
  hasil['C9 durasi != SKS pertemuan x 50 menit'] = jadwal.filter(j => {
    const s = harusMap.get(kunci(j.mata_kuliah_id, j.kelas));
    return s && menit(j.jam_selesai) - menit(j.jam_mulai) !== 50 * s.bobot;
  }).map(j => j.id);
  await sql('C9 jam mulai di luar slot', `SELECT j.id FROM jadwal j WHERE ${W('j')} AND LEFT(j.jam_mulai,5) NOT IN
    ('07:00','07:50','08:40','09:30','10:20','11:10','12:30','13:20','14:10','15:30','16:20','17:10')`);
  await sql('C10 Jumat 11.30-13.00', `SELECT j.id FROM jadwal j WHERE ${W('j')} AND j.hari='Jumat' AND j.jam_mulai<'13:00' AND j.jam_selesai>'11:30'`);

  // ── C11: ruang ────────────────────────────────────────────────────────────
  const ruang = syarat => `SELECT j.id FROM jadwal j JOIN mata_kuliah mk ON mk.id=j.mata_kuliah_id
    LEFT JOIN ruangan r ON r.id=j.ruangan_id WHERE ${W('j')} AND ${syarat}`;
  const daring = `LOWER(mk.tipe) IN ('daring','online')`;
  await sql('C11 luring/bauran tanpa ruang', ruang(`NOT ${daring} AND j.ruangan_id IS NULL`));
  await sql('C11 daring memakai ruang', ruang(`${daring} AND j.ruangan_id IS NOT NULL`));
  await sql('C11 ruang nonaktif', ruang(`r.id IS NOT NULL AND COALESCE(r.is_aktif,1)=0`));
  await sql('C11 mata kuliah lab bukan di lab', ruang(`r.id IS NOT NULL AND r.tipe<>'Lab' AND (LOWER(COALESCE(mk.tipe_ruangan,''))='lab'
    OR (mk.tipe_ruangan IS NULL AND CONCAT(mk.nama,' ',mk.kode) REGEXP 'praktikum|lab'))`));
  await sql('C11 mata kuliah kelas bukan di ruang kelas', ruang(`NOT ${daring} AND r.tipe='Lab' AND (LOWER(COALESCE(mk.tipe_ruangan,''))='kelas'
    OR (mk.tipe_ruangan IS NULL AND CONCAT(mk.nama,' ',mk.kode) NOT REGEXP 'praktikum|lab'))`));
  await sql(`C11 kapasitas + toleransi ${input.toleransi_kapasitas} < mahasiswa atau kuota`,
    ruang('r.kapasitas + ? < GREATEST(j.jumlah_mahasiswa, COALESCE(j.kuota,0))'), [...param, input.toleransi_kapasitas]);

  // ── C12: bentrok kelompok mahasiswa paket wajib ────────────────────────────
  const paket = jadwal.map(j => ({ ...j, s: harusMap.get(kunci(j.mata_kuliah_id, j.kelas)) }))
    .filter(j => j.s && !Number(j.s.mk.is_pilihan) && j.s.mk.semester > 0);
  hasil['C12 bentrok kelas paket wajib'] = paket.flatMap((a, i) => paket.slice(i + 1)
    .filter(b => a.s.mk.semester === b.s.mk.semester && program(a.s.mk) === program(b.s.mk) && a.s.awal < b.s.akhir && b.s.awal < a.s.akhir && beririsan(a, b))
    .map(b => [a.id, b.id]));

  // ── C13: kelas alternatif MK tambahan ─────────────────────────────────────
  // Tiap kelompok paket semester s harus punya minimal satu kelas MK tambahan (semester_arus_cepat = s, program sama)
  // yang seluruh pertemuannya bebas bentrok dengan paketnya. MK yang sebagian kelasnya dilaporkan gagal tidak dinilai.
  const sesiJadwal = jadwal.map(j => ({ ...j, s: harusMap.get(kunci(j.mata_kuliah_id, j.kelas)) })).filter(j => j.s);
  const mkGagal = new Set(output.jadwal.filter(j => j.unscheduled).map(j => j.mata_kuliah_id));
  const arus = sesiJadwal.filter(j => Number(j.s.mk.is_pilihan) && j.s.mk.semester_arus_cepat);
  hasil['C13 kelompok paket tanpa kelas alternatif MK tambahan'] = [...new Set(arus.map(j => j.s.mk.id))]
    .filter(id => !mkGagal.has(id)).flatMap(id => {
      const sesi = arus.filter(j => j.s.mk.id === id), mk = sesi[0].s.mk;
      const milikSemester = paket.filter(p => p.s.mk.semester === mk.semester_arus_cepat && program(p.s.mk) === program(mk));
      return [...new Set(milikSemester.map(p => p.s.awal))].filter(titik => {
        const milik = milikSemester.filter(p => p.s.awal <= titik && titik < p.s.akhir);
        return ![...new Set(sesi.map(j => j.s.mk.kelas || ''))].some(k =>
          sesi.filter(j => (j.s.mk.kelas || '') === k).every(a => !milik.some(b => beririsan(a, b))));
      }).map(titik => `${mk.kode} kelompok ${titik}`);
    });

  // ── MKWU dan jadwal terkunci ──────────────────────────────────────────────
  const [mkwuBerdosen] = await conn.query(`SELECT j.id FROM jadwal j JOIN mata_kuliah mk ON mk.id=j.mata_kuliah_id
    WHERE ${W('j')} AND COALESCE(mk.is_mkwu,0)=1 AND j.dosen_id IS NOT NULL`, param);
  hasil['MKWU diberi dosen oleh sistem'] = mkwuBerdosen;
  const jadwalMap = new Map(jadwal.map(j => [kunci(j.mata_kuliah_id, j.kelas), j]));
  const [ruangJadwal] = await conn.query(`SELECT id, ruangan_id FROM jadwal j WHERE ${W('j')}`, param);
  const ruangById = new Map(ruangJadwal.map(r => [r.id, r.ruangan_id]));
  const hhmm = t => String(t || '').slice(0, 5);
  hasil['Jadwal terkunci diubah solver'] = (input.sesi_terkunci || []).filter(t => {
    const j = jadwalMap.get(kunci(t.mata_kuliah_id, t.kelas));
    return j && (j.hari !== t.hari || hhmm(j.jam_mulai) !== hhmm(t.jam_mulai) || hhmm(j.jam_selesai) !== hhmm(t.jam_selesai)
      || (ruangById.get(j.id) ?? null) !== (t.ruangan_id ?? null));
  }).map(t => kunci(t.mata_kuliah_id, t.kelas));

  const info = {
    sesi_input: harus.length, sesi_jadwal: jadwal.length,
    sesi_di_atas_kapasitas_dalam_toleransi: (await conn.query(ruang('r.kapasitas < GREATEST(j.jumlah_mahasiswa, COALESCE(j.kuota,0))'), param))[0].length,
    sesi_tanpa_dosen: (await conn.query(`SELECT j.id FROM jadwal j WHERE ${W('j')} AND j.dosen_id IS NULL`, param))[0].length,
    sesi_terkunci: (input.sesi_terkunci || []).length,
    sesi_arus_cepat: arus.length
  };
  return { hasil, info };
}

const INFORMATIF = new Set(['Penawaran tidak dijadwalkan (kurang peserta atau beda periode)', 'C1 sesi tidak terjadwal (dilaporkan)', 'Preferensi: MK 6 SKS di satu hari']);

function koneksi() {
  return mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3307), user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '', database: process.env.DB_NAME || 'penjadwalan_ai', dateStrings: true
  });
}

const baca = folder => ['input.json', 'output.json'].map(f => JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')));

module.exports = { validasi, koneksi, baca, INFORMATIF };

if (require.main === module) {
  (async () => {
    const folder = process.argv[2];
    if (!folder) throw new Error('Pemakaian: node validasi_jadwal.js <folder log eksekusi>');
    const conn = await koneksi();
    try {
      const { hasil, info } = await validasi(conn, ...baca(folder));
      let pelanggaran = 0;
      for (const [nama, rows] of Object.entries(hasil)) {
        if (!INFORMATIF.has(nama)) pelanggaran += rows.length;
        console.log(`${rows.length === 0 ? 'OK   ' : INFORMATIF.has(nama) ? 'INFO ' : 'GAGAL'} ${nama}: ${rows.length}`);
        if (rows.length) console.log('      ', JSON.stringify(rows.slice(0, 5)));
      }
      console.log('\nInfo:', JSON.stringify(info));
      console.log(`Total pelanggaran: ${pelanggaran}`);
      process.exitCode = pelanggaran ? 1 : 0;
    } finally {
      await conn.end();
    }
  })().catch(e => { console.error(e.message); process.exitCode = 2; });
}
