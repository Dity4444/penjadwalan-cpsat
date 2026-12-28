from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, field_validator, model_validator
from typing import List, Optional, Dict
from datetime import datetime
from fractions import Fraction
import json
import os
import re
from ortools.sat.python import cp_model

SLOT_MINUTES = 50
JAM_MULAI_OPERASIONAL = "07:00"
JAM_SELESAI_OPERASIONAL = "18:00"
HARI_AKTIF = ["Senin", "Rabu", "Kamis", "Jumat"]

# Kelebihan mahasiswa yang masih boleh di atas kapasitas ruangan (C11).
# 0 = kelas harus muat di kapasitas ruangan sebenarnya. Dapat ditimpa lewat payload (toleransi_kapasitas).
TOLERANSI_KAPASITAS_DEFAULT = 0


class MataKuliah(BaseModel):
    id: int
    nama: str
    kode: str
    dosen_id: Optional[int] = None
    dosen_nama: Optional[str] = None
    sks: int
    original_sks: Optional[int] = None  # SKS asli sebelum split (untuk constraint max_sks)
    tipe: str = 'luring'
    semester: int
    jumlah_mahasiswa: int
    kelas: Optional[str] = None
    tipe_ruangan: Optional[str] = "Kelas"
    instance_index: Optional[int] = None  # Index unik per kelas (A/B/C/D), dikirim dari TypeScript
    is_pilihan: Optional[int] = 0  # 0 = wajib (ikut constraint kelas paket), 1 = pilihan
    is_mkwu: Optional[int] = 0  # 1 = MK wajib universitas: dosen ditentukan universitas, jadwal dapat dikunci
    kelas_paket: Optional[str] = None  # label kelas paket, mis. "S3-A" (informasi; C12 memakai rentang mahasiswa)
    semester_arus_cepat: Optional[int] = None  # MK pilihan: semester paket yang diikuti pengambilnya (C13); pilihan umum 6/7
    pola_pertemuan: Optional[str] = None  # bobot SKS tiap pertemuan per minggu, mis. "3+2"; None = pola bawaan
    # 1 = tiap pertemuan di hari berbeda; 0 = boleh satu hari asalkan langsung berurutan; None = bawaan (boleh satu hari; 6 SKS diutamakan hari berbeda)
    pertemuan_hari_berbeda: Optional[int] = None
    kuota: Optional[int] = None  # kuota kelas dari pengguna; dasar kapasitas ruang bila lebih besar dari jumlah mahasiswa
    nomor_pertemuan: Optional[int] = None  # diisi solver untuk MK dengan lebih dari satu pertemuan

    @field_validator('tipe', mode='before')
    @classmethod
    def validate_tipe(cls, v):
        """Fallback ke 'luring' jika nilai tipe tidak valid atau NULL."""
        valid = {'daring', 'luring', 'bauran'}
        return v if v in valid else 'luring'

    @model_validator(mode='after')
    def validate_pola(self):
        pola_sesi(self)
        return self


# Pola bawaan bila pola_pertemuan tidak diisi. SKS lain berupa satu pertemuan.
POLA_BAWAAN = {6: [3, 3], 5: [3, 2]}
# Blok slot terpanjang tanpa jeda istirahat
MAKS_SLOT_PERTEMUAN = 6


def pola_sesi(mk: "MataKuliah") -> List[int]:
    """Bobot SKS tiap pertemuan dalam satu minggu. Jumlahnya harus sama dengan SKS mata kuliah."""
    if not mk.pola_pertemuan:
        return POLA_BAWAAN.get(mk.sks, [mk.sks])
    try:
        pola = [int(x) for x in mk.pola_pertemuan.replace(" ", "").split("+")]
    except ValueError:
        raise ValueError(f"pola pertemuan {mk.kode} tidak valid: {mk.pola_pertemuan}")
    if sum(pola) != mk.sks or any(not 1 <= x <= MAKS_SLOT_PERTEMUAN for x in pola):
        raise ValueError(f"pola pertemuan {mk.kode} ({mk.pola_pertemuan}) harus berjumlah {mk.sks} SKS")
    return pola


def peserta_ruang(mk: "MataKuliah") -> int:
    """Jumlah kursi yang harus tersedia: kuota kelas bila ditentukan pengguna, minimal jumlah mahasiswanya."""
    return max(mk.jumlah_mahasiswa, mk.kuota or 0)


class Dosen(BaseModel):
    max_sks: Optional[int] = 15
    id: int
    nama: str
    id_dosen: str
    status_aktif: Optional[int] = 1
    min_sks: Optional[int] = 0
    ruangan_ids: Optional[List[int]] = []
    preferensi_waktu: Optional[str] = None  # kode rentang dipisah koma (RENTANG_PREFERENSI); kosong = fleksibel


# Preferensi waktu mengajar dosen (soft constraint [3]). Tiap rentang = 3 slot kuliah dan mengikuti jam
# istirahat, sehingga keempatnya menutup seluruh slot. Harus sama dengan PREFERENSI_WAKTU di lib/preferensiWaktu.ts.
RENTANG_PREFERENSI = {
    "pagi1": ("07:00", "09:30"),
    "pagi2": ("09:30", "12:00"),
    "siang": ("12:30", "15:00"),
    "sore": ("15:30", "18:00"),
}


def rentang_preferensi(dosen: Optional["Dosen"]) -> List[tuple]:
    """Rentang (menit mulai, menit selesai) yang dipilih dosen; kosong = fleksibel atau dosen belum ditugaskan."""
    if not dosen or dosen.id == 0 or not dosen.preferensi_waktu:
        return []
    dipilih = {k.strip() for k in dosen.preferensi_waktu.split(",")}
    return [(time_to_minutes(a), time_to_minutes(b)) for k, (a, b) in RENTANG_PREFERENSI.items() if k in dipilih]


def sesuai_preferensi(dosen: Optional["Dosen"], mulai: int, selesai: int) -> bool:
    """True bila dosen fleksibel, atau setiap slot sesi [mulai, selesai) berada di salah satu rentang pilihannya."""
    rentang = rentang_preferensi(dosen)
    if not rentang:
        return True
    return all(any(a <= s.start_min and s.end_min <= b for a, b in rentang)
               for s in MASTER_SLOTS if s.start_min < selesai and mulai < s.end_min)


def ringkas_preferensi(jadwal: List[dict], daftar_dosen: List["Dosen"]) -> dict:
    """Jumlah sesi dosen berpreferensi dan daftar sesi yang terpaksa ditempatkan di luar preferensinya."""
    dosen_map = {d.id: d for d in daftar_dosen}
    berpreferensi = [j for j in jadwal if j.get("dosen_id") and rentang_preferensi(dosen_map.get(j["dosen_id"]))]
    luar = [j for j in berpreferensi if not sesuai_preferensi(
        dosen_map[j["dosen_id"]], time_to_minutes(j["jam_mulai"]), time_to_minutes(j["jam_selesai"]))]
    return {
        "sesi_dengan_preferensi_waktu": len(berpreferensi),
        "sesi_di_luar_preferensi_waktu": [
            f'{dosen_map[j["dosen_id"]].nama}: MK {j["mata_kuliah_id"]} {j["kelas"] or ""} {j["hari"]} {j["jam_mulai"]}-{j["jam_selesai"]}'
            .replace("  ", " ") for j in luar
        ],
    }


def get_effective_max_sks(dosen: "Dosen") -> int:
    """Kembalikan max_sks yang valid (default 15 jika null/0)."""
    return dosen.max_sks if (dosen.max_sks and dosen.max_sks > 0) else 15

class Ruangan(BaseModel):
    id: int
    nama: str
    kode: str
    kapasitas: int
    tipe: str
    is_aktif: Optional[int] = 1  # dipakai pengecekan rencana perubahan; solver hanya menerima ruangan aktif


class ConstraintDosen(BaseModel):
    id: int
    dosen_id: int
    hari: str
    jam_mulai: str
    jam_selesai: str
    keterangan: Optional[str] = None


class SesiTerkunci(BaseModel):
    """Sesi yang waktunya sudah ditetapkan (mis. jadwal MKWU dari universitas). Solver tidak mengubahnya."""
    mata_kuliah_id: int
    kelas: Optional[str] = None  # label kelas paralel (A, B, ...); untuk beberapa pertemuan: "A - Sesi 1"
    hari: str
    jam_mulai: str
    jam_selesai: str
    ruangan_id: Optional[int] = None


class SolveRequest(BaseModel):
    mata_kuliah: List[MataKuliah]
    dosen: List[Dosen]
    ruangan: List[Ruangan]
    constraints: List[ConstraintDosen]
    dosen_mata_kuliah_map: Dict[str, List[int]]
    tahun_ajaran: Optional[str] = None
    semester: Optional[str] = None
    toleransi_kapasitas: int = TOLERANSI_KAPASITAS_DEFAULT
    sesi_terkunci: List[SesiTerkunci] = []


class SolveResponse(BaseModel):
    status: str
    jadwal: List[dict]
    message: Optional[str] = None
    solver: Optional[dict] = None  # status CP-SAT, mode, waktu, objektif, dan bound


class Slot:
    def __init__(self, index: int, start_min: int, end_min: int, start_time: str, end_time: str):
        self.index = index
        self.start_min = start_min
        self.end_min = end_min
        self.start_time = start_time
        self.end_time = end_time


class Assignment:
    def __init__(
        self,
        mk_index: int,
        mk: MataKuliah,
        dosen: Dosen,
        ruangan: Optional[Ruangan],
        hari: str,
        start_slot: int,
        duration_slots: int,
        start_time: str,
        end_time: str,
        var,
        slot_indices: Optional[List[int]] = None,
    ):
        self.mk_index = mk_index
        self.mk = mk
        self.dosen = dosen
        self.ruangan = ruangan
        self.hari = hari
        self.start_slot = start_slot
        self.duration_slots = duration_slots
        self.start_time = start_time
        self.end_time = end_time
        self.var = var
        self.slot_indices = slot_indices or list(range(start_slot, start_slot + duration_slots))


app = FastAPI()


def time_to_minutes(time_str: str) -> int:
    parts = time_str.strip().split(":")
    if len(parts) >= 2:
        return int(parts[0]) * 60 + int(parts[1])  # Abaikan detik jika ada (HH:MM:SS)
    return 0


def minutes_to_time(total_minutes: int) -> str:
    hour = total_minutes // 60
    minute = total_minutes % 60
    return f"{hour:02d}:{minute:02d}"


# ─── 12 Slot Waktu Resmi Sesuai Jadwal Kampus ─────────────────────────────────
MASTER_SLOTS_DEF = [
    ("07:00", "07:50"),
    ("07:50", "08:40"),
    ("08:40", "09:30"),
    ("09:30", "10:20"),
    ("10:20", "11:10"),
    ("11:10", "12:00"),
    ("12:30", "13:20"),
    ("13:20", "14:10"),
    ("14:10", "15:00"),
    ("15:30", "16:20"),
    ("16:20", "17:10"),
    ("17:10", "18:00"),
]

def build_master_slots() -> List[Slot]:
    slots: List[Slot] = []
    for idx, (st, et) in enumerate(MASTER_SLOTS_DEF):
        slots.append(Slot(idx, time_to_minutes(st), time_to_minutes(et), st, et))
    return slots

MASTER_SLOTS = build_master_slots()

def get_slots_for_day(hari: str) -> List[Slot]:
    """
    12 slot perkuliahan resmi sesuai jadwal kampus:
    - 07:00-07:50, 07:50-08:40, 08:40-09:30, 09:30-10:20, 10:20-11:10, 11:10-12:00
    - Istirahat 1: 12:00 - 12:30
    - 12:30-13:20, 13:20-14:10, 14:10-15:00
    - Istirahat 2: 15:00 - 15:30
    - 15:30-16:20, 16:20-17:10, 17:10-18:00
    - Khusus hari Jumat: kosongkan jam 11:30 - 13:00 untuk Sholat Jumat (slot yang overlap dihilangkan)
    """
    if hari == "Jumat":
        jumat_break_start = time_to_minutes("11:30")
        jumat_break_end = time_to_minutes("13:00")
        return [s for s in MASTER_SLOTS if not is_overlap(s.start_min, s.end_min, jumat_break_start, jumat_break_end)]
    return list(MASTER_SLOTS)

def build_slots() -> List[Slot]:
    """Fallback kompatibilitas untuk slot default."""
    return list(MASTER_SLOTS)

def is_contiguous_slot_range(day_slots: List[Slot], start_slot: int, duration_slots: int) -> bool:
    """
    Memastikan rentang slot bersambung secara kontinu tanpa jeda (istirahat).
    Jika melewati jeda istirahat (12:00-12:30 atau 15:00-15:30 atau Sholat Jumat),
    end_min slot sebelum istirahat tidak sama dengan start_min slot berikutnya,
    sehingga fungsi ini mengembalikan False (mata kuliah tidak boleh terpotong istirahat).
    """
    if start_slot + duration_slots > len(day_slots):
        return False
    for k in range(start_slot, start_slot + duration_slots - 1):
        if day_slots[k].end_min != day_slots[k + 1].start_min:
            return False
    return True


def is_overlap(start1: int, end1: int, start2: int, end2: int) -> bool:
    return start1 < end2 and start2 < end1


def is_praktikum(mk: MataKuliah) -> bool:
    label = f"{mk.nama} {mk.kode}".lower()
    return "praktikum" in label or "laboratorium" in label or "lab" in label


def get_duration_slots(sks: int) -> int:
    return max(1, int(sks))


def butuh_lab(mk: MataKuliah) -> bool:
    if mk.tipe_ruangan:
        return mk.tipe_ruangan.lower() == "lab"
    return is_praktikum(mk)


def butuh_ruangan(mk: MataKuliah) -> bool:
    """Luring dan bauran memerlukan ruang fisik; hanya daring yang tidak."""
    return mk.tipe != "daring"


def jenis_ruangan_sesuai(mk: MataKuliah, ruang: Ruangan) -> bool:
    """C11: MK Lab hanya di ruangan Lab, MK Kelas hanya di ruangan Kelas."""
    return (ruang.tipe.strip().lower() == "lab") == butuh_lab(mk)


def get_allowed_ruangan(
    mk: MataKuliah,
    ruangan_list: List[Ruangan],
    toleransi: int = TOLERANSI_KAPASITAS_DEFAULT,
    dosen: Optional[Dosen] = None,
) -> List[Ruangan]:
    """
    Ruangan yang memenuhi C11 untuk satu sesi. Tidak ada pengecualian:
    - mata kuliah Lab hanya boleh di ruangan bertipe Lab, mata kuliah Kelas hanya di ruangan bertipe Kelas;
    - kapasitas + toleransi harus >= kuota kelas (atau jumlah mahasiswa bila kuota tidak ditentukan).
    Daftar kosong berarti sesi harus dilaporkan tidak terjadwal, bukan dipaksakan.

    Jika dosen punya ruangan khusus yang memenuhi syarat di atas, hanya ruangan itu yang
    dikembalikan. Jika tidak ada yang memenuhi, semua ruangan yang memenuhi tetap dipakai.
    """
    if not butuh_ruangan(mk):
        return []

    allowed = [
        r for r in ruangan_list
        if r.kapasitas + toleransi >= peserta_ruang(mk) and jenis_ruangan_sesuai(mk, r)
    ]

    # Saring ruangan khusus dosen SEBELUM daftar dipotong, agar pilihan dosen tidak ikut terbuang
    if dosen and dosen.id != 0 and dosen.ruangan_ids:
        allowed = [r for r in allowed if r.id in dosen.ruangan_ids] or allowed

    # Urutkan berdasarkan kapasitas terdekat dan ambil maksimal 10 kandidat terbaik
    # agar jumlah variabel boolean CP-SAT tetap terkendali. Batas 5 sebelumnya terlalu
    # sempit: semua kelas berukuran ~60 mahasiswa berebut 5 ruangan yang sama sehingga
    # model menjadi INFEASIBLE (mis. Pengembangan Gim / IF1414 tidak mendapat slot).
    MAX_ROOM_CANDIDATES = 10
    allowed_sorted = sorted(
        allowed,
        key=lambda r: (
            r.kapasitas < peserta_ruang(mk),
            abs(r.kapasitas - peserta_ruang(mk)),
            r.id
        )
    )
    return allowed_sorted[:MAX_ROOM_CANDIDATES]


def alasan_tanpa_ruangan(mk: MataKuliah, toleransi: int) -> str:
    jenis = "laboratorium" if butuh_lab(mk) else "ruang kelas"
    return (f"tidak ada {jenis} aktif yang menampung {peserta_ruang(mk)} mahasiswa"
            f"{f' (toleransi {toleransi})' if toleransi else ''}; perlu pembagian kelas ulang")


def kelompok_paket_berlabel(mata_kuliah: List[MataKuliah], tahun_ajaran: Optional[str] = None,
                            periode: Optional[str] = None) -> List[dict]:
    """
    Kelompok mahasiswa paket (C12): semester paket (angkatan) dan kelas paket.

    Kelas ke-i dari c kelas paralel menampung bagian [i/c, (i+1)/c) mahasiswa semester itu.
    Bila semua mata kuliah memakai jumlah kelas yang sama, kelas A selalu berisi kelompok yang sama. Bila berbeda
    (mis. 2 kelas teori dan 5 kelas praktikum), kelas yang bagiannya beririsan memiliki mahasiswa yang sama.
    Data mahasiswa per individu tidak tersedia, sehingga kelompok diturunkan dari pembagian kelas ini.

    Tiap kelompok: semester, label, dan anggota (himpunan indeks mata_kuliah yang diambil kelompok itu).
    """
    jumlah_kelas: Dict[int, int] = {}
    paket = [i for i, mk in enumerate(mata_kuliah) if semester_paket(mk) and mk.jumlah_mahasiswa > 0]
    for i in paket:
        jumlah_kelas[mata_kuliah[i].id] = jumlah_kelas.get(mata_kuliah[i].id, 0) + 1
    urutan: Dict[int, int] = {}
    bagian: Dict[int, List[tuple]] = {}
    for i in paket:
        mk = mata_kuliah[i]
        ke, c = urutan.get(mk.id, 0), jumlah_kelas[mk.id]
        urutan[mk.id] = ke + 1
        bagian.setdefault(mk.semester, []).append((Fraction(ke, c), Fraction(ke + 1, c), i))

    hasil: List[dict] = []
    for sem, rentang in sorted(bagian.items()):
        ganjil = {"Ganjil": 1, "Genap": 0}.get(periode or "")
        awal_tahun = (tahun_ajaran or "").split("/")[0]
        angkatan = int(awal_tahun) - (sem - 1) // 2 if awal_tahun.isdigit() and sem % 2 == ganjil else None
        for ke, titik in enumerate(sorted({a for a, _, _ in rentang})):
            hasil.append({
                "semester": sem, "angkatan": angkatan,
                "label": f"{f'Angkatan {angkatan}' if angkatan else f'Semester {sem}'} kelompok {label_kelas(ke)}",
                "anggota": {i for a, b, i in rentang if a <= titik < b},
            })
    return hasil


def bangun_kelompok_paket(mata_kuliah: List[MataKuliah]) -> List[set]:
    """Himpunan indeks mata_kuliah yang diambil kelompok mahasiswa yang sama (lihat kelompok_paket_berlabel)."""
    return [k["anggota"] for k in kelompok_paket_berlabel(mata_kuliah)]


def label_kelas(indeks: int) -> str:
    label, n = "", indeks + 1
    while n > 0:
        n, sisa = divmod(n - 1, 26)
        label = chr(65 + sisa) + label
    return label


def semester_paket(mk: MataKuliah) -> Optional[int]:
    """Semester kelas paket untuk MK wajib (termasuk MKWU); None untuk MK pilihan."""
    if mk.is_pilihan or not mk.semester or mk.semester <= 0:
        return None
    return mk.semester


def semester_arus_cepat(mk: MataKuliah) -> Optional[int]:
    """Semester paket yang diikuti pengambil MK pilihan ini (arus cepat, atau 6/7 untuk pilihan umum; C13)."""
    if mk.is_pilihan and mk.semester_arus_cepat and mk.semester_arus_cepat > 0:
        return mk.semester_arus_cepat
    return None


def cari_slot_terkunci(sesi: "SesiTerkunci", durasi: int):
    """Kembalikan (hari, daftar Slot) untuk sesi terkunci, atau (None, alasan) jika tidak sesuai slot resmi."""
    if sesi.hari not in HARI_AKTIF:
        return None, f"hari {sesi.hari} bukan hari perkuliahan"
    day_slots = get_slots_for_day(sesi.hari)
    mulai = time_to_minutes(sesi.jam_mulai)
    for start in range(0, len(day_slots) - durasi + 1):
        if day_slots[start].start_min != mulai:
            continue
        if not is_contiguous_slot_range(day_slots, start, durasi):
            return None, "jadwal terkunci melintasi jeda istirahat/salat Jumat"
        pakai = day_slots[start:start + durasi]
        if pakai[-1].end_min != time_to_minutes(sesi.jam_selesai):
            return None, f"durasi jadwal terkunci tidak sama dengan {durasi} slot (SKS sesi)"
        return sesi.hari, pakai
    return None, f"jam mulai {sesi.jam_mulai} bukan awal slot resmi pada hari {sesi.hari}"


def is_dosen_available(constraints: List[ConstraintDosen], dosen_id: int, hari: str, start_min: int, end_min: int) -> bool:
    if not dosen_id or dosen_id <= 0:
        return True
    for constraint in constraints:
        if constraint.dosen_id != dosen_id:
            continue
        if constraint.hari != hari:
            continue
        c_start = time_to_minutes(constraint.jam_mulai)
        c_end = time_to_minutes(constraint.jam_selesai)
        if is_overlap(start_min, end_min, c_start, c_end):
            return False
    return True


def _baris_jadwal(mk: MataKuliah, dosen, ruang, hari, mulai, selesai, tahun_ajaran, semester) -> dict:
    return {
        "mata_kuliah_id": mk.id,
        "dosen_id": dosen.id if dosen and dosen.id != 0 else None,
        "ruangan_id": ruang.id if ruang else None,
        "hari": hari,
        "jam_mulai": mulai,
        "jam_selesai": selesai,
        "tahun_ajaran": tahun_ajaran,
        "semester": semester,
        "kelas": mk.kelas,
        # Jumlah mahasiswa kelas dari data input, agar kapasitas ruang dapat divalidasi
        "jumlah_mahasiswa": mk.jumlah_mahasiswa,
        "kuota": mk.kuota,
        "pertemuan": mk.nomor_pertemuan or 1,
        "sks_pertemuan": mk.sks,
    }


def _susun_respons(jadwal: List[dict], unassigned: list, tahun_ajaran, semester, solver_info=None,
                   daftar_dosen: Optional[List[Dosen]] = None) -> SolveResponse:
    """Tambahkan sesi yang tidak terjadwal ke keluaran beserta alasannya."""
    if solver_info is not None and daftar_dosen:
        solver_info.update(ringkas_preferensi(jadwal, daftar_dosen))
    warning_msgs = []
    for item in unassigned:
        mk = item["mk"]
        reason = item["reason"]
        baris = _baris_jadwal(mk, None, None, None, None, None, tahun_ajaran, semester)
        baris.update(unscheduled=True, unscheduled_reason=reason)
        jadwal.append(baris)
        warning_msgs.append(f"{mk.nama} ({mk.kode}){' ' + mk.kelas if mk.kelas else ''}: {reason}")

    message = None
    if warning_msgs:
        message = f"{len(warning_msgs)} sesi tidak dapat dijadwalkan (dikosongkan): " + "; ".join(warning_msgs[:10]) + (" ..." if len(warning_msgs) > 10 else "")
    return SolveResponse(status="PARTIAL" if warning_msgs else "OK", jadwal=jadwal, message=message, solver=solver_info)


def _greedy_fallback(
    mk_instances,
    eligible_dosen_map: Dict[int, List[Dosen]],
    unassigned_mk: list,
    payload,
    tahun_ajaran: str,
    semester: str,
    unit_kelas: List[List[int]],
    kelompok_sesi: Optional[Dict[int, set]] = None,
    tambahan: Optional[Dict[int, dict]] = None,
    solver_info: Optional[dict] = None,
    terkunci: Optional[Dict[int, tuple]] = None,
) -> SolveResponse:
    """
    Jadwalkan kelas satu per satu jika CP-SAT tidak menghasilkan solusi.

    Semua hard constraint CP-SAT (C1–C13, tanpa C7 yang sudah dihapus) diperiksa sebelum sesi ditempatkan.
    Semua pertemuan satu kelas ditempatkan sebagai satu kesatuan dengan dosen yang sama: seluruhnya terjadwal
    atau seluruhnya dilaporkan. Pertemuan yang pasangannya terkunci mengikuti dosen dan hari sesi terkunci itu.
    """
    kelompok_sesi = kelompok_sesi or {}
    tambahan = tambahan or {}
    terkunci = terkunci or {}
    terpakai: set = set()           # (jenis, id, hari, slot); jenis: dosen, ruang, paket, kelas
    posisi_kelas: Dict[int, Dict[int, tuple]] = {}  # kelas -> {sesi: (hari, menit mulai, menit selesai, id ruang)}
    sks_total: Dict[int, int] = {}  # dosen_id -> SKS satu semester (tiap kelas dihitung sekali)

    sesi_mk = dict(mk_instances)
    kelas_sesi = {i: k for k, unit in enumerate(unit_kelas) for i in unit}
    gagal_awal = {id(item["mk"]) for item in unassigned_mk}
    baris: Dict[int, dict] = {}
    unassigned = list(unassigned_mk)

    # C13: untuk tiap (MK tambahan, kelompok paket), kelas yang sudah bentrok dengan kelompok itu
    bentrok_alternatif: Dict[tuple, set] = {}
    mk_kelas_tambahan = {k: mk_id for mk_id, t in tambahan.items() for k in t["kelas"]}

    def bentrok_baru(i: int, hari: str, pakai: List[Slot]) -> set:
        """Pasangan ((mk tambahan, kelompok), kelas) yang menjadi bentrok bila sesi i menempati slot ini."""
        baru = set()
        k = kelas_sesi[i]
        if k in mk_kelas_tambahan:
            mk_id = mk_kelas_tambahan[k]
            for g in tambahan[mk_id]["kelompok"]:
                if any(("paket", g, hari, sl.index) in terpakai for sl in pakai):
                    baru.add(((mk_id, g), k))
        for g in kelompok_sesi.get(i, ()):
            for mk_id, t in tambahan.items():
                if g in t["kelompok"]:
                    for k2 in t["kelas"]:
                        if any(("kelas", k2, hari, sl.index) in terpakai for sl in pakai):
                            baru.add(((mk_id, g), k2))
        return baru

    def alternatif_habis(baru: set) -> bool:
        return any(
            bentrok_alternatif.get(kunci, set()) | {k for q, k in baru if q == kunci} >= set(tambahan[kunci[0]]["kelas"])
            for kunci in {q for q, _ in baru})

    kelas_wajib_beda: set = set()  # kelas yang sedang dicoba dengan hari berbeda (preferensi MK 6 SKS)

    def wajib_beda(i: int) -> bool:
        return harus_hari_berbeda(sesi_mk[i]) or kelas_sesi[i] in kelas_wajib_beda

    def urutan_sah(i: int, hari: str, mulai: int, selesai: int, ruang_id) -> bool:
        """C4: hari berbeda, atau (bila boleh satu hari) berurutan langsung di ruang yang sama."""
        unit = unit_kelas[kelas_sesi[i]]
        posisi = {**posisi_kelas.get(kelas_sesi[i], {}), i: (hari, mulai, selesai, ruang_id)}
        for j, p in posisi.items():
            if j == i or p[0] != hari:
                continue
            if wajib_beda(i):
                return False
            a, b = sorted((unit.index(i), unit.index(j)))
            if b == a + 1:
                if posisi[unit[a]][2] != posisi[unit[b]][1] or posisi[unit[a]][3] != posisi[unit[b]][3]:
                    return False
            elif any(x in posisi and posisi[x][0] != hari for x in unit[a + 1:b]):
                return False
        return True

    def penempatan(i: int, dosen: Dosen):
        """Hasilkan penempatan sah (hari, slot, ruang) untuk satu sesi dan satu dosen."""
        mk, k = sesi_mk[i], kelas_sesi[i]
        durasi = get_duration_slots(mk.sks)
        ruang_cocok = get_allowed_ruangan(mk, payload.ruangan, payload.toleransi_kapasitas, dosen)
        kandidat = []
        for hari in HARI_AKTIF:
            day_slots = get_slots_for_day(hari)
            for start in range(0, len(day_slots) - durasi + 1):
                if is_contiguous_slot_range(day_slots, start, durasi):
                    kandidat.append((hari, day_slots[start:start + durasi]))
        # Soft constraint [3]: waktu yang sesuai preferensi dosen dicoba lebih dulu (urutan lainnya tetap)
        kandidat.sort(key=lambda x: not sesuai_preferensi(dosen, x[1][0].start_min, x[1][-1].end_min))
        for hari, pakai in kandidat:
            if wajib_beda(i) and any(p[0] == hari for p in posisi_kelas.get(k, {}).values()):
                continue
            if not is_dosen_available(payload.constraints, dosen.id, hari, pakai[0].start_min, pakai[-1].end_min):
                continue
            pemakai = [("kelas", k)] + [("paket", g) for g in kelompok_sesi.get(i, ())]
            if dosen.id != 0:
                pemakai.append(("dosen", dosen.id))
            if any((jenis, id_, hari, sl.index) in terpakai for jenis, id_ in pemakai for sl in pakai):
                continue
            if alternatif_habis(bentrok_baru(i, hari, pakai)):
                continue
            waktu = (hari, pakai[0].start_min, pakai[-1].end_min)
            if not butuh_ruangan(mk):
                if urutan_sah(i, *waktu, None):
                    yield hari, pakai, None
                continue
            for ruang in ruang_cocok:
                if (not any(("ruang", ruang.id, hari, sl.index) in terpakai for sl in pakai)
                        and urutan_sah(i, *waktu, ruang.id)):
                    yield hari, pakai, ruang
                    if wajib_beda(i) or len(unit_kelas[k]) == 1:
                        break  # ruang lain pada waktu yang sama tidak mengubah kelayakan

    def simpan(i: int, dosen: Dosen, hari: str, pakai: List[Slot], ruang):
        """Tempatkan sesi dan kembalikan fungsi untuk membatalkannya."""
        mk, k = sesi_mk[i], kelas_sesi[i]
        baru_alternatif = [(q, x) for q, x in bentrok_baru(i, hari, pakai) if x not in bentrok_alternatif.get(q, set())]
        pemakai = [("kelas", k)] + [("paket", g) for g in kelompok_sesi.get(i, ())]
        if dosen.id != 0:
            pemakai.append(("dosen", dosen.id))
        if ruang:
            pemakai.append(("ruang", ruang.id))
        baru = {(jenis, id_, hari, sl.index) for jenis, id_ in pemakai for sl in pakai} - terpakai
        terpakai.update(baru)
        for q, x in baru_alternatif:
            bentrok_alternatif.setdefault(q, set()).add(x)
        posisi_kelas.setdefault(k, {})[i] = (hari, pakai[0].start_min, pakai[-1].end_min, ruang.id if ruang else None)
        baris[i] = _baris_jadwal(mk, dosen, ruang, hari, pakai[0].start_time, pakai[-1].end_time, tahun_ajaran, semester)

        def batal():
            terpakai.difference_update(baru)
            for q, x in baru_alternatif:
                bentrok_alternatif[q].discard(x)
            del posisi_kelas[k][i]
            del baris[i]
        return batal

    def tempatkan_sesi(unit: tuple, dosen: Dosen, sisa_langkah: List[int]) -> bool:
        if not unit:
            return True
        for hari, pakai, ruang in penempatan(unit[0], dosen):
            sisa_langkah[0] -= 1
            if sisa_langkah[0] < 0:
                return False
            batal = simpan(unit[0], dosen, hari, pakai, ruang)
            if tempatkan_sesi(unit[1:], dosen, sisa_langkah):
                return True
            batal()
        return False

    def tempatkan(unit: tuple) -> bool:
        """MK 6 SKS dicoba dulu di hari berbeda dengan semua calon dosen; bila tidak bisa, boleh satu hari."""
        k = kelas_sesi[unit[0]]
        if utamakan_hari_berbeda(sesi_mk[unit[0]]):
            kelas_wajib_beda.add(k)
            berhasil = tempatkan_unit(unit)
            kelas_wajib_beda.discard(k)
            if berhasil:
                return True
        return tempatkan_unit(unit)

    def tempatkan_unit(unit: tuple) -> bool:
        mk = sesi_mk[unit[0]]
        sks_mk = mk.original_sks or mk.sks
        calon_dosen = eligible_dosen_map[unit[0]]
        saudara_terkunci = [j for j in unit_kelas[kelas_sesi[unit[0]]] if j in terkunci]
        if saudara_terkunci:
            # Dosen sama dengan sesi terkunci (C5); SKS kelas ini sudah dihitung bersama sesi terkunci (C6)
            calon_dosen = eligible_dosen_map[saudara_terkunci[0]][:1]
            sks_mk = 0
        for dosen in calon_dosen:
            if dosen.id != 0 and sks_total.get(dosen.id, 0) + sks_mk > get_effective_max_sks(dosen):
                continue
            if tempatkan_sesi(unit, dosen, [2000]):
                if dosen.id != 0:
                    sks_total[dosen.id] = sks_total.get(dosen.id, 0) + sks_mk
                return True
        return False

    # Sesi terkunci (jadwal MKWU dari universitas) ditempatkan lebih dulu, apa adanya
    kelas_terhitung = set()
    for i, (hari, pakai, ruang) in terkunci.items():
        dosen_kunci = eligible_dosen_map[i][0]
        simpan(i, dosen_kunci, hari, pakai, ruang)
        if dosen_kunci.id != 0 and kelas_sesi[i] not in kelas_terhitung:
            kelas_terhitung.add(kelas_sesi[i])
            sks_total[dosen_kunci.id] = sks_total.get(dosen_kunci.id, 0) + (sesi_mk[i].original_sks or sesi_mk[i].sks)
    # Unit penempatan: semua pertemuan satu kelas. Sesi yang sudah terkunci atau sudah dilaporkan
    # gagal dikeluarkan; pertemuan lainnya tetap harus ditempatkan.
    units = []
    for anggota in unit_kelas:
        unit = tuple(j for j in anggota if j not in terkunci and id(sesi_mk[j]) not in gagal_awal)
        if unit:
            units.append(unit)
    # Yang paling sulit ditempatkan lebih dulu: banyak pertemuan, durasi panjang, sedikit ruang, sedikit dosen
    units.sort(key=lambda u: (
        -len(u), -max(sesi_mk[i].sks for i in u),
        len(get_allowed_ruangan(sesi_mk[u[0]], payload.ruangan, payload.toleransi_kapasitas)) if butuh_ruangan(sesi_mk[u[0]]) else 99,
        len(eligible_dosen_map[u[0]]), u[0]))

    for unit in units:
        if not tempatkan(unit):
            for i in unit:
                unassigned.append({
                    "mk": sesi_mk[i],
                    "reason": "greedy tidak menemukan penugasan yang memenuhi seluruh hard constraint",
                })

    return _susun_respons(list(baris.values()), unassigned, tahun_ajaran, semester, solver_info, payload.dosen)


def batasi_urutan(model, unit: List[int], assignments_sesi: Dict[int, List["Assignment"]], terkunci: dict) -> None:
    """Pertemuan ke-n dan ke-(n+1) yang berada di hari sama harus bersambung langsung dan memakai ruang yang sama."""
    def per_hari(i, hari):
        return [a for a in assignments_sesi.get(i, []) if a.hari == hari]

    for x, i in enumerate(unit):
        for y in range(x + 1, len(unit)):
            j = unit[y]
            # Dua sesi yang sama-sama terkunci mengikuti ketetapan universitas
            if i in terkunci and j in terkunci:
                continue
            for hari in HARI_AKTIF:
                awal, lanjut = per_hari(i, hari), per_hari(j, hari)
                if not awal or not lanjut:
                    continue
                if y > x + 1:
                    # Pertemuan 1 dan 3 hanya boleh satu hari bila pertemuan 2 juga di hari itu
                    for t in unit[x + 1:y]:
                        if t in assignments_sesi:
                            model.Add(sum(a.var for a in awal) + sum(b.var for b in lanjut)
                                      <= 1 + sum(c.var for c in per_hari(t, hari)))
                    continue
                for selesai in {a.end_time for a in awal}:
                    model.Add(sum(a.var for a in awal if a.end_time == selesai)
                              + sum(b.var for b in lanjut if b.start_time != selesai) <= 1)
                ruang_id = lambda a: a.ruangan.id if a.ruangan else None
                for r in {ruang_id(a) for a in awal}:
                    model.Add(sum(a.var for a in awal if ruang_id(a) == r)
                              + sum(b.var for b in lanjut if ruang_id(b) != r) <= 1)


def harus_hari_berbeda(mk: MataKuliah) -> bool:
    """
    Hard constraint hari berbeda hanya bila diminta pengguna. Selain itu pertemuan boleh satu hari asalkan pertemuan
    berikutnya langsung dimulai setelah pertemuan sebelumnya selesai, di ruang yang sama.
    """
    return bool(mk.pertemuan_hari_berbeda)


def utamakan_hari_berbeda(mk: MataKuliah) -> bool:
    """Preferensi (soft constraint) bawaan MK 6 SKS: hari berbeda bila memungkinkan."""
    return mk.pertemuan_hari_berbeda is None and (mk.original_sks or mk.sks) == 6


def covers_slot(assignment: Assignment, slot_index: int) -> bool:
    return assignment.start_slot <= slot_index < assignment.start_slot + assignment.duration_slots


def _simpan_eksekusi(payload: SolveRequest, res: SolveResponse, log_lines: List[str]) -> None:
    """Simpan input, output, dan log solver asli dari satu eksekusi yang sama."""
    folder = os.path.join("log_eksekusi", datetime.now().strftime("%Y%m%d_%H%M%S_%f"))
    os.makedirs(folder, exist_ok=True)
    for nama, data in (("input.json", payload), ("output.json", res)):
        with open(os.path.join(folder, nama), "w", encoding="utf-8") as f:
            json.dump(data.model_dump(), f, ensure_ascii=False, indent=1)
    with open(os.path.join(folder, "solver.log"), "w", encoding="utf-8") as f:
        f.write("\n".join(log_lines))


@app.post("/solve", response_model=SolveResponse)
def solve(payload: SolveRequest):
    log_lines: List[str] = []
    res = _solve(payload, log_lines)
    try:
        _simpan_eksekusi(payload, res, log_lines)
    except OSError as e:
        print(f"Peringatan: gagal menyimpan log eksekusi: {e}")
    return res


def _solve(payload: SolveRequest, log_lines: List[str]) -> SolveResponse:
    model = cp_model.CpModel()
    tahun_ajaran = payload.tahun_ajaran or "2024/2025"
    semester = payload.semester or "Ganjil"

    # Bentuk sesi dari pola pertemuan tiap kelas, mis. 5 SKS "3+2" -> sesi 3 SKS dan sesi 2 SKS
    processed_mata_kuliah: List[MataKuliah] = []
    unit_kelas: List[List[int]] = []  # indeks kelas pada payload.mata_kuliah -> indeks sesinya
    asal_kelas: List[int] = []        # indeks sesi -> indeks kelas
    for i_kelas, mk in enumerate(payload.mata_kuliah):
        pola = pola_sesi(mk)
        unit = []
        for ke, bobot in enumerate(pola, start=1):
            sesi = mk.model_copy()
            sesi.original_sks = mk.sks  # SKS mata kuliah, dipakai batas SKS dosen (C6)
            sesi.sks = bobot
            if len(pola) > 1:
                sesi.nomor_pertemuan = ke
                sesi.kelas = f"{mk.kelas} - Sesi {ke}" if mk.kelas else f"Sesi {ke}"
            unit.append(len(processed_mata_kuliah))
            asal_kelas.append(i_kelas)
            processed_mata_kuliah.append(sesi)
        unit_kelas.append(unit)

    mk_instances = list(enumerate(processed_mata_kuliah))
    assignments: List[Assignment] = []
    unassigned_mk = []  # MK yang tidak bisa dijadwalkan (tidak ada dosen/ruangan)
    eligible_dosen_map: Dict[int, List[Dosen]] = {}  # mk_index -> calon dosen

    # C12: kelompok mahasiswa paket, dinyatakan per sesi
    kelompok_label = kelompok_paket_berlabel(payload.mata_kuliah, payload.tahun_ajaran, payload.semester)
    kelompok_sesi = {
        i: {g for g, kelompok in enumerate(kelompok_label) if asal_kelas[i] in kelompok["anggota"]}
        for i in range(len(processed_mata_kuliah))
    }

    # C13: MK tambahan -> indeks kelasnya dan kelompok paket yang mahasiswanya dapat mengambil MK itu
    tambahan: Dict[int, dict] = {}
    for k, mk in enumerate(payload.mata_kuliah):
        s_arus = semester_arus_cepat(mk)
        if not s_arus:
            continue
        kelompok = [g for g, x in enumerate(kelompok_label) if x["semester"] == s_arus]
        if kelompok:
            tambahan.setdefault(mk.id, {"kelas": [], "kelompok": kelompok})["kelas"].append(k)

    # Filter active lecturers
    active_dosen_ids = {d.id for d in payload.dosen if d.status_aktif != 0}

    dosen_map: Dict[int, Dosen] = {d.id: d for d in payload.dosen}
    # mk_to_dosen: keyed by mk.id
    mk_to_dosen: Dict[int, List[Dosen]] = {}
    for dosen_id_str, mk_ids in payload.dosen_mata_kuliah_map.items():
        try:
            dosen_id = int(dosen_id_str)
        except ValueError:
            continue
        if dosen_id not in active_dosen_ids:
            continue
        dosen_obj = dosen_map.get(dosen_id)
        if not dosen_obj:
            continue
        for mk_id in mk_ids:
            if mk_id not in mk_to_dosen:
                mk_to_dosen[mk_id] = []
            if dosen_obj not in mk_to_dosen[mk_id]:
                mk_to_dosen[mk_id].append(dosen_obj)

    dummy_dosen = Dosen(id=0, nama="Belum Ditugaskan", id_dosen="-", max_sks=999, status_aktif=1)
    # MKWU: dosen pengampu ditentukan universitas, tidak dipilih oleh sistem (disimpan NULL)
    dosen_universitas = Dosen(id=0, nama="Ditentukan Universitas", id_dosen="-", max_sks=999, status_aktif=1)

    # Sesi terkunci: (mata_kuliah_id, label kelas sesi) -> SesiTerkunci
    kunci_sesi = {(t.mata_kuliah_id, t.kelas or None): t for t in payload.sesi_terkunci}
    ruangan_by_id = {r.id: r for r in payload.ruangan}
    terkunci: Dict[int, tuple] = {}   # mk_index -> (hari, slot terpakai, ruang)
    kunci_terpakai = set()
    sks_terkunci: Dict[int, int] = {}  # dosen_id -> SKS kelas yang sesinya terkunci

    for mk_index, mk in mk_instances:
        duration_slots = get_duration_slots(mk.sks)
        # Pengampu hanya dari data MK Dosen (dosen_mata_kuliah_map), bukan kolom lama mata_kuliah.dosen_id
        eligible_dosen = mk_to_dosen.get(mk.id, [])

        # Hanya jika mata kuliah sama sekali tidak memiliki dosen di mata_kuliah_dosen,
        # gunakan dummy_dosen (id=0) yang akan tersimpan sebagai NULL di database.
        if mk.is_mkwu:
            eligible_dosen = [dosen_universitas]
        elif not eligible_dosen:
            eligible_dosen = [dummy_dosen]
        eligible_dosen_map[mk_index] = eligible_dosen

        # Sesi terkunci: satu-satunya kandidat adalah waktu (dan ruang) yang sudah ditetapkan
        sesi_kunci = kunci_sesi.get((mk.id, mk.kelas or None))
        if sesi_kunci is not None:
            kunci_terpakai.add((mk.id, mk.kelas or None))
            hari_k, hasil = cari_slot_terkunci(sesi_kunci, duration_slots)
            ruang_k = ruangan_by_id.get(sesi_kunci.ruangan_id) if sesi_kunci.ruangan_id else None
            if hari_k is None:
                unassigned_mk.append({"mk": mk, "reason": f"jadwal terkunci tidak valid: {hasil}"})
                continue
            if sesi_kunci.ruangan_id and ruang_k is None:
                unassigned_mk.append({"mk": mk, "reason": "ruangan jadwal terkunci tidak aktif atau tidak ditemukan"})
                continue
            if ruang_k and butuh_ruangan(mk) and not jenis_ruangan_sesuai(mk, ruang_k):
                unassigned_mk.append({"mk": mk, "reason": (
                    f"ruangan jadwal terkunci ({ruang_k.nama}) bertipe {ruang_k.tipe}, sedangkan mata kuliah "
                    f"memerlukan {'laboratorium' if butuh_lab(mk) else 'ruang kelas'}")})
                continue
            alasan_ruang = None
            if butuh_ruangan(mk) and ruang_k is None:
                alasan_ruang = "ruangan jadwal terkunci belum ditentukan"
            elif not butuh_ruangan(mk) and ruang_k:
                alasan_ruang = "mata kuliah daring tidak memakai ruangan"
            elif ruang_k and ruang_k.kapasitas + payload.toleransi_kapasitas < peserta_ruang(mk):
                alasan_ruang = (f"ruangan jadwal terkunci ({ruang_k.nama}) berkapasitas {ruang_k.kapasitas}, "
                                f"tidak cukup untuk {peserta_ruang(mk)} mahasiswa")
            if alasan_ruang:
                unassigned_mk.append({"mk": mk, "reason": alasan_ruang})
                continue
            # Jadwal terkunci yang saling bentrok (kelas paket atau ruang sama) tidak bisa dipenuhi bersama:
            # sesi yang datang belakangan dilaporkan agar ditinjau ke universitas.
            slot_k = {sl.index for sl in hasil}
            bentrok_k = next((
                (j, alasan) for j, (h2, p2, r2) in terkunci.items()
                if h2 == hari_k
                for beririsan in [bool(slot_k & {sl.index for sl in p2})]
                for alasan in [
                    "pertemuan kelas yang sama harus di hari berbeda"
                    if asal_kelas[j] == asal_kelas[mk_index] and (harus_hari_berbeda(mk) or beririsan)
                    else None if not beririsan
                    else "kelas paket sama" if kelompok_sesi[j] & kelompok_sesi[mk_index]
                    else "ruang sama" if ruang_k and r2 and ruang_k.id == r2.id else None
                ] if alasan
            ), None)
            if bentrok_k:
                lain = processed_mata_kuliah[bentrok_k[0]]
                unassigned_mk.append({"mk": mk, "reason": (
                    f"jadwal terkunci bentrok dengan jadwal terkunci {lain.kode} {lain.kelas or ''} "
                    f"({bentrok_k[1]}); perlu ditinjau ke universitas")})
                continue
            # Dosen sesi terkunci tetap harus memenuhi C2, C5, C6, dan C8
            saudara = [j for j in unit_kelas[asal_kelas[mk_index]] if j in terkunci]
            sks_kelas = 0 if saudara else (mk.original_sks or mk.sks)
            dosen_k = next((
                d for d in (eligible_dosen_map[saudara[0]] if saudara else eligible_dosen)
                if d.id == 0 or (
                    is_dosen_available(payload.constraints, d.id, hari_k, hasil[0].start_min, hasil[-1].end_min)
                    and sks_terkunci.get(d.id, 0) + sks_kelas <= get_effective_max_sks(d)
                    and not any(eligible_dosen_map[j][0].id == d.id and h2 == hari_k and slot_k & {sl.index for sl in p2}
                                for j, (h2, p2, _) in terkunci.items()))
            ), None)
            if dosen_k is None:
                unassigned_mk.append({"mk": mk, "reason": (
                    "tidak ada dosen yang tersedia pada jadwal terkunci (berhalangan, sudah mengajar, atau melebihi batas SKS)")})
                continue
            eligible_dosen = eligible_dosen_map[mk_index] = [dosen_k]
            if dosen_k.id != 0:
                sks_terkunci[dosen_k.id] = sks_terkunci.get(dosen_k.id, 0) + sks_kelas
            var = model.NewBoolVar(f"kunci_mk_{mk.id}_idx{mk_index}")
            model.Add(var == 1)
            assignments.append(Assignment(
                mk_index, mk, eligible_dosen[0], ruang_k, hari_k, hasil[0].index, duration_slots,
                hasil[0].start_time, hasil[-1].end_time, var, slot_indices=[sl.index for sl in hasil]))
            terkunci[mk_index] = (hari_k, hasil, ruang_k)
            continue

        eligible_ruangan = get_allowed_ruangan(mk, payload.ruangan, payload.toleransi_kapasitas)
        if butuh_ruangan(mk) and not eligible_ruangan:
            unassigned_mk.append({"mk": mk, "reason": alasan_tanpa_ruangan(mk, payload.toleransi_kapasitas)})
            continue

        mk_vars = []
        ruangan_per_dosen = {
            d.id: get_allowed_ruangan(mk, payload.ruangan, payload.toleransi_kapasitas, d)
            for d in eligible_dosen
        }

        for hari in HARI_AKTIF:
            day_slots = get_slots_for_day(hari)
            for start_slot in range(0, len(day_slots) - duration_slots + 1):
                if not is_contiguous_slot_range(day_slots, start_slot, duration_slots):
                    continue
                start_min = day_slots[start_slot].start_min
                end_min = day_slots[start_slot + duration_slots - 1].end_min
                start_time = day_slots[start_slot].start_time
                end_time = day_slots[start_slot + duration_slots - 1].end_time

                for dosen in eligible_dosen:
                    if not is_dosen_available(payload.constraints, dosen.id, hari, start_min, end_min):
                        continue

                    slot_indices = [day_slots[start_slot + off].index for off in range(duration_slots)]

                    if not butuh_ruangan(mk):
                        # Daring tidak membutuhkan ruangan fisik
                        var = model.NewBoolVar(f"mk_{mk.id}_idx{mk_index}_d{dosen.id}_{hari}_{start_slot}")
                        assignments.append(
                            Assignment(
                                mk_index,
                                mk,
                                dosen,
                                None,
                                hari,
                                start_slot,
                                duration_slots,
                                start_time,
                                end_time,
                                var,
                                slot_indices=slot_indices,
                            )
                        )
                        mk_vars.append(var)
                        continue

                    for ruang in ruangan_per_dosen[dosen.id]:
                        var = model.NewBoolVar(f"mk_{mk.id}_idx{mk_index}_d{dosen.id}_r{ruang.id}_{hari}_{start_slot}")
                        assignments.append(
                            Assignment(
                                mk_index,
                                mk,
                                dosen,
                                ruang,
                                hari,
                                start_slot,
                                duration_slots,
                                start_time,
                                end_time,
                                var,
                                slot_indices=slot_indices,
                            )
                        )
                        mk_vars.append(var)

        if not mk_vars:
            # Tidak ada slot valid → masukkan ke unassigned daripada error
            unassigned_mk.append({
                "mk": mk,
                "reason": "tidak ada slot waktu yang valid (dosen berhalangan pada seluruh slot)"
            })
            continue

        # Constraint: tepat 1 assignment harus dipilih (WAJIB terjadwal)
        # Dummy dosen sebagai fallback memastikan selalu ada slot valid.
        model.Add(sum(mk_vars) == 1)


    # Pre-group assignments for efficient constraint generation
    dosen_slot_vars = {}
    ruang_slot_vars = {}

    for a in assignments:
        for s_idx in a.slot_indices:
            # Group by Dosen (hanya jika dosen valid/bukan dummy)
            if a.dosen and a.dosen.id is not None and a.dosen.id > 0:
                d_key = (a.dosen.id, a.hari, s_idx)
                if d_key not in dosen_slot_vars:
                    dosen_slot_vars[d_key] = []
                dosen_slot_vars[d_key].append(a.var)

            # Group by Ruangan
            if a.ruangan:
                r_key = (a.ruangan.id, a.hari, s_idx)
                if r_key not in ruang_slot_vars:
                    ruang_slot_vars[r_key] = []
                ruang_slot_vars[r_key].append(a.var)

    for vars_list in dosen_slot_vars.values():
        if len(vars_list) > 1:
            model.Add(sum(vars_list) <= 1)

    for vars_list in ruang_slot_vars.values():
        if len(vars_list) > 1:
            model.Add(sum(vars_list) <= 1)

    # occ = 1 jika sesi mk_index berlangsung pada (hari, slot). Dipakai C12 dan C13.
    kelas_tambahan = {k for t in tambahan.values() for k in t["kelas"]}
    occ_terms: Dict[tuple, list] = {}
    for a in assignments:
        if kelompok_sesi[a.mk_index] or asal_kelas[a.mk_index] in kelas_tambahan:
            for s_idx in a.slot_indices:
                occ_terms.setdefault((a.mk_index, a.hari, s_idx), []).append(a.var)
    occ_var: Dict[tuple, object] = {}
    for (i, hari, s_idx), vars_list in occ_terms.items():
        occ = model.NewBoolVar(f"occ_{i}_{hari}_{s_idx}")
        model.Add(sum(vars_list) == occ)
        occ_var[(i, hari, s_idx)] = occ

    # Constraint C12: sesi mata kuliah wajib yang diambil kelompok mahasiswa paket yang sama
    # tidak boleh berlangsung bersamaan.
    paket_slot: Dict[tuple, list] = {}
    kelas_slot: Dict[tuple, list] = {}
    for (i, hari, s_idx), occ in occ_var.items():
        for g in kelompok_sesi[i]:
            paket_slot.setdefault((g, hari, s_idx), []).append(occ)
        kelas_slot.setdefault((asal_kelas[i], hari, s_idx), []).append(occ)
    for occ_list in paket_slot.values():
        if len(occ_list) > 1:
            model.AddAtMostOne(occ_list)

    # Constraint C13: mahasiswa kelompok paket yang mengambil MK tambahan memilih salah satu kelasnya, sehingga
    # tiap kelompok paket harus punya minimal satu kelas alternatif yang tidak bentrok dengan seluruh paketnya.
    # Kelas yang sudah dilaporkan gagal tidak dihitung sebagai alternatif.
    sesi_berkandidat = {a.mk_index for a in assignments}
    jumlah_c13 = 0
    for mk_id, t in tambahan.items():
        kelas_ada = [k for k in t["kelas"] if all(i in sesi_berkandidat for i in unit_kelas[k])]
        if len(kelas_ada) < len(t["kelas"]):
            continue
        for g in t["kelompok"]:
            pilihan = []
            for k in kelas_ada:
                cocok = model.NewBoolVar(f"alternatif_{mk_id}_{k}_{g}")
                for (k2, hari, s_idx), occ_kelas in kelas_slot.items():
                    occ_paket = paket_slot.get((g, hari, s_idx))
                    if k2 == k and occ_paket:
                        model.Add(sum(occ_kelas) + sum(occ_paket) <= 1).OnlyEnforceIf(cocok)
                pilihan.append(cocok)
            model.AddBoolOr(pilihan)
            jumlah_c13 += 1

    # Constraint C4 dan C5: pertemuan satu kelas di hari berbeda (atau langsung berurutan di ruang yang sama
    # bila boleh satu hari) dan diampu dosen yang sama. Sesi yang sudah dilaporkan gagal dilewati.
    assignments_sesi: Dict[int, List[Assignment]] = {}
    for a in assignments:
        assignments_sesi.setdefault(a.mk_index, []).append(a)
    satu_hari: List[tuple] = []  # (BoolVar, label kelas): kelas 6 SKS yang dua pertemuannya jatuh di hari yang sama
    sesi_penghitung_sks = set()  # satu sesi per kelas yang mewakili SKS kelas itu pada C6
    for unit in unit_kelas:
        ada = [i for i in unit if i in assignments_sesi]
        sesi_penghitung_sks.update(ada[:1])
        if len(ada) < 2:
            continue
        pemakaian: Dict[tuple, list] = {}
        for i in ada:
            for a in assignments_sesi[i]:
                if harus_hari_berbeda(a.mk):
                    pemakaian.setdefault((a.hari,), []).append(a.var)
                else:
                    for s_idx in a.slot_indices:
                        pemakaian.setdefault((a.hari, s_idx), []).append(a.var)
        for vars_list in pemakaian.values():
            model.AddAtMostOne(vars_list)
        if not harus_hari_berbeda(payload.mata_kuliah[asal_kelas[unit[0]]]):
            batasi_urutan(model, unit, assignments_sesi, terkunci)
        mk_kelas = payload.mata_kuliah[asal_kelas[unit[0]]]
        if utamakan_hari_berbeda(mk_kelas):
            for hari in HARI_AKTIF:
                pada_hari = [a.var for i in ada for a in assignments_sesi[i] if a.hari == hari]
                if pada_hari:
                    sama = model.NewBoolVar(f"satu_hari_{mk_kelas.id}_{unit[0]}_{hari}")
                    model.Add(sum(pada_hari) <= 1 + (len(ada) - 1) * sama)
                    satu_hari.append((sama, f"{mk_kelas.kode} {mk_kelas.kelas or ''}".strip()))
        for i in ada[1:]:
            for d_id in {a.dosen.id for j in (ada[0], i) for a in assignments_sesi[j]}:
                model.Add(sum(a.var for a in assignments_sesi[ada[0]] if a.dosen.id == d_id)
                          == sum(a.var for a in assignments_sesi[i] if a.dosen.id == d_id))

    # Constraint C6: total SKS mata kuliah (bukan SKS per pertemuan) tiap dosen dalam satu semester
    # tidak melebihi max_sks. Kelas dengan beberapa pertemuan dihitung satu kali.
    for d in payload.dosen:
        if d.id <= 0:
            continue
        berbobot = [(a.var, a.mk.original_sks or a.mk.sks) for a in assignments
                    if a.dosen.id == d.id and a.mk_index in sesi_penghitung_sks]
        if berbobot:
            model.Add(cp_model.LinearExpr.WeightedSum([v for v, _ in berbobot], [w for _, w in berbobot])
                      <= get_effective_max_sks(d))

    # ─── Objektif: maksimalkan nilai penempatan (kualitas jadwal) ─────────────────
    # Bobot dasar per assignment:
    # - Dengan dosen: 1000 poin
    # - Tanpa dosen (dosen sementara): 500 poin
    #
    # SOFT CONSTRAINT — Preferensi jadwal menyerupai jadwal manual:
    # [1] Dosen mengajar di hari yang sama (kluster hari per dosen): +300 poin per
    #     assignment jika dosen itu sudah/akan mengajar di hari yang sama.
    #     Implementasi: kita tambah +300 jika (dosen, hari) dipilih bersama-sama
    #     dengan cara membuat BoolVar "dosen_aktif_di_hari" dan menghargai konsistensi.
    # ─────────────────────────────────────────────────────────────────────────────

    objective_terms = []

    # Bobot dasar kelayakan assignment
    for a in assignments:
        weight = 1000
        if a.dosen.id == 0:
            weight -= 500  # Penalti jika dosen kosong (dummy)
        objective_terms.append(a.var * weight)

    # ── Soft Constraint [1]: Klusterisasi hari mengajar per dosen ──────────────
    # Reward: jika semua MK dosen terkumpul di hari yang sama (sedikit hari mengajar),
    # solver mendapat reward lebih tinggi.
    # Cara: untuk setiap (dosen, hari), buat BoolVar y_d_h = 1 jika dosen d mengajar
    # di hari h. Reward = jumlah MK yang terjadwal di hari mayoritas dosen.
    # Penalti = jumlah hari yang digunakan dosen (semakin sedikit hari = lebih baik).
    #
    # Bobot: BONUS_SAME_DAY = +300 per slot assignment yang sejalan dengan hari mayoritas.
    # Penalti: PENALTY_EXTRA_DAY = -400 per hari TAMBAHAN yang digunakan dosen
    # (dosen yang mengajar di 1 hari tidak kena penalti, 2 hari kena 1x penalti, dst.)

    BONUS_SAME_DAY = 300    # Reward per assignment jika hari dosen konsisten
    PENALTY_EXTRA_DAY = 400 # Penalti per hari tambahan di atas 1 hari mengajar

    # y_dosen_hari[(dosen_id, hari)] = BoolVar, 1 jika dosen tsb mengajar di hari itu
    y_dosen_hari = {}
    for d in payload.dosen:
        if d.id <= 0:
            continue
        for hari in HARI_AKTIF:
            # Kumpulkan semua assignment dosen d di hari ini
            vars_d_h = [a.var for a in assignments if a.dosen.id == d.id and a.hari == hari]
            if not vars_d_h:
                continue
            y = model.NewBoolVar(f"y_dosen_{d.id}_hari_{hari}")
            y_dosen_hari[(d.id, hari)] = y
            # y = 1 ↔ setidaknya satu assignment dosen d di hari ini dipilih
            model.Add(sum(vars_d_h) >= 1).OnlyEnforceIf(y)
            model.Add(sum(vars_d_h) == 0).OnlyEnforceIf(y.Not())

    # Reward: setiap assignment dosen pada hari aktifnya mendapat BONUS. Assignment yang terpilih
    # selalu membuat y = 1, sehingga (a.var AND y) identik dengan a.var dan tidak perlu variabel bantu.
    for a in assignments:
        if a.dosen.id > 0:
            objective_terms.append(a.var * BONUS_SAME_DAY)

    # Penalti: setiap hari tambahan di atas 1 hari mengajar per dosen
    for d in payload.dosen:
        if d.id <= 0:
            continue
        hari_vars = [y_dosen_hari[(d.id, h)] for h in HARI_AKTIF if (d.id, h) in y_dosen_hari]
        if len(hari_vars) <= 1:
            continue
        # total_hari_mengajar = sum(hari_vars), penalti = (total_hari - 1) * PENALTY_EXTRA_DAY
        # Karena penalti adalah pengurangan dari objective, kita kurangi bobot tiap hari aktif:
        for y in hari_vars:
            objective_terms.append(y * (-PENALTY_EXTRA_DAY))
        # Tambah kembali PENALTY_EXTRA_DAY sekali (hari pertama tidak kena penalti)
        # Net: dosen 1 hari = -400+400 = 0, dosen 2 hari = -800+400 = -400, dst.
        # Implementasi sederhana: tambah +PENALTY_EXTRA_DAY flat (offset)
        # agar dosen 1 hari tidak kena penalti sama sekali.
        # Karena kita tidak bisa pakai konstanta negatif langsung, kita konversi:
        # Gunakan auxiliary: total_hari_aktif_var per dosen, lalu penalti = (total-1)*PENALTY
        # Cara mudah: tambah flat +PENALTY_EXTRA_DAY sekali per dosen (baseline 1 hari gratis)
        # objective = -PENALTY * sum(hari_vars) + PENALTY = -PENALTY * (sum-1)
        # Sudah diterapkan via loop di atas + satu kali offset di bawah:
        # (total kontribusi = PENALTY_EXTRA_DAY flat untuk offset "1 hari gratis")
        pass  # offset sudah implicit: flat +PENALTY akan ditambah di luar loop

    # Offset flat: setiap dosen yang mengajar mendapat PENALTY_EXTRA_DAY sekali
    # (sehingga hari pertama tidak kena penalti net, hanya hari ke-2 dst)
    for d in payload.dosen:
        if d.id <= 0:
            continue
        hari_vars = [y_dosen_hari[(d.id, h)] for h in HARI_AKTIF if (d.id, h) in y_dosen_hari]
        if hari_vars:
            # any_hari = 1 jika dosen mengajar setidaknya di satu hari
            any_hari = model.NewBoolVar(f"any_hari_{d.id}")
            model.AddBoolOr(hari_vars).OnlyEnforceIf(any_hari)
            model.AddBoolAnd([y.Not() for y in hari_vars]).OnlyEnforceIf(any_hari.Not())
            objective_terms.append(any_hari * PENALTY_EXTRA_DAY)  # offset +1 hari gratis

    # ── Soft Constraint [2]: pertemuan MK 6 SKS di hari berbeda ────────────────
    # Penaltinya jauh di atas bobot klusterisasi, sehingga satu hari hanya dipilih bila hari berbeda tidak mungkin.
    PENALTY_SATU_HARI = 100_000
    for sama, _ in satu_hari:
        objective_terms.append(sama * (-PENALTY_SATU_HARI))

    # ── Soft Constraint [3]: preferensi waktu mengajar dosen ──────────────────
    # Sesi di luar rentang pilihan dosen mendapat penalti. Bobotnya:
    # - lebih besar dari PENALTY_EXTRA_DAY (400), sehingga preferensi dosen didahulukan daripada
    #   mengumpulkan kelas di sedikit hari;
    # - lebih kecil dari nilai menjadwalkan satu sesi (1000 + 300), sehingga sesi tetap dijadwalkan
    #   di luar preferensi daripada dibiarkan tidak terjadwal.
    PENALTY_LUAR_PREFERENSI = 600
    for a in assignments:
        if not sesuai_preferensi(a.dosen, time_to_minutes(a.start_time), time_to_minutes(a.end_time)):
            objective_terms.append(a.var * (-PENALTY_LUAR_PREFERENSI))

    if objective_terms:
        model.Maximize(sum(objective_terms))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 120.0
    solver.parameters.num_search_workers = 8
    solver.parameters.log_search_progress = True
    solver.parameters.log_to_stdout = False
    solver.log_callback = log_lines.append
    status = solver.Solve(model)

    ada_solusi = status in (cp_model.OPTIMAL, cp_model.FEASIBLE)
    solver_info = {
        "status": solver.StatusName(status),
        "mode": "CP-SAT" if ada_solusi else "greedy fallback",
        "jumlah_kandidat": len(assignments),
        "jumlah_kelompok_paket": len(kelompok_label),
        "kelompok_paket": [k["label"] for k in kelompok_label],
        "jumlah_sesi_terkunci": len(terkunci),
        "enam_sks_satu_hari": [label for sama, label in satu_hari if solver.Value(sama)] if ada_solusi else None,
        "jumlah_batasan_c13": jumlah_c13,
        "sesi_arus_cepat": sum(1 for i, _ in mk_instances if asal_kelas[i] in kelas_tambahan),
        # MKWU yang belum punya jadwal dari universitas: dijadwalkan solver, perlu dicek ke universitas
        "mkwu_belum_terkunci": sorted({
            f"{mk.kode} {mk.kelas or ''}".strip()
            for i, mk in mk_instances if mk.is_mkwu and i not in terkunci
        }),
        "sesi_terkunci_tidak_cocok": sorted(
            f"{t.mata_kuliah_id} {t.kelas or ''}".strip()
            for t in payload.sesi_terkunci if (t.mata_kuliah_id, t.kelas or None) not in kunci_terpakai
        ),
    }
    if not ada_solusi:
        # INFEASIBLE, atau UNKNOWN karena batas waktu habis → greedy fallback
        return _greedy_fallback(
            mk_instances, eligible_dosen_map, unassigned_mk,
            payload, tahun_ajaran, semester,
            unit_kelas, kelompok_sesi=kelompok_sesi, tambahan=tambahan, solver_info=solver_info,
            terkunci=terkunci,
        )

    solver_info.update(
        waktu_detik=round(solver.WallTime(), 3),
        objective=solver.ObjectiveValue(),
        best_bound=solver.BestObjectiveBound(),
    )
    jadwal = [
        _baris_jadwal(a.mk, a.dosen, a.ruangan, a.hari, a.start_time, a.end_time, tahun_ajaran, semester)
        for a in assignments if solver.Value(a.var) == 1
    ]
    return _susun_respons(jadwal, unassigned_mk, tahun_ajaran, semester, solver_info, payload.dosen)


# ═══════════════════════════════════════════════════════════════════════════════
# Rencana perubahan jadwal (human-in-the-loop)
# Pengguna mengusulkan hari, jam mulai, dan ruangan baru untuk satu sesi yang sudah terjadwal.
# Usulan diperiksa terhadap seluruh sesi lain pada periode yang sama dengan hard constraint yang sama
# seperti solver: slot resmi (C9, C10), C2 dosen, C3 ruangan, C4 urutan pertemuan, C8 ketersediaan dosen,
# C11 ruangan, C12 kelompok mahasiswa paket, dan C13 kelas alternatif MK tambahan.
# Soft constraint (preferensi waktu, ruangan khusus dosen, MK 6 SKS di hari berbeda) hanya menjadi catatan.
# Durasi sesi tidak berubah; dosen dan pembagian kelas juga tidak berubah.
# ═══════════════════════════════════════════════════════════════════════════════

class SesiJadwal(BaseModel):
    """Satu sesi tersimpan di tabel jadwal beserta data mata kuliahnya."""
    id: int
    mata_kuliah_id: int
    kode: str
    nama: str
    kelas: Optional[str] = None  # "A", "A - Sesi 2", "Sesi 2", atau kosong
    dosen_id: Optional[int] = None
    ruangan_id: Optional[int] = None
    hari: Optional[str] = None
    jam_mulai: Optional[str] = None
    jam_selesai: Optional[str] = None
    tipe: str = "luring"
    tipe_ruangan: Optional[str] = "Kelas"
    semester: int = 0
    is_pilihan: int = 0
    is_mkwu: int = 0
    semester_arus_cepat: Optional[int] = None  # sudah disesuaikan dengan paritas periode
    pertemuan_hari_berbeda: Optional[int] = None
    sks_mk: int = 0
    jumlah_mahasiswa: int = 0
    kuota: Optional[int] = None
    terkunci: bool = False  # ada di jadwal_terkunci (mis. jadwal MKWU dari universitas)


class RencanaPindah(BaseModel):
    hari: str
    jam_mulai: str
    ruangan_id: Optional[int] = None


class RencanaRequest(BaseModel):
    sesi_id: int
    rencana: Optional[RencanaPindah] = None  # kosong = hanya daftar slot sah
    jadwal: List[SesiJadwal]
    dosen: List[Dosen]
    ruangan: List[Ruangan]
    constraints: List[ConstraintDosen]
    toleransi_kapasitas: int = TOLERANSI_KAPASITAS_DEFAULT


def pecah_kelas(kelas: Optional[str]) -> tuple:
    """("A - Sesi 2") -> ("A", 2); ("Sesi 2") -> ("", 2); ("A") -> ("A", 1); kosong -> ("", 1)."""
    cocok = re.match(r"^(.*?)(?: - )?Sesi (\d+)$", kelas or "")
    return (cocok.group(1), int(cocok.group(2))) if cocok else ((kelas or ""), 1)


class KonteksJadwal:
    """Jadwal satu periode beserta struktur yang dibutuhkan pengecekan (kelas, kelompok paket, MK tambahan)."""

    def __init__(self, req: RencanaRequest):
        self.req = req
        self.sesi = {s.id: s for s in req.jadwal if s.hari and s.jam_mulai and s.jam_selesai}
        self.dosen = {d.id: d for d in req.dosen}
        self.ruang = {r.id: r for r in req.ruangan}
        self.posisi = {s.id: (s.hari, time_to_minutes(s.jam_mulai), time_to_minutes(s.jam_selesai), s.ruangan_id)
                       for s in self.sesi.values()}

        # Unit kelas (C4): semua pertemuan satu kelas, urut nomor pertemuan
        self.unit: Dict[tuple, List[int]] = {}
        for s in sorted(self.sesi.values(), key=lambda x: pecah_kelas(x.kelas)[1]):
            self.unit.setdefault(self.kunci_kelas(s), []).append(s.id)

        # C12: bagian mahasiswa [i/c, (i+1)/c) kelas ke-i dari c kelas MK paket, sama seperti kelompok_paket_berlabel
        self.rentang: Dict[int, tuple] = {}
        kelas_mk: Dict[int, List[str]] = {}
        for s in self.sesi.values():
            if self.paket(s):
                dasar = pecah_kelas(s.kelas)[0]
                if dasar not in kelas_mk.setdefault(s.mata_kuliah_id, []):
                    kelas_mk[s.mata_kuliah_id].append(dasar)
        for daftar in kelas_mk.values():
            daftar.sort(key=lambda x: (len(x), x))
        for s in self.sesi.values():
            if self.paket(s):
                daftar = kelas_mk[s.mata_kuliah_id]
                ke, c = daftar.index(pecah_kelas(s.kelas)[0]), len(daftar)
                self.rentang[s.id] = (Fraction(ke, c), Fraction(ke + 1, c))

        # C13: MK tambahan -> semester paket yang diikutinya dan kelas-kelasnya (daftar sesi per kelas)
        self.tambahan: Dict[int, dict] = {}
        for s in self.sesi.values():
            if s.is_pilihan and s.semester_arus_cepat:
                t = self.tambahan.setdefault(s.mata_kuliah_id, {"semester": s.semester_arus_cepat, "kelas": {},
                                                                 "kode": f"{s.kode} {s.nama}"})
                t["kelas"].setdefault(pecah_kelas(s.kelas)[0], []).append(s.id)

    @staticmethod
    def kunci_kelas(s: SesiJadwal) -> tuple:
        return (s.mata_kuliah_id, pecah_kelas(s.kelas)[0])

    @staticmethod
    def paket(s: SesiJadwal) -> bool:
        return not s.is_pilihan and s.semester > 0 and s.jumlah_mahasiswa > 0

    def waktu(self, sid: int) -> str:
        """Posisi sesi saat ini, mis. "Senin 07:00-09:30, R 02.05"."""
        hari, mulai, selesai, ruang_id = self.posisi[sid]
        ruang = self.ruang.get(ruang_id)
        return f"{hari} {minutes_to_time(mulai)}-{minutes_to_time(selesai)}{', ' + ruang.nama if ruang else ''}"

    def label(self, sid: int) -> str:
        s = self.sesi[sid]
        return f"{s.kode} {s.nama}{' ' + s.kelas if s.kelas else ''} ({self.waktu(sid)})"

    def bentrok(self, p: tuple, q: tuple) -> bool:
        return p[0] == q[0] and is_overlap(p[1], p[2], q[1], q[2])

    def pelanggaran_c13(self, posisi: Dict[int, tuple], hanya_mk: set) -> set:
        """(MK tambahan, titik kelompok) yang tidak punya satu pun kelas tambahan bebas bentrok dengan paketnya."""
        hasil = set()
        for mk_id in hanya_mk:
            t = self.tambahan[mk_id]
            paket = [(sid, *self.rentang[sid]) for sid in self.rentang if self.sesi[sid].semester == t["semester"]]
            for titik in {a for _, a, _ in paket}:
                milik = [sid for sid, a, b in paket if a <= titik < b]
                if not any(all(not self.bentrok(posisi[x], posisi[y]) for x in sesi_kelas for y in milik)
                           for sesi_kelas in t["kelas"].values()):
                    hasil.add((mk_id, titik))
        return hasil


def periksa_waktu(ctx: KonteksJadwal, s: SesiJadwal, hari: str, mulai: int, selesai: int,
                  c13_awal: Dict[int, set]) -> List[str]:
    """Hard constraint yang hanya bergantung pada waktu: C8, C2, C12, C13."""
    salah: List[str] = []
    baru = (hari, mulai, selesai)
    dosen = ctx.dosen.get(s.dosen_id or 0)
    if dosen and not is_dosen_available(ctx.req.constraints, dosen.id, hari, mulai, selesai):
        salah.append(f"Dosen {dosen.nama} berhalangan pada {hari} {minutes_to_time(mulai)}-{minutes_to_time(selesai)} "
                     f"(jam yang dihindari dosen)")
    sendiri = set(ctx.unit[ctx.kunci_kelas(s)])
    for sid, p in ctx.posisi.items():
        if sid in sendiri or not ctx.bentrok(baru, p):
            continue
        o = ctx.sesi[sid]
        if s.dosen_id and o.dosen_id == s.dosen_id:
            salah.append(f"Dosen {dosen.nama if dosen else ''} sudah mengajar {ctx.label(sid)}")
        if s.id in ctx.rentang and sid in ctx.rentang and o.semester == s.semester:
            (a1, b1), (a2, b2) = ctx.rentang[s.id], ctx.rentang[sid]
            if a1 < b2 and a2 < b1:
                salah.append(f"Kelompok mahasiswa semester {s.semester} bentrok dengan {ctx.label(sid)}")
    # C13 dinilai sebelum dan sesudah pindah; hanya pelanggaran baru yang dilaporkan
    for mk_id, awal in c13_awal.items():
        posisi = {**ctx.posisi, s.id: (hari, mulai, selesai, ctx.posisi[s.id][3])}
        t = ctx.tambahan[mk_id]
        titik_semua = sorted({ctx.rentang[sid][0] for sid in ctx.rentang if ctx.sesi[sid].semester == t["semester"]})
        for _, titik in sorted(ctx.pelanggaran_c13(posisi, {mk_id}) - awal):
            salah.append(f"Mahasiswa semester {t['semester']} kelompok {label_kelas(titik_semua.index(titik))} yang "
                         f"mengambil {t['kode']} tidak lagi punya kelas mata kuliah itu yang bebas "
                         f"bentrok dengan mata kuliah paketnya")
    return salah


def periksa_ruang(ctx: KonteksJadwal, s: SesiJadwal, hari: str, mulai: int, selesai: int,
                  ruang_id: Optional[int]) -> List[str]:
    """C11 (jenis, kapasitas, status aktif) dan C3 (ruangan tidak dipakai sesi lain)."""
    if s.tipe == "daring":
        return ["Mata kuliah daring tidak memakai ruangan"] if ruang_id else []
    if not ruang_id:
        return ["Mata kuliah luring/bauran memerlukan ruangan"]
    ruang = ctx.ruang.get(ruang_id)
    if not ruang:
        return ["Ruangan tidak ditemukan"]
    salah = []
    if ruang.is_aktif == 0:
        salah.append(f"Ruangan {ruang.nama} sedang nonaktif")
    butuh_lab = (s.tipe_ruangan or "Kelas").strip().lower() == "lab"
    if (ruang.tipe.strip().lower() == "lab") != butuh_lab:
        salah.append(f"Mata kuliah ini memerlukan {'laboratorium' if butuh_lab else 'ruang kelas'}, "
                     f"sedangkan {ruang.nama} adalah {ruang.tipe}")
    peserta = max(s.jumlah_mahasiswa, s.kuota or 0)
    if ruang.kapasitas + ctx.req.toleransi_kapasitas < peserta:
        salah.append(f"Kapasitas {ruang.nama} ({ruang.kapasitas}) tidak cukup untuk {peserta} mahasiswa")
    sendiri = set(ctx.unit[ctx.kunci_kelas(s)])
    for sid, p in ctx.posisi.items():
        if sid != s.id and p[3] == ruang_id and ctx.bentrok((hari, mulai, selesai), p):
            # Pertemuan lain kelas yang sama juga tidak boleh tumpang tindih, dilaporkan sebagai bentrok ruangan
            salah.append(f"Ruangan {ruang.nama} sudah dipakai {ctx.label(sid)}"
                         + (" (pertemuan lain kelas yang sama)" if sid in sendiri else ""))
    return salah


def periksa_urutan(ctx: KonteksJadwal, s: SesiJadwal, hari: str, mulai: int, selesai: int,
                   ruang_id: Optional[int]) -> List[str]:
    """C4: pertemuan satu kelas di hari berbeda, atau (bila boleh satu hari) bersambung langsung di ruangan sama."""
    unit = ctx.unit[ctx.kunci_kelas(s)]
    if len(unit) == 1:
        return []
    posisi = {sid: ctx.posisi[sid] for sid in unit}
    posisi[s.id] = (hari, mulai, selesai, ruang_id)
    nomor = {sid: pecah_kelas(ctx.sesi[sid].kelas)[1] for sid in unit}
    salah = []
    i = unit.index(s.id)
    for j, sid in enumerate(unit):
        if sid == s.id or posisi[sid][0] != hari:
            continue
        if s.pertemuan_hari_berbeda == 1:
            salah.append(f"Pertemuan ke-{nomor[sid]} kelas ini sudah di hari {hari}; pengaturan mata kuliah "
                         f"mewajibkan tiap pertemuan di hari berbeda")
            continue
        a, b = sorted((i, j))
        awal, lanjut = posisi[unit[a]], posisi[unit[b]]
        if b == a + 1 and (awal[2] != lanjut[1] or awal[3] != lanjut[3]):
            salah.append(f"Pertemuan ke-{nomor[sid]} kelas ini sudah di {ctx.waktu(sid)}; "
                         f"bila di hari yang sama, pertemuan ke-{nomor[unit[b]]} harus langsung menyambung setelah "
                         f"pertemuan ke-{nomor[unit[a]]} selesai, di ruangan yang sama")
        elif b > a + 1 and any(posisi[x][0] != hari for x in unit[a + 1:b]):
            salah.append(f"Pertemuan ke-{nomor[unit[a]]} dan ke-{nomor[unit[b]]} hanya boleh di hari yang sama "
                         f"bila pertemuan di antaranya juga di hari itu")
    return salah


def catatan_waktu(ctx: KonteksJadwal, s: SesiJadwal, hari: str, mulai: int, selesai: int) -> List[str]:
    """Soft constraint yang tidak terpenuhi pada waktu ini (tidak menghalangi perubahan)."""
    catatan = []
    dosen = ctx.dosen.get(s.dosen_id or 0)
    if dosen and not sesuai_preferensi(dosen, mulai, selesai):
        catatan.append(f"Di luar preferensi waktu dosen {dosen.nama}")
    if s.pertemuan_hari_berbeda is None and s.sks_mk == 6 and any(
            ctx.posisi[sid][0] == hari for sid in ctx.unit[ctx.kunci_kelas(s)] if sid != s.id):
        catatan.append("MK 6 SKS diutamakan di hari berbeda dari pertemuan lainnya")
    return catatan


def ruangan_khusus_lain(ctx: KonteksJadwal, s: SesiJadwal, ruang_id: Optional[int]) -> bool:
    dosen = ctx.dosen.get(s.dosen_id or 0)
    return bool(ruang_id and dosen and dosen.ruangan_ids and ruang_id not in dosen.ruangan_ids)


@app.post("/rencana-perubahan")
def rencana_perubahan(req: RencanaRequest):
    ctx = KonteksJadwal(req)
    s = ctx.sesi.get(req.sesi_id)
    if not s:
        raise HTTPException(status_code=404, detail="Sesi jadwal tidak ditemukan atau belum terjadwal.")
    hari_awal, mulai_awal, selesai_awal, ruang_awal = ctx.posisi[s.id]
    durasi = sum(1 for sl in MASTER_SLOTS if mulai_awal <= sl.start_min and sl.end_min <= selesai_awal)

    # C13 yang relevan dengan sesi ini, dinilai pada jadwal saat ini
    relevan = {mk_id for mk_id, t in ctx.tambahan.items()
               if mk_id == s.mata_kuliah_id or (s.id in ctx.rentang and s.semester == t["semester"])}
    c13_awal = {mk_id: ctx.pelanggaran_c13(ctx.posisi, {mk_id}) for mk_id in relevan}

    ruang_cocok = sorted(
        [r for r in req.ruangan if r.is_aktif != 0 and not periksa_ruang(ctx, s, "", 0, 0, r.id)],
        key=lambda r: (ruangan_khusus_lain(ctx, s, r.id), r.kapasitas, r.nama))

    # Semua slot sah untuk sesi ini (tanpa mengubah sesi lain)
    slot_sah = []
    jam_mulai: Dict[str, List[str]] = {}
    for hari in HARI_AKTIF:
        day_slots = get_slots_for_day(hari)
        for start in range(0, len(day_slots) - durasi + 1):
            if not is_contiguous_slot_range(day_slots, start, durasi):
                continue
            mulai, selesai = day_slots[start].start_min, day_slots[start + durasi - 1].end_min
            jam_mulai.setdefault(hari, []).append(minutes_to_time(mulai))
            if periksa_waktu(ctx, s, hari, mulai, selesai, c13_awal):
                continue
            if s.tipe == "daring":
                ruang_ok = [] if periksa_urutan(ctx, s, hari, mulai, selesai, None) else [None]
            else:
                ruang_ok = [r for r in ruang_cocok
                            if not periksa_ruang(ctx, s, hari, mulai, selesai, r.id)
                            and not periksa_urutan(ctx, s, hari, mulai, selesai, r.id)]
            if not ruang_ok:
                continue
            slot_sah.append({
                "hari": hari,
                "jam_mulai": minutes_to_time(mulai),
                "jam_selesai": minutes_to_time(selesai),
                "saat_ini": (hari, mulai) == (hari_awal, mulai_awal),
                "catatan": catatan_waktu(ctx, s, hari, mulai, selesai),
                "ruangan": [{"id": r.id, "nama": r.nama, "kapasitas": r.kapasitas, "tipe": r.tipe,
                             "bukan_ruangan_khusus": ruangan_khusus_lain(ctx, s, r.id)}
                            for r in ruang_ok if r is not None],
            })

    cek = None
    if req.rencana:
        cek = periksa_rencana(ctx, s, req.rencana, durasi, c13_awal)

    return {
        "sesi": {"id": s.id, "label": ctx.label(s.id), "durasi_slot": durasi, "tipe": s.tipe, "terkunci": s.terkunci},
        "pilihan": {
            "hari": HARI_AKTIF,
            "jam_mulai": jam_mulai,
            "ruangan": [{"id": r.id, "nama": r.nama, "kapasitas": r.kapasitas, "tipe": r.tipe} for r in ruang_cocok],
        },
        "slot_sah": slot_sah,
        "cek": cek,
    }


def periksa_rencana(ctx: KonteksJadwal, s: SesiJadwal, rencana: RencanaPindah, durasi: int,
                    c13_awal: Dict[int, set]) -> dict:
    """Hasil pemeriksaan satu usulan: sah bila tidak ada pelanggaran hard constraint."""
    ruang_id = None if s.tipe == "daring" else rencana.ruangan_id
    if rencana.hari not in HARI_AKTIF:
        return {"sah": False, "jam_selesai": None, "catatan": [],
                "pelanggaran": [f"Hari {rencana.hari} bukan hari perkuliahan ({', '.join(HARI_AKTIF)})"]}
    day_slots = get_slots_for_day(rencana.hari)
    mulai = time_to_minutes(rencana.jam_mulai)
    start = next((k for k, sl in enumerate(day_slots) if sl.start_min == mulai), None)
    if start is None:
        return {"sah": False, "jam_selesai": None, "catatan": [],
                "pelanggaran": [f"Pukul {rencana.jam_mulai} bukan awal slot kuliah pada hari {rencana.hari}"]}
    if not is_contiguous_slot_range(day_slots, start, durasi):
        return {"sah": False, "jam_selesai": None, "catatan": [],
                "pelanggaran": [f"Sesi berdurasi {durasi} slot ({durasi * SLOT_MINUTES} menit) yang dimulai pukul "
                                f"{rencana.jam_mulai} akan melintasi jam istirahat"
                                f"{' atau salat Jumat' if rencana.hari == 'Jumat' else ''} atau melewati pukul 18.00"]}
    selesai = day_slots[start + durasi - 1].end_min
    pelanggaran = (periksa_waktu(ctx, s, rencana.hari, mulai, selesai, c13_awal)
                   + periksa_ruang(ctx, s, rencana.hari, mulai, selesai, ruang_id)
                   + periksa_urutan(ctx, s, rencana.hari, mulai, selesai, ruang_id))
    catatan = catatan_waktu(ctx, s, rencana.hari, mulai, selesai)
    if ruangan_khusus_lain(ctx, s, ruang_id):
        catatan.append("Bukan ruangan khusus dosen")
    if s.terkunci:
        catatan.append("Sesi ini jadwal tetapan (terkunci); saat jadwal dibuat ulang, jadwal terkunci yang dipakai")
    if (rencana.hari, mulai, ruang_id) == (ctx.posisi[s.id][0], ctx.posisi[s.id][1], ctx.posisi[s.id][3]):
        catatan.append("Sama dengan jadwal saat ini")
    return {"sah": not pelanggaran, "jam_selesai": minutes_to_time(selesai),
            "pelanggaran": list(dict.fromkeys(pelanggaran)), "catatan": catatan}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)

