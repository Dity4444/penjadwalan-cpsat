import { labelPeriode } from '@/lib/periodeAkademik';
import type { PeriodeState } from '@/lib/usePeriode';

type Props = {
  periode: PeriodeState;
  /** Tampilkan tombol tambah periode berikutnya */
  bisaTambah?: boolean;
  disabled?: boolean;
};

/** Dropdown periode (mis. "2026/2027 Ganjil"), dipakai di semua halaman yang bergantung pada periode. */
export default function PilihPeriode({ periode, bisaTambah = false, disabled = false }: Props) {
  const { data, terpilih, galat, menambah, pilih, tambah } = periode;
  const berikutnya = data ? labelPeriode(data.berikutnya) : '';

  const handleTambah = () => {
    if (confirm(`Tambah periode ${berikutnya}?`)) void tambah();
  };

  return (
    <div>
      <label className="label" htmlFor="pilih-periode">Periode</label>
      <div className="flex flex-wrap gap-2">
        <select
          id="pilih-periode"
          className="input-field"
          style={{ width: 210 }}
          value={terpilih ? labelPeriode(terpilih) : ''}
          disabled={disabled || menambah || !data?.daftar.length}
          onChange={e => {
            const dipilih = data?.daftar.find(p => labelPeriode(p) === e.target.value);
            if (dipilih) pilih(dipilih);
          }}
        >
          {!terpilih && <option value="">{data ? 'Belum ada periode' : 'Memuat...'}</option>}
          {[...(data?.daftar ?? [])].reverse().map(p => (
            <option key={labelPeriode(p)} value={labelPeriode(p)}>{labelPeriode(p)}</option>
          ))}
        </select>
        {bisaTambah && data && (
          <button
            type="button"
            className="btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleTambah}
            disabled={disabled || menambah || Boolean(data.alasan_terkunci)}
          >
            {menambah ? 'Menambah...' : `+ Tambah ${berikutnya}`}
          </button>
        )}
      </div>
      {bisaTambah && data?.alasan_terkunci && (
        <p className="text-xs text-gray-500 mt-1">🔒 {berikutnya} belum bisa ditambahkan. {data.alasan_terkunci}</p>
      )}
      {galat && <p className="text-xs text-red-600 mt-1">{galat}</p>}
    </div>
  );
}
