import axios from 'axios';
import { MataKuliah, Dosen, Ruangan, ConstraintDosen, Jadwal } from './types';

const DEFAULT_SERVICE_URL = 'http://127.0.0.1:8001/solve';

type SolveOptions = {
  tahun_ajaran: string;
  semester: string;
  toleransi_kapasitas: number;
  /** Sesi yang waktunya sudah ditetapkan (jadwal MKWU dari universitas) */
  sesi_terkunci?: Array<{
    mata_kuliah_id: number;
    kelas: string | null;
    hari: string;
    jam_mulai: string;
    jam_selesai: string;
    ruangan_id: number | null;
  }>;
};

type SolveRequest = SolveOptions & {
  mata_kuliah: MataKuliah[];
  dosen: Dosen[];
  ruangan: Ruangan[];
  constraints: ConstraintDosen[];
  dosen_mata_kuliah_map: Record<string, number[]>;
};

type SolveResponse = {
  status: string;
  jadwal: Array<Jadwal & { unscheduled?: boolean; unscheduled_reason?: string }>;
  message?: string;
  solver?: SolverInfo;
};

export type SolverInfo = {
  status?: string;
  mode?: string;
  mkwu_belum_terkunci?: string[];
  sesi_terkunci_tidak_cocok?: string[];
  [kunci: string]: unknown;
};

export type SesiGagal = {
  kode: string;
  nama: string;
  kelas: string | null;
  alasan: string;
};

export class SchedulingAI {
  private mataKuliah: MataKuliah[];
  private dosen: Dosen[];
  private ruangan: Ruangan[];
  private constraints: ConstraintDosen[];
  private dosenMataKuliahMap: Map<number, number[]>; // dosen_id -> [mata_kuliah_ids]
  private options: SolveOptions;

  constructor(
    mataKuliah: MataKuliah[],
    dosen: Dosen[],
    ruangan: Ruangan[],
    constraints: ConstraintDosen[],
    dosenMataKuliahMap: Map<number, number[]>,
    options: SolveOptions
  ) {
    this.mataKuliah = mataKuliah;
    this.dosen = dosen;
    this.ruangan = ruangan;
    this.constraints = constraints;
    this.dosenMataKuliahMap = dosenMataKuliahMap;
    this.options = options;
  }

  // Generate jadwal menggunakan OR-Tools (service Python)
  public async generateSchedule(): Promise<{ jadwal: Jadwal[]; gagal: SesiGagal[]; solver?: SolverInfo }> {
    const payload: SolveRequest = {
      ...this.options,
      mata_kuliah: this.mataKuliah,
      dosen: this.dosen,
      ruangan: this.ruangan,
      constraints: this.constraints,
      dosen_mata_kuliah_map: this.mapToObject(this.dosenMataKuliahMap)
    };

    const url = process.env.ORTOOLS_SERVICE_URL || DEFAULT_SERVICE_URL;

    try {
      const response = await axios.post<SolveResponse>(url, payload, { timeout: 600000 });
      const data = response.data;
      if (!data || !Array.isArray(data.jadwal)) {
        throw new Error('Response dari service OR-Tools tidak valid.');
      }
      if (data.status === 'INFEASIBLE') {
        throw new Error(data.message || 'Tidak ada solusi yang memenuhi seluruh constraint.');
      }
      // status OK atau PARTIAL: jadwal tetap dikembalikan, "gagal" berisi sesi yang tidak mendapat slot
      const mkById = new Map(this.mataKuliah.map(mk => [mk.id, mk]));
      return {
        solver: data.solver,
        jadwal: data.jadwal.filter(jadwal => !jadwal.unscheduled),
        gagal: data.jadwal.filter(jadwal => jadwal.unscheduled).map(jadwal => {
          const mk = mkById.get(jadwal.mata_kuliah_id);
          return {
            kode: mk?.kode ?? '',
            nama: mk?.nama ?? `Mata kuliah #${jadwal.mata_kuliah_id}`,
            kelas: jadwal.kelas || null,
            alasan: jadwal.unscheduled_reason || 'alasan tidak diketahui'
          };
        })
      };
    } catch (error: unknown) {
      let message = 'Gagal menghubungi service OR-Tools.';
      if (axios.isAxiosError(error) && error.response?.data) {
        const data = error.response.data;
        message = typeof data === 'object' && data !== null
          ? (data.detail || data.message || JSON.stringify(data))
          : String(data);
      } else if (axios.isAxiosError(error) && error.code === 'ECONNREFUSED') {
        // Awalan "Solver belum dijalankan" dipakai halaman Jadwal untuk memilih saran yang tampil
        message = [
          'Solver belum dijalankan.',
          `Web tidak bisa terhubung ke service OR-Tools di ${url}.`,
          'Jalankan app.py di folder python-ortools-service, tunggu sampai muncul "Uvicorn running", lalu klik Generate lagi.'
        ].join('\n');
      } else if (error instanceof Error) {
        message = error.message;
      }
      throw new Error(message);
    }
  }

  private mapToObject(map: Map<number, number[]>): Record<string, number[]> {
    const result: Record<string, number[]> = {};
    map.forEach((value, key) => {
      result[String(key)] = value;
    });
    return result;
  }
}
