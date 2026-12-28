export type DataSudahAda = { label: string; keterangan: string };

type Props = {
  /** Jenis data, mis. "mata kuliah" atau "dosen" */
  jenis: string;
  ditambah: number;
  sudahAda: DataSudahAda[];
  onTutup: () => void;
};

/** Pop up hasil import: data yang sudah ada di sistem tidak disimpan ulang dan ditampilkan di sini. */
export default function PopupDataSudahAda({ jenis, ditambah, sudahAda, onTutup }: Props) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      role="presentation"
      onMouseDown={e => { if (e.target === e.currentTarget) onTutup(); }}
    >
      <div className="w-full max-w-lg rounded-lg bg-white shadow-xl" role="alertdialog" aria-modal="true" aria-labelledby="judul-sudah-ada">
        <div className="border-b border-gray-200 px-6 py-4">
          <h2 id="judul-sudah-ada" className="text-xl font-semibold text-amber-700">
            Data {jenis} sudah ada
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            {sudahAda.length} data {jenis} yang diinput sudah ada di sistem, sehingga tidak disimpan dan data lama tidak diubah.
            {' '}{ditambah > 0 ? `${ditambah} data ${jenis} baru berhasil ditambahkan.` : `Tidak ada data ${jenis} baru yang ditambahkan.`}
          </p>
        </div>
        <ul className="max-h-72 overflow-y-auto divide-y divide-gray-100 px-6 py-2 text-sm">
          {sudahAda.map((d, i) => (
            <li key={i} className="py-2">
              <div className="font-medium text-gray-900">{d.label}</div>
              <div className="text-xs text-gray-500">{d.keterangan}</div>
            </li>
          ))}
        </ul>
        <div className="flex justify-end border-t border-gray-200 px-6 py-4">
          <button type="button" className="btn-primary" onClick={onTutup} autoFocus>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
