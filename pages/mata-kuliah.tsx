import { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import PengaturanKelasFields, { type PengaturanKelas } from '@/components/PengaturanKelasFields';
import axios from 'axios';
import PilihPeriode from '@/components/PilihPeriode';
import { usePeriode } from '@/lib/usePeriode';
import { unduhFile } from '@/lib/unduhFile';
import { periodeSemester } from '@/lib/mataKuliahExcel';
import PopupDataSudahAda, { type DataSudahAda } from '@/components/PopupDataSudahAda';

interface MataKuliah extends PengaturanKelas {
  id?: number;
  nama: string;
  kode: string;
  dosen_id: number | null;
  dosen_nama?: string;
  dosen_nip?: string;
  sks: number;
  tipe: 'daring' | 'luring' | 'bauran';
  tipe_ruangan: 'Kelas' | 'Lab' | ''; // '' = belum dipilih (MK baru)
  semester: number;
  jumlah_mahasiswa: number;
  is_pilihan?: number | boolean;
  is_mkwu?: number | boolean;
  semester_arus_cepat?: number | null;
}

export default function MataKuliahPage() {
  const [mataKuliahList, setMataKuliahList] = useState<MataKuliah[]>([]);
  const [filteredList, setFilteredList] = useState<MataKuliah[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedSemester, setSelectedSemester] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const periode = usePeriode();
  const { tahunAjaran, semester: semesterAkademik } = periode;
  const [savingToSetJadwal, setSavingToSetJadwal] = useState(false);
  const [showAddConfirmation, setShowAddConfirmation] = useState(false);
  const [savingMataKuliah, setSavingMataKuliah] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importInputKey, setImportInputKey] = useState(0); // diganti agar input file kosong lagi setelah import
  const [importStatus, setImportStatus] = useState<{ ok: boolean; teks: string } | null>(null);
  const [importLoading, setImportLoading] = useState(false);
  const [popupSudahAda, setPopupSudahAda] = useState<{ ditambah: number; sudahAda: DataSudahAda[] } | null>(null);

  const [formData, setFormData] = useState<MataKuliah>({
    nama: '',
    kode: '',
    dosen_id: null,
    sks: 3,
    tipe: 'luring',
    tipe_ruangan: '',
    semester: 1,
    jumlah_mahasiswa: 0,
    is_pilihan: 0,
    is_mkwu: 0,
    semester_arus_cepat: null,
    pola_pertemuan: '',
    pertemuan_hari_berbeda: null,
    kuota_kelas: null
  });
  // MK paket (wajib) yang sudah tersimpan: semesternya ditetapkan prodi dan tidak dapat diubah
  const [semesterTerkunci, setSemesterTerkunci] = useState(false);

  const isPilihan = (mk: MataKuliah) => Number(mk.is_pilihan) === 1 || mk.semester === 0;


  useEffect(() => {
    fetchMataKuliah();
  }, []);

  useEffect(() => {
    if (selectedSemester === '') {
      setFilteredList(mataKuliahList);
    } else if (selectedSemester === 'pilihan') {
      setFilteredList(mataKuliahList.filter(mk => isPilihan(mk)));
    } else {
      setFilteredList(mataKuliahList.filter(mk => mk.semester === parseInt(selectedSemester)));
    }
  }, [selectedSemester, mataKuliahList]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [selectedSemester, mataKuliahList]);

  const fetchMataKuliah = async () => {
    try {
      const response = await axios.get('/api/mata-kuliah');
      setMataKuliahList(response.data);
      setFilteredList(response.data);
    } catch (error) {
      console.error('Error fetching mata kuliah:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) {
      setShowAddConfirmation(true);
      return;
    }

    await saveMataKuliah();
  };

  const saveMataKuliah = async () => {
    setSavingMataKuliah(true);
    try {
      if (editingId) {
        await axios.put('/api/mata-kuliah', { ...formData, id: editingId });
        alert('Mata kuliah berhasil diperbarui.');
      } else {
        await axios.post('/api/mata-kuliah', formData);
        alert('Mata kuliah berhasil ditambahkan.');
      }
      fetchMataKuliah();
      resetForm();
    } catch (error) {
      console.error('Error saving mata kuliah:', error);
      const msg = axios.isAxiosError(error) && error.response?.data?.error
        ? error.response.data.error
        : 'Gagal menyimpan mata kuliah. Cek konsol untuk detail.';
      alert(msg);
    } finally {
      setSavingMataKuliah(false);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;

    setImportLoading(true);
    setImportStatus(null);
    try {
      const form = new FormData();
      form.append('file', importFile);
      const { data } = await axios.post('/api/mata-kuliah-import', form);
      const teks = [`Import selesai: ${data.ditambah} mata kuliah baru ditambahkan, ${data.sudah_ada.length} sudah ada dan tidak disimpan.`];
      if (data.contoh_dilewati > 0) {
        teks.push(`${data.contoh_dilewati} baris contoh template tidak ikut disimpan.`);
      }
      setImportStatus({ ok: true, teks: teks.join('\n') });
      if (data.sudah_ada.length > 0) setPopupSudahAda({ ditambah: data.ditambah, sudahAda: data.sudah_ada });
      resetForm();
      fetchMataKuliah();
    } catch (error) {
      const pesan = axios.isAxiosError(error) ? error.response?.data?.error : null;
      setImportStatus({ ok: false, teks: pesan || 'Gagal import mata kuliah.' });
    } finally {
      // File harus dipilih ulang, karena browser menolak mengirim file yang sudah diubah sejak dipilih
      setImportFile(null);
      setImportInputKey(key => key + 1);
      setImportLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await unduhFile('/api/mata-kuliah-template', 'template-mata-kuliah.xlsx');
    } catch (error) {
      console.error('Error downloading template:', error);
      setImportStatus({ ok: false, teks: 'Gagal mengunduh template Excel.' });
    }
  };

  const handleEdit = (mk: MataKuliah) => {
    // Jika sudah edit mk yang sama, tutup
    if (editingId === mk.id) {
      resetForm();
      return;
    }
    setFormData({
      ...mk,
      dosen_id: mk.dosen_id ?? null,
      tipe_ruangan: mk.tipe_ruangan || '',
      pola_pertemuan: mk.pola_pertemuan ?? '',
      pertemuan_hari_berbeda: mk.pertemuan_hari_berbeda ?? null,
      kuota_kelas: mk.kuota_kelas ?? null,
      is_pilihan: mk.is_pilihan ?? (mk.semester === 0 ? 1 : 0),
      is_mkwu: Number(mk.is_mkwu) ? 1 : 0,
      semester_arus_cepat: mk.semester_arus_cepat ?? null
    });
    setSemesterTerkunci(!isPilihan(mk));
    setEditingId(mk.id!);
    setShowForm(false);
  };

  const handleDelete = async (id: number) => {
    if (confirm('Hapus mata kuliah ini?')) {
      try {
        await axios.delete(`/api/mata-kuliah?id=${id}`);
        fetchMataKuliah();
      } catch (error) {
        console.error('Error deleting mata kuliah:', error);
      }
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds(prev => {
      if (prev.size === filteredList.length) {
        return new Set();
      }
      return new Set(filteredList.map(mk => mk.id!).filter(Boolean));
    });
  };

  const handleSaveToSetJadwal = async () => {
    if (selectedIds.size === 0) {
      alert('Pilih minimal satu mata kuliah terlebih dahulu.');
      return;
    }

    const selectedMks = mataKuliahList.filter(mk => mk.id && selectedIds.has(mk.id));
    const wajibMks = selectedMks.filter(mk => !isPilihan(mk));
    const pilihanMks = selectedMks.filter(mk => isPilihan(mk));

    setSavingToSetJadwal(true);
    try {
      const selections = wajibMks.map(mk => ({
        mata_kuliah_id: mk.id!,
        is_default: false
      }));

      const { data } = await axios.post('/api/semester-penawaran', {
        tahun_ajaran: tahunAjaran,
        semester: semesterAkademik,
        selections,
        mode: 'append'
      });

      const msgParts: string[] = [];
      const dilewati = (data.dilewati || []) as Array<{ nama: string; semester: number }>;
      if (data.disimpan > 0) {
        msgParts.push(`${data.disimpan} MK Wajib langsung masuk ke 'Mata Kuliah Dibuka'`);
      }
      if (pilihanMks.length > 0) {
        // Dibuka atau tidaknya MK pilihan hanya diatur di Set Jadwal, jadi statusnya tidak disentuh di sini
        msgParts.push(`${pilihanMks.length} MK Pilihan tidak diubah; buka atau tutup lewat halaman Set Jadwal`);
      }
      if (dilewati.length > 0) {
        msgParts.push(`${dilewati.length} MK tidak disimpan karena bukan semester ${semesterAkademik}: ${dilewati.map(mk => `${mk.nama} (semester ${mk.semester})`).join(', ')}`);
      }
      alert(`${data.disimpan > 0 ? 'Berhasil disimpan' : 'Tidak ada yang disimpan'} ke Set Jadwal (${tahunAjaran} - ${semesterAkademik}):\n\n• ${msgParts.join('\n• ')}`);
    } catch (error) {
      console.error('Error saving to set jadwal:', error);
      alert('Gagal menyimpan ke Set Jadwal.');
    } finally {
      setSavingToSetJadwal(false);
    }
  };


  const resetForm = () => {
    setFormData({
      nama: '',
      kode: '',
      dosen_id: null,
      sks: 3,
      tipe: 'luring',
      tipe_ruangan: '',
      semester: 1,
      jumlah_mahasiswa: 0,
      is_pilihan: 0,
      is_mkwu: 0,
      semester_arus_cepat: null,
      pola_pertemuan: '',
      pertemuan_hari_berbeda: null,
      kuota_kelas: null
    });
    setSemesterTerkunci(false);
    setEditingId(null);
    setShowForm(false);
    setShowAddConfirmation(false);
  };

  return (
    <Layout>
      <div className="w-full">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-primary">Data Mata Kuliah</h1>
            <div className="flex items-center gap-2 mt-2">
              <label className="text-sm text-gray-600">Filter Semester:</label>
              <select
                className="input-field py-1 px-2 text-sm w-auto"
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
              >
                <option value="">Semua Semester</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map(sem => (
                  <option key={sem} value={sem}>Semester {sem}</option>
                ))}
                <option value="pilihan">Pilihan</option>
              </select>
              <span className="text-sm text-gray-500">({filteredList.length} mata kuliah)</span>
            </div>
          </div>
          <button
            onClick={() => {
              if (showForm && !editingId) {
                resetForm();
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="btn-primary"
          >
            {showForm && !editingId ? 'Tutup Form' : '+ Tambah Mata Kuliah'}
          </button>
        </div>

        <div className="card mb-6">
          <h2 className="text-xl font-semibold mb-2 text-primary">Import Mata Kuliah dari Excel</h2>
          <p className="text-sm text-gray-600 mb-4">
            Format kolom: Kode, Nama, SKS, Tipe, Ruangan, Kategori, Semester. Download template, isi datanya, lalu import.
          </p>
          <form onSubmit={handleImport} className="flex flex-col md:flex-row gap-3 items-start md:items-end">
            <input
              key={importInputKey}
              type="file"
              accept=".xlsx,.xls"
              className="input-field"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              required
            />
            <div className="flex gap-2 flex-shrink-0">
              <button type="submit" className="btn-primary whitespace-nowrap" disabled={importLoading || !importFile}>
                {importLoading ? 'Mengimpor...' : 'Import Excel'}
              </button>
              <button type="button" onClick={handleDownloadTemplate} className="btn-secondary whitespace-nowrap">
                Download Template
              </button>
            </div>
          </form>
          {importStatus && (
            <p className={`text-sm mt-3 whitespace-pre-line ${importStatus.ok ? 'text-green-700' : 'text-red-700'}`}>
              {importStatus.teks}
            </p>
          )}
        </div>

        <div className="card mb-6">
          <div className="flex flex-wrap gap-4 items-end">
            <PilihPeriode periode={periode} disabled={savingToSetJadwal} />

            <button
              onClick={handleSaveToSetJadwal}
              className="btn-secondary"
              disabled={savingToSetJadwal || !periode.siap}
            >
              {savingToSetJadwal ? 'Menyimpan...' : 'Simpan ke Set Jadwal'}
            </button>
            <span className="text-xs text-gray-500">
              {selectedIds.size} dipilih
            </span>
          </div>
        </div>




        {showForm && !editingId && (
          <div className="card mb-6">
            <h2 className="text-xl font-semibold mb-4 text-primary">
              {editingId ? 'Edit Mata Kuliah' : 'Tambah Mata Kuliah Baru'}
            </h2>
            <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="label">Nama Mata Kuliah</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.nama}
                  onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Kode Mata Kuliah</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.kode}
                  onChange={(e) => setFormData({ ...formData, kode: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">SKS</label>
                <input
                  type="number"
                  className="input-field"
                  value={formData.sks}
                  onChange={(e) => setFormData({ ...formData, sks: parseInt(e.target.value) })}
                  min="1"
                  max="6"
                  required
                />
              </div>
              <div>
                <label className="label">Tipe</label>
                <select
                  className="input-field"
                  value={formData.tipe}
                  onChange={(e) => setFormData({ ...formData, tipe: e.target.value as 'daring' | 'luring' | 'bauran' })}
                >
                  <option value="luring">Luring (Offline)</option>
                  <option value="daring">Daring (Online)</option>
                  <option value="bauran">Bauran (Hybrid)</option>
                </select>
              </div>
              <div>
                <label className="label">Tipe Ruangan</label>
                <select
                  className="input-field"
                  value={formData.tipe_ruangan}
                  onChange={(e) => setFormData({ ...formData, tipe_ruangan: e.target.value as MataKuliah['tipe_ruangan'] })}
                  disabled={formData.tipe === 'daring'}
                  required={formData.tipe !== 'daring'}
                >
                  <option value="">-- Pilih tipe ruangan --</option>
                  <option value="Kelas">Ruang Kelas</option>
                  <option value="Lab">Laboratorium</option>
                </select>
                {formData.tipe === 'daring' && (
                  <p className="text-xs text-gray-400 mt-1">Tidak berlaku untuk tipe daring</p>
                )}
              </div>
              <div>
                <label className="label">Kategori</label>
                <select
                  className="input-field"
                  value={formData.is_pilihan ? '1' : '0'}
                  onChange={(e) => {
                    const isPil = e.target.value === '1';
                    setFormData({
                      ...formData,
                      is_pilihan: isPil ? 1 : 0,
                      is_mkwu: isPil ? 0 : formData.is_mkwu,
                      semester: isPil ? 0 : (formData.semester === 0 ? 1 : formData.semester)
                    });
                  }}
                >
                  <option value="0">Wajib</option>
                  <option value="1">Pilihan</option>
                </select>
                {!formData.is_pilihan && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                    <input
                      type="checkbox"
                      checked={!!Number(formData.is_mkwu)}
                      onChange={(e) => setFormData({ ...formData, is_mkwu: e.target.checked ? 1 : 0 })}
                    />
                    MKWU (dosen ditentukan universitas)
                  </label>
                )}
              </div>
              <div>
                <label className="label">Semester</label>
                <input
                  type="number"
                  className="input-field"
                  value={formData.is_pilihan ? 0 : formData.semester}
                  onChange={(e) => setFormData({ ...formData, semester: parseInt(e.target.value) })}
                  min={formData.is_pilihan ? 0 : 1}
                  max="8"
                  required={!formData.is_pilihan}
                  disabled={!!formData.is_pilihan || semesterTerkunci}
                  title={semesterTerkunci ? 'Semester MK paket ditetapkan prodi dan tidak dapat diubah' : undefined}
                />
                {!!formData.is_pilihan && (
                  <p className="text-xs text-gray-400 mt-1">MK Pilihan tidak terikat semester</p>
                )}
                {!formData.is_pilihan && semesterTerkunci && (
                  <p className="text-xs text-gray-400 mt-1">Semester MK paket ditetapkan prodi dan tidak dapat diubah.</p>
                )}
              </div>

              {!!formData.is_pilihan && (
                <div>
                  <label className="label">Semester Arus Cepat</label>
                  <select
                    className="input-field"
                    value={formData.semester_arus_cepat ?? ''}
                    onChange={(e) => setFormData({ ...formData, semester_arus_cepat: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">-- Belum diset --</option>
                    {[1,2,3,4,5,6,7,8].map(s => <option key={s} value={s}>Semester {s}</option>)}
                  </select>
                  <p className="text-xs text-gray-400 mt-1">Semester dimana MK ini ditawarkan di jalur arus cepat (IPK &gt; 3.5)</p>
                </div>
              )}

              <PengaturanKelasFields nilai={formData} onChange={p => setFormData({ ...formData, ...p })} />

              <div className="md:col-span-2 flex gap-2">
                <button type="submit" className="btn-primary">
                  {editingId ? 'Update' : 'Simpan'}
                </button>
                <button type="button" onClick={resetForm} className="btn-secondary">
                  Batal
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="card">
          <div className="overflow-x-auto">
            <table className="w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-primary text-white">
                <tr>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-8">
                    <input
                      type="checkbox"
                      checked={filteredList.length > 0 && selectedIds.size === filteredList.length}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-24">Kode</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider">Nama</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-12">SKS</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-20">Tipe</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-20">Ruangan</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-20">Kategori</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-20">Sem.</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-20">Periode</th>
                  <th className="px-3 py-3 text-left text-xs font-medium uppercase tracking-wider w-32">Aksi</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredList.map((mk) => (
                  <>
                  <tr
                    key={mk.id}
                    className={`transition-colors duration-150 ${
                      editingId === mk.id
                        ? 'bg-blue-50 border-l-4 border-blue-400'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-3 py-3 whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(mk.id!)}
                        onChange={() => toggleSelect(mk.id!)}
                      />
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-medium text-gray-900">{mk.kode}</td>
                    <td className="px-3 py-3 whitespace-nowrap text-gray-900">{mk.nama}</td>
                    <td className="px-3 py-3 whitespace-nowrap text-center text-gray-900">
                      {mk.sks}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        mk.tipe === 'daring'
                          ? 'bg-blue-100 text-blue-800'
                          : mk.tipe === 'bauran'
                          ? 'bg-yellow-100 text-yellow-800'
                          : 'bg-green-100 text-green-800'
                      }`}>
                        {mk.tipe === 'daring' ? 'Daring' : mk.tipe === 'bauran' ? 'Bauran' : 'Luring'}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {mk.tipe === 'daring' ? (
                        <span className="text-gray-400 italic">-</span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          mk.tipe_ruangan === 'Lab'
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-indigo-100 text-indigo-800'
                        }`}>
                          {mk.tipe_ruangan === 'Lab' ? 'Lab' : 'Kelas'}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {isPilihan(mk) || mk.is_pilihan ? (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">Pilihan</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                          {Number(mk.is_mkwu) ? 'Wajib · MKWU' : 'Wajib'}
                        </span>
                      )}
                      {!!mk.kuota_kelas && <span className="ml-1 text-xs text-gray-500">kuota {mk.kuota_kelas}</span>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-center text-gray-900">
                      {isPilihan(mk) || mk.is_pilihan ? (
                        <span className="text-gray-400 italic">-</span>
                      ) : (
                        mk.semester
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-gray-900">
                      {isPilihan(mk) || mk.is_pilihan ? (
                        <span className="text-gray-400 italic">-</span>
                      ) : (
                        periodeSemester(mk.semester)
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap font-medium">
                      <button
                        onClick={() => handleEdit(mk)}
                        className={`mr-3 inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-colors duration-150 ${
                          editingId === mk.id
                            ? 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                            : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                        }`}
                      >
                        {editingId === mk.id ? (
                          <>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                            </svg>
                            Batal
                          </>
                        ) : (
                          <>
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                              <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                            </svg>
                            Edit
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => handleDelete(mk.id!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 transition-colors duration-150"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        Hapus
                      </button>
                    </td>
                  </tr>
                  {editingId === mk.id && (
                    <tr key={`edit-${mk.id}`}>
                      <td colSpan={10} className="p-0">
                        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-blue-400 border-b border-blue-200 px-6 py-5">
                          <div className="flex items-center gap-2 mb-4">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-blue-600" viewBox="0 0 20 20" fill="currentColor">
                              <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                            </svg>
                            <span className="text-sm font-semibold text-blue-700">Edit Mata Kuliah: <span className="text-blue-900">{mk.nama}</span></span>
                          </div>
                          <form onSubmit={handleSubmit} className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 items-end">
                            <div>
                              <label className="label text-xs">Nama</label>
                              <input
                                type="text"
                                className="input-field py-1.5 text-sm"
                                value={formData.nama}
                                onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                                required
                                autoFocus
                              />
                            </div>
                            <div>
                              <label className="label text-xs">Kode</label>
                              <input
                                type="text"
                                className="input-field py-1.5 text-sm"
                                value={formData.kode}
                                onChange={(e) => setFormData({ ...formData, kode: e.target.value })}
                                required
                              />
                            </div>
                            <div>
                              <label className="label text-xs">SKS</label>
                              <input
                                type="number"
                                className="input-field py-1.5 text-sm"
                                value={formData.sks}
                                onChange={(e) => setFormData({ ...formData, sks: parseInt(e.target.value) })}
                                min="1"
                                max="6"
                                required
                              />
                            </div>
                            <div>
                              <label className="label text-xs">Tipe</label>
                              <select
                                className="input-field py-1.5 text-sm"
                                value={formData.tipe}
                                onChange={(e) => setFormData({ ...formData, tipe: e.target.value as 'daring' | 'luring' | 'bauran' })}
                              >
                                <option value="luring">Luring</option>
                                <option value="daring">Daring</option>
                                <option value="bauran">Bauran</option>
                              </select>
                            </div>
                            <div>
                              <label className="label text-xs">Ruangan</label>
                              <select
                                className="input-field py-1.5 text-sm"
                                value={formData.tipe_ruangan}
                                onChange={(e) => setFormData({ ...formData, tipe_ruangan: e.target.value as MataKuliah['tipe_ruangan'] })}
                                disabled={formData.tipe === 'daring'}
                                required={formData.tipe !== 'daring'}
                              >
                                <option value="">-- Pilih --</option>
                                <option value="Kelas">Kelas</option>
                                <option value="Lab">Lab</option>
                              </select>
                            </div>
                            <div>
                              <label className="label text-xs">Kategori</label>
                              <select
                                className="input-field py-1.5 text-sm"
                                value={formData.is_pilihan ? '1' : '0'}
                                onChange={(e) => {
                                  const isPil = e.target.value === '1';
                                  setFormData({
                                    ...formData,
                                    is_pilihan: isPil ? 1 : 0,
                                    is_mkwu: isPil ? 0 : formData.is_mkwu,
                                    semester: isPil ? 0 : (formData.semester === 0 ? 1 : formData.semester)
                                  });
                                }}
                              >
                                <option value="0">Wajib</option>
                                <option value="1">Pilihan</option>
                              </select>
                              {!formData.is_pilihan && (
                                <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                                  <input
                                    type="checkbox"
                                    checked={!!Number(formData.is_mkwu)}
                                    onChange={(e) => setFormData({ ...formData, is_mkwu: e.target.checked ? 1 : 0 })}
                                  />
                                  MKWU (dosen ditentukan universitas)
                                </label>
                              )}
                            </div>
                            <div>
                              <label className="label text-xs">Semester</label>
                              <input
                                type="number"
                                className="input-field py-1.5 text-sm"
                                value={formData.is_pilihan ? 0 : formData.semester}
                                onChange={(e) => setFormData({ ...formData, semester: parseInt(e.target.value) })}
                                min={formData.is_pilihan ? 0 : 1}
                                max="8"
                                required={!formData.is_pilihan}
                                disabled={!!formData.is_pilihan || semesterTerkunci}
                  title={semesterTerkunci ? 'Semester MK paket ditetapkan prodi dan tidak dapat diubah' : undefined}
                              />
                            </div>
                            {!!formData.is_pilihan && (
                              <div>
                                <label className="label text-xs">Semester Arus Cepat</label>
                                <select
                                  className="input-field py-1.5 text-sm"
                                  value={formData.semester_arus_cepat ?? ''}
                                  onChange={(e) => setFormData({ ...formData, semester_arus_cepat: e.target.value ? Number(e.target.value) : null })}
                                >
                                  <option value="">-- Belum diset --</option>
                                  {[1,2,3,4,5,6,7,8].map(s => <option key={s} value={s}>Semester {s}</option>)}
                                </select>
                                <p className="text-xs text-gray-400 mt-1">Sem. arus cepat (IPK &gt; 3.5)</p>
                              </div>
                            )}
                            <PengaturanKelasFields ringkas nilai={formData} onChange={p => setFormData({ ...formData, ...p })} />
                            <div className="col-span-2 md:col-span-4 xl:col-span-8 flex gap-2 pt-2 border-t border-blue-200">
                              <button type="submit" className="btn-primary text-sm py-1.5 px-5">
                                ✓ Simpan Perubahan
                              </button>
                              <button type="button" onClick={resetForm} className="btn-secondary text-sm py-1.5 px-4">
                                Batal
                              </button>
                            </div>
                          </form>
                        </div>
                      </td>
                    </tr>
                  )}
                  </>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {popupSudahAda && (
          <PopupDataSudahAda
            jenis="mata kuliah"
            ditambah={popupSudahAda.ditambah}
            sudahAda={popupSudahAda.sudahAda}
            onTutup={() => setPopupSudahAda(null)}
          />
        )}

        {showAddConfirmation && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
            role="presentation"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setShowAddConfirmation(false);
            }}
          >
            <div
              className="w-full max-w-lg rounded-lg bg-white shadow-xl"
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-add-title"
            >
              <div className="border-b border-gray-200 px-6 py-4">
                <h2 id="confirm-add-title" className="text-xl font-semibold text-primary">
                  Verifikasi Mata Kuliah
                </h2>
                <p className="mt-1 text-sm text-gray-600">
                  Apakah Anda yakin ingin menambahkan mata kuliah berikut?
                </p>
              </div>

              <div className="grid grid-cols-2 gap-x-6 gap-y-3 px-6 py-5 text-sm">
                <div>
                  <div className="text-gray-500">Nama</div>
                  <div className="font-medium text-gray-900">{formData.nama}</div>
                </div>
                <div>
                  <div className="text-gray-500">Kode</div>
                  <div className="font-medium text-gray-900">{formData.kode}</div>
                </div>
                <div>
                  <div className="text-gray-500">SKS</div>
                  <div className="font-medium text-gray-900">{formData.sks}</div>
                </div>
                <div>
                  <div className="text-gray-500">Tipe</div>
                  <div className="font-medium capitalize text-gray-900">{formData.tipe}</div>
                </div>
                <div>
                  <div className="text-gray-500">Ruangan</div>
                  <div className="font-medium text-gray-900">
                    {formData.tipe === 'daring' ? 'Tidak berlaku' : formData.tipe_ruangan}
                  </div>
                </div>
                <div>
                  <div className="text-gray-500">Kategori</div>
                  <div className="font-medium text-gray-900">{formData.is_pilihan ? 'Pilihan' : 'Wajib'}</div>
                </div>
                <div>
                  <div className="text-gray-500">Semester</div>
                  <div className="font-medium text-gray-900">
                    {formData.is_pilihan ? 'Tidak terikat semester' : `Semester ${formData.semester}`}
                  </div>
                </div>
                {!!formData.is_pilihan && (
                  <div>
                    <div className="text-gray-500">Semester Arus Cepat</div>
                    <div className="font-medium text-gray-900">
                      {formData.semester_arus_cepat ? `Semester ${formData.semester_arus_cepat}` : 'Belum diset'}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-gray-200 px-6 py-4">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddConfirmation(false)}
                  disabled={savingMataKuliah}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={async () => {
                    setShowAddConfirmation(false);
                    await saveMataKuliah();
                  }}
                  disabled={savingMataKuliah}
                >
                  {savingMataKuliah ? 'Menyimpan...' : 'Ya, Tambahkan'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
