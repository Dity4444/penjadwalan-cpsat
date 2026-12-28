import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Layout from '@/components/Layout';
import { buatBarisRekap, getArusBreakdown, MataKuliahSource, RekapRow } from '@/lib/rekapMkPilihan';
import PilihPeriode from '@/components/PilihPeriode';
import { periodeSemester } from '@/lib/periodeAkademik';
import { usePeriode } from '@/lib/usePeriode';

const KELAS_MINIMAL = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
const SEMESTER_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8];

// Total Aktif = seluruh mahasiswa angkatan di semester arus cepat MK
// Arus Cepat  = mahasiswa IPK > 3.5 angkatan itu, dijadwalkan pada periode ini
// Kelas A-G   = isi tiap kelas menurut hasil generate jadwal (hanya dibaca)
// Arus Normal = Total Aktif - Arus Cepat, mengambil di semester normal
export default function RekapMkPilihanPage() {
  const [courses, setCourses] = useState<RekapRow[]>([]);
  const [mataKuliahList, setMataKuliahList] = useState<MataKuliahSource[]>([]);
  const [adaJadwal, setAdaJadwal] = useState(false);
  const [jumlahPerSemester, setJumlahPerSemester] = useState<Record<number, number>>({});
  const [jumlahIpkTinggiPerSemester, setJumlahIpkTinggiPerSemester] = useState<Record<number, number>>({});
  const [totalMahasiswaAngkatan, setTotalMahasiswaAngkatan] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncStatus, setSyncStatus] = useState('');
  const [syncStatusType, setSyncStatusType] = useState<'success' | 'error' | 'info' | ''>('');
  const [selectedMkId, setSelectedMkId] = useState('');
  /** Menyimpan status penyimpanan semester arus cepat per MK (mk_id → 'saving'|'saved'|'error') */
  const [arusCepatSaveStatus, setArusCepatSaveStatus] = useState<Record<number, string>>({});
  
  const periode = usePeriode();
  const { siap, tahunAjaran, semester: semesterAkademik } = periode;
  /** Periode asal daftar kosong yang diisi dari tahun sebelumnya */
  const [disalinDari, setDisalinDari] = useState<string | null>(null);

  // Simpan otomatis hanya setelah pengguna mengubah isi, bukan setelah data dimuat
  const diubah = useRef(false);
  // Penyimpanan yang masih ditunda, sudah terikat pada periode dan isi saat perubahan dibuat
  const tertunda = useRef<{ timer: number; simpan: () => Promise<void> } | null>(null);
  // Nomor permintaan terakhir; jawaban periode sebelumnya yang datang terlambat diabaikan
  const permintaan = useRef(0);

  const ubahCourses = (ubah: (sebelum: RekapRow[]) => RekapRow[]) => {
    diubah.current = true;
    setCourses(ubah);
  };

  const simpanSegera = async () => {
    const tunggu = tertunda.current;
    if (!tunggu) return;
    window.clearTimeout(tunggu.timer);
    tertunda.current = null;
    await tunggu.simpan();
  };

  const loadCourses = async () => {
    const nomor = ++permintaan.current;
    setLoading(true);
    setSyncStatus('');
    setSyncStatusType('');
    try {
      await simpanSegera();
      const response = await axios.get('/api/rekap-mk-pilihan', {
        params: {
          tahun_ajaran: tahunAjaran,
          semester: semesterAkademik
        }
      });
      if (nomor !== permintaan.current) return;
      diubah.current = false;
      setDisalinDari(response.data?.disalin_dari ?? null);
      setCourses(Array.isArray(response.data?.data) ? response.data.data : []);
      setMataKuliahList(Array.isArray(response.data?.mata_kuliah) ? response.data.mata_kuliah : []);
      setAdaJadwal(Boolean(response.data?.ada_jadwal));
      setJumlahPerSemester(response.data?.jumlah_per_semester || {});
      setJumlahIpkTinggiPerSemester(response.data?.jumlah_ipk_tinggi_per_semester || {});
      setTotalMahasiswaAngkatan(Number(response.data?.total_mahasiswa_aktif) || 0);
      setSyncStatus('Data rekap berhasil dimuat dari database.');
      setSyncStatusType('info');
    } catch (error) {
      console.error('Gagal memuat data rekap:', error);
      if (nomor !== permintaan.current) return;
      diubah.current = false;
      setDisalinDari(null);
      setCourses([]);
      setSyncStatus('Gagal memuat data dari database.');
      setSyncStatusType('error');
    } finally {
      if (nomor === permintaan.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!siap) return;
    // Isian periode sebelumnya tidak boleh tersisa selama periode baru dimuat
    diubah.current = false;
    setCourses([]);
    void loadCourses();
  }, [siap, tahunAjaran, semesterAkademik]);

  // Perubahan terakhir tetap tersimpan saat pindah halaman
  useEffect(() => () => { void simpanSegera(); }, []);

  useEffect(() => {
    if (!diubah.current) {
      return;
    }

    if (tertunda.current) {
      window.clearTimeout(tertunda.current.timer);
    }

    const simpan = async () => {
      setSaving(true);
      try {

        await axios.put('/api/rekap-mk-pilihan', {
          tahun_ajaran: tahunAjaran,
          semester: semesterAkademik,
          entries: courses.map(course => ({ mata_kuliah_id: course.mata_kuliah_id }))
        });
        setDisalinDari(null);
        setSyncStatus(`Perubahan ${tahunAjaran} ${semesterAkademik} tersimpan ke database.`);
        setSyncStatusType('success');
      } catch (error) {
        console.error('Gagal menyimpan data rekap:', error);
        setSyncStatus('Gagal menyimpan ke database.');
        setSyncStatusType('error');
      } finally {
        setSaving(false);
      }
    };
    tertunda.current = { timer: window.setTimeout(() => { void simpanSegera(); }, 800), simpan };
  }, [courses]);

  // Helper untuk mendapatkan semester efektif yang digunakan untuk pengelompokan dan data aktif
  const getCourseEffectiveSemester = (c: RekapRow | MataKuliahSource): number => {
    return c.semester_arus_cepat ? c.semester_arus_cepat : c.semester;
  };

  // Total Aktif / Arus Cepat / Arus Normal untuk satu MK
  const breakdownOf = (c: RekapRow) => getArusBreakdown(c, jumlahPerSemester, jumlahIpkTinggiPerSemester);

  // Minimal A-G; bertambah bila hasil generate membuka lebih banyak kelas
  const daftarKelas = Array.from(new Set([...KELAS_MINIMAL, ...courses.flatMap(c => Object.keys(c.kelas))]))
    .sort((a, b) => a.length - b.length || a.localeCompare(b));

  const summary = useMemo(() => {
    return courses.reduce(
      (acc, course) => {
        const b = breakdownOf(course);
        acc.totalAktif += b.total;
        acc.totalArusCepat += b.arusCepat;
        acc.totalArusNormal += b.arusNormal;
        return acc;
      },
      {
        totalAktif: 0,
        totalArusCepat: 0,
        totalArusNormal: 0
      }
    );
  }, [courses, jumlahPerSemester, jumlahIpkTinggiPerSemester]);

  /** Pilihan arus cepat: semester yang berjalan pada periode ini dan lebih awal dari semester normal MK */
  const pilihanArusCepat = (course: RekapRow) =>
    SEMESTER_OPTIONS.filter(s => periodeSemester(s) === semesterAkademik && (course.semester <= 0 || (s < course.semester && periodeSemester(course.semester) !== semesterAkademik)));

  const handleRemoveCourse = (id: number) => {
    if (!confirm('Hapus mata kuliah ini dari daftar rekap?')) {
      return;
    }
    ubahCourses(prev => prev.filter(course => course.mata_kuliah_id !== id));
    setSyncStatus('Mata kuliah dihapus dari daftar rekap.');
    setSyncStatusType('info');
  };

  const availableMataKuliah = useMemo(
    () => {
      const existingIds = new Set(courses.map(c => c.mata_kuliah_id));
      // Hanya MK yang semester arus cepatnya berjalan pada periode ini; MK tanpa semester tetap boleh di keduanya
      return mataKuliahList.filter(mk => {
        if (existingIds.has(mk.id)) return false;
        const arusCepat = mk.semester_arus_cepat || mk.semester - 1;
        return (mk.semester <= 0 && !mk.semester_arus_cepat) || (arusCepat > 0 && periodeSemester(arusCepat) === semesterAkademik);
      });
    },
    [mataKuliahList, courses, semesterAkademik]
  );

  const handleAddMataKuliahPilihan = () => {
    if (!selectedMkId) {
      alert('Pilih mata kuliah terlebih dahulu.');
      return;
    }

    const target = availableMataKuliah.find(mk => mk.id.toString() === selectedMkId);
    if (!target) {
      alert('Mata kuliah tidak ditemukan.');
      return;
    }

    ubahCourses(prev => [...prev, buatBarisRekap(target)]);
    // Arus cepat bawaan: satu semester lebih awal dari semester normal
    if (!target.semester_arus_cepat && target.semester > 1) {
      void handleSetSemesterArusCepat(target.id, target.semester - 1);
    }
    setSelectedMkId('');
    setSyncStatus('Mata kuliah berhasil ditambahkan ke daftar rekap.');
    setSyncStatusType('success');
  };

  /**
   * Simpan/ubah semester arus cepat untuk MK pilihan tertentu.
   * Langsung hit API mk-pilihan-semester, lalu update state courses
   * agar "Aktif" (jumlah_aktif_pilihan) di-rekalkulasi dari semester baru.
   */
  const handleSetSemesterArusCepat = async (mkId: number, semester: number) => {
    setArusCepatSaveStatus(prev => ({ ...prev, [mkId]: 'saving' }));
    try {
      await axios.post('/api/mk-pilihan-semester', { mata_kuliah_id: mkId, semester });
      // Rekalkulasi Total / Arus Cepat / Arus Normal dari angkatan semester baru
      setCourses(prev => prev.map(c =>
        c.mata_kuliah_id !== mkId ? c : { ...c, semester_arus_cepat: semester }
      ));
      setMataKuliahList(prev => prev.map(mk => (mk.id === mkId ? { ...mk, semester_arus_cepat: semester } : mk)));
      setArusCepatSaveStatus(prev => ({ ...prev, [mkId]: 'saved' }));
      setTimeout(() => setArusCepatSaveStatus(prev => {
        const next = { ...prev };
        delete next[mkId];
        return next;
      }), 2000);
    } catch {
      setArusCepatSaveStatus(prev => ({ ...prev, [mkId]: 'error' }));
    }
  };

  const parseTahunAjaranStart = (ta: string): number => {
    const match = String(ta).trim().match(/^(\d{4})/);
    return match ? parseInt(match[1], 10) : new Date().getFullYear();
  };

  const getAngkatanFromSemester = (sem: number): number => {
    const startYear = parseTahunAjaranStart(tahunAjaran);
    // Gunakan paritas semester MK itu sendiri (ganjil→1, genap→2)
    const offset = sem % 2 !== 0 ? 1 : 2;
    return startYear - Math.floor((sem - offset) / 2);
  };

  const getAngkatanFromCourse = (course: RekapRow): string => {
    const sem = getCourseEffectiveSemester(course);
    if (!sem || sem <= 0) return '-';
    return String(getAngkatanFromSemester(sem));
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold text-primary mb-2">Rekap Kelas & Jumlah Mahasiswa</h1>
            <p className="text-sm text-gray-500 max-w-2xl">
              <span className="font-semibold text-orange-600">Arus Cepat</span> diambil dari jumlah mahasiswa IPK &gt; 3.5 angkatan tersebut.
              Isi kelas A–G terisi otomatis dari hasil generate jadwal.
              <span className="font-semibold text-green-700"> Arus Normal</span> = Total Aktif − Arus Cepat, yaitu mahasiswa yang mengambil di semester normal.
            </p>
          </div>

        </div>

        {(syncStatus || loading || saving) && (
          <div
            className={`rounded-lg border px-4 py-3 text-sm ${
              syncStatusType === 'success'
                ? 'bg-green-50 text-green-800 border-green-200'
                : syncStatusType === 'error'
                ? 'bg-red-50 text-red-800 border-red-200'
                : 'bg-blue-50 text-blue-800 border-blue-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{syncStatus || (loading ? 'Memuat data rekap...' : 'Menyimpan perubahan ke database...')}</span>
              <span className="font-semibold">
                {loading ? 'Loading' : saving ? 'Saving' : 'Siap'}
              </span>
            </div>
          </div>
        )}

        {/* Filter Tahun Ajaran & Semester */}
        <div className="card bg-white border border-gray-200 p-4">
          <div className="flex flex-wrap gap-4 items-end">
            <PilihPeriode periode={periode} />

            <button
              onClick={loadCourses}
              className="btn-secondary"
              disabled={!siap || loading}
            >
              Sinkronkan Data Angkatan
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-3">
            Menampilkan mata kuliah yang arus cepatnya berjalan di semester {semesterAkademik}. Isi kelas mengikuti jadwal periode ini.
          </p>
          {disalinDari && (
            <p className="text-sm text-blue-800 mt-2">
              Daftar mata kuliah diambil dari {disalinDari}. Daftar ini tersimpan setelah Anda mengubahnya.
            </p>
          )}
        </div>

        {/* Ringkasan Dashboard */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="card bg-gradient-to-br from-blue-50 to-white border-l-4 border-blue-500">
            <div className="text-sm font-semibold text-gray-700 mb-1">Total Mahasiswa Aktif</div>
            <div className="text-3xl font-bold text-blue-700">{totalMahasiswaAngkatan}</div>
            <div className="text-xs text-gray-400 mt-1">Total angkatan aktif (sama dengan halaman Mahasiswa per Angkatan)</div>
          </div>
          <div className="card bg-gradient-to-br from-orange-50 to-white border-l-4 border-orange-500">
            <div className="text-sm font-semibold text-gray-700 mb-1">Total Arus Cepat</div>
            <div className="text-3xl font-bold text-orange-700">{summary.totalArusCepat}</div>
            <div className="text-xs text-gray-400 mt-1">Mahasiswa IPK &gt; 3.5 (dijumlah per MK)</div>
          </div>
          <div className="card bg-gradient-to-br from-green-50 to-white border-l-4 border-green-500">
            <div className="text-sm font-semibold text-gray-700 mb-1">Total Arus Normal</div>
            <div className="text-3xl font-bold text-green-700">{summary.totalArusNormal}</div>
            <div className="text-xs text-gray-400 mt-1">Total − Arus Cepat, mengambil di semester normal (dijumlah per MK)</div>
          </div>
        </div>

        {/* Form Tambah Mata Kuliah */}
        <div className="card bg-white border border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Tambah Mata Kuliah ke Rekap</h3>
          <p className="text-sm text-gray-500 mb-4">
            Pilih mata kuliah yang ada di database untuk ditampilkan kolomnya pada tabel rekap.
            MK di rekap dapat dibuka di Set Jadwal periode ini untuk mahasiswa <span className="font-semibold text-orange-600">arus cepat</span>,
            dan isi kelasnya muncul di sini setelah jadwal di-generate.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-full md:max-w-md">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Pilih Mata Kuliah</label>
              <select
                value={selectedMkId}
                onChange={e => setSelectedMkId(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-4 py-2 outline-none focus:ring-2 focus:ring-secondary bg-white"
              >
                <option value="">-- Pilih mata kuliah --</option>
                {availableMataKuliah.map(mk => (
                  <option key={mk.id} value={mk.id}>
                    {mk.nama} ({mk.kode}) - {mk.semester > 0 ? `Semester ${mk.semester}` : 'Pilihan'} {Number(mk.is_pilihan) === 1 ? '(Pilihan)' : '(Wajib)'}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={handleAddMataKuliahPilihan}
              disabled={loading || !selectedMkId}
              className="btn-primary disabled:opacity-50"
            >
              Tambah ke Rekap
            </button>
          </div>
        </div>

        {/* Tabel Utama Redesain Excel Model */}
        {courses.length === 0 ? (
          <div className="card border border-dashed border-gray-300 bg-white text-center py-8">
            <p className="text-gray-500">{loading || !siap ? 'Memuat data rekap...' : `Belum ada mata kuliah di rekap ${tahunAjaran} ${semesterAkademik}.`}</p>
          </div>
        ) : (
          <div className="card overflow-hidden bg-white border border-gray-200 shadow-sm p-4">
            {/* Keterangan legend */}
            <div className="flex flex-wrap gap-4 mb-3 text-xs font-medium">
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded bg-orange-200 border border-orange-400"></span>
                <span className="text-orange-800">Kelas A–G = pembagian mahasiswa Arus Cepat ke kelas, dari hasil generate jadwal</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded bg-green-200 border border-green-400"></span>
                <span className="text-green-800">Arus Normal = Total Aktif − Arus Cepat, mengambil di semester normal</span>
              </div>
            </div>
            {!adaJadwal && !loading && (
              <p className="mb-3 rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
                Jadwal {tahunAjaran} {semesterAkademik} belum dibuat. Isi kelas A–G muncul setelah Anda generate jadwal periode ini.
              </p>
            )}
            <fieldset disabled={loading} className="overflow-x-auto min-w-0">
              <table className="min-w-full border-collapse border border-gray-300 text-center text-sm">
                <thead>
                  <tr>
                    <th rowSpan={2} className="border border-gray-300 bg-gray-100 px-4 py-3 font-bold text-gray-700 text-center align-middle">
                      Kelas<br/><span className="text-[10px] font-normal text-orange-600">(Arus Cepat)</span>
                    </th>
                    <th colSpan={courses.length} className="border border-gray-300 bg-blue-50 px-4 py-2 font-bold text-blue-900 text-center">
                      Mata Kuliah Arus Cepat {tahunAjaran} {semesterAkademik}
                    </th>
                  </tr>
                  <tr>
                    {courses.map(course => (
                      <th key={course.mata_kuliah_id} className="border border-gray-300 bg-gray-50 px-3 py-3 font-semibold text-gray-900 relative group min-w-[180px]">
                        <div className="flex flex-col items-center gap-1">
                          <span className="text-sm font-bold block max-w-[160px] truncate" title={course.nama}>{course.nama}</span>
                          <span className="text-xs text-gray-500 font-medium">
                            (angk {getAngkatanFromCourse(course)}{course.semester > 0 ? `, normal semester ${course.semester}` : ''})
                          </span>
                          <span className="inline-block text-[10px] font-bold text-purple-700 bg-purple-100 border border-purple-300 rounded px-1.5 py-0.5">
                            IPK &gt; 3.5
                          </span>
                          {/* Selector semester arus cepat — untuk semua MK */}
                          <div className="mt-1 w-full">
                            <label className="block text-[10px] text-gray-400 mb-0.5 text-left">Sem. Arus Cepat</label>
                            <div className="flex items-center gap-1">
                              <select
                                value={course.semester_arus_cepat ?? ''}
                                onChange={e => {
                                  if (e.target.value) void handleSetSemesterArusCepat(course.mata_kuliah_id, Number(e.target.value));
                                }}
                                className="text-xs rounded border border-gray-300 px-1 py-0.5 bg-white focus:ring-1 focus:ring-purple-400 outline-none w-full"
                                title="Semester dimana MK ini ditawarkan di jalur arus cepat"
                              >
                                {!course.semester_arus_cepat && <option value="">-- Belum diset --</option>}
                                {/* Nilai lama yang tidak sesuai periode tetap ditampilkan agar bisa diperbaiki */}
                                {Array.from(new Set([...pilihanArusCepat(course), ...(course.semester_arus_cepat ? [course.semester_arus_cepat] : [])])).map(s => (
                                  <option key={s} value={s}>Semester {s} (angk {getAngkatanFromSemester(s)})</option>
                                ))}
                              </select>
                              {arusCepatSaveStatus[course.mata_kuliah_id] === 'saving' && (
                                <span className="text-[9px] text-blue-500">💾</span>
                              )}
                              {arusCepatSaveStatus[course.mata_kuliah_id] === 'saved' && (
                                <span className="text-[9px] text-green-600">✓</span>
                              )}
                              {arusCepatSaveStatus[course.mata_kuliah_id] === 'error' && (
                                <span className="text-[9px] text-red-600">✗</span>
                              )}
                            </div>
                            {Boolean(course.semester_arus_cepat) && periodeSemester(course.semester_arus_cepat!) !== semesterAkademik && (
                              <div className="text-[9px] text-red-600 mt-0.5 text-left">Bukan semester {semesterAkademik}, perlu diperbaiki</div>
                            )}
                            {Boolean(course.semester_arus_cepat) && (
                              <div className="text-[9px] text-purple-600 mt-0.5 text-left">
                                Aktif: {jumlahIpkTinggiPerSemester[course.semester_arus_cepat!] ?? 0} mhs IPK&gt;3.5
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => handleRemoveCourse(course.mata_kuliah_id)}
                            className="mt-1 text-xs text-red-600 hover:text-red-900 font-semibold"
                            title="Hapus dari rekap"
                          >
                            Hapus
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {daftarKelas.map(classLabel => (
                    <tr key={classLabel}>
                      <td className="border border-gray-300 bg-gray-100 font-semibold text-gray-700 py-2 w-20">
                        {classLabel}
                      </td>
                      {courses.map(course => {
                        const isi = course.kelas[classLabel];
                        return (
                          <td key={course.mata_kuliah_id} className={`border border-gray-300 py-2 font-medium ${isi ? 'bg-orange-50 text-gray-900' : 'bg-gray-50/50 text-gray-300'}`}>
                            {isi ?? '–'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                  
                  {/* Baris Total Aktif — total mahasiswa angkatan untuk MK ini */}
                  <tr className="bg-blue-100/70 font-bold text-blue-950">
                    <td className="border border-gray-300 py-2.5" title="Total mahasiswa angkatan untuk MK ini">
                      Total Aktif
                    </td>
                    {courses.map(course => (
                      <td key={course.mata_kuliah_id} className="border border-gray-300 py-2.5">
                        {breakdownOf(course).total}
                      </td>
                    ))}
                  </tr>

                  {/* Baris Arus Cepat — mahasiswa IPK > 3.5, dibandingkan dengan yang sudah mendapat kelas */}
                  <tr className="bg-orange-100/70 font-bold text-orange-950">
                    <td className="border border-gray-300 py-2.5" title="Mahasiswa IPK > 3.5 pada angkatan ini">
                      Arus Cepat
                    </td>
                    {courses.map(course => {
                      const b = breakdownOf(course);
                      const keterangan = b.arusCepat === 0
                        ? { teks: 'Jumlah IPK > 3.5 belum diisi', warna: 'text-red-600' }
                        : b.terjadwal === 0
                          ? { teks: adaJadwal ? 'Tidak ada di jadwal' : 'Belum dijadwalkan', warna: 'text-gray-500' }
                          : b.terjadwal === b.arusCepat
                            ? { teks: '✓ Semua mendapat kelas', warna: 'text-green-700' }
                            : { teks: `Di jadwal ${b.terjadwal}, perlu generate ulang`, warna: 'text-red-600' };
                      return (
                        <td key={course.mata_kuliah_id} className="border border-gray-300 py-2.5">
                          {b.arusCepat}
                          <div className={`text-[10px] font-semibold mt-0.5 ${keterangan.warna}`}>{keterangan.teks}</div>
                        </td>
                      );
                    })}
                  </tr>

                  {/* Baris Arus Normal — Total Aktif − Arus Cepat */}
                  <tr className="bg-green-100/70 font-bold text-green-950">
                    <td className="border border-gray-300 py-2.5" title="Total Aktif − Arus Cepat, mengambil di semester normal">
                      Arus Normal
                    </td>
                    {courses.map(course => (
                      <td key={course.mata_kuliah_id} className="border border-gray-300 py-2.5">
                        {breakdownOf(course).arusNormal}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </fieldset>

          </div>
        )}
      </div>
    </Layout>
  );
}
