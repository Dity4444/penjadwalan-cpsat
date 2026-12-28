import { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';

interface Ruangan {
  id?: number;
  nama: string;
  kode: string;
  kapasitas: number;
  tipe: 'Kelas' | 'Lab';
  is_aktif?: number;
}

export default function RuanganPage() {
  const [ruanganList, setRuanganList] = useState<Ruangan[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [formData, setFormData] = useState<Ruangan>({
    nama: '',
    kode: '',
    kapasitas: 30,
    tipe: 'Kelas',
    is_aktif: 1,
  });

  useEffect(() => {
    fetchRuangan();
  }, []);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3000);
  };

  const fetchRuangan = async () => {
    try {
      const response = await axios.get('/api/ruangan');
      setRuanganList(response.data);
    } catch (error) {
      console.error('Error fetching ruangan:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await axios.put('/api/ruangan', { ...formData, id: editingId });
        showToast('Ruangan berhasil diperbarui!');
      } else {
        await axios.post('/api/ruangan', formData);
        showToast('Ruangan berhasil ditambahkan!');
      }
      fetchRuangan();
      resetForm();
    } catch (error) {
      console.error('Error saving ruangan:', error);
      showToast('Gagal menyimpan ruangan.', 'error');
    }
  };

  const handleEdit = (ruangan: Ruangan) => {
    setFormData(ruangan);
    setEditingId(ruangan.id!);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: number) => {
    if (confirm('Hapus ruangan ini?')) {
      try {
        await axios.delete(`/api/ruangan?id=${id}`);
        fetchRuangan();
        showToast('Ruangan berhasil dihapus!');
      } catch (error) {
        console.error('Error deleting ruangan:', error);
        showToast('Gagal menghapus ruangan.', 'error');
      }
    }
  };

  const handleToggleAktif = async (ruangan: Ruangan) => {
    const nextStatus = ruangan.is_aktif === 0 ? 1 : 0;
    try {
      await axios.put('/api/ruangan', {
        id: ruangan.id,
        nama: ruangan.nama,
        kode: ruangan.kode,
        kapasitas: ruangan.kapasitas,
        tipe: ruangan.tipe,
        is_aktif: nextStatus,
      });
      fetchRuangan();
      showToast(
        nextStatus === 1
          ? `Ruangan "${ruangan.nama}" diaktifkan.`
          : `Ruangan "${ruangan.nama}" dinonaktifkan.`
      );
    } catch (error) {
      console.error('Error toggling status ruangan:', error);
      showToast('Gagal mengubah status ruangan.', 'error');
    }
  };

  const resetForm = () => {
    setFormData({
      nama: '',
      kode: '',
      kapasitas: 30,
      tipe: 'Kelas',
      is_aktif: 1,
    });
    setEditingId(null);
    setShowForm(false);
  };

  const aktifCount = ruanganList.filter(r => r.is_aktif !== 0).length;
  const nonaktifCount = ruanganList.length - aktifCount;

  return (
    <Layout>
      <div className="max-w-6xl mx-auto">
        {/* Toast Notification */}
        {toastMsg && (
          <div
            className={`fixed top-5 right-5 z-50 px-5 py-3 rounded-lg shadow-lg text-white text-sm font-medium transition-all duration-300 ${
              toastMsg.type === 'success' ? 'bg-green-500' : 'bg-red-500'
            }`}
          >
            {toastMsg.text}
          </div>
        )}

        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-primary">Data Ruangan</h1>
            <p className="text-sm text-gray-500 mt-1">
              {aktifCount} aktif &bull; {nonaktifCount} nonaktif &bull; {ruanganList.length} total
            </p>
          </div>
          <button
            onClick={() => {
              resetForm();
              setShowForm(!showForm);
            }}
            className="btn-primary"
          >
            {showForm ? 'Tutup Form' : '+ Tambah Ruangan'}
          </button>
        </div>

        {/* Form Tambah / Edit */}
        {showForm && (
          <div className="card mb-6">
            <h2 className="text-xl font-semibold mb-4 text-primary">
              {editingId ? 'Edit Ruangan' : 'Tambah Ruangan Baru'}
            </h2>
            <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="label">Nama Ruangan</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.nama}
                  onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Kode Ruangan</label>
                <input
                  type="text"
                  className="input-field"
                  value={formData.kode}
                  onChange={(e) => setFormData({ ...formData, kode: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label">Kapasitas</label>
                <input
                  type="number"
                  className="input-field"
                  value={formData.kapasitas}
                  onChange={(e) => setFormData({ ...formData, kapasitas: parseInt(e.target.value) })}
                  min="1"
                  required
                />
              </div>
              <div>
                <label className="label">Tipe Ruangan</label>
                <select
                  className="input-field"
                  value={formData.tipe}
                  onChange={(e) => setFormData({ ...formData, tipe: e.target.value as any })}
                >
                  <option value="Kelas">Kelas</option>
                  <option value="Lab">Lab</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="label">Status</label>
                <div className="flex items-center gap-3 mt-1">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={formData.is_aktif !== 0}
                      onChange={(e) =>
                        setFormData({ ...formData, is_aktif: e.target.checked ? 1 : 0 })
                      }
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                    <span className="ml-3 text-sm font-medium text-gray-900">
                      {formData.is_aktif !== 0 ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </label>
                </div>
              </div>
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

        {/* Tabel Ruangan */}
        <div className="card">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-primary text-white">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Kode</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Nama</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Kapasitas</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Tipe</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">Aksi</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {ruanganList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-gray-400 italic">
                      Belum ada data ruangan. Klik &quot;+ Tambah Ruangan&quot; untuk menambahkan.
                    </td>
                  </tr>
                ) : (
                  ruanganList.map((ruangan, idx) => (
                    <tr
                      key={ruangan.id}
                      className={`hover:bg-gray-50 transition-colors ${
                        ruangan.is_aktif === 0 ? 'opacity-50' : ''
                      } ${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-mono font-medium text-gray-900">
                        {ruangan.kode}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {ruangan.nama}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {ruangan.kapasitas} orang
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-semibold ${
                            ruangan.tipe === 'Lab'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {ruangan.tipe}
                        </span>
                      </td>
                      {/* Kolom Status Toggle */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={ruangan.is_aktif !== 0}
                            onChange={() => handleToggleAktif(ruangan)}
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                          <span className="ml-3 text-sm font-medium text-gray-700">
                            {ruangan.is_aktif !== 0 ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </label>
                      </td>
                      {/* Kolom Aksi */}
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleEdit(ruangan)}
                            className="text-primary hover:text-primary-dark"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDelete(ruangan.id!)}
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
      </div>
    </Layout>
  );
}
