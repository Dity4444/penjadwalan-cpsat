import { useEffect, useState } from 'react';
import axios from 'axios';
import type { HasilCek, HasilRencana, Rencana } from '@/lib/rencanaJadwal';

type Props = {
  jadwal: { id: number; hari: string | null; jam_mulai: string | null; ruangan_id?: number | null };
  onTutup: () => void;
  /** Dipanggil setelah perubahan tersimpan, dengan catatan soft constraint (bila ada) */
  onDiterapkan: (pesan: string) => void;
};

const jam = (t: string | null | undefined) => (t || '').slice(0, 5);
const titik = (t: string) => t.replace(':', '.');

/**
 * Form rencana pindah satu sesi: pengguna mengisi hari, jam mulai, dan ruangan, lalu sistem memeriksa
 * apakah perubahan itu memenuhi seluruh hard constraint. Daftar slot sah dapat dipakai untuk mengisi form.
 */
export default function RencanaPindahJadwal({ jadwal, onTutup, onDiterapkan }: Props) {
  const [data, setData] = useState<HasilRencana | null>(null);
  const [galat, setGalat] = useState('');
  const [form, setForm] = useState<Rencana>({
    hari: jadwal.hari || 'Senin', jam_mulai: jam(jadwal.jam_mulai), ruangan_id: jadwal.ruangan_id ?? null
  });
  const [cek, setCek] = useState<HasilCek | null>(null);
  const [memeriksa, setMemeriksa] = useState(false);
  const [menerapkan, setMenerapkan] = useState(false);
  const [hariSlot, setHariSlot] = useState(jadwal.hari || 'Senin');

  useEffect(() => {
    axios.post<HasilRencana>('/api/jadwal-rencana', { jadwal_id: jadwal.id })
      .then(r => setData(r.data))
      .catch(e => setGalat(axios.isAxiosError(e) && e.response?.data?.error || 'Gagal memuat data jadwal.'));
  }, [jadwal.id]);

  const daring = data?.sesi.tipe === 'daring';

  const periksa = async (rencana: Rencana) => {
    setMemeriksa(true);
    setCek(null);
    try {
      const r = await axios.post<HasilRencana>('/api/jadwal-rencana', { jadwal_id: jadwal.id, rencana });
      setCek(r.data.cek);
    } catch (e) {
      setGalat(axios.isAxiosError(e) && e.response?.data?.error || 'Gagal memeriksa rencana.');
    } finally {
      setMemeriksa(false);
    }
  };

  const ubahForm = (perubahan: Partial<Rencana>) => {
    setForm(prev => ({ ...prev, ...perubahan }));
    setCek(null);
  };

  const pilihSlot = (hari: string, jamMulai: string, ruanganId: number | null) => {
    const rencana = { hari, jam_mulai: jamMulai, ruangan_id: ruanganId };
    setForm(rencana);
    periksa(rencana);
  };

  const terapkan = async () => {
    setMenerapkan(true);
    try {
      const r = await axios.put('/api/jadwal', { id: jadwal.id, ...form });
      const catatan: string[] = r.data.catatan || [];
      onDiterapkan(`Jadwal dipindah ke ${form.hari} ${titik(form.jam_mulai)}-${titik(cek?.jam_selesai || '')}.`
        + (catatan.length ? ` Catatan: ${catatan.join('; ')}.` : ''));
    } catch (e) {
      const d = axios.isAxiosError(e) ? e.response?.data : null;
      if (d?.pelanggaran) setCek({ sah: false, jam_selesai: null, pelanggaran: d.pelanggaran, catatan: [] });
      else setGalat(d?.error || 'Gagal menerapkan perubahan.');
    } finally {
      setMenerapkan(false);
    }
  };

  const jamPilihan = data?.pilihan.jam_mulai[form.hari] || [];
  const slotHari = (data?.slot_sah || []).filter(s => s.hari === hariSlot);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      role="presentation"
      onMouseDown={e => { if (e.target === e.currentTarget) onTutup(); }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-lg bg-white shadow-xl" role="dialog" aria-modal="true"
        aria-labelledby="judul-rencana">
        <div className="border-b border-gray-200 px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="judul-rencana" className="text-xl font-semibold text-primary">Rencana Pindah Jadwal</h2>
            <p className="mt-1 text-sm text-gray-600">{data ? data.sesi.label : 'Memuat...'}</p>
            {data?.sesi.terkunci && (
              <p className="mt-1 text-xs text-amber-700">🔒 Sesi ini jadwal tetapan (terkunci). Jadwal terkunci tetap dipakai saat jadwal dibuat ulang.</p>
            )}
          </div>
          <button type="button" onClick={onTutup} className="text-gray-400 hover:text-gray-700 text-xl leading-none" aria-label="Tutup">✕</button>
        </div>

        <div className="overflow-y-auto px-6 py-4 space-y-5">
          {galat && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{galat}</div>}

          {/* 1. Form rencana */}
          <section>
            <h3 className="text-sm font-semibold text-gray-800 mb-2">1. Isi rencana perubahan</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="label text-xs">Hari</label>
                <select className="input-field py-1.5 text-sm" value={form.hari} disabled={!data}
                  onChange={e => ubahForm({ hari: e.target.value, jam_mulai: data?.pilihan.jam_mulai[e.target.value]?.[0] || '' })}>
                  {(data?.pilihan.hari || [form.hari]).map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </div>
              <div>
                <label className="label text-xs">Jam mulai</label>
                <select className="input-field py-1.5 text-sm" value={form.jam_mulai} disabled={!data}
                  onChange={e => ubahForm({ jam_mulai: e.target.value })}>
                  {!jamPilihan.includes(form.jam_mulai) && <option value={form.jam_mulai}>{titik(form.jam_mulai) || '-'}</option>}
                  {jamPilihan.map(j => <option key={j} value={j}>{titik(j)}</option>)}
                </select>
              </div>
              <div>
                <label className="label text-xs">Ruangan</label>
                {daring ? (
                  <div className="input-field py-1.5 text-sm text-gray-500 bg-gray-50">Daring (tanpa ruangan)</div>
                ) : (
                  <select className="input-field py-1.5 text-sm" value={form.ruangan_id ?? ''} disabled={!data}
                    onChange={e => ubahForm({ ruangan_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">-- Pilih ruangan --</option>
                    {(data?.pilihan.ruangan || []).map(r => (
                      <option key={r.id} value={r.id}>{r.nama} ({r.tipe}, {r.kapasitas})</option>
                    ))}
                  </select>
                )}
              </div>
              <button type="button" className="btn-primary py-2 text-sm" disabled={!data || memeriksa || !form.jam_mulai}
                onClick={() => periksa(form)}>
                {memeriksa ? 'Memeriksa...' : 'Cek Rencana'}
              </button>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Durasi sesi tetap {data ? `${data.sesi.durasi_slot} slot (${data.sesi.durasi_slot * 50} menit)` : '-'}; dosen dan kelas tidak berubah.
              Daftar ruangan hanya berisi ruangan aktif yang jenis dan kapasitasnya sesuai.
            </p>

            {cek && (
              <div className={`mt-3 rounded-lg border px-4 py-3 text-sm ${cek.sah ? 'border-green-300 bg-green-50' : 'border-red-300 bg-red-50'}`}>
                <div className={`font-semibold ${cek.sah ? 'text-green-800' : 'text-red-800'}`}>
                  {cek.sah
                    ? `✅ Perubahan memungkinkan: ${form.hari} ${titik(form.jam_mulai)}-${titik(cek.jam_selesai || '')}`
                    : '❌ Perubahan tidak memungkinkan'}
                </div>
                {cek.pelanggaran.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-red-700 space-y-0.5">
                    {cek.pelanggaran.map((p, i) => <li key={i}>{p}</li>)}
                  </ul>
                )}
                {cek.catatan.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-amber-700 space-y-0.5">
                    {cek.catatan.map((c, i) => <li key={i}>Catatan: {c}</li>)}
                  </ul>
                )}
                {cek.sah && (
                  <div className="mt-3 flex items-center gap-3">
                    <button type="button" className="btn-primary text-sm py-1.5 px-4" onClick={terapkan} disabled={menerapkan}>
                      {menerapkan ? 'Menerapkan...' : 'Terapkan Perubahan'}
                    </button>
                    <span className="text-xs text-gray-500">Perubahan manual akan tertimpa bila jadwal di-generate ulang.</span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. Slot sah */}
          <section>
            <h3 className="text-sm font-semibold text-gray-800 mb-1">2. Atau pilih dari waktu &amp; ruangan yang tersedia</h3>
            <p className="text-xs text-gray-500 mb-2">
              Hanya slot yang sah untuk sesi ini: ruangan kosong dan sesuai, dosen tidak mengajar atau berhalangan,
              dan kelompok mahasiswanya tidak sedang kuliah. Klik ruangan untuk mengisi form dan memeriksanya.
            </p>
            <div className="flex gap-1 border-b border-gray-200 mb-2">
              {(data?.pilihan.hari || []).map(h => {
                const n = (data?.slot_sah || []).filter(s => s.hari === h).length;
                return (
                  <button key={h} type="button" onClick={() => setHariSlot(h)}
                    className={`px-3 py-1.5 text-sm rounded-t border-b-2 ${hariSlot === h ? 'border-primary text-primary font-semibold' : 'border-transparent text-gray-600 hover:text-primary'}`}>
                    {h} <span className="text-xs text-gray-400">({n})</span>
                  </button>
                );
              })}
            </div>
            {!data ? (
              <p className="text-sm text-gray-400">Memuat slot...</p>
            ) : slotHari.length === 0 ? (
              <p className="text-sm text-gray-500 italic">Tidak ada slot yang sah pada hari {hariSlot}.</p>
            ) : (
              <div className="divide-y divide-gray-100 border border-gray-100 rounded">
                {slotHari.map(s => (
                  <div key={s.jam_mulai} className={`px-3 py-2 flex flex-wrap items-center gap-2 ${s.saat_ini ? 'bg-blue-50' : ''}`}>
                    <span className="font-mono text-sm w-28 shrink-0">{titik(s.jam_mulai)}-{titik(s.jam_selesai)}</span>
                    {s.saat_ini && <span className="text-[11px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">jadwal saat ini</span>}
                    {s.catatan.map((c, i) => (
                      <span key={i} className="text-[11px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">{c}</span>
                    ))}
                    <div className="flex flex-wrap gap-1 basis-full sm:basis-auto">
                      {daring ? (
                        <button type="button" onClick={() => pilihSlot(s.hari, s.jam_mulai, null)}
                          className="text-xs px-2 py-1 rounded border border-gray-200 bg-white hover:bg-primary/5 hover:border-primary">
                          Pilih (daring)
                        </button>
                      ) : s.ruangan.map(r => (
                        <button key={r.id} type="button" onClick={() => pilihSlot(s.hari, s.jam_mulai, r.id)}
                          title={r.bukan_ruangan_khusus ? 'Bukan ruangan khusus dosen' : `${r.tipe}, kapasitas ${r.kapasitas}`}
                          className={`text-xs px-2 py-1 rounded border hover:bg-primary/5 hover:border-primary ${
                            r.bukan_ruangan_khusus ? 'border-gray-200 bg-white text-gray-500' : 'border-indigo-200 bg-indigo-50 text-indigo-800'
                          }`}>
                          {r.nama} <span className="opacity-60">({r.kapasitas})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
