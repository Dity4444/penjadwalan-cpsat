import { useEffect, useMemo, useRef, useState } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';
import PilihPeriode from '@/components/PilihPeriode';
import { usePeriode } from '@/lib/usePeriode';

interface MataKuliahItem {
  id: number;
  nama: string;
  kode: string;
  dosen_nama?: string;
  dosen_nip?: string;
  sks: number;
  tipe: 'daring' | 'luring' | 'bauran';
  semester: number;
  jumlah_mahasiswa: number;
  is_pilihan?: number | boolean;
  peserta_periode?: { mode: 'arus_cepat' | 'normal' | 'umum'; semester: number };
  selected?: boolean;
  /** Dibuka oleh sinkronisasi dari data Mata Kuliah, belum tersimpan */
  otomatis?: boolean;
  is_default?: boolean;
}


/** Siapa yang mengambil MK ini pada periode terpilih (lib/pesertaPeriode.ts) */
const labelSemester = (mk: MataKuliahItem) => {
  const p = mk.peserta_periode;
  if (!p || p.mode === 'umum') return 'Pilihan';
  return p.mode === 'arus_cepat' ? `Semester ${p.semester} (arus cepat, normal ${mk.semester})` : `Semester ${p.semester}`;
};

type MkBedaPeriode = { id: number; kode: string; nama: string; semester: number };

type DragPayload = {
  id: number;
  source: 'available' | 'opened';
};

export default function SetJadwalPage() {
  const periode = usePeriode();
  const { siap, tahunAjaran, semester } = periode;
  // Nomor permintaan terakhir; jawaban periode sebelumnya yang datang terlambat diabaikan
  const permintaan = useRef(0);
  const [selectedSemesterNumber, setSelectedSemesterNumber] = useState<string>('');
  const [mataKuliahList, setMataKuliahList] = useState<MataKuliahItem[]>([]);
  // MK wajib dan MK Rekap yang belum tersimpan di periode ini dan dibuka otomatis (lib/penawaranOtomatis.ts)
  const [dibukaOtomatis, setDibukaOtomatis] = useState<MataKuliahItem[]>([]);
  const [bedaPeriode, setBedaPeriode] = useState<MkBedaPeriode[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const filteredList = useMemo(() => {
    if (selectedSemesterNumber === '') {
      return mataKuliahList;
    }
    if (selectedSemesterNumber === 'pilihan') {
      return mataKuliahList.filter(mk => mk.semester === 0 || (mk as any).is_pilihan === 1);
    }

    return mataKuliahList.filter(mk => mk.peserta_periode?.semester === parseInt(selectedSemesterNumber));
  }, [mataKuliahList, selectedSemesterNumber]);

  const summary = useMemo(() => {
    const total = filteredList.length;
    const opened = filteredList.filter(mk => mk.selected).length;
    const defaults = filteredList.filter(mk => mk.selected && mk.is_default).length;
    return { total, opened, defaults };
  }, [filteredList]);

  const availableList = filteredList.filter(mk => !mk.selected);
  const openedList = filteredList.filter(mk => mk.selected);

  useEffect(() => {
    if (!siap) return;
    setSelectedSemesterNumber('');
    fetchPenawaran();
  }, [siap, tahunAjaran, semester]);

  const fetchPenawaran = async () => {
    const nomor = ++permintaan.current;
    setLoading(true);
    try {
      const response = await axios.get('/api/semester-penawaran', {
        params: { tahun_ajaran: tahunAjaran, semester }
      });
      if (nomor !== permintaan.current) return;

      const incoming = (response.data.mata_kuliah || []) as MataKuliahItem[];
      setMataKuliahList(incoming);
      setDibukaOtomatis(incoming.filter(mk => mk.otomatis));
      setBedaPeriode(response.data.beda_periode || []);
    } catch (error) {
      console.error('Error fetching semester penawaran:', error);
      if (nomor !== permintaan.current) return;
      // Daftar periode sebelumnya tidak boleh tersisa, karena bisa tersimpan ke periode ini
      setMataKuliahList([]);
      setDibukaOtomatis([]);
      setBedaPeriode([]);
    } finally {
      if (nomor === permintaan.current) setLoading(false);
    }
  };

  const updateItem = (id: number, updater: (item: MataKuliahItem) => MataKuliahItem) => {
    setMataKuliahList(list => list.map(item => (item.id === id ? updater(item) : item)));
  };

  const setSelected = (id: number, nextSelected: boolean) => {
    updateItem(id, item => ({
      ...item,
      selected: nextSelected,
      is_default: nextSelected ? item.is_default : false
    }));
  };

  const toggleDefault = (id: number) => {
    updateItem(id, item => {
      const nextDefault = !item.is_default;
      return {
        ...item,
        selected: nextDefault ? true : item.selected,
        is_default: nextDefault
      };
    });
  };

  const handleDragStart = (event: React.DragEvent<HTMLTableRowElement>, payload: DragPayload) => {
    event.dataTransfer.setData('text/plain', JSON.stringify(payload));
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>, target: DragPayload['source']) => {
    event.preventDefault();
    try {
      const raw = event.dataTransfer.getData('text/plain');
      const data = JSON.parse(raw) as DragPayload;
      if (!data || data.source === target) return;

      if (target === 'opened') {
        setSelected(data.id, true);
      } else {
        setSelected(data.id, false);
      }
    } catch (error) {
      console.error('Drag payload error:', error);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const selections = mataKuliahList
        .filter(mk => mk.selected)
        .map(mk => ({
          mata_kuliah_id: mk.id,
          is_default: Boolean(mk.is_default)
        }));

      await axios.post('/api/semester-penawaran', {
        tahun_ajaran: tahunAjaran,
        semester,
        selections,
        // MK wajib atau Rekap yang ditutup sendiri tidak dibuka otomatis lagi pada periode ini
        ditutup: mataKuliahList.filter(mk => !mk.selected && mk.peserta_periode?.mode !== 'umum').map(mk => mk.id),
        mode: 'replace'
      });

      alert('Penawaran mata kuliah berhasil disimpan.');
      fetchPenawaran();
    } catch (error) {
      console.error('Error saving semester penawaran:', error);
      alert('Gagal menyimpan penawaran mata kuliah.');
    } finally {
      setSaving(false);
    }
  };



  return (
    <Layout>
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-primary mb-2">Set Jadwal Per Semester</h1>
          <p className="text-sm text-gray-600">
            Drag mata kuliah ke kiri (Mata Kuliah Dibuka) untuk membuka. Drag kembali ke kanan untuk menutup.
          </p>
        </div>

        <div className="card mb-6">
          <div className="flex flex-wrap gap-4 items-end">
            <PilihPeriode periode={periode} bisaTambah disabled={saving} />

            <div>
              <label className="label">Filter Semester MK</label>
              <select
                className="input-field"
                value={selectedSemesterNumber}
                onChange={e => setSelectedSemesterNumber(e.target.value)}
              >
                <option value="">Semua Semester</option>
                {(semester === 'Ganjil' ? [1, 3, 5, 7] : [2, 4, 6, 8]).map(sem => (
                  <option key={sem} value={sem}>Semester {sem}</option>
                ))}
                <option value="pilihan">Pilihan</option>
              </select>
            </div>
            <button onClick={fetchPenawaran} className="btn-secondary" disabled={loading || !siap}>
              {loading ? 'Memuat...' : 'Muat Data'}
            </button>
            <button onClick={handleSave} className="btn-primary disabled:opacity-50" disabled={saving || loading || !siap || mataKuliahList.length === 0}>
              {saving ? 'Menyimpan...' : 'Simpan Penawaran'}
            </button>
          </div>
          <p className="mt-4 text-xs text-gray-500">
            {semester === 'Ganjil'
              ? 'Periode Ganjil menampilkan MK semester 1, 3, 5, 7 dan MK pilihan (semester 7).'
              : 'Periode Genap menampilkan MK semester 2, 4, 6, 8 dan MK pilihan (semester 6). Jadwalnya dibuat setelah jadwal Ganjil selesai.'}
          </p>
        </div>

        {dibukaOtomatis.length > 0 && (
          <div className="card border-l-4 border-blue-400 bg-blue-50 mb-6">
            <p className="text-sm text-blue-800">
              {dibukaOtomatis.length} mata kuliah dari data Mata Kuliah dan Rekap dimasukkan otomatis ke <strong>Mata Kuliah Dibuka</strong>.
              Geser ke kanan yang tidak ingin dibuka, tambahkan mata kuliah pilihan bila perlu, lalu klik <strong>Simpan Penawaran</strong>.
            </p>
            <p className="text-xs text-blue-700 mt-2">{dibukaOtomatis.map(mk => mk.nama).join(' · ')}</p>
          </div>
        )}

        {bedaPeriode.length > 0 && (
          <div className="card border-l-4 border-yellow-400 bg-yellow-50 mb-6">
            <h3 className="font-bold text-yellow-800 text-sm mb-1">
              {bedaPeriode.length} mata kuliah tersimpan di periode {semester}, padahal bukan semesternya
            </h3>
            <p className="text-sm text-yellow-700">
              {bedaPeriode.map(mk => `${mk.nama} (semester ${mk.semester})`).join(' · ')}
            </p>
            <p className="text-xs text-yellow-600 mt-2">
              Mata kuliah ini tidak ikut dijadwalkan. Klik <strong>Simpan Penawaran</strong> untuk menghapusnya dari periode ini, lalu buka di periode {semester === 'Ganjil' ? 'Genap' : 'Ganjil'}.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="rounded-lg border border-gray-200 p-4 bg-gray-50">
            <div className="text-xs text-gray-500">Total Mata Kuliah</div>
            <div className="text-2xl font-bold text-gray-900">{summary.total}</div>
          </div>
          <div className="rounded-lg border border-gray-200 p-4 bg-gray-50">
            <div className="text-xs text-gray-500">Dibuka Semester Ini</div>
            <div className="text-2xl font-bold text-gray-900">{summary.opened}</div>
          </div>
          <div className="rounded-lg border border-gray-200 p-4 bg-gray-50">
            <div className="text-xs text-gray-500">Default</div>
            <div className="text-2xl font-bold text-gray-900">{summary.defaults}</div>
          </div>
        </div>



        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div
            className="card border-2 border-dashed border-gray-200 lg:order-2"
            onDragOver={event => event.preventDefault()}
            onDrop={event => handleDrop(event, 'available')}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Mata Kuliah Tambahan</h2>
              <span className="text-xs text-gray-500">Tarik ke kiri untuk membuka</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Kode</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Nama</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Semester</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKS</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {availableList.map(mk => (
                    <tr
                      key={mk.id}
                      draggable
                      onDragStart={event => handleDragStart(event, { id: mk.id, source: 'available' })}
                      className="hover:bg-gray-50 cursor-move"
                    >
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">{mk.kode}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{mk.nama}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {labelSemester(mk)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">{mk.sks}</td>
                    </tr>
                  ))}
                  {availableList.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-sm text-gray-400">
                        Tidak ada mata kuliah tambahan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div
            className="card border-2 border-dashed border-primary/40 lg:order-1"
            onDragOver={event => event.preventDefault()}
            onDrop={event => handleDrop(event, 'opened')}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-primary">Mata Kuliah Dibuka</h2>
              <span className="text-xs text-gray-500">Drag ke kanan untuk menutup</span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Default</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Kode</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Nama</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Semester</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKS</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {openedList.map(mk => (
                    <tr
                      key={mk.id}
                      draggable
                      onDragStart={event => handleDragStart(event, { id: mk.id, source: 'opened' })}
                      className="hover:bg-gray-50 cursor-move"
                    >
                      <td className="px-4 py-3 text-sm">
                        <input
                          type="checkbox"
                          checked={Boolean(mk.is_default)}
                          onChange={() => toggleDefault(mk.id)}
                        />
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">{mk.kode}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">{mk.nama}</td>
                      <td className="px-4 py-3 text-sm text-gray-900">
                        {labelSemester(mk)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900">{mk.sks}</td>
                    </tr>
                  ))}
                  {openedList.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-sm text-gray-400">
                        Belum ada mata kuliah dibuka.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
