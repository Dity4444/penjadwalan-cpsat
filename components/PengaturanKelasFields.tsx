import { polaSesi } from '@/lib/polaPertemuan';

export type PengaturanKelas = {
  pola_pertemuan?: string | null;
  pertemuan_hari_berbeda?: number | null;
  kuota_kelas?: number | null;
};

type Props = {
  nilai: PengaturanKelas & { sks: number };
  onChange: (perubahan: PengaturanKelas) => void;
  ringkas?: boolean;
};

/** Pola pertemuan, hari pertemuan, dan kuota kelas. Dipakai form tambah dan form edit mata kuliah. */
export default function PengaturanKelasFields({ nilai, onChange, ringkas = false }: Props) {
  const label = ringkas ? 'label text-xs' : 'label';
  const input = ringkas ? 'input-field py-1.5 text-sm' : 'input-field';
  const bawaan = polaSesi({ sks: nilai.sks || 1 }).join('+');

  return (
    <>
      <div>
        <label className={label}>Pola Pertemuan (SKS)</label>
        <input
          type="text"
          className={input}
          value={nilai.pola_pertemuan ?? ''}
          placeholder={bawaan}
          onChange={e => onChange({ pola_pertemuan: e.target.value })}
        />
        <p className="text-xs text-gray-400 mt-1">Bobot tiap pertemuan per minggu, mis. 2+2. Kosong = {bawaan}.</p>
      </div>
      <div>
        <label className={label}>Hari Pertemuan</label>
        <select
          className={input}
          value={nilai.pertemuan_hari_berbeda ?? ''}
          onChange={e => onChange({ pertemuan_hari_berbeda: e.target.value === '' ? null : Number(e.target.value) })}
        >
          <option value="">Otomatis ({nilai.sks === 6 ? 'utamakan hari berbeda' : 'boleh satu hari'})</option>
          <option value="1">Harus hari berbeda</option>
          <option value="0">Boleh satu hari</option>
        </select>
        <p className="text-xs text-gray-400 mt-1">Jika satu hari, sesi 2 langsung dimulai setelah sesi 1 selesai.</p>
      </div>
      <div>
        <label className={label}>Kuota per Kelas</label>
        <input
          type="number"
          className={input}
          min="1"
          value={nilai.kuota_kelas ?? ''}
          placeholder="Otomatis"
          onChange={e => onChange({ kuota_kelas: e.target.value ? Number(e.target.value) : null })}
        />
        <p className="text-xs text-gray-400 mt-1">Kosong = mengikuti kapasitas ruangan. Kuota yang tidak muat dibagi lagi.</p>
      </div>
    </>
  );
}
