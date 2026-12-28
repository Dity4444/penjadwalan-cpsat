import { useState, useEffect, useMemo, useRef } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';
import type { SesiGagal } from '@/lib/schedulingAI';
import type { RuanganKhususDiabaikan } from '@/lib/ruanganKhusus';
import PilihPeriode from '@/components/PilihPeriode';
import { usePeriode } from '@/lib/usePeriode';
import { pesanGenapTerkunci } from '@/lib/periodeAkademik';
import { unduhFile } from '@/lib/unduhFile';
import RencanaPindahJadwal from '@/components/RencanaPindahJadwal';
import { type ColorPalette, getFallbackColor, kunciWarna, petaWarna, tipeWarna } from '@/lib/warnaJadwal';

// ─── Konstanta Slot Waktu & Jam Istirahat ─────────────────────────────────────
const SLOT_DURATION = 50; // menit

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60).toString().padStart(2, '0');
  const m = (minutes % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export interface MasterTimeSlot {
  label: string;
  start: string;
  end: string;
}

/**
 * 12 Slot Waktu Resmi Kampus:
 * - Sesi 1: 07:00-07:50, 07:50-08:40, 08:40-09:30, 09:30-10:20, 10:20-11:10, 11:10-12:00
 * - Istirahat 1: 12:00 - 12:30
 * - Sesi 2: 12:30-13:20, 13:20-14:10, 14:10-15:00
 * - Istirahat 2: 15:00 - 15:30
 * - Sesi 3: 15:30-16:20, 16:20-17:10, 17:10-18:00
 */
const MASTER_TIME_SLOTS: MasterTimeSlot[] = [
  { label: '07:00 - 07:50', start: '07:00', end: '07:50' },
  { label: '07:50 - 08:40', start: '07:50', end: '08:40' },
  { label: '08:40 - 09:30', start: '08:40', end: '09:30' },
  { label: '09:30 - 10:20', start: '09:30', end: '10:20' },
  { label: '10:20 - 11:10', start: '10:20', end: '11:10' },
  { label: '11:10 - 12:00', start: '11:10', end: '12:00' },
  { label: '12:30 - 13:20', start: '12:30', end: '13:20' },
  { label: '13:20 - 14:10', start: '13:20', end: '14:10' },
  { label: '14:10 - 15:00', start: '14:10', end: '15:00' },
  { label: '15:30 - 16:20', start: '15:30', end: '16:20' },
  { label: '16:20 - 17:10', start: '16:20', end: '17:10' },
  { label: '17:10 - 18:00', start: '17:10', end: '18:00' },
];

// Palet warna kartu mata kuliah ada di lib/warnaJadwal.ts, dipakai bersama dengan export Excel
const getTipeBadgeColor = (tipe: string) => tipeWarna(tipe).kelas;

interface JadwalDetail {
  id: number;
  mata_kuliah_nama: string;
  mata_kuliah_kode: string;
  sks: number;
  tipe: string;
  mata_kuliah_semester: number;
  dosen_nama: string | null;
  id_dosen: string | null;
  ruangan_id?: number | null;
  ruangan_nama: string | null;
  ruangan_kode: string | null;
  hari: string | null;
  jam_mulai: string | null;
  jam_selesai: string | null;
  tahun_ajaran: string;
  semester: string;
  kelas?: string | null;
  jumlah_mahasiswa?: number;
  is_mkwu?: number;
}

type PilihanDitutup = { kode: string; nama: string; alasan: string };
type MkBedaPeriode = { kode: string; nama: string; semester: number };
type KuotaDisesuaikan = { kode: string; nama: string; kuota: number; menjadi: number; jumlah_kelas: number };
type PesertaArusCepat = { kode: string; nama: string; mode: string; semester: number; total: number; sudah_arus_cepat: number; peserta: number };
type KelasPaket = { semester: number; jumlah_kelas: number; jumlah_mahasiswa: number; penentu: string };

interface Dosen {
  id: number;
  nama: string;
  id_dosen: string;
}

const HARI_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export default function JadwalPage() {
  const [jadwalList, setJadwalList] = useState<JadwalDetail[]>([]);
  const [filteredJadwalList, setFilteredJadwalList] = useState<JadwalDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const periode = usePeriode();
  const { siap, tahunAjaran, semester } = periode;
  // Nomor permintaan terakhir; jawaban periode sebelumnya yang datang terlambat diabaikan
  const permintaan = useRef(0);
  const [dosenList, setDosenList] = useState<Dosen[]>([]);
  const [selectedDosen, setSelectedDosen] = useState<string>('');
  const [selectedMKSemester, setSelectedMKSemester] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [sesiGagal, setSesiGagal] = useState<SesiGagal[]>([]);
  const [ruanganDiabaikan, setRuanganDiabaikan] = useState<RuanganKhususDiabaikan[]>([]);
  const [kelasPaket, setKelasPaket] = useState<KelasPaket[]>([]);
  const [pesertaArus, setPesertaArus] = useState<PesertaArusCepat[]>([]);
  const [pilihanDitutup, setPilihanDitutup] = useState<PilihanDitutup[]>([]);
  const [mkBedaPeriode, setMkBedaPeriode] = useState<MkBedaPeriode[]>([]);
  // MK wajib/Rekap yang belum ada di Set Jadwal dan ikut dibuka saat generate
  const [dibukaOtomatis, setDibukaOtomatis] = useState<Array<{ kode: string; nama: string }>>([]);
  // Genap baru dapat di-generate setelah jadwal Ganjil pada tahun ajaran yang sama ada
  const [genapTerkunci, setGenapTerkunci] = useState(false);
  const [kuotaDisesuaikan, setKuotaDisesuaikan] = useState<KuotaDisesuaikan[]>([]);
  const [activeDay, setActiveDay] = useState<string>('Senin');
  // Sesi yang sedang dibuka di form rencana pindah jadwal
  const [sesiDipindah, setSesiDipindah] = useState<JadwalDetail | null>(null);

  // Hitung SKS per hari untuk dosen yang sedang difilter
  const sksPerHariDosen = HARI_ORDER.reduce((acc, day) => {
    const total = filteredJadwalList
      .filter(j => j.hari === day && j.dosen_nama)
      .reduce((sum, j) => sum + (timeToMinutes(j.jam_selesai!) - timeToMinutes(j.jam_mulai!)) / SLOT_DURATION, 0);
    if (total > 0) acc[day] = total;
    return acc;
  }, {} as Record<string, number>);

  // Pemetaan warna konsisten per mata kuliah
  const mkColorMap = useMemo(
    () => petaWarna(jadwalList.map(j => kunciWarna(j.mata_kuliah_kode, j.mata_kuliah_nama))),
    [jadwalList]
  );

  const getMKColor = (jadwal: JadwalDetail) => {
    const key = kunciWarna(jadwal.mata_kuliah_kode, jadwal.mata_kuliah_nama);
    return mkColorMap.get(key) || getFallbackColor(key);
  };


  useEffect(() => {
    fetchDosen();
  }, []);

  // Ganti periode langsung memuat jadwal periode itu, agar jadwal Ganjil tidak tampak sebagai jadwal Genap.
  // Hasil generate periode sebelumnya juga tidak berlaku lagi.
  useEffect(() => {
    if (!siap) return;
    fetchJadwal(tahunAjaran, semester, selectedDosen);
    setSelectedMKSemester('');
    setErrorMsg('');
    setSuccessMsg('');
    setSesiGagal([]);
    setRuanganDiabaikan([]);
    setKelasPaket([]);
    setPilihanDitutup([]);
    setKuotaDisesuaikan([]);
    setMkBedaPeriode([]); setDibukaOtomatis([]);
    setPesertaArus([]);
  }, [siap, tahunAjaran, semester]);

  useEffect(() => {
    setGenapTerkunci(false);
    if (!siap || semester !== 'Genap') return;
    let batal = false;
    axios.get('/api/jadwal', { params: { tahun_ajaran: tahunAjaran, semester: 'Ganjil' } })
      .then(({ data }) => {
        if (!batal) setGenapTerkunci(!(data as JadwalDetail[]).some(j => j.hari));
      })
      .catch(error => console.error('Error memeriksa jadwal Ganjil:', error));
    return () => { batal = true; };
  }, [siap, tahunAjaran, semester]);

  useEffect(() => {
    if (selectedMKSemester === '') {
      setFilteredJadwalList(jadwalList);
    } else {
      setFilteredJadwalList(jadwalList.filter(j => Number(j.mata_kuliah_semester) === parseInt(selectedMKSemester)));
    }
  }, [selectedMKSemester, jadwalList]);

  const fetchDosen = async () => {
    try {
      const response = await axios.get('/api/dosen');
      setDosenList(response.data);
    } catch (error) {
      console.error('Error fetching dosen:', error);
    }
  };

  const fetchJadwal = async (
    ta: string = tahunAjaran,
    sem: string = semester,
    dosenId: string = selectedDosen
  ) => {
    const nomor = ++permintaan.current;
    try {
      let url = `/api/jadwal?tahun_ajaran=${encodeURIComponent(ta)}&semester=${encodeURIComponent(sem)}`;
      if (dosenId) {
        url += `&dosen_id=${dosenId}`;
      }
      const response = await axios.get(url);
      if (nomor !== permintaan.current) return;
      setJadwalList(response.data);
      setFilteredJadwalList(response.data);
    } catch (error) {
      console.error('Error fetching jadwal:', error);
      if (nomor === permintaan.current) setJadwalList([]);
    }
  };

  const handleGenerateSchedule = async () => {
    if (
      !confirm(
        `Generate jadwal semester ${semester} ${tahunAjaran}? Jadwal lama pada periode ini akan diganti. Jadwal periode lain tidak berubah.`
      )
    ) {
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    setSesiGagal([]);
    setRuanganDiabaikan([]);
    setKelasPaket([]);
    setPilihanDitutup([]);
    setKuotaDisesuaikan([]);
    setMkBedaPeriode([]); setDibukaOtomatis([]);
    setPesertaArus([]);
    try {
      const response = await axios.post('/api/generate-schedule', {
        tahun_ajaran: tahunAjaran,
        semester: semester
      });
      const { count, unscheduled, ruangan_khusus_diabaikan, kelas_paket, pilihan_tidak_dibuka, kuota_disesuaikan, mk_beda_periode, peserta_arus_cepat, dibuka_otomatis } = response.data as {
        count: number;
        unscheduled: SesiGagal[];
        ruangan_khusus_diabaikan: RuanganKhususDiabaikan[];
        kelas_paket?: KelasPaket[];
        pilihan_tidak_dibuka?: PilihanDitutup[];
        kuota_disesuaikan?: KuotaDisesuaikan[];
        mk_beda_periode?: MkBedaPeriode[];
        dibuka_otomatis?: Array<{ kode: string; nama: string }>;
        peserta_arus_cepat?: PesertaArusCepat[];
      };
      setKelasPaket(kelas_paket || []);
      setPilihanDitutup(pilihan_tidak_dibuka || []);
      setKuotaDisesuaikan(kuota_disesuaikan || []);
      setMkBedaPeriode(mk_beda_periode || []);
      setDibukaOtomatis(dibuka_otomatis || []);
      setPesertaArus(peserta_arus_cepat || []);
      setSuccessMsg(
        `Berhasil generate ${count} jadwal semester ${semester} ${tahunAjaran}!` +
        (semester === 'Ganjil' ? ' Lanjutkan ke halaman Set Jadwal untuk menambah atau memilih periode Genap.' : '')
      );
      setSesiGagal(unscheduled);
      setRuanganDiabaikan(ruangan_khusus_diabaikan);
      // Panggil fetchJadwal dengan nilai eksplisit (bukan closure) agar data terbaru tampil
      await fetchJadwal(tahunAjaran, semester, selectedDosen);
    } catch (error: any) {
      console.error('Error generating schedule:', error);
      const rawMsg: string = error.response?.data?.error || 'Gagal generate jadwal. Pastikan data mata kuliah, dosen, dan ruangan sudah lengkap.';
      setErrorMsg(rawMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const periode = `tahun_ajaran=${encodeURIComponent(tahunAjaran)}&semester=${encodeURIComponent(semester)}`;
      await unduhFile(`/api/jadwal-export?${periode}`, `jadwal-${semester.toLowerCase()}-${tahunAjaran.replace('/', '-')}.xlsx`);
    } catch (error) {
      console.error('Error exporting jadwal:', error);
      alert('Gagal mengekspor. Pastikan jadwal periode ini sudah dibuat.');
    }
  };

  // ─── Data terjadwal & tidak terjadwal ──────────────────────────────────────
  const scheduledList = filteredJadwalList.filter(j => j.hari && j.jam_mulai);
  const unscheduledList = filteredJadwalList.filter(j => !j.hari || !j.jam_mulai);

  // Daftar MK unik yang ada pada hari aktif untuk referensi warna
  const activeDayMks = useMemo(() => {
    const seen = new Map<string, { nama: string; kode: string; color: ColorPalette }>();
    scheduledList
      .filter(j => j.hari === activeDay)
      .forEach(j => {
        const key = (j.mata_kuliah_kode || j.mata_kuliah_nama || '').trim();
        if (key && !seen.has(key)) {
          seen.set(key, {
            nama: j.mata_kuliah_nama,
            kode: j.mata_kuliah_kode,
            color: mkColorMap.get(key) || getFallbackColor(key),
          });
        }
      });
    return Array.from(seen.values());
  }, [scheduledList, activeDay, mkColorMap]);

  // Hanya semester MK yang memang ada di jadwal periode ini
  const semesterTersedia = Array.from(new Set(jadwalList.map(j => Number(j.mata_kuliah_semester))))
    .filter(sem => sem > 0).sort((a, b) => a - b);

  function getRoomsForDay(day: string): string[] {
    const rooms = new Set<string>();
    let hasDaring = false;
    scheduledList
      .filter(j => j.hari === day)
      .forEach(j => {
        if (j.ruangan_nama) {
          rooms.add(j.ruangan_nama);
        } else {
          hasDaring = true;
        }
      });
    const roomList = Array.from(rooms).sort();
    if (hasDaring) {
      roomList.push('Daring (Online)');
    }
    return roomList;
  }

  /**
   * Transposed grid: baris = slot waktu, kolom = ruangan.
   * Kembalikan array per TIME_SLOT:
   *   rows[slotIdx][roomIdx] = { jadwals: JadwalDetail[], rowspan, skip } | null
   */
  type CellData = { jadwals: JadwalDetail[]; rowspan: number; skip: boolean } | null;

  function buildTransposedGrid(day: string) {
    const rooms = getRoomsForDay(day);
    const dayJadwal = scheduledList.filter(j => j.hari === day);
    const daySlots = MASTER_TIME_SLOTS;

    // Bangun matriks [slot][room]
    const matrix: CellData[][] = daySlots.map(() => rooms.map(() => null));

    rooms.forEach((room, roomIdx) => {
      const roomJadwal = dayJadwal.filter(j => {
        if (room === 'Daring (Online)') {
          return !j.ruangan_nama || j.tipe === 'daring';
        }
        return j.ruangan_nama === room;
      });

      roomJadwal.forEach(j => {
        const startMin = timeToMinutes(j.jam_mulai!);
        const endMin = timeToMinutes(j.jam_selesai!);
        const startIdx = daySlots.findIndex(s => timeToMinutes(s.start) === startMin);
        if (startIdx === -1) return;
        const endIdx = daySlots.findIndex(s => timeToMinutes(s.end) === endMin);
        const rowspan = endIdx !== -1 && endIdx >= startIdx
          ? (endIdx - startIdx + 1)
          : Math.max(1, Math.round((endMin - startMin) / SLOT_DURATION));

        const existing = matrix[startIdx][roomIdx];
        if (!existing) {
          matrix[startIdx][roomIdx] = { jadwals: [j], rowspan, skip: false };
        } else {
          existing.jadwals.push(j);
          existing.rowspan = Math.max(existing.rowspan, rowspan);
        }

        for (let k = startIdx + 1; k < startIdx + rowspan && k < daySlots.length; k++) {
          if (!matrix[k][roomIdx]) {
            matrix[k][roomIdx] = { jadwals: [], rowspan: 0, skip: true };
          }
        }
      });
    });

    return { rooms, matrix, daySlots };
  }

  function hasScheduleForDay(day: string) {
    return scheduledList.some(j => j.hari === day);
  }

  const gridData = buildTransposedGrid(activeDay);

  return (
    <Layout>
      <div className="max-w-full mx-auto px-2">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-primary mb-4">Jadwal Perkuliahan</h1>

          {/* ─── Filter Panel ─────────────────────────────────────────────── */}
          <div className="card mb-6">
            <div className="flex flex-wrap gap-4 items-end">
              <PilihPeriode periode={periode} disabled={loading} />
              <div>
                <label className="label">Filter Dosen</label>
                <select
                  className="input-field"
                  value={selectedDosen}
                  onChange={(e) => setSelectedDosen(e.target.value)}
                >
                  <option value="">Semua Dosen</option>
                  {dosenList.map(dosen => (
                    <option key={dosen.id} value={dosen.id}>
                      {dosen.nama} ({dosen.id_dosen})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Filter Semester MK</label>
                <select
                  className="input-field"
                  value={selectedMKSemester}
                  onChange={(e) => setSelectedMKSemester(e.target.value)}
                >
                  <option value="">Semua Semester</option>
                  {semesterTersedia.map(sem => (
                    <option key={sem} value={sem}>Semester {sem}</option>
                  ))}
                  <option value="0">Pilihan</option>
                </select>
              </div>
              <button
                onClick={() => fetchJadwal(tahunAjaran, semester, selectedDosen)}
                className="btn-secondary"
              >
                Lihat Jadwal
              </button>
              <button onClick={handleExport} disabled={loading || !siap} className="btn-secondary">
                Ekspor Excel
              </button>
              <button
                onClick={handleGenerateSchedule}
                disabled={loading || !siap || genapTerkunci}
                className="btn-primary bg-secondary hover:bg-secondary-dark disabled:opacity-50"
              >
                {loading ? '⏳ Generating...' : '🤖 Generate Jadwal AI'}
              </button>
            </div>
            {genapTerkunci && (
              <p className="text-sm text-yellow-700 mt-3">🔒 {pesanGenapTerkunci(tahunAjaran)}</p>
            )}
          </div>

          {/* ─── Notifikasi ───────────────────────────────────────────────── */}
          {successMsg && (
            <div className="card bg-green-50 border-l-4 border-green-500 mb-4">
              <div className="flex items-start gap-3">
                <span className="text-green-600 text-xl">✅</span>
                <div>
                  <p className="font-semibold text-green-800">{successMsg}</p>
                </div>
                <button onClick={() => setSuccessMsg('')} className="ml-auto text-green-400 hover:text-green-700 text-lg font-bold">×</button>
              </div>
            </div>
          )}

          {sesiGagal.length > 0 && (
            <div className="card border-l-4 border-yellow-400 bg-yellow-50 mb-4">
              <div className="flex justify-between items-start mb-1">
                <h3 className="font-bold text-yellow-800 text-sm">⚠️ {sesiGagal.length} Sesi Kuliah Gagal Dijadwalkan</h3>
                <button onClick={() => setSesiGagal([])} className="text-yellow-400 hover:text-yellow-700 text-lg font-bold leading-none">×</button>
              </div>
              <ul className="text-sm text-yellow-700 mb-1 space-y-1 max-h-60 overflow-y-auto">
                {sesiGagal.map((sesi, i) => (
                  <li key={i}>
                    <strong>{sesi.nama}</strong>
                    {sesi.kode && ` (${sesi.kode})`}
                    {sesi.kelas && ` kelas ${sesi.kelas}`}: {sesi.alasan}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-yellow-600 mt-2">
                💡 Periksa kapasitas di halaman <strong>Ruangan</strong> dan waktu berhalangan di halaman <strong>Dosen</strong>, lalu generate ulang jadwal.
              </p>
            </div>
          )}

          {kelasPaket.length > 0 && (
            <div className="card border-l-4 border-blue-400 bg-blue-50 mb-4">
              <h3 className="font-bold text-blue-800 text-sm mb-1">Kelas paket yang dipakai</h3>
              <p className="text-sm text-blue-700">
                {kelasPaket.map(k => `Semester ${k.semester}: ${k.jumlah_kelas} kelas (${k.jumlah_mahasiswa} mhs)`).join(' · ')}
              </p>
            </div>
          )}

          {pesertaArus.length > 0 && (
            <div className="card border-l-4 border-blue-400 bg-blue-50 mb-4">
              <h3 className="font-bold text-blue-800 text-sm mb-1">Jumlah mahasiswa dengan jalur arus cepat</h3>
              <ul className="text-sm text-blue-700 space-y-0.5">
                {pesertaArus.map(p => (
                  <li key={p.kode}>
                    {p.nama}: {p.mode === 'arus_cepat'
                      ? `${p.peserta} mahasiswa arus cepat semester ${p.semester} (IPK > 3.5)`
                      : `${p.total} − ${p.sudah_arus_cepat} yang sudah mengambil lewat arus cepat = ${p.peserta} mahasiswa`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {kuotaDisesuaikan.length > 0 && (
            <div className="card border-l-4 border-yellow-400 bg-yellow-50 mb-4">
              <h3 className="font-bold text-yellow-800 text-sm mb-1">Kuota tidak muat di ruangan, kelas dibagi lagi</h3>
              <p className="text-sm text-yellow-700">
                {kuotaDisesuaikan.map(k => `${k.nama}: kuota ${k.kuota} menjadi ${k.menjadi} (${k.jumlah_kelas} kelas)`).join(' · ')}
              </p>
            </div>
          )}

          {pilihanDitutup.length > 0 && (
            <div className="card border-l-4 border-yellow-400 bg-yellow-50 mb-4">
              <h3 className="font-bold text-yellow-800 text-sm mb-1">Mata kuliah tidak dijadwalkan karena pesertanya kurang</h3>
              <ul className="text-sm text-yellow-700 space-y-0.5">
                {pilihanDitutup.map(p => <li key={p.kode}><strong>{p.nama}</strong>: {p.alasan}</li>)}
              </ul>
            </div>
          )}

          {dibukaOtomatis.length > 0 && (
          <div className="card border-l-4 border-blue-400 mb-4">
            <h3 className="font-bold text-blue-800 text-sm mb-1">Mata kuliah yang baru dibuka otomatis</h3>
            <p className="text-sm text-blue-700">{dibukaOtomatis.map(mk => mk.nama).join(' · ')}</p>
            <p className="text-xs text-blue-600 mt-1">Bila tidak ingin dijadwalkan, tutup di halaman Set Jadwal, simpan, lalu generate ulang.</p>
          </div>
        )}

        {mkBedaPeriode.length > 0 && (
            <div className="card border-l-4 border-yellow-400 bg-yellow-50 mb-4">
              <h3 className="font-bold text-yellow-800 text-sm mb-1">Mata kuliah tidak dijadwalkan karena bukan semester {semester}</h3>
              <p className="text-sm text-yellow-700">{mkBedaPeriode.map(mk => `${mk.nama} (semester ${mk.semester})`).join(' · ')}</p>
            </div>
          )}

          {ruanganDiabaikan.length > 0 && (
            <div className="card border-l-4 border-yellow-400 bg-yellow-50 mb-4">
              <div className="flex justify-between items-start mb-1">
                <h3 className="font-bold text-yellow-800 text-sm">⚠️ {ruanganDiabaikan.length} Sesi Tidak Memakai Ruangan Khusus Dosen</h3>
                <button onClick={() => setRuanganDiabaikan([])} className="text-yellow-400 hover:text-yellow-700 text-lg font-bold leading-none">×</button>
              </div>
              <ul className="text-sm text-yellow-700 mb-1 space-y-1 max-h-60 overflow-y-auto">
                {ruanganDiabaikan.map((sesi, i) => (
                  <li key={i}>
                    <strong>{sesi.dosen}</strong>, {sesi.nama}
                    {sesi.kelas && ` kelas ${sesi.kelas}`}: ditempatkan di {sesi.ruangan} karena {sesi.alasan}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-yellow-600 mt-2">
                💡 Aktifkan ruangannya di halaman <strong>Ruangan</strong> atau ganti ruangan khusus di halaman <strong>Dosen</strong>, lalu generate ulang jadwal.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="card border-l-4 border-red-500 bg-red-50 mb-4">
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold text-red-700 text-sm">⚠️ Gagal Generate Jadwal</h3>
                <button onClick={() => setErrorMsg('')} className="text-red-400 hover:text-red-700 text-lg font-bold leading-none">×</button>
              </div>
              <ul className="space-y-1.5">
                {errorMsg.split('\n').map((line, i) => {
                  if (!line.trim()) return null;
                  const isHeader = line.startsWith('Tidak ada solusi') || line.startsWith('Solver belum dijalankan');
                  const isError = line.startsWith('❌');
                  const isWarning = line.startsWith('⚠️');
                  return (
                    <li key={i} className={`text-sm rounded px-2 py-1 ${isHeader ? 'font-semibold text-red-800' :
                        isError ? 'bg-red-100 text-red-800' :
                          isWarning ? 'bg-yellow-100 text-yellow-800' :
                            'text-gray-700'
                      }`}>
                      {line}
                    </li>
                  );
                })}
              </ul>
              {!errorMsg.startsWith('Solver belum dijalankan') && (
                <p className="text-xs text-gray-500 mt-3">
                  💡 Saran: periksa halaman <strong>Dosen</strong> (penugasan MK), <strong>Ruangan</strong> (kapasitas), dan <strong>Set Jadwal</strong> (MK yang dibuka).
                </p>
              )}
            </div>
          )}

          {loading && (
            <div className="card bg-yellow-50 border-l-4 border-secondary mb-6">
              <div className="flex items-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-secondary mr-4"></div>
                <div>
                  <h3 className="font-semibold text-secondary-dark">AI Sedang Bekerja...</h3>
                  <p className="text-sm text-gray-600">Mengoptimalkan jadwal dengan algoritma CP-SAT OR-Tools</p>
                </div>
              </div>
            </div>
          )}

          {/* ─── Distribusi SKS Per Hari (saat ada filter dosen) ─────────── */}
          {selectedDosen && Object.keys(sksPerHariDosen).length > 0 && (
            <div className="card bg-gradient-to-r from-slate-50 to-slate-100 mb-4">
              <div className="text-sm font-semibold text-gray-700 mb-3">Distribusi SKS per Hari — Dosen Terpilih</div>
              <div className="flex flex-wrap gap-3">
                {HARI_ORDER.map(day => {
                  const sks = sksPerHariDosen[day];
                  if (!sks) return null;
                  return (
                    <div key={day} className="flex-1 min-w-[90px] rounded-lg border border-gray-200 p-3 bg-white">
                      <div className="text-xs font-semibold text-gray-600 mb-1">{day}</div>
                      <div className="text-lg font-bold text-gray-800">{sks} SKS</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* Timetable Grid                                                     */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {filteredJadwalList.length === 0 ? (
          <div className="card text-center py-12">
            <div className="text-6xl mb-4">📅</div>
            <h3 className="text-xl font-semibold text-gray-700 mb-2">Belum Ada Jadwal</h3>
            <p className="text-gray-500 mb-4">Generate jadwal menggunakan AI untuk memulai</p>
          </div>
        ) : (
          <>
            {/* ─── Tab Hari ───────────────────────────────────────────────── */}
            <div className="card mb-0 pb-0">
              {/* Legend */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs text-gray-600">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-semibold text-gray-700">Tipe Perkuliahan:</span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-3 h-3 rounded bg-emerald-100 border border-emerald-300"></span>
                    Luring
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-3 h-3 rounded bg-blue-100 border border-blue-300"></span>
                    Daring
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-3 h-3 rounded bg-amber-100 border border-amber-300"></span>
                    Bauran
                  </span>
                </div>
                <div className="flex items-center gap-2 text-gray-500">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                  <span>Warna kartu per mata kuliah</span>
                  <span className="text-gray-300">|</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    ⏸️ Istirahat: 12:00–12:30 & 15:00–15:30 (Jumat: 11:30–13:00)
                  </span>
                  <span className="text-gray-300">|</span>
                  <span className="italic text-gray-400">1 baris = 50 menit (1 SKS)</span>
                  <span className="text-gray-300">|</span>
                  <span className="text-primary font-medium">Klik kartu jadwal untuk rencana pindah</span>
                </div>
              </div>

              {/* Referensi Mata Kuliah pada Hari Aktif */}
              {activeDayMks.length > 0 && (
                <div className="mb-4 pt-2 border-t border-gray-100">
                  <div className="text-[11px] font-semibold text-gray-600 mb-1.5">
                    Mata Kuliah pada Hari {activeDay} ({activeDayMks.length}):
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 max-h-24 overflow-y-auto">
                    {activeDayMks.map(mk => (
                      <span
                        key={mk.kode || mk.nama}
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border-l-4 border ${mk.color.borderL} ${mk.color.border} ${mk.color.bg} ${mk.color.text}`}
                      >
                        <span className="font-semibold">{mk.nama}</span>
                        {mk.kode && <span className="opacity-70 text-[10px]">({mk.kode})</span>}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab buttons */}
              <div className="flex gap-1 border-b border-gray-200 mb-0 overflow-x-auto">
                {HARI_ORDER.map(day => {
                  const hasData = hasScheduleForDay(day);
                  const isActive = activeDay === day;
                  return (
                    <button
                      key={day}
                      onClick={() => setActiveDay(day)}
                      className={`px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-all whitespace-nowrap ${isActive
                          ? 'border-primary text-primary bg-primary/5'
                          : hasData
                            ? 'border-transparent text-gray-600 hover:text-primary hover:border-gray-300'
                            : 'border-transparent text-gray-300 cursor-default'
                        }`}
                      disabled={!hasData && !isActive}
                    >
                      {day}
                      {hasData && (
                        <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${isActive ? 'bg-primary text-white' : 'bg-gray-200 text-gray-600'
                          }`}>
                          {scheduledList.filter(j => j.hari === day).length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ─── Timetable CSS Grid ───────────────────────────────────────── */}
            <div className="card rounded-t-none mt-0 pt-4 overflow-x-auto">
              {!hasScheduleForDay(activeDay) ? (
                <div className="text-center py-10 text-gray-400">
                  <div className="text-4xl mb-2">📭</div>
                  <p>Tidak ada jadwal pada hari {activeDay}</p>
                </div>
              ) : (
                <div
                  className="grid border border-gray-300 rounded bg-white text-xs select-none"
                  style={{
                    gridTemplateColumns: `115px repeat(${gridData.rooms.length}, 165px)`,
                    gridTemplateRows: `38px repeat(${gridData.daySlots.length}, 56px)`,
                    minWidth: `${115 + gridData.rooms.length * 165}px`,
                    width: `${115 + gridData.rooms.length * 165}px`,
                  }}
                >
                  {/* 1. Header Jam */}
                  <div
                    className="sticky left-0 z-30 bg-gray-100 border-b border-r border-gray-300 px-2 py-2 text-center font-semibold text-gray-700 flex items-center justify-center text-xs shadow-xs"
                    style={{ gridColumn: 1, gridRow: 1 }}
                  >
                    Jam
                  </div>

                  {/* 2. Header Kolom per Ruangan */}
                  {gridData.rooms.map((room, rIdx) => (
                    <div
                      key={room}
                      className="bg-gray-100 border-b border-r border-gray-300 px-2 py-2 text-center font-semibold text-gray-700 flex items-center justify-center text-xs whitespace-nowrap"
                      style={{ gridColumn: rIdx + 2, gridRow: 1 }}
                    >
                      {room}
                    </div>
                  ))}

                  {/* 3. Kolom Jam di sebelah kiri (Sticky) */}
                  {gridData.daySlots.map((slotObj, slotIdx) => (
                    <div
                      key={slotObj.label}
                      className="sticky left-0 z-20 bg-gray-100 border-b border-r border-gray-300 px-2 py-1 text-center font-semibold text-gray-800 flex items-center justify-center text-xs whitespace-nowrap shadow-xs"
                      style={{ gridColumn: 1, gridRow: slotIdx + 2 }}
                    >
                      {slotObj.label}
                    </div>
                  ))}

                  {/* 4. Background Grid Cells (Slot Kosong & Jam Istirahat) */}
                  {gridData.daySlots.map((slotObj, slotIdx) => {
                    const isJumatBreak = activeDay === 'Jumat' && (slotObj.start === '11:10' || slotObj.start === '12:30');
                    return gridData.rooms.map((room, rIdx) => (
                      <div
                        key={`cell-${slotIdx}-${rIdx}`}
                        className={`border-b border-r border-gray-200 transition-colors ${
                          isJumatBreak ? 'bg-amber-50/30' : 'bg-white hover:bg-gray-50/40'
                        }`}
                        style={{ gridColumn: rIdx + 2, gridRow: slotIdx + 2 }}
                      >
                        {isJumatBreak && rIdx === 0 && (
                          <div className="h-full flex items-center justify-center text-gray-400 italic text-[10px] pointer-events-none">
                            Istirahat Sholat Jumat (11:30–13:00)
                          </div>
                        )}
                      </div>
                    ));
                  })}

                  {/* 5. Kartu Jadwal Mata Kuliah (Blok Proporsional sesuai Durasi SKS) */}
                  {gridData.rooms.map((room, rIdx) => {
                    return gridData.daySlots.map((_, slotIdx) => {
                      const cell = gridData.matrix[slotIdx][rIdx];
                      if (!cell || cell.skip || cell.jadwals.length === 0) return null;
                      const { jadwals, rowspan } = cell;

                      return (
                        <div
                          key={`card-${rIdx}-${slotIdx}`}
                          className="z-10 p-1 pointer-events-auto"
                          style={{
                            gridColumn: rIdx + 2,
                            gridRow: `${slotIdx + 2} / span ${rowspan}`,
                          }}
                        >
                          <div className="h-full w-full flex flex-col gap-1">
                            {jadwals.map((jadwal, jIdx) => {
                              const mkColor = getMKColor(jadwal);
                              const badgeColor = getTipeBadgeColor(jadwal.tipe);
                              const tipeLabel = jadwal.tipe === 'daring' ? 'Daring' : jadwal.tipe === 'bauran' ? 'Bauran' : 'Luring';
                              const actualSks = (jadwal.jam_mulai && jadwal.jam_selesai)
                                ? Math.round((timeToMinutes(jadwal.jam_selesai) - timeToMinutes(jadwal.jam_mulai)) / SLOT_DURATION)
                                : jadwal.sks;

                              return (
                                <button
                                  type="button"
                                  key={jadwal.id || jIdx}
                                  onClick={() => setSesiDipindah(jadwal)}
                                  title="Klik untuk membuat rencana pindah jadwal"
                                  className={`group relative h-full w-full text-left flex-1 flex flex-col justify-between border-l-4 ${mkColor.borderL} border ${mkColor.border} ${mkColor.bg} rounded p-1.5 shadow-xs transition-shadow hover:shadow-md hover:ring-2 hover:ring-primary/40 cursor-pointer`}
                                >
                                  <span className="absolute top-1 right-1 hidden group-hover:inline-flex items-center gap-0.5 rounded bg-white/90 px-1 text-[10px] font-semibold text-primary shadow-xs">
                                    ✏️ Pindah
                                  </span>
                                  <div>
                                    <div className={`font-semibold ${mkColor.text} leading-tight mb-0.5 text-xs line-clamp-2`}>
                                      {jadwal.mata_kuliah_nama}
                                      {jadwal.kelas ? ` — ${jadwal.kelas}` : ''}
                                    </div>
                                    <div className="text-gray-600 text-[11px] leading-tight truncate">
                                      {jadwal.dosen_nama || (Number(jadwal.is_mkwu) ? <em className="text-gray-500 font-normal">Ditentukan universitas</em> : <em className="text-red-400 font-normal">— Belum memiliki dosen pengajar</em>)}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 mt-1 flex-wrap pt-1 border-t border-black/5">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${badgeColor}`}>
                                      {tipeLabel}
                                    </span>
                                    <span className="text-gray-600 text-[10px] font-semibold">
                                      {actualSks} SKS
                                    </span>
                                    <span className="text-gray-500 text-[10px] ml-auto font-mono">
                                      {jadwal.jam_mulai?.substring(0, 5)}–{jadwal.jam_selesai?.substring(0, 5)}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    });
                  })}
                </div>
              )}
            </div>

            {sesiDipindah && (
              <RencanaPindahJadwal
                jadwal={sesiDipindah}
                onTutup={() => setSesiDipindah(null)}
                onDiterapkan={async pesan => {
                  setSesiDipindah(null);
                  await fetchJadwal();
                  setSuccessMsg(pesan);
                }}
              />
            )}

            {/* ─── MK Tidak Terjadwal ─────────────────────────────────────── */}
            {unscheduledList.length > 0 && (
              <div className="card mt-6">
                <h3 className="font-bold text-red-700 text-sm mb-3">
                  ⚠️ Mata Kuliah Belum Terjadwal ({unscheduledList.length})
                </h3>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-red-50">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Mata Kuliah</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Kelas</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Semester MK</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Dosen</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Tipe</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">SKS</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {unscheduledList.map(jadwal => (
                        <tr key={jadwal.id} className="bg-red-50/60">
                          <td className="px-4 py-3">
                            <div className="font-medium text-gray-900">{jadwal.mata_kuliah_nama}</div>
                            <div className="text-gray-500 text-xs">{jadwal.mata_kuliah_kode}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                            {jadwal.kelas ? `Kelas ${jadwal.kelas}` : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {Number(jadwal.mata_kuliah_semester) === 0 ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800">Pilihan</span>
                            ) : (
                              `Semester ${jadwal.mata_kuliah_semester}`
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                            {jadwal.dosen_nama || (Number(jadwal.is_mkwu) ? <span className="text-gray-500 italic text-xs">Ditentukan universitas</span> : <span className="text-red-400 italic text-xs">— Belum memiliki dosen pengajar</span>)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`px-2 py-1 rounded-full text-xs ${jadwal.tipe === 'daring'
                                ? 'bg-blue-100 text-blue-800'
                                : jadwal.tipe === 'bauran'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : 'bg-green-100 text-green-800'
                              }`}>
                              {jadwal.tipe === 'daring' ? 'Daring' : jadwal.tipe === 'bauran' ? 'Bauran' : 'Luring'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-gray-700">{jadwal.sks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}
