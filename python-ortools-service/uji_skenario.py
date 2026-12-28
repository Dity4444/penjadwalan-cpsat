"""
Uji skenario hard constraint (S1–S10) terhadap fungsi solve() pada app.py.

Setiap skenario memakai data sintetis kecil yang terkontrol sehingga hanya
satu aturan yang "ditekan" per skenario. Skrip TIDAK menulis ke database.

Jalankan:  python uji_skenario.py
"""
import time
from ortools.sat.python import cp_model
import app as A

# ── Rekam status CP-SAT dan waktu tiap pemanggilan solver ─────────────────────
_LAST = {}
_orig_solve = cp_model.CpSolver.Solve


def _patched_solve(self, model, *args, **kwargs):
    st = _orig_solve(self, model, *args, **kwargs)
    _LAST["status"] = self.StatusName(st)
    _LAST["wall"] = self.WallTime()
    return st


cp_model.CpSolver.Solve = _patched_solve

HARI = A.HARI_AKTIF
tm = A.time_to_minutes


# ── Pembuat data ──────────────────────────────────────────────────────────────
def mk(id, sks=3, n=30, tipe="luring", tipe_ruangan="Kelas", kelas=None, nama=None, is_pilihan=1):
    # is_pilihan=1 agar aturan kelas paket (C12) tidak ikut "menekan" skenario lain
    return dict(id=id, nama=nama or f"MK{id}", kode=f"T{id}", sks=sks, tipe=tipe,
                semester=1, jumlah_mahasiswa=n, kelas=kelas, tipe_ruangan=tipe_ruangan, is_pilihan=is_pilihan)


def dosen(id, max_sks=24):
    return dict(id=id, nama=f"Dosen {id}", id_dosen=f"D{id}", max_sks=max_sks, status_aktif=1)


def ruang(id, kap=40, tipe="Kelas"):
    return dict(id=id, nama=f"R{id}", kode=f"R{id}", kapasitas=kap, tipe=tipe)


_cid = [0]


def blok(dosen_id, hari, mulai, selesai):
    _cid[0] += 1
    return dict(id=_cid[0], dosen_id=dosen_id, hari=hari, jam_mulai=mulai, jam_selesai=selesai)


def hanya_hari(dosen_id, hari_boleh, mulai="07:00", selesai="18:00"):
    """Dosen hanya tersedia pada hari_boleh dalam rentang mulai–selesai."""
    out = []
    for h in HARI:
        if h not in hari_boleh:
            out.append(blok(dosen_id, h, "07:00", "18:00"))
        else:
            if mulai != "07:00":
                out.append(blok(dosen_id, h, "07:00", mulai))
            if selesai != "18:00":
                out.append(blok(dosen_id, h, selesai, "18:00"))
    return out


def run(mks, dosens, ruangs, constraints, mapping, **opsi):
    _LAST.clear()
    req = A.SolveRequest(mata_kuliah=mks, dosen=dosens, ruangan=ruangs, constraints=constraints,
                         dosen_mata_kuliah_map={str(k): v for k, v in mapping.items()},
                         tahun_ajaran="UJI", semester="Ganjil", **opsi)
    t0 = time.perf_counter()
    res = A.solve(req)
    dt = time.perf_counter() - t0
    jadwal = [j for j in res.jadwal if not j.get("unscheduled")]
    unsched = [j for j in res.jadwal if j.get("unscheduled")]
    solver_status = _LAST.get("status", "-")
    mode = "CP-SAT" if solver_status in ("OPTIMAL", "FEASIBLE") else "greedy fallback"
    return dict(res=res, req=req.model_dump(), jadwal=jadwal, unsched=unsched, status=solver_status, mode=mode, waktu=dt)


def overlap(a, b):
    return a["hari"] == b["hari"] and tm(a["jam_mulai"]) < tm(b["jam_selesai"]) and tm(b["jam_mulai"]) < tm(a["jam_selesai"])


def fmt(j):
    return f'{j["kelas"] or "-"} {j["hari"]} {j["jam_mulai"]}-{j["jam_selesai"]} d={j["dosen_id"]} r={j["ruangan_id"]}'


# ── Skenario ──────────────────────────────────────────────────────────────────
def s1():
    # Dosen 1 berhalangan Senin 07.00–12.00 dan hanya tersedia hari Senin,
    # sehingga solver dipaksa memakai Senin siang/sore.
    cons = [blok(1, "Senin", "07:00", "12:00")] + hanya_hari(1, ["Senin"])
    r = run([mk(1), mk(2)], [dosen(1)], [ruang(1), ruang(2)], cons, {1: [1, 2]})
    lulus = len(r["jadwal"]) == 2 and not any(
        j["hari"] == "Senin" and tm(j["jam_mulai"]) < tm("12:00") and tm(j["jam_selesai"]) > tm("07:00")
        for j in r["jadwal"])
    return r, lulus


def s2():
    # Satu dosen mengampu kelas paralel A dan B; dosen hanya tersedia Senin pagi
    # (cukup untuk dua sesi 3 SKS jika tidak beririsan).
    cons = hanya_hari(1, ["Senin"], "07:00", "12:00")
    r = run([mk(1, kelas="A"), mk(1, kelas="B")], [dosen(1)], [ruang(1), ruang(2)], cons, {1: [1]})
    j = r["jadwal"]
    lulus = len(j) == 2 and j[0]["dosen_id"] == j[1]["dosen_id"] == 1 and not overlap(j[0], j[1])
    return r, lulus


def s3():
    # Dua kelas luring 40 mhs, hanya satu ruang yang muat (R1 kap 40; R2 kap 20).
    # Dua dosen berbeda, keduanya hanya tersedia Senin pagi.
    cons = hanya_hari(1, ["Senin"], "07:00", "12:00") + hanya_hari(2, ["Senin"], "07:00", "12:00")
    r = run([mk(1, n=40), mk(2, n=40)], [dosen(1), dosen(2)], [ruang(1, 40), ruang(2, 20)], cons,
            {1: [1], 2: [2]})
    j = r["jadwal"]
    lulus = len(j) == 2 and j[0]["ruangan_id"] == j[1]["ruangan_id"] == 1 and not overlap(j[0], j[1])
    return r, lulus


def s4():
    # Kelas 45 mhs, tersedia ruang kapasitas 30 (id 1) dan 50 (id 2).
    r = run([mk(1, n=45)], [dosen(1)], [ruang(1, 30), ruang(2, 50)], [], {1: [1]})
    j = r["jadwal"]
    lulus = len(j) == 1 and j[0]["ruangan_id"] == 2
    return r, lulus


def s5():
    # Praktikum 30 mhs, tersedia Lab kap 40 (id 1) dan ruang kelas kap 40 (id 2).
    r = run([mk(1, n=30, tipe_ruangan="Lab", nama="Praktikum Basis Data")], [dosen(1)],
            [ruang(1, 40, "Lab"), ruang(2, 40, "Kelas")], [], {1: [1]})
    j = r["jadwal"]
    lulus = len(j) == 1 and j[0]["ruangan_id"] == 1
    return r, lulus


def s6():
    # MK 6 SKS dengan dua calon dosen.
    r = run([mk(1, sks=6, kelas="A")], [dosen(1), dosen(2)], [ruang(1), ruang(2)], [], {1: [1], 2: [1]})
    j = r["jadwal"]
    lulus = (len(j) == 2 and all(x["kelas"] and "Sesi" in x["kelas"] for x in j)
             and j[0]["hari"] != j[1]["hari"] and j[0]["dosen_id"] == j[1]["dosen_id"] is not None
             and all(tm(x["jam_selesai"]) - tm(x["jam_mulai"]) == 150 for x in j))
    return r, lulus


def s7():
    # Max SKS dosen = 6, dipetakan pada tiga MK 3 SKS (tanpa dosen lain).
    r = run([mk(1), mk(2), mk(3)], [dosen(1, max_sks=6)], [ruang(1), ruang(2)], [], {1: [1, 2, 3]})
    sks_dosen = sum(3 for x in r["jadwal"] if x["dosen_id"] == 1)
    lulus = sks_dosen <= 6 and len(r["jadwal"]) + len(r["unsched"]) == 3 and (
        len(r["unsched"]) == 0 or bool(r["res"].message))
    r["sks_dosen"] = sks_dosen
    return r, lulus


def s8():
    # Tidak ada batas SKS harian: dosen hanya tersedia Senin dan mengampu empat MK 3 SKS,
    # sehingga 12 SKS harus dapat dijadwalkan pada hari yang sama.
    cons = hanya_hari(1, ["Senin"])
    r = run([mk(i) for i in range(1, 5)], [dosen(1)], [ruang(1), ruang(2)], cons, {1: [1, 2, 3, 4]})
    per_hari = {}
    for x in r["jadwal"]:
        per_hari[x["hari"]] = per_hari.get(x["hari"], 0) + 3
    lulus = r["mode"] == "CP-SAT" and len(r["jadwal"]) == 4 and per_hari == {"Senin": 12}
    r["per_hari"] = per_hari
    return r, lulus


def s9():
    # MK 3 SKS, dosen hanya tersedia Senin pagi 07.00–12.00 (jeda 12.00–12.30).
    # Dua MK agar slot pagi ikut terisi; kandidat mulai 10.20/11.10 harus tidak pernah dipilih.
    cons = hanya_hari(1, ["Senin"], "07:00", "12:30")
    r = run([mk(1), mk(2)], [dosen(1)], [ruang(1), ruang(2)], cons, {1: [1, 2]})
    lulus = len(r["jadwal"]) == 2 and all(
        x["jam_mulai"] not in ("10:20", "11:10") and not (tm(x["jam_mulai"]) < tm("12:30") and tm(x["jam_selesai"]) > tm("12:00"))
        for x in r["jadwal"])
    return r, lulus


def s10():
    # Enam MK (2–3 SKS) dengan dosen berbeda, semua dosen hanya tersedia hari Jumat.
    mks = [mk(i, sks=(3 if i % 2 else 2)) for i in range(1, 7)]
    ds = [dosen(i) for i in range(1, 7)]
    cons = []
    for i in range(1, 7):
        cons += hanya_hari(i, ["Jumat"])
    # Tiga ruang agar kapasitas ruang hari Jumat (10 slot/ruang) bukan faktor pembatas.
    r = run(mks, ds, [ruang(1), ruang(2), ruang(3)], cons, {i: [i] for i in range(1, 7)})
    lulus = len(r["jadwal"]) == 6 and all(x["hari"] == "Jumat" for x in r["jadwal"]) and not any(
        tm(x["jam_mulai"]) < tm("13:00") and tm(x["jam_selesai"]) > tm("11:30") for x in r["jadwal"])
    return r, lulus


SKENARIO = [("S1", s1), ("S2", s2), ("S3", s3), ("S4", s4), ("S5", s5),
            ("S6", s6), ("S7", s7), ("S8", s8), ("S9", s9), ("S10", s10)]

if __name__ == "__main__":
    # solve() menulis log_eksekusi/ ke direktori kerja; pindah ke folder temp
    # agar tidak bercampur dengan log penjadwalan asli.
    import os, tempfile
    os.chdir(tempfile.mkdtemp(prefix="uji_skenario_"))
    jumlah_lulus = 0
    for nama, fn in SKENARIO:
        r, lulus = fn()
        jumlah_lulus += lulus
        print(f"=== {nama}: {'LULUS' if lulus else 'GAGAL'} | solver={r['status']} ({r['mode']}) | {r['waktu']:.2f} dtk")
        for x in sorted(r["jadwal"], key=lambda x: (HARI.index(x["hari"]), x["jam_mulai"])):
            print("    ", fmt(x))
        for x in r["unsched"]:
            print("     TIDAK TERJADWAL:", x["kelas"] or "-", "MK", x["mata_kuliah_id"], "-", x.get("unscheduled_reason"))
        for k in ("sks_dosen", "per_hari"):
            if k in r:
                print(f"     {k} = {r[k]}")
        if r["res"].message:
            print("     pesan:", r["res"].message)
    print(f"\nLulus {jumlah_lulus}/{len(SKENARIO)} ({jumlah_lulus / len(SKENARIO) * 100:.0f}%)")
