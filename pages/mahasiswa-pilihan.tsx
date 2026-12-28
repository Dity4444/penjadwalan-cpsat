import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import Layout from '@/components/Layout';
import PilihPeriode from '@/components/PilihPeriode';
import { usePeriode } from '@/lib/usePeriode';

type MataKuliahPilihan = {
  id: number;
  kode: string;
  nama: string;
  tipe: 'luring' | 'daring' | 'bauran';
  kapasitas_kelas: number | null;
  jumlah_peminat: number;
};

const TIPE_BADGE: Record<string, { label: string; className: string }> = {
  luring:  { label: 'Luring',  className: 'bg-blue-100 text-blue-700 border border-blue-200' },
  daring:  { label: 'Daring',  className: 'bg-emerald-100 text-emerald-700 border border-emerald-200' },
  bauran:  { label: 'Bauran',  className: 'bg-purple-100 text-purple-700 border border-purple-200' },
};

export default function MahasiswaPilihanPage() {
  const periode = usePeriode();
  const { siap, tahunAjaran, semester } = periode;
  // Nomor permintaan terakhir; jawaban periode sebelumnya yang datang terlambat diabaikan
  const permintaan = useRef(0);
  const [courses, setCourses] = useState<MataKuliahPilihan[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  const loadCourses = async () => {
    const nomor = ++permintaan.current;
    setLoading(true);
    try {
      const response = await axios.get('/api/mahasiswa-pilihan', {
        params: { tahun_ajaran: tahunAjaran, semester }
      });
      if (nomor !== permintaan.current) return;
      setCourses((response.data || []).map((course: MataKuliahPilihan) => ({
        ...course,
        id: Number(course.id),
        jumlah_peminat: Number(course.jumlah_peminat) || 0,
        kapasitas_kelas: Number(course.kapasitas_kelas) || 40
      })));
      setStatus('');
    } catch {
      if (nomor !== permintaan.current) return;
      setCourses([]);
      setStatus('Gagal memuat mata kuliah pilihan. Pastikan migration database sudah dijalankan.');
    } finally {
      if (nomor === permintaan.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (siap) void loadCourses();
  }, [siap, tahunAjaran, semester]);

  const updateCount = (id: number, value: string) => {
    const count = Math.max(0, Math.floor(Number(value)) || 0);
    setCourses(previous => previous.map(course => (
      course.id === id ? { ...course, jumlah_peminat: count } : course
    )));
  };

  const save = async () => {
    setSaving(true);
    try {
      await axios.put('/api/mahasiswa-pilihan', {
        tahun_ajaran: tahunAjaran,
        semester,
        entries: courses.map(course => ({
          mata_kuliah_id: course.id,
          jumlah_peminat: course.jumlah_peminat
        }))
      });
      setStatus('Jumlah peminat berhasil disimpan.');
    } catch {
      setStatus('Gagal menyimpan jumlah peminat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-5">
        <div>
          <h1 className="text-3xl font-bold text-primary">Peminat Mata Kuliah Pilihan</h1>
          <p className="text-gray-500 mt-1">Masukkan jumlah mahasiswa yang memilih setiap mata kuliah. Angka ini dipakai saat generate jadwal untuk menentukan jumlah kelas; mata kuliah dengan peminat kurang dari 6 tidak dijadwalkan. Mata kuliah di <strong>Rekap MK Pilihan</strong> tidak ditampilkan karena jumlahnya dihitung dari data angkatan.</p>
        </div>

        <div className="card bg-white border border-gray-200 p-4 flex flex-wrap items-end gap-4">
          <PilihPeriode periode={periode} disabled={saving} />

          <button className="btn-primary" onClick={save} disabled={saving || loading || courses.length === 0}>
            {saving ? 'Menyimpan...' : 'Simpan Semua'}
          </button>
        </div>

        <div className="card bg-white border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3">Kode</th>
                  <th className="text-left px-4 py-3">Mata Kuliah Pilihan</th>
                  <th className="text-center px-4 py-3">Metode</th>
                  <th className="text-right px-4 py-3">Jumlah Peminat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {courses.map(course => {
                  return (
                    <tr key={course.id}>
                      <td className="px-4 py-3 font-medium">{course.kode}</td>
                      <td className="px-4 py-3">{course.nama}</td>
                      <td className="px-4 py-3 text-center">
                        {(() => {
                          const badge = TIPE_BADGE[course.tipe] ?? { label: course.tipe, className: 'bg-gray-100 text-gray-600 border border-gray-200' };
                          return (
                            <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${badge.className}`}>
                              {badge.label}
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          className="input-field w-28 text-right"
                          type="number"
                          min="0"
                          value={course.jumlah_peminat}
                          onChange={event => updateCount(course.id, event.target.value)}
                        />
                      </td>
                    </tr>
                  );
                })}
                {!loading && courses.length === 0 && (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Belum ada mata kuliah pilihan yang dibuka pada periode ini. Buka lebih dahulu di Set Jadwal.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        {(loading || status) && <p className="text-sm text-gray-600">{loading ? 'Memuat data...' : status}</p>}
      </div>
    </Layout>
  );
}
