import { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';
import { unduhFile } from '@/lib/unduhFile';
import PopupDataSudahAda, { type DataSudahAda } from '@/components/PopupDataSudahAda';
import PreferensiWaktuFields from '@/components/PreferensiWaktuFields';
import { teksPreferensi } from '@/lib/preferensiWaktu';

interface Dosen {
  id?: number;
  nama: string;
  id_dosen: string;
  status_aktif?: number;
  min_sks?: number;
  max_sks?: number;
  total_sks_diampu?: number;
  ruangan_ids?: number[];
  preferensi_waktu?: string | null;
}

interface Ruangan {
  id: number;
  nama: string;
  kode: string;
  kapasitas: number;
  tipe: 'Kelas' | 'Lab';
  is_aktif?: number;
}

interface Constraint {
  id?: number;
  dosen_id: number;
  hari: string;
  jam_mulai: string;
  jam_selesai: string;
  keterangan: string;
}

interface MataKuliahDosen {
  id: number;
  nama: string;
  kode: string;
  sks: number;
  tipe: string;
  semester: number;
}

export default function DosenPage() {
  const [dosenList, setDosenList] = useState<Dosen[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importStatus, setImportStatus] = useState<string>('');
  const [importLoading, setImportLoading] = useState(false);
  const [popupSudahAda, setPopupSudahAda] = useState<{ ditambah: number; sudahAda: DataSudahAda[] } | null>(null);
  const [formData, setFormData] = useState<Dosen>({
    nama: '',
    id_dosen: '',
    min_sks: 0,
    max_sks: 15,
    ruangan_ids: []
  });
  
  const [expandedDosenId, setExpandedDosenId] = useState<number | null>(null);
  const [constraintsByDosen, setConstraintsByDosen] = useState<Record<number, Constraint[]>>({});
  const [constraintDraftByDosen, setConstraintDraftByDosen] = useState<Record<number, Constraint>>({});
  const [dosenDraftById, setDosenDraftById] = useState<Record<number, Dosen>>({});
  const [mkByDosen, setMkByDosen] = useState<Record<number, MataKuliahDosen[]>>({});
  const [ruanganList, setRuanganList] = useState<Ruangan[]>([]);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<Record<number, string>>({});
  const [saveLoading, setSaveLoading] = useState<Record<number, boolean>>({});

  const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  useEffect(() => {
    fetchDosen();
    fetchAllMkDosen();
    fetchRuangan();
  }, []);

  const fetchRuangan = async () => {
    try {
      const response = await axios.get('/api/ruangan');
      setRuanganList(response.data);
    } catch (error) {
      console.error('Error fetching ruangan:', error);
    }
  };

  const fetchDosen = async () => {
    try {
      const response = await axios.get('/api/dosen');
      setDosenList(response.data);
    } catch (error) {
      console.error('Error fetching dosen:', error);
    }
  };

  const fetchAllMkDosen = async () => {
    try {
      const response = await axios.get('/api/mata-kuliah-dosen');
      const { mata_kuliah, assignments } = response.data as {
        mata_kuliah: MataKuliahDosen[];
        assignments: { mata_kuliah_id: number; dosen_id: number }[];
      };
      const mkMap: Record<number, MataKuliahDosen[]> = {};
      assignments.forEach(({ mata_kuliah_id, dosen_id }) => {
        const mk = mata_kuliah.find(m => m.id === mata_kuliah_id);
        if (!mk) return;
        if (!mkMap[dosen_id]) mkMap[dosen_id] = [];
        mkMap[dosen_id].push(mk);
      });
      setMkByDosen(mkMap);
    } catch (error) {
      console.error('Error fetching mata kuliah dosen:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await axios.post('/api/dosen', formData);
      fetchDosen();
      resetForm();
    } catch (error) {
      console.error('Error saving dosen:', error);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('Hapus dosen ini?')) {
      try {
        await axios.delete(`/api/dosen?id=${id}`);
        fetchDosen();
      } catch (error) {
        console.error('Error deleting dosen:', error);
      }
    }
  };

  const resetForm = () => {
    setFormData({
      nama: '',
      id_dosen: '',
      min_sks: 0,
      max_sks: 15,
      ruangan_ids: []
    });
    setShowForm(false);
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;

    setImportLoading(true);
    setImportStatus('');

    try {
      const form = new FormData();
      form.append('file', importFile);

      const response = await axios.post('/api/dosen-import', form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const data = response.data;
      setImportStatus(
        `Import selesai: ${data.ditambah} dosen baru ditambahkan, ${data.sudah_ada.length} sudah ada dan tidak disimpan.`
        + (data.skipped ? ` ${data.skipped} baris dilewati karena nama atau NIP kosong.` : '')
        + (data.contoh_dilewati ? ` ${data.contoh_dilewati} baris contoh template tidak ikut disimpan.` : '')
      );
      if (data.sudah_ada.length > 0) setPopupSudahAda({ ditambah: data.ditambah, sudahAda: data.sudah_ada });
      setImportFile(null);
      fetchDosen();
    } catch (error: any) {
      setImportStatus(error?.response?.data?.error || 'Gagal import dosen.');
    } finally {
      setImportLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await unduhFile('/api/dosen-template', 'template-dosen.xlsx');
    } catch (error) {
      console.error('Error downloading template:', error);
      setImportStatus('Gagal mengunduh template Excel.');
    }
  };

  const createEmptyConstraint = (dosenId: number): Constraint => ({
    dosen_id: dosenId,
    hari: 'Senin',
    jam_mulai: '07:00',
    jam_selesai: '09:00',
    keterangan: ''
  });

  const ensureConstraintsLoaded = async (dosenId: number) => {
    if (constraintsByDosen[dosenId]) return;
    try {
      const response = await axios.get(`/api/constraint-dosen?dosen_id=${dosenId}`);
      setConstraintsByDosen(prev => ({ ...prev, [dosenId]: response.data }));
    } catch (error) {
      console.error('Error fetching constraints:', error);
    }
  };

  const handleToggleConstraints = async (dosenId: number) => {
    if (expandedDosenId === dosenId) {
      setExpandedDosenId(null);
      return;
    }
    setExpandedDosenId(dosenId);
    await ensureConstraintsLoaded(dosenId);
    setConstraintDraftByDosen(prev =>
      prev[dosenId] ? prev : { ...prev, [dosenId]: createEmptyConstraint(dosenId) }
    );
    const existing = dosenList.find(d => d.id === dosenId);
    setDosenDraftById(prev =>
      prev[dosenId]
        ? prev
        : {
            ...prev,
            [dosenId]: existing
              ? { ...existing, ruangan_ids: existing.ruangan_ids ? [...existing.ruangan_ids] : [] }
              : { id: dosenId, nama: '', id_dosen: '', status_aktif: 1, min_sks: 0, max_sks: 15, ruangan_ids: [] }
          }
    );
  };

  const handleAddRuanganToDraft = (dosenId: number, ruanganId: number) => {
    if (!ruanganId) return;
    setDosenDraftById(prev => {
      const current = prev[dosenId] || dosenList.find(d => d.id === dosenId) || { id: dosenId, nama: '', id_dosen: '', min_sks: 0, max_sks: 15, ruangan_ids: [] };
      const currentRooms = current.ruangan_ids || [];
      if (currentRooms.includes(ruanganId)) return prev;
      return {
        ...prev,
        [dosenId]: {
          ...current,
          ruangan_ids: [...currentRooms, ruanganId]
        }
      };
    });
  };

  const handleRemoveRuanganFromDraft = (dosenId: number, ruanganId: number) => {
    setDosenDraftById(prev => {
      const current = prev[dosenId] || dosenList.find(d => d.id === dosenId);
      if (!current) return prev;
      return {
        ...prev,
        [dosenId]: {
          ...current,
          ruangan_ids: (current.ruangan_ids || []).filter(id => id !== ruanganId)
        }
      };
    });
  };

  const handleClearRuanganFromDraft = (dosenId: number) => {
    setDosenDraftById(prev => {
      const current = prev[dosenId] || dosenList.find(d => d.id === dosenId);
      if (!current) return prev;
      return {
        ...prev,
        [dosenId]: {
          ...current,
          ruangan_ids: []
        }
      };
    });
  };

  const handleSubmitConstraint = async (dosenId: number) => {
    const draft = constraintDraftByDosen[dosenId] || createEmptyConstraint(dosenId);
    try {
      await axios.post('/api/constraint-dosen', draft);
      const response = await axios.get(`/api/constraint-dosen?dosen_id=${dosenId}`);
      setConstraintsByDosen(prev => ({ ...prev, [dosenId]: response.data }));
      setConstraintDraftByDosen(prev => ({ ...prev, [dosenId]: createEmptyConstraint(dosenId) }));
    } catch (error) {
      console.error('Error saving constraint:', error);
    }
  };

  const handleConstraintFieldChange = (
    dosenId: number,
    id: number,
    field: 'hari' | 'jam_mulai' | 'jam_selesai' | 'keterangan',
    value: string
  ) => {
    setConstraintsByDosen(prev => ({
      ...prev,
      [dosenId]: (prev[dosenId] || []).map(item =>
        item.id === id ? { ...item, [field]: value } : item
      )
    }));
  };

  const handleDraftFieldChange = (
    dosenId: number,
    field: 'hari' | 'jam_mulai' | 'jam_selesai' | 'keterangan',
    value: string
  ) => {
    setConstraintDraftByDosen(prev => ({
      ...prev,
      [dosenId]: { ...(prev[dosenId] || createEmptyConstraint(dosenId)), [field]: value }
    }));
  };

  const handleUpdateConstraint = async (dosenId: number, constraint: Constraint) => {
    try {
      await axios.put('/api/constraint-dosen', constraint);
      const response = await axios.get(`/api/constraint-dosen?dosen_id=${dosenId}`);
      setConstraintsByDosen(prev => ({ ...prev, [dosenId]: response.data }));
    } catch (error) {
      console.error('Error updating constraint:', error);
    }
  };

  const handleDeleteConstraint = async (dosenId: number, id: number) => {
    if (confirm('Hapus constraint ini?')) {
      try {
        await axios.delete(`/api/constraint-dosen?id=${id}`);
        const response = await axios.get(`/api/constraint-dosen?dosen_id=${dosenId}`);
        setConstraintsByDosen(prev => ({ ...prev, [dosenId]: response.data }));
      } catch (error) {
        console.error('Error deleting constraint:', error);
      }
    }
  };

  const handleDosenDraftChange = (dosenId: number, field: 'nama' | 'id_dosen' | 'min_sks' | 'max_sks', value: string | number) => {
    setDosenDraftById(prev => ({
      ...prev,
      [dosenId]: { ...(prev[dosenId] || { id: dosenId, nama: '', id_dosen: '', min_sks: 0, max_sks: 15 }), [field]: value }
    }));
  };

  const handleUpdateDosenInline = async (dosenId: number) => {
    const draft = dosenDraftById[dosenId];
    if (!draft) return;
    setSaveLoading(prev => ({ ...prev, [dosenId]: true }));
    try {
      await axios.put('/api/dosen', {
        ...draft,
        id: dosenId,
        ruangan_ids: draft.ruangan_ids || []
      });
      await fetchDosen();
      // Tutup panel edit; draft dibuang agar saat dibuka lagi memakai data terbaru
      setExpandedDosenId(prev => (prev === dosenId ? null : prev));
      setDosenDraftById(prev => {
        const next = { ...prev };
        delete next[dosenId];
        return next;
      });
      setSaveSuccessMsg(prev => ({ ...prev, [dosenId]: 'tersimpan' }));
      setTimeout(() => {
        setSaveSuccessMsg(prev => {
          const next = { ...prev };
          delete next[dosenId];
          return next;
        });
      }, 3500);
    } catch (error) {
      console.error('Error updating dosen:', error);
      alert('Gagal menyimpan perubahan dosen.');
    } finally {
      setSaveLoading(prev => ({ ...prev, [dosenId]: false }));
    }
  };

  const handleToggleActive = async (dosen: Dosen) => {
    const nextStatus = dosen.status_aktif === 0 ? 1 : 0;
    try {
      await axios.put('/api/dosen', {
        id: dosen.id,
        nama: dosen.nama,
        id_dosen: dosen.id_dosen,
        min_sks: dosen.min_sks,
        max_sks: dosen.max_sks,
        status_aktif: nextStatus
      });
      fetchDosen();

      if (dosenDraftById[dosen.id!]) {
        setDosenDraftById(prev => ({
          ...prev,
          [dosen.id!]: { ...prev[dosen.id!], status_aktif: nextStatus }
        }));
      }
    } catch (error) {
      console.error('Error updating status dosen:', error);
    }
  };

  return (
    <Layout>
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold text-primary">Data Dosen</h1>
          <button
            onClick={() => setShowForm(!showForm)}
            className="btn-primary"
          >
            {showForm ? 'Tutup Form' : '+ Tambah Dosen'}
          </button>
        </div>

        <div className="card mb-6">
          <h2 className="text-xl font-semibold mb-2 text-primary">Import Dosen dari Excel</h2>
          <p className="text-sm text-gray-600 mb-4">
            Format kolom: Nama, NIP. Download template, isi datanya, lalu import.
          </p>
          <form onSubmit={handleImport} className="flex flex-col md:flex-row gap-3 items-start md:items-end">
            <input
              type="file"
              accept=".xlsx,.xls"
              className="input-field"
              onChange={(e) => setImportFile(e.target.files?.[0] || null)}
              required
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="btn-primary"
                disabled={importLoading || !importFile}
              >
                {importLoading ? 'Mengimpor...' : 'Import Excel'}
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="btn-secondary"
              >
                Download Template
              </button>
            </div>
          </form>
          {importStatus && (
            <p className="text-sm mt-3 text-gray-700">{importStatus}</p>
          )}
        </div>

        {popupSudahAda && (
          <PopupDataSudahAda
            jenis="dosen"
            ditambah={popupSudahAda.ditambah}
            sudahAda={popupSudahAda.sudahAda}
            onTutup={() => setPopupSudahAda(null)}
          />
        )}

        {showForm && (
          <div className="card mb-6">
            <h2 className="text-xl font-semibold mb-4 text-primary">
              Tambah Dosen Baru
            </h2>
            <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="label">Nama Dosen</label>
                <input
                   type="text"
                   className="input-field"
                   value={formData.nama}
                   onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                   required
                />
              </div>
              <div>
                <label className="label">NIP</label>
                <input
                   type="text"
                   className="input-field"
                   value={formData.id_dosen}
                   onChange={(e) => setFormData({ ...formData, id_dosen: e.target.value })}
                   required
                />
              </div>
              <div>
                <label className="label">Min SKS</label>
                <input
                   type="number"
                   className="input-field"
                   value={formData.min_sks ?? 0}
                   onChange={(e) => setFormData({ ...formData, min_sks: parseInt(e.target.value) || 0 })}
                   min="0"
                   required
                />
              </div>
              <div>
                <label className="label">Max SKS</label>
                <input
                   type="number"
                   className="input-field"
                   value={formData.max_sks ?? 15}
                   onChange={(e) => setFormData({ ...formData, max_sks: parseInt(e.target.value) || 0 })}
                   min="0"
                   required
                />
              </div>
              <div className="md:col-span-2">
                <label className="label">Ruangan Khusus Dosen (Opsional - Bisa pilih 2 atau lebih ruangan)</label>
                {(formData.ruangan_ids || []).length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {(formData.ruangan_ids || []).map(rId => {
                      const r = ruanganList.find(item => item.id === rId);
                      if (!r) return null;
                      return (
                        <span
                          key={rId}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-indigo-100 text-indigo-900 border border-indigo-200"
                        >
                          <span className="font-semibold">{r.nama}</span>
                          <span className="text-indigo-600 text-[11px]">({r.tipe}, Kap. {r.kapasitas})</span>
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({
                              ...prev,
                              ruangan_ids: (prev.ruangan_ids || []).filter(id => id !== rId)
                            }))}
                            className="ml-1 text-indigo-500 hover:text-red-600 rounded-full hover:bg-white p-0.5"
                          >
                            ✕
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
                <select
                  className="input-field text-sm max-w-md"
                  defaultValue=""
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    if (val && !(formData.ruangan_ids || []).includes(val)) {
                      setFormData(prev => ({
                        ...prev,
                        ruangan_ids: [...(prev.ruangan_ids || []), val]
                      }));
                    }
                    e.target.value = "";
                  }}
                >
                  <option value="" disabled>+ Pilih Ruangan Khusus...</option>
                  {ruanganList
                    .filter(r => !(formData.ruangan_ids || []).includes(r.id))
                    .map(r => (
                      <option key={r.id} value={r.id} disabled={r.is_aktif === 0}>
                        {r.nama} ({r.tipe}, Kapasitas {r.kapasitas}) {r.is_aktif === 0 ? '[Nonaktif]' : ''}
                      </option>
                    ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  💡 Jika dipilih, dosen ini dijadwalkan di ruangan tersebut. Ruangan lain hanya dipakai jika tidak ada pilihan yang aktif, cukup kapasitasnya, dan sesuai tipenya.
                </p>
              </div>
              <div className="md:col-span-2">
                <label className="label">Preferensi Waktu Mengajar</label>
                <PreferensiWaktuFields
                  nilai={formData.preferensi_waktu}
                  onChange={nilai => setFormData(prev => ({ ...prev, preferensi_waktu: nilai }))}
                />
              </div>
              <div className="md:col-span-2 flex gap-2">
                <button type="submit" className="btn-primary">
                  Simpan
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
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-primary text-white">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">NIP</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Nama</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Ruangan Khusus</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Preferensi Waktu</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Total SKS Diampu</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Aksi</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {dosenList.map((dosen, idx) => (
                  <>
                    <tr key={dosen.id} className={`hover:bg-gray-100 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{dosen.id_dosen}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {dosen.nama}
                        {saveSuccessMsg[dosen.id!] && (
                          <div className="mt-1 text-xs font-medium text-green-700">✅ Perubahan tersimpan</div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {(() => {
                          const rIds = dosen.ruangan_ids || [];
                          if (rIds.length === 0) {
                            return <span className="text-xs text-gray-400 italic">Semua Ruangan</span>;
                          }
                          const roomNames = rIds
                            .map(id => ruanganList.find(r => r.id === id)?.nama)
                            .filter(Boolean);
                          return (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {roomNames.slice(0, 2).map((nama, idx2) => (
                                <span
                                  key={idx2}
                                  className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                                >
                                  {nama}
                                </span>
                              ))}
                              {roomNames.length > 2 && (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600"
                                  title={roomNames.slice(2).join(', ')}
                                >
                                  +{roomNames.length - 2} lagi
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {dosen.preferensi_waktu ? (
                          <span className="text-xs text-blue-800">{teksPreferensi(dosen.preferensi_waktu)}</span>
                        ) : (
                          <span className="text-xs text-gray-400 italic">Fleksibel</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {(() => {
                          const total = dosen.total_sks_diampu ?? 0;
                          const max = dosen.max_sks ?? 0;
                          const pct = max > 0 ? Math.min((total / max) * 100, 100) : 0;
                          const color =
                            pct >= 100 ? 'bg-red-100 text-red-700 border-red-300'
                            : pct >= 70 ? 'bg-yellow-100 text-yellow-700 border-yellow-300'
                            : 'bg-green-100 text-green-700 border-green-300';
                          return (
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${color}`}>
                                {total} SKS
                              </span>
                              {max > 0 && (
                                <span className="text-xs text-gray-400">/ {max} max</span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={dosen.status_aktif !== 0}
                            onChange={() => handleToggleActive(dosen)}
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                          <span className="ml-3 text-sm font-medium text-gray-900">
                            {dosen.status_aktif !== 0 ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </label>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleToggleConstraints(dosen.id!)}
                            title={expandedDosenId === dosen.id ? 'Tutup panel edit' : 'Edit data, preferensi waktu, ruangan, dan jam yang dihindari'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold transition-colors duration-150 ${
                              expandedDosenId === dosen.id
                                ? 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                                : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                            }`}
                          >
                            {expandedDosenId === dosen.id ? (
                              <>
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                  <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                                Tutup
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
                            onClick={() => handleDelete(dosen.id!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold bg-red-100 text-red-700 hover:bg-red-200 transition-colors duration-150"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                              <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                    {expandedDosenId === dosen.id && (
                      <tr key={`${dosen.id}-constraints`}>
                        <td colSpan={7} className="px-6 pb-6">
                          <div className="mt-4">
                            {/* Mata Kuliah Diampu */}
                            <div className="mb-5">
                              <div className="text-sm font-semibold text-gray-700 mb-2">Mata Kuliah yang Diampu</div>
                              {(mkByDosen[dosen.id!] || []).length === 0 ? (
                                <p className="text-xs text-gray-400 italic">Belum ada mata kuliah yang ditugaskan. Atur di halaman MK Dosen.</p>
                              ) : (
                                <div className="overflow-x-auto">
                                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                                    <thead className="bg-gray-100">
                                      <tr>
                                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Kode</th>
                                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Nama Mata Kuliah</th>
                                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase">SKS</th>
                                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Semester</th>
                                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase">Tipe</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 bg-white">
                                      {(mkByDosen[dosen.id!] || []).map((mk, i) => (
                                        <tr key={mk.id} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                          <td className="px-3 py-2 font-mono text-xs text-gray-700">{mk.kode}</td>
                                          <td className="px-3 py-2 text-gray-900">{mk.nama}</td>
                                          <td className="px-3 py-2">
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 border border-blue-200">
                                              {mk.sks} SKS
                                            </span>
                                          </td>
                                          <td className="px-3 py-2 text-gray-600">{mk.semester > 0 ? `Sem ${mk.semester}` : 'Pilihan'}</td>
                                          <td className="px-3 py-2">
                                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                                              mk.tipe === 'daring'
                                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                                : mk.tipe === 'luring'
                                                ? 'bg-orange-50 text-orange-700 border-orange-200'
                                                : 'bg-teal-50 text-teal-700 border-teal-200'
                                            }`}>
                                              {mk.tipe}
                                            </span>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>

                            {/* Ruangan Khusus Dosen */}
                            <div className="mb-6 p-4 rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/30">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <div>
                                  <h3 className="text-sm font-bold text-indigo-900 flex items-center gap-1.5">
                                    <span>🏛️</span> Ruangan Khusus Dosen
                                  </h3>
                                  <p className="text-xs text-gray-600 mt-0.5">
                                    Pilih 1, 2, atau lebih ruangan. Dosen ini <strong>dijadwalkan di ruangan yang dipilih</strong>. Ruangan lain hanya dipakai jika tidak ada pilihan yang aktif, cukup kapasitasnya, dan sesuai tipenya.
                                  </p>
                                </div>
                                {(dosenDraftById[dosen.id!]?.ruangan_ids || []).length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleClearRuanganFromDraft(dosen.id!)}
                                    className="text-xs text-red-500 hover:text-red-700 underline"
                                  >
                                    Hapus Semua Ruangan Khusus
                                  </button>
                                )}
                              </div>

                              {/* Badges / Chips Ruangan Khusus Terpilih */}
                              <div className="mb-3">
                                {(dosenDraftById[dosen.id!]?.ruangan_ids || []).length === 0 ? (
                                  <div className="p-3 bg-gray-50 rounded-lg border border-dashed border-gray-300 text-xs text-gray-500 flex items-center gap-2">
                                    <span className="text-base">ℹ️</span>
                                    <span>Belum ada ruangan khusus yang dipilih. Dosen dapat ditempatkan di <strong>ruangan mana saja</strong> yang memenuhi kapasitas dan tipe kelas.</span>
                                  </div>
                                ) : (
                                  <div>
                                    <div className="text-xs font-semibold text-indigo-800 mb-1.5 flex items-center gap-1.5">
                                      <span>✓</span> {(dosenDraftById[dosen.id!]?.ruangan_ids || []).length} Ruangan Khusus Terpilih:
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      {(dosenDraftById[dosen.id!]?.ruangan_ids || []).map(rId => {
                                        const r = ruanganList.find(item => item.id === rId);
                                        if (!r) return null;
                                        return (
                                          <span
                                            key={rId}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-indigo-100 text-indigo-900 border border-indigo-200 shadow-sm"
                                          >
                                            <span className="font-semibold">{r.nama}</span>
                                            <span className="text-indigo-600 text-[11px]">({r.tipe}, Kap. {r.kapasitas})</span>
                                            {r.is_aktif === 0 && (
                                              <span className="text-red-600 font-semibold">Nonaktif, tidak akan dipakai</span>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => handleRemoveRuanganFromDraft(dosen.id!, rId)}
                                              className="ml-1 text-indigo-500 hover:text-red-600 rounded-full hover:bg-white p-0.5"
                                              title="Hapus ruangan ini"
                                            >
                                              ✕
                                            </button>
                                          </span>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* Dropdown Pemilih Ruangan */}
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  id={`select-ruangan-${dosen.id}`}
                                  className="input-field text-sm max-w-md py-1.5"
                                  defaultValue=""
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value);
                                    if (val) {
                                      handleAddRuanganToDraft(dosen.id!, val);
                                      e.target.value = "";
                                    }
                                  }}
                                >
                                  <option value="" disabled>+ Tambah Ruangan Khusus (Bisa 2 atau lebih)...</option>
                                  {ruanganList
                                    .filter(r => !(dosenDraftById[dosen.id!]?.ruangan_ids || []).includes(r.id))
                                    .map(r => (
                                      <option key={r.id} value={r.id} disabled={r.is_aktif === 0}>
                                        {r.nama} ({r.tipe}, Kapasitas {r.kapasitas}) {r.is_aktif === 0 ? '[Nonaktif]' : ''}
                                      </option>
                                    ))}
                                </select>
                              </div>
                            </div>

                            {/* Preferensi Waktu Mengajar (soft constraint) */}
                            <div className="mb-6 p-4 rounded-xl border border-blue-100 bg-blue-50/30">
                              <h3 className="text-sm font-bold text-blue-900 mb-1">Preferensi Waktu Mengajar</h3>
                              <p className="text-xs text-gray-600 mb-3">
                                Centang rentang jam yang diinginkan dosen. Disimpan bersama tombol <strong>Simpan Perubahan</strong> di bawah.
                              </p>
                              <PreferensiWaktuFields
                                nilai={(dosenDraftById[dosen.id!] || dosen).preferensi_waktu}
                                onChange={nilai =>
                                  setDosenDraftById(prev => ({
                                    ...prev,
                                    [dosen.id!]: { ...(prev[dosen.id!] || dosen), preferensi_waktu: nilai }
                                  }))
                                }
                              />
                            </div>

                            <div className="flex items-center justify-between mb-2">
                              <div className="text-sm font-semibold text-gray-700">Edit Data Dosen</div>
                            </div>
                            <div className="grid md:grid-cols-5 gap-3 mb-4 items-end">
                              <div>
                                <label className="label">Nama Dosen</label>
                                <input
                                  type="text"
                                  className="input-field"
                                  value={(dosenDraftById[dosen.id!] || dosen).nama}
                                  onChange={(e) =>
                                    handleDosenDraftChange(dosen.id!, 'nama', e.target.value)
                                  }
                                  required
                                />
                              </div>
                              <div>
                                <label className="label">NIP</label>
                                <input
                                  type="text"
                                  className="input-field"
                                  value={(dosenDraftById[dosen.id!] || dosen).id_dosen}
                                  onChange={(e) =>
                                    handleDosenDraftChange(dosen.id!, 'id_dosen', e.target.value)
                                  }
                                  required
                                />
                              </div>
                              <div>
                                <label className="label">Min SKS</label>
                                <input
                                  type="number"
                                  className="input-field"
                                  value={(dosenDraftById[dosen.id!] || dosen).min_sks ?? 0}
                                  onChange={(e) =>
                                    handleDosenDraftChange(dosen.id!, 'min_sks', parseInt(e.target.value) || 0)
                                  }
                                  min="0"
                                  required
                                />
                              </div>
                              <div>
                                <label className="label">Max SKS</label>
                                <input
                                  type="number"
                                  className="input-field"
                                  value={(dosenDraftById[dosen.id!] || dosen).max_sks ?? 15}
                                  onChange={(e) =>
                                    handleDosenDraftChange(dosen.id!, 'max_sks', parseInt(e.target.value) || 0)
                                  }
                                  min="0"
                                  required
                                />
                              </div>
                              <div>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateDosenInline(dosen.id!)}
                                  disabled={saveLoading[dosen.id!]}
                                  className="btn-primary w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium flex items-center justify-center gap-1.5"
                                >
                                  {saveLoading[dosen.id!] ? 'Menyimpan...' : '💾 Simpan Perubahan'}
                                </button>
                              </div>
                            </div>
                            <div className="text-sm font-semibold text-gray-700 mb-2">
                              Atur Hari & Jam yang Dihindari
                            </div>
                            <div className="overflow-x-auto">
                              <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-primary text-white">
                                  <tr>
                                    <th className="px-4 py-3 text-left text-xs font-medium uppercase">Hari</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium uppercase">Jam Mulai</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium uppercase">Jam Selesai</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium uppercase">Keterangan</th>
                                    <th className="px-4 py-3 text-left text-xs font-medium uppercase">Aksi</th>
                                  </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                  <tr className="bg-gray-50">
                                    <td className="px-4 py-3">
                                      <select
                                        className="input-field"
                                        value={(constraintDraftByDosen[dosen.id!] || createEmptyConstraint(dosen.id!)).hari}
                                        onChange={(e) =>
                                          handleDraftFieldChange(dosen.id!, 'hari', e.target.value)
                                        }
                                        required
                                      >
                                        {HARI.map(hari => (
                                          <option key={hari} value={hari}>{hari}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td className="px-4 py-3">
                                      <input
                                        type="time"
                                        className="input-field"
                                        value={(constraintDraftByDosen[dosen.id!] || createEmptyConstraint(dosen.id!)).jam_mulai}
                                        onChange={(e) =>
                                          handleDraftFieldChange(dosen.id!, 'jam_mulai', e.target.value)
                                        }
                                        required
                                      />
                                    </td>
                                    <td className="px-4 py-3">
                                      <input
                                        type="time"
                                        className="input-field"
                                        value={(constraintDraftByDosen[dosen.id!] || createEmptyConstraint(dosen.id!)).jam_selesai}
                                        onChange={(e) =>
                                          handleDraftFieldChange(dosen.id!, 'jam_selesai', e.target.value)
                                        }
                                        required
                                      />
                                    </td>
                                    <td className="px-4 py-3">
                                      <input
                                        type="text"
                                        className="input-field"
                                        value={(constraintDraftByDosen[dosen.id!] || createEmptyConstraint(dosen.id!)).keterangan}
                                        onChange={(e) =>
                                          handleDraftFieldChange(dosen.id!, 'keterangan', e.target.value)
                                        }
                                        placeholder="Contoh: Rapat rutin"
                                      />
                                    </td>
                                    <td className="px-4 py-3 text-sm font-medium">
                                      <button
                                        type="button"
                                        onClick={() => handleSubmitConstraint(dosen.id!)}
                                        className="text-primary hover:text-primary-dark"
                                      >
                                        Tambah
                                      </button>
                                    </td>
                                  </tr>
                                  {(constraintsByDosen[dosen.id!] || []).length === 0 ? (
                                    <tr>
                                      <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                                        Belum ada constraint.
                                      </td>
                                    </tr>
                                  ) : (
                                    (constraintsByDosen[dosen.id!] || []).map((constraint, idx) => (
                                      <tr key={constraint.id} className={`hover:bg-gray-100 ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                        <td className="px-4 py-3">
                                          <select
                                            className="input-field"
                                            value={constraint.hari}
                                            onChange={(e) =>
                                              handleConstraintFieldChange(
                                                dosen.id!,
                                                constraint.id!,
                                                'hari',
                                                e.target.value
                                              )
                                            }
                                            required
                                          >
                                            {HARI.map(hari => (
                                              <option key={hari} value={hari}>{hari}</option>
                                            ))}
                                          </select>
                                        </td>
                                        <td className="px-4 py-3">
                                          <input
                                            type="time"
                                            className="input-field"
                                            value={constraint.jam_mulai}
                                            onChange={(e) =>
                                              handleConstraintFieldChange(
                                                dosen.id!,
                                                constraint.id!,
                                                'jam_mulai',
                                                e.target.value
                                              )
                                            }
                                            required
                                          />
                                        </td>
                                        <td className="px-4 py-3">
                                          <input
                                            type="time"
                                            className="input-field"
                                            value={constraint.jam_selesai}
                                            onChange={(e) =>
                                              handleConstraintFieldChange(
                                                dosen.id!,
                                                constraint.id!,
                                                'jam_selesai',
                                                e.target.value
                                              )
                                            }
                                            required
                                          />
                                        </td>
                                        <td className="px-4 py-3">
                                          <input
                                            type="text"
                                            className="input-field"
                                            value={constraint.keterangan}
                                            onChange={(e) =>
                                              handleConstraintFieldChange(
                                                dosen.id!,
                                                constraint.id!,
                                                'keterangan',
                                                e.target.value
                                              )
                                            }
                                            placeholder="Contoh: Rapat rutin"
                                          />
                                        </td>
                                        <td className="px-4 py-3 text-sm font-medium">
                                          <div className="flex items-center gap-3">
                                            <button
                                              onClick={() => handleUpdateConstraint(dosen.id!, constraint)}
                                              className="text-primary hover:text-primary-dark"
                                            >
                                              Simpan
                                            </button>
                                            <button
                                              onClick={() => handleDeleteConstraint(dosen.id!, constraint.id!)}
                                              className="text-red-600 hover:text-red-900"
                                            >
                                              Hapus
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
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
      </div>
    </Layout>
  );
}

