import { useEffect, useMemo, useState } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';

interface MataKuliahItem {
  id: number;
  nama: string;
  kode: string;
  sks: number;
  tipe: 'daring' | 'luring' | 'bauran';
  semester: number;
  jumlah_mahasiswa: number;
  is_pilihan?: boolean | number;
}

interface DosenItem {
  id: number;
  nama: string;
  id_dosen: string;
  status_aktif?: number;
}

type AssignmentRow = {
  mata_kuliah_id: number;
  dosen_id: number;
};

type GroupedMK = {
  label: string;
  items: MataKuliahItem[];
};

export default function MataKuliahDosenPage() {
  const [mataKuliahList, setMataKuliahList] = useState<MataKuliahItem[]>([]);
  const [dosenList, setDosenList] = useState<DosenItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [expandedMkId, setExpandedMkId] = useState<number | null>(null);
  const [draftAssignments, setDraftAssignments] = useState<Record<number, number[]>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Dosen nonaktif tidak dapat dipilih. Penugasan lamanya tetap tersimpan dan diabaikan solver selama nonaktif.
  const dosenAktif = useMemo(() => dosenList.filter(dosen => dosen.status_aktif !== 0), [dosenList]);

  useEffect(() => {
    fetchData();
  }, []);

  const groupedMataKuliah = useMemo<GroupedMK[]>(() => {
    const groups = new Map<string, MataKuliahItem[]>();

    const pushToGroup = (label: string, item: MataKuliahItem) => {
      const current = groups.get(label) || [];
      current.push(item);
      groups.set(label, current);
    };

    mataKuliahList.forEach(mk => {
      const isPilihan = Number(mk.is_pilihan) === 1 || mk.semester === 0;
      if (isPilihan) {
        pushToGroup('Mata Kuliah Pilihan', mk);
        return;
      }
      pushToGroup(`Semester ${mk.semester}`, mk);
    });

    const orderedLabels: string[] = [];
    const semesterSet = new Set<number>();

    mataKuliahList.forEach(mk => {
      if (Number(mk.is_pilihan) !== 1 && mk.semester > 0) {
        semesterSet.add(mk.semester);
      }
    });

    Array.from(semesterSet)
      .sort((a, b) => a - b)
      .forEach(semester => orderedLabels.push(`Semester ${semester}`));

    if (mataKuliahList.some(mk => Number(mk.is_pilihan) === 1 || mk.semester === 0)) {
      orderedLabels.push('Mata Kuliah Pilihan');
    }

    const result: GroupedMK[] = [];
    orderedLabels.forEach(label => {
      const items = groups.get(label) || [];
      if (items.length > 0) {
        result.push({ label, items: [...items].sort((a, b) => a.nama.localeCompare(b.nama)) });
      }
    });

    return result;
  }, [mataKuliahList]);

  const assignmentsMap = useMemo(() => {
    const map = new Map<number, Set<number>>();
    assignments.forEach(row => {
      const current = map.get(row.mata_kuliah_id) || new Set<number>();
      current.add(row.dosen_id);
      map.set(row.mata_kuliah_id, current);
    });
    return map;
  }, [assignments]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await axios.get('/api/mata-kuliah-dosen');
      setMataKuliahList(response.data.mata_kuliah || []);
      setDosenList(response.data.dosen || []);
      setAssignments(response.data.assignments || []);
      const nextDraft: Record<number, number[]> = {};
      (response.data.assignments || []).forEach((row: AssignmentRow) => {
        if (!nextDraft[row.mata_kuliah_id]) {
          nextDraft[row.mata_kuliah_id] = [];
        }
        nextDraft[row.mata_kuliah_id].push(row.dosen_id);
      });
      setDraftAssignments(nextDraft);
    } catch (error) {
      console.error('Error fetching mata kuliah dosen:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleDosen = (mkId: number, dosenId: number) => {
    setDraftAssignments(prev => {
      const current = new Set(prev[mkId] || []);
      if (current.has(dosenId)) {
        current.delete(dosenId);
      } else {
        current.add(dosenId);
      }
      return {
        ...prev,
        [mkId]: Array.from(current)
      };
    });
  };

  const handleSave = async (mkId: number) => {
    setSaving(true);
    try {
      await axios.post('/api/mata-kuliah-dosen', {
        mata_kuliah_id: mkId,
        dosen_ids: draftAssignments[mkId] || []
      });

      await fetchData();
      setExpandedMkId(null);
    } catch (error) {
      console.error('Error saving mata kuliah dosen:', error);
      alert('Gagal menyimpan dosen pengajar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-primary">Mata Kuliah & Dosen Pengajar</h1>
          <p className="text-sm text-gray-600">
            Pilih mata kuliah, lalu ceklis dosen yang mengajar.
          </p>
        </div>

        <div className="card mb-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-primary">Daftar Mata Kuliah</h2>
            <button onClick={fetchData} className="btn-secondary" disabled={loading}>
              {loading ? 'Memuat...' : 'Muat Data'}
            </button>
          </div>
        </div>

        <div className="space-y-8">
          {groupedMataKuliah.length > 0 ? (
            groupedMataKuliah.map(group => (
              <div key={group.label} className="card">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-xl font-bold text-primary">{group.label}</h2>
                  <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
                    {group.items.length} mata kuliah
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {group.items.map(mk => {
                    const isOpen = expandedMkId === mk.id;
                    const selectedIds = new Set(draftAssignments[mk.id] || []);
                    const dosenTerpilih = dosenList.filter(dosen => selectedIds.has(dosen.id));

                    return (
                      <div key={mk.id} className="border border-gray-200 rounded-xl bg-white p-4 shadow-sm">
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                                {Number(mk.is_pilihan) === 1 || mk.semester === 0 ? 'Pilihan' : 'Wajib'}
                              </span>
                              <span className="text-[10px] uppercase tracking-wide text-gray-500">
                                {mk.tipe}
                              </span>
                            </div>
                            <h3 className="text-base font-semibold text-gray-900 leading-snug">
                              {mk.nama}
                            </h3>
                          </div>
                        </div>

                        <div className="mb-3 text-xs text-gray-500">
                          <div className="font-medium text-gray-700">{mk.kode}</div>
                          <div>{mk.sks} SKS</div>
                        </div>

                        <div className="rounded-lg bg-gray-50 p-2 text-xs text-gray-600">
                          <div className="font-semibold text-gray-700 mb-1">Dosen terpilih:</div>
                          {dosenTerpilih.length > 0 ? (
                            <div className="space-y-1">
                              {dosenTerpilih.map(dosen => (
                                <div key={dosen.id} className="truncate">
                                  • {dosen.nama}{dosen.status_aktif === 0 && ' (nonaktif)'}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-gray-400">Belum ada dosen</div>
                          )}
                        </div>

                        <div className="mt-4 flex gap-2">
                          <button
                            className="btn-secondary flex-1"
                            onClick={() => setExpandedMkId(isOpen ? null : mk.id)}
                          >
                            {isOpen ? 'Tutup' : 'Pilih Dosen'}
                          </button>
                          <button
                            className="btn-primary"
                            onClick={() => handleSave(mk.id)}
                            disabled={saving}
                          >
                            {saving ? '...' : 'Simpan'}
                          </button>
                        </div>

                        {isOpen && (
                          <div className="mt-4 border-t border-gray-200 pt-3">
                            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-600">
                              Daftar dosen
                            </div>
                            <div className="space-y-2">
                              {dosenAktif.map(dosen => {
                                const checked = selectedIds.has(dosen.id);
                                return (
                                  <label
                                    key={dosen.id}
                                    className="flex items-center gap-2 rounded-md border border-gray-200 px-2 py-2 hover:bg-gray-50"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleDosen(mk.id, dosen.id)}
                                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                                    />
                                    <span className="text-sm text-gray-700">{dosen.nama}</span>
                                    <span className="ml-auto text-[10px] text-gray-500">{dosen.id_dosen}</span>
                                  </label>
                                );
                              })}
                              {dosenAktif.length === 0 && (
                                <div className="text-sm text-gray-400">Belum ada dosen aktif.</div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            <div className="card text-center text-sm text-gray-500 py-8">
              Belum ada mata kuliah.
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
