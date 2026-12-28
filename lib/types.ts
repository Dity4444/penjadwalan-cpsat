// Types untuk scheduling
export interface MataKuliah {
  id: number;
  nama: string;
  kode: string;
  dosen_id?: number | null;
  dosen_nama?: string;
  sks: number;
  tipe: 'daring' | 'luring' | 'bauran';
  semester: number;
  jumlah_mahasiswa: number;
  kelas?: string;
  tipe_ruangan?: 'Kelas' | 'Lab';
  kapasitas_kelas?: number;
  is_pilihan?: boolean | number;
  /** 1 = mata kuliah wajib universitas (dosen ditentukan universitas, jadwal dapat dikunci) */
  is_mkwu?: boolean | number;
  /** Label kelas paket, mis. "S3-A": kelompok mahasiswa yang sama untuk semua MK paket semester itu */
  kelas_paket?: string | null;
  /** MK pilihan: semester paket wajib yang tidak boleh bentrok (C13), yaitu semester mahasiswa yang mengambilnya (6/7 untuk pilihan umum) */
  semester_arus_cepat?: number | null;
  /** Bobot SKS tiap pertemuan per minggu, mis. "3+2"; kosong = pola bawaan */
  pola_pertemuan?: string | null;
  /** 1 = hari berbeda, 0 = boleh satu hari dan langsung berurutan, kosong = bawaan (boleh satu hari; 6 SKS diutamakan hari berbeda) */
  pertemuan_hari_berbeda?: number | null;
  /** Kuota per kelas yang ditentukan pengguna; kosong = otomatis mengikuti ruangan */
  kuota_kelas?: number | null;
  /** Kuota kelas ini, dikirim ke solver sebagai dasar kapasitas ruang */
  kuota?: number | null;
}

export interface Dosen {
  max_sks: number;
  id: number;
  nama: string;
  id_dosen: string;
  status_aktif?: number;
  min_sks?: number;
  ruangan_ids?: number[];
  /** Preferensi waktu mengajar (lib/preferensiWaktu.ts), kode dipisah koma; null = fleksibel */
  preferensi_waktu?: string | null;
}

export interface Ruangan {
  id: number;
  nama: string;
  kode: string;
  kapasitas: number;
  tipe: 'Kelas' | 'Lab';
}

export interface Jadwal {
  id?: number;
  mata_kuliah_id: number;
  dosen_id: number | null;
  ruangan_id: number | null;
  hari: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' | null;
  jam_mulai: string | null;
  jam_selesai: string | null;
  tahun_ajaran: string;
  semester: 'Ganjil' | 'Genap';
  kelas?: string;
  jumlah_mahasiswa?: number;
  kuota?: number | null;
}

export interface ConstraintDosen {
  id: number;
  dosen_id: number;
  hari: string;
  jam_mulai: string;
  jam_selesai: string;
  keterangan: string;
}

export interface Gene {
  mata_kuliah: MataKuliah;
  dosen: Dosen;
  ruangan: Ruangan | null;
  hari: string;
  jam_mulai: string;
  jam_selesai: string;
}

export interface Chromosome {
  genes: Gene[];
  fitness: number;
}
