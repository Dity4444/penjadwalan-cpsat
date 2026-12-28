import { useEffect, useMemo, useState } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';

type AngkatanItem = {
  id?: number;
  angkatan: number;
  jumlah_mahasiswa: number;
  jumlah_ipk_tinggi: number;
  status_aktif: boolean;
};

const DEFAULT_ANGKATAN = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

function createDefaultItems(): AngkatanItem[] {
  return DEFAULT_ANGKATAN.map(angkatan => ({
    angkatan,
    jumlah_mahasiswa: 0,
    jumlah_ipk_tinggi: 0,
    status_aktif: true
  }));
}

function parseStatusAktif(value: unknown): boolean {
  if (value === false || value === 0 || value === '0') return false;
  return true;
}

function ToggleSwitch({
  checked,
  onChange,
  label
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
        checked ? 'bg-emerald-500' : 'bg-gray-300'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export default function MahasiswaAngkatanPage() {
  const [items, setItems] = useState<AngkatanItem[]>(createDefaultItems());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchAngkatan();
  }, []);

  const activeItems = useMemo(() => items.filter(item => item.status_aktif), [items]);

  const totalAktif = useMemo(
    () =>
      activeItems.reduce(
        (sum, item) => sum + (Number.isFinite(item.jumlah_mahasiswa) ? item.jumlah_mahasiswa : 0),
        0
      ),
    [activeItems]
  );

  const totalIpkTinggi = useMemo(
    () =>
      activeItems.reduce(
        (sum, item) => sum + (Number.isFinite(item.jumlah_ipk_tinggi) ? item.jumlah_ipk_tinggi : 0),
        0
      ),
    [activeItems]
  );

  const fetchAngkatan = async () => {
    setLoading(true);
    setMessage('');
    try {
      const response = await axios.get('/api/mahasiswa-angkatan');
      const incoming = Array.isArray(response.data) ? response.data : [];
      const incomingMap = new Map(
        incoming.map((item: AngkatanItem) => [Number(item.angkatan), item])
      );

      // Merge DEFAULT_ANGKATAN with any extra angkatan from DB
      const allAngkatan = Array.from(
        new Set([...DEFAULT_ANGKATAN, ...incoming.map((item: AngkatanItem) => Number(item.angkatan))])
      ).sort((a, b) => a - b);

      const merged = allAngkatan.map(angkatan => {
        const existing = incomingMap.get(angkatan);
        return existing
          ? {
              id: existing.id,
              angkatan,
              jumlah_mahasiswa: Number(existing.jumlah_mahasiswa) || 0,
              jumlah_ipk_tinggi: Number(existing.jumlah_ipk_tinggi) || 0,
              status_aktif: parseStatusAktif(existing.status_aktif)
            }
          : { angkatan, jumlah_mahasiswa: 0, jumlah_ipk_tinggi: 0, status_aktif: true };
      });

      setItems(merged);
    } catch (error) {
      console.error('Error fetching mahasiswa angkatan:', error);
      setMessage('Gagal memuat data angkatan.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (
    angkatan: number,
    field: 'jumlah_mahasiswa' | 'jumlah_ipk_tinggi',
    value: string
  ) => {
    const jumlah = Math.max(0, Number(value) || 0);
    setItems(prev =>
      prev.map(item => (item.angkatan === angkatan ? { ...item, [field]: jumlah } : item))
    );
  };

  const handleToggleAktif = (angkatan: number, status_aktif: boolean) => {
    setItems(prev =>
      prev.map(item => (item.angkatan === angkatan ? { ...item, status_aktif } : item))
    );
  };

  const handleAddAngkatan = () => {
    const maxAngkatan = items.reduce((max, item) => Math.max(max, item.angkatan), 0);
    const newAngkatan = maxAngkatan > 0 ? maxAngkatan + 1 : new Date().getFullYear();
    if (items.some(item => item.angkatan === newAngkatan)) {
      setMessage(`Angkatan ${newAngkatan} sudah ada.`);
      return;
    }
    setItems(prev => [
      ...prev,
      { angkatan: newAngkatan, jumlah_mahasiswa: 0, jumlah_ipk_tinggi: 0, status_aktif: true }
    ]);
    setMessage('');
  };

  const handleAngkatanChange = (oldAngkatan: number, newValue: string) => {
    const parsed = parseInt(newValue, 10);
    if (!parsed || parsed < 1900 || parsed > 2100) return;
    if (items.some(item => item.angkatan === parsed && item.angkatan !== oldAngkatan)) {
      setMessage(`Angkatan ${parsed} sudah ada.`);
      return;
    }
    setMessage('');
    setItems(prev =>
      prev.map(item => (item.angkatan === oldAngkatan ? { ...item, angkatan: parsed } : item))
    );
  };

  const handleDeleteAngkatan = (angkatan: number) => {
    setItems(prev => prev.filter(item => item.angkatan !== angkatan));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      await axios.post('/api/mahasiswa-angkatan', {
        entries: items.map(item => ({
          angkatan: item.angkatan,
          jumlah_mahasiswa: Number.isFinite(item.jumlah_mahasiswa) ? item.jumlah_mahasiswa : 0,
          jumlah_ipk_tinggi: Number.isFinite(item.jumlah_ipk_tinggi) ? item.jumlah_ipk_tinggi : 0,
          status_aktif: item.status_aktif
        }))
      });
      setMessage('Data angkatan berhasil disimpan.');
    } catch (error) {
      console.error('Error saving mahasiswa angkatan:', error);
      setMessage('Gagal menyimpan data angkatan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-primary mb-2">Mahasiswa per Angkatan</h1>
          <p className="text-sm text-gray-600">
            Atur jumlah mahasiswa aktif per angkatan untuk penentuan jumlah kelas pada penjadwalan.
            Gunakan switch untuk menandai angkatan yang masih aktif — hanya angkatan aktif yang
            dihitung dalam total dan dipakai untuk penjadwalan.
          </p>
        </div>

        <div className="card mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-gray-500">
              {activeItems.length} dari {items.length} angkatan aktif
            </p>
            <button onClick={fetchAngkatan} className="btn-secondary" disabled={loading || saving}>
              {loading ? 'Memuat...' : 'Muat Ulang'}
            </button>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Ringkasan per Angkatan</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-primary text-white">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">
                    Angkatan
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">
                    Mahasiswa Aktif
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">
                    IPK &gt; 3.5
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-6 text-center text-sm text-gray-500">
                      Memuat data...
                    </td>
                  </tr>
                ) : (
                  items.map(item => (
                    <tr
                      key={item.angkatan}
                      className={`transition-colors ${
                        item.status_aktif ? 'hover:bg-gray-50' : 'bg-gray-50/80 opacity-60'
                      }`}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        <input
                          type="number"
                          className="input-field w-24"
                          min="1900"
                          max="2100"
                          value={item.angkatan}
                          onChange={e => handleAngkatanChange(item.angkatan, e.target.value)}
                          aria-label="Tahun angkatan"
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <ToggleSwitch
                            checked={item.status_aktif}
                            onChange={value => handleToggleAktif(item.angkatan, value)}
                            label={`Status angkatan ${item.angkatan}`}
                          />
                          <span
                            className={`text-xs font-medium ${
                              item.status_aktif ? 'text-emerald-600' : 'text-gray-400'
                            }`}
                          >
                            {item.status_aktif ? 'Aktif' : 'Tidak Aktif'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <input
                          type="number"
                          className="input-field w-28 disabled:bg-gray-100 disabled:cursor-not-allowed"
                          min="0"
                          value={item.jumlah_mahasiswa}
                          disabled={!item.status_aktif}
                          onChange={e =>
                            handleChange(item.angkatan, 'jumlah_mahasiswa', e.target.value)
                          }
                          aria-label={`Mahasiswa aktif angkatan ${item.angkatan}`}
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <input
                          type="number"
                          className="input-field w-28 disabled:bg-gray-100 disabled:cursor-not-allowed"
                          min="0"
                          value={item.jumlah_ipk_tinggi}
                          disabled={!item.status_aktif}
                          onChange={e =>
                            handleChange(item.angkatan, 'jumlah_ipk_tinggi', e.target.value)
                          }
                          aria-label={`Mahasiswa IPK di atas 3.5 angkatan ${item.angkatan}`}
                        />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteAngkatan(item.angkatan)}
                          className="text-red-400 hover:text-red-600 transition-colors p-1 rounded hover:bg-red-50"
                          title={`Hapus angkatan ${item.angkatan}`}
                          aria-label={`Hapus angkatan ${item.angkatan}`}
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {!loading && (
                <tfoot>
                  <tr className="bg-gray-100 border-t-2 border-gray-300">
                    <td className="px-6 py-4 text-sm font-bold text-gray-900">Total</td>
                    <td className="px-6 py-4 text-xs text-gray-500">Angkatan aktif saja</td>
                    <td className="px-6 py-4 text-sm font-bold text-primary">{totalAktif}</td>
                    <td className="px-6 py-4 text-sm font-bold text-amber-700">{totalIpkTinggi}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {!loading && (
            <>
              <div className="mt-4 pt-4 border-t border-gray-200 flex flex-wrap items-center justify-end gap-2">
                {message && <span className="text-sm text-gray-700 mr-auto">{message}</span>}
                <button
                  onClick={handleAddAngkatan}
                  className="btn-secondary flex items-center gap-1"
                  disabled={loading || saving}
                  title="Tambah baris angkatan baru"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  Tambah Angkatan
                </button>
                <button onClick={handleSave} className="btn-primary" disabled={saving || loading}>
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-lg bg-blue-50 border border-blue-100 px-4 py-3">
                  <div className="text-xs font-medium text-blue-600 uppercase tracking-wide">
                    Total Mahasiswa Aktif
                  </div>
                  <div className="text-2xl font-bold text-gray-900 mt-1">{totalAktif}</div>
                  <p className="text-xs text-gray-500 mt-1">Hanya angkatan dengan status aktif</p>
                </div>
                <div className="rounded-lg bg-amber-50 border border-amber-100 px-4 py-3">
                  <div className="text-xs font-medium text-amber-700 uppercase tracking-wide">
                    Total IPK &gt; 3.5
                  </div>
                  <div className="text-2xl font-bold text-gray-900 mt-1">{totalIpkTinggi}</div>
                  <p className="text-xs text-gray-500 mt-1">Hanya angkatan dengan status aktif</p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}