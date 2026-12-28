import { PREFERENSI_WAKTU, bacaPreferensi, simpanPreferensi } from '@/lib/preferensiWaktu';

type Props = {
  /** Nilai tersimpan (kode dipisah koma); null/kosong = fleksibel */
  nilai: string | null | undefined;
  onChange: (nilai: string | null) => void;
};

/**
 * Checklist preferensi waktu mengajar. "Fleksibel" tercentang bila tidak ada rentang yang dipilih;
 * mencentang Fleksibel menghapus semua pilihan, dan mencentang keempat rentang sama dengan Fleksibel.
 */
export default function PreferensiWaktuFields({ nilai, onChange }: Props) {
  const dipilih = bacaPreferensi(nilai);
  const fleksibel = dipilih.length === 0;

  const ubah = (kode: string, centang: boolean) => {
    const baru = centang ? [...dipilih, kode] : dipilih.filter(k => k !== kode);
    onChange(simpanPreferensi(baru));
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <label className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer ${
          fleksibel ? 'bg-green-50 border-green-300 text-green-800' : 'bg-white border-gray-200 text-gray-700'
        }`}>
          <input type="checkbox" checked={fleksibel} onChange={() => onChange(null)} />
          <span className="font-medium">Fleksibel</span>
        </label>
        {PREFERENSI_WAKTU.map(p => {
          const aktif = dipilih.includes(p.kode);
          return (
            <label key={p.kode} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer ${
              aktif ? 'bg-blue-50 border-blue-300 text-blue-800' : 'bg-white border-gray-200 text-gray-700'
            }`}>
              <input type="checkbox" checked={aktif} onChange={e => ubah(p.kode, e.target.checked)} />
              <span className="font-medium">{p.label}</span>
              <span className="text-xs text-gray-500">{p.mulai.replace(':', '.')} - {p.selesai.replace(':', '.')}</span>
            </label>
          );
        })}
      </div>
      <p className="text-xs text-gray-500 mt-1">
        {fleksibel
          ? 'Fleksibel: dosen dapat dijadwalkan pada jam berapa pun.'
          : 'Kelas dosen diutamakan pada jam yang dicentang. Jika tidak memungkinkan (misalnya bentrok), kelas tetap dijadwalkan di luar jam tersebut.'}
      </p>
    </div>
  );
}
