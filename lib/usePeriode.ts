import { useEffect, useState } from 'react';
import axios from 'axios';
import { DaftarPeriode, labelPeriode, Periode, PeriodeAkademik } from '@/lib/periodeAkademik';

/** Periode yang terakhir dipilih, dipakai bersama oleh semua halaman yang bergantung pada periode */
const KUNCI_SIMPAN = 'periode_aktif';

const pesanGalat = (error: unknown, cadangan: string) =>
  (axios.isAxiosError(error) && error.response?.data?.error) || cadangan;

export function usePeriode() {
  const [data, setData] = useState<DaftarPeriode | null>(null);
  const [terpilih, setTerpilih] = useState<PeriodeAkademik | null>(null);
  const [galat, setGalat] = useState('');
  const [menambah, setMenambah] = useState(false);

  const pilih = (periode: PeriodeAkademik) => {
    setTerpilih(periode);
    localStorage.setItem(KUNCI_SIMPAN, labelPeriode(periode));
  };

  useEffect(() => {
    axios.get<DaftarPeriode>('/api/periode')
      .then(({ data: hasil }) => {
        setData(hasil);
        const tersimpan = localStorage.getItem(KUNCI_SIMPAN);
        setTerpilih(hasil.daftar.find(p => labelPeriode(p) === tersimpan) ?? hasil.daftar[hasil.daftar.length - 1] ?? null);
      })
      .catch(error => setGalat(pesanGalat(error, 'Gagal memuat daftar periode.')));
  }, []);

  const tambah = async () => {
    setMenambah(true);
    setGalat('');
    try {
      const { data: hasil } = await axios.post<DaftarPeriode & { ditambah: PeriodeAkademik }>('/api/periode');
      setData(hasil);
      pilih(hasil.ditambah);
    } catch (error) {
      setGalat(pesanGalat(error, 'Gagal menambah periode.'));
    } finally {
      setMenambah(false);
    }
  };

  return {
    /** false sampai ada periode terpilih; jangan memuat atau menyimpan data sebelum ini */
    siap: terpilih !== null,
    tahunAjaran: terpilih?.tahun_ajaran ?? '',
    semester: (terpilih?.semester ?? 'Ganjil') as Periode,
    terpilih,
    data,
    galat,
    menambah,
    pilih,
    tambah
  };
}

export type PeriodeState = ReturnType<typeof usePeriode>;
