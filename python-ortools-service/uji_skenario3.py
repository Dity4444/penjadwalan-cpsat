"""
Uji skenario S19–S28: aturan ruang tanpa pengecualian, kelas paket (C12), bauran, dan greedy.

Setiap keluaran diperiksa oleh periksa(), yaitu pemeriksa hard constraint yang tidak memakai
fungsi pemilihan kandidat solver. Skrip TIDAK menulis ke database.

Jalankan:  python uji_skenario3.py [folder log_eksekusi/... untuk S28]
"""
import collections
import contextlib
import json
import math
import os
import random
import sys
from ortools.sat.python import cp_model
import app as A
from uji_skenario import mk, dosen, ruang, blok, hanya_hari, run, overlap, fmt, tm, HARI

SLOT = [(tm(a), tm(b)) for a, b in A.MASTER_SLOTS_DEF]


@contextlib.contextmanager
def paksa_greedy():
    """Buat CP-SAT seolah kehabisan waktu (UNKNOWN) sehingga greedy fallback yang bekerja."""
    asli = cp_model.CpSolver.Solve
    cp_model.CpSolver.Solve = lambda self, model, *a, **k: cp_model.UNKNOWN
    try:
        yield
    finally:
        cp_model.CpSolver.Solve = asli


def pola(m: dict) -> list:
    """Bobot tiap pertemuan; ditulis terpisah dari pola_sesi() solver."""
    if m.get("pola_pertemuan"):
        return [int(x) for x in m["pola_pertemuan"].split("+")]
    return {6: [3, 3], 5: [3, 2]}.get(m["sks"], [m["sks"]])


def periksa(req: dict, res: dict) -> list:
    """Kembalikan daftar pelanggaran C1–C13 (tanpa C7 yang sudah dihapus) dan jadwal terkunci pada keluaran solver."""
    salah = []
    tol = req.get("toleransi_kapasitas", 0)
    dsn = {d["id"]: d for d in req["dosen"]}
    rng = {r["id"]: r for r in req["ruangan"]}
    peta = collections.defaultdict(set)
    for d, ids in req["dosen_mata_kuliah_map"].items():
        for i in ids:
            peta[i].add(int(d))
    # Kelas ke-i dari c kelas menampung bagian [i/c, (i+1)/c) kelompok semesternya (dikalikan lcm)
    sesi, urutan, kelas_mk = {}, collections.Counter(), collections.Counter(m["id"] for m in req["mata_kuliah"])
    satuan = math.lcm(*kelas_mk.values()) if kelas_mk else 1
    for m in req["mata_kuliah"]:
        ke, lebar = urutan[m["id"]], satuan // kelas_mk[m["id"]]
        urutan[m["id"]] += 1
        bobot = pola(m)
        for s in range(1, len(bobot) + 1):
            kelas = m.get("kelas")
            if len(bobot) > 1:
                kelas = f"{kelas} - Sesi {s}" if kelas else f"Sesi {s}"
            sesi[(m["id"], kelas)] = (m, ke * lebar, (ke + 1) * lebar, bobot[s - 1], s)
    wajib = lambda m: not m.get("is_pilihan") and m["semester"] > 0 and m["jumlah_mahasiswa"] > 0
    kunci = [(j["mata_kuliah_id"], j["kelas"]) for j in res["jadwal"]]
    if collections.Counter(kunci) != collections.Counter(list(sesi)):
        salah.append("C1 identitas sesi input dan output berbeda")
    J = [j for j in res["jadwal"] if not j.get("unscheduled")]
    total, pasang = collections.Counter(), collections.defaultdict(list)
    for j in J:
        m, awal, akhir, sks, s = sesi[(j["mata_kuliah_id"], j["kelas"])]
        nama, d, r = f'{m["kode"]} {j["kelas"]}', j["dosen_id"], j["ruangan_id"]
        a, b = tm(j["jam_mulai"]), tm(j["jam_selesai"])
        if j["jumlah_mahasiswa"] != m["jumlah_mahasiswa"]: salah.append(f"jumlah mahasiswa {nama}")
        if m.get("is_mkwu"):
            if d is not None: salah.append(f"MKWU diberi dosen {nama}")
        else:
            if d is None and peta[m["id"]]: salah.append(f"dosen kosong {nama}")
            if d is not None and d not in peta[m["id"]]: salah.append(f"dosen tidak dipetakan {nama}")
        if d:
            total[(d, m["id"], m.get("kelas"))] = m["sks"]
            if any(c["dosen_id"] == d and c["hari"] == j["hari"] and a < tm(c["jam_selesai"]) and tm(c["jam_mulai"]) < b
                   for c in req["constraints"]): salah.append(f"C8 {nama}")
        pasang[(m["id"], m.get("kelas"))].append(j)
        pakai = [x for x in SLOT if a <= x[0] and x[1] <= b]
        if (j["hari"] not in HARI or len(pakai) != sks or pakai[0][0] != a or pakai[-1][1] != b or b - a != 50 * sks):
            salah.append(f"C9 {nama}")
        if j["hari"] == "Jumat" and a < tm("13:00") and b > tm("11:30"): salah.append(f"C10 {nama}")
        if m["tipe"] == "daring":
            if r: salah.append(f"C11 daring memakai ruang {nama}")
        elif not r: salah.append(f"C11 tanpa ruang {nama}")
        else:
            if rng[r]["kapasitas"] + tol < max(m["jumlah_mahasiswa"], m.get("kuota") or 0): salah.append(f"C11 kapasitas {nama}")
            if m.get("tipe_ruangan") == "Lab" and rng[r]["tipe"] != "Lab": salah.append(f"C11 bukan lab {nama}")
            if m.get("tipe_ruangan") == "Kelas" and rng[r]["tipe"] != "Kelas": salah.append(f"C11 bukan ruang kelas {nama}")
    for x, p in enumerate(J):
        for q in J[x + 1:]:
            if not overlap(p, q): continue
            if p["dosen_id"] and p["dosen_id"] == q["dosen_id"]: salah.append("C2")
            if p["ruangan_id"] and p["ruangan_id"] == q["ruangan_id"]: salah.append("C3")
            mp, ap, zp, _, _ = sesi[(p["mata_kuliah_id"], p["kelas"])]
            mq, aq, zq, _, _ = sesi[(q["mata_kuliah_id"], q["kelas"])]
            if (wajib(mp) and wajib(mq) and mp["semester"] == mq["semester"]
                    and ap < zq and aq < zp): salah.append(f'C12 {mp["kode"]} {p["kelas"]} x {mq["kode"]} {q["kelas"]}')
    # C13: tiap kelompok paket semester s punya minimal satu kelas MK tambahan yang bebas bentrok dengan paketnya.
    # Tidak dinilai bila ada kelas MK tambahan itu yang dilaporkan gagal.
    gagal = {j["mata_kuliah_id"] for j in res["jadwal"] if j.get("unscheduled")}
    tambahan = collections.defaultdict(lambda: collections.defaultdict(list))
    for j in J:
        m = sesi[(j["mata_kuliah_id"], j["kelas"])][0]
        if m.get("is_pilihan") and m.get("semester_arus_cepat") and m["id"] not in gagal:
            tambahan[m["id"]][m.get("kelas")].append(j)
    for mk_id, kelas in tambahan.items():
        m = next(x for x in req["mata_kuliah"] if x["id"] == mk_id)
        paket = [(j, *sesi[(j["mata_kuliah_id"], j["kelas"])][1:3]) for j in J
                 for x in [sesi[(j["mata_kuliah_id"], j["kelas"])][0]]
                 if wajib(x) and x["semester"] == m["semester_arus_cepat"]]
        for titik in {a for _, a, _ in paket}:
            milik = [j for j, a, z in paket if a <= titik < z]
            if not any(not any(overlap(p, q) for p in js for q in milik) for js in kelas.values()):
                salah.append(f'C13 {m["kode"]}: kelompok pada titik {titik}/{satuan} tanpa kelas alternatif')
    for k, p in pasang.items():
        m = next(x for x in req["mata_kuliah"] if (x["id"], x.get("kelas")) == k)
        if len(p) != len(pola(m)) and not req.get("sesi_terkunci"): salah.append(f"pertemuan tidak lengkap {k}")
        if len({x["dosen_id"] for x in p}) > 1: salah.append(f"C5 {k}")
        beda = m.get("pertemuan_hari_berbeda")
        if beda:
            if len({x["hari"] for x in p}) < len(p): salah.append(f"C4 {k}")
            continue
        # Boleh satu hari: pertemuan di hari yang sama harus nomor berurutan, bersambung langsung, dan satu ruang
        nomor = {sesi[(x["mata_kuliah_id"], x["kelas"])][4]: x for x in p}
        tetap = {(t["mata_kuliah_id"], t.get("kelas")) for t in req.get("sesi_terkunci") or []}
        for s1, a in nomor.items():
            for s2, b in nomor.items():
                if s1 >= s2 or a["hari"] != b["hari"]: continue
                if overlap(a, b): salah.append(f"C4 bersamaan {k}")
                if all((x["mata_kuliah_id"], x["kelas"]) in tetap for x in (a, b)): continue
                if s2 == s1 + 1:
                    if a["jam_selesai"][:5] != b["jam_mulai"][:5] or a["ruangan_id"] != b["ruangan_id"]:
                        salah.append(f"C4 tidak bersambung {k}")
                elif any(t in nomor and nomor[t]["hari"] != a["hari"] for t in range(s1 + 1, s2)):
                    salah.append(f"C4 terputus {k}")
    sks_dosen = collections.Counter()
    for (d, _, _), n in total.items(): sks_dosen[d] += n
    salah += [f"C6 dosen {d}" for d, n in sks_dosen.items() if n > (dsn[d].get("max_sks") or 15)]
    # Jadwal terkunci: jika terjadwal, harus persis seperti yang ditetapkan
    jadwal_map = {(j["mata_kuliah_id"], j["kelas"]): j for j in J}
    for t in req.get("sesi_terkunci") or []:
        j = jadwal_map.get((t["mata_kuliah_id"], t.get("kelas")))
        if j and (j["hari"], tm(j["jam_mulai"]), tm(j["jam_selesai"]), j["ruangan_id"]) != (
                t["hari"], tm(t["jam_mulai"]), tm(t["jam_selesai"]), t.get("ruangan_id")):
            salah.append(f'jadwal terkunci diubah {t["mata_kuliah_id"]} {t.get("kelas")}')
    return salah


def s19():
    # Dua MK wajib satu semester, dosen dan ruang berbeda, keduanya hanya bisa Senin 07.00-09.30:
    # bentrok paket -> tidak mungkin keduanya terjadwal. Kontrol: MK pilihan boleh bersamaan.
    cons = hanya_hari(1, ["Senin"], "07:00", "09:30") + hanya_hari(2, ["Senin"], "07:00", "09:30")
    arg = lambda p: ([mk(1, is_pilihan=p), mk(2, is_pilihan=p)], [dosen(1), dosen(2)], [ruang(1), ruang(2)], cons, {1: [1], 2: [2]})
    kontrol, r = run(*arg(1)), run(*arg(0))
    return r, len(kontrol["jadwal"]) == 2 and len(r["jadwal"]) == 1 and len(r["unsched"]) == 1


def s20():
    # Jumlah kelas berbeda: MK 1 dua kelas (0-30, 30-60), MK 2 tiga kelas (0-20, 20-40, 40-60).
    # Kelas B MK 2 beririsan dengan A dan B MK 1; kelas A MK 1 dan C MK 2 tidak beririsan.
    mks = [mk(1, n=30, kelas=k, is_pilihan=0) for k in "AB"] + [mk(2, n=20, kelas=k, is_pilihan=0) for k in "ABC"]
    grup = A.bangun_kelompok_paket([A.MataKuliah(**m) for m in mks])
    r = run(mks, [dosen(i) for i in range(1, 6)], [ruang(i) for i in range(1, 6)], [], {i: [1, 2] for i in range(1, 6)})
    return r, sorted(map(sorted, grup)) == [[0, 2], [0, 3], [1, 3], [1, 4]] and len(r["jadwal"]) == 5


def s21():
    # Bauran memperoleh ruang dengan kapasitas dan jenis yang sesuai; daring tidak.
    r = run([mk(1, n=46, tipe="bauran"), mk(2, n=30, tipe="bauran", tipe_ruangan="Lab"), mk(3, n=30, tipe="daring")],
            [dosen(1)], [ruang(1, 30), ruang(2, 50), ruang(3, 40, "Lab")], [], {1: [1, 2, 3]})
    return r, {j["mata_kuliah_id"]: j["ruangan_id"] for j in r["jadwal"]} == {1: 2, 2: 3, 3: None}


def s22():
    # Toleransi 0: kelas 41 mahasiswa tidak boleh di ruang 40; kelas 40 boleh.
    a = run([mk(1, n=41), mk(2, n=40)], [dosen(1)], [ruang(1, 40)], [], {1: [1, 2]}, toleransi_kapasitas=0)
    return a, [j["mata_kuliah_id"] for j in a["jadwal"]] == [2] and [j["mata_kuliah_id"] for j in a["unsched"]] == [1]


def s23():
    # Greedy, MK 6 SKS: dosen 1 hanya tersedia satu hari, jadi dosen 2 dipilih agar kedua sesi di hari berbeda.
    with paksa_greedy():
        r = run([mk(1, sks=6, kelas="A")], [dosen(1), dosen(2)], [ruang(1)], hanya_hari(1, ["Senin"]), {1: [1], 2: [1]})
    j = r["jadwal"]
    return r, len(j) == 2 and {x["dosen_id"] for x in j} == {2} and j[0]["hari"] != j[1]["hari"]


def s24():
    # Greedy, MK 6 SKS yang diwajibkan hari berbeda tetapi dosennya hanya satu hari: kedua sesi dilaporkan.
    with paksa_greedy():
        r = run([{**mk(1, sks=6, kelas="A"), "pertemuan_hari_berbeda": 1}, mk(2)], [dosen(1)], [ruang(1)], hanya_hari(1, ["Senin"]), {1: [1, 2]})
    return r, [x["mata_kuliah_id"] for x in r["jadwal"]] == [2] and len(r["unsched"]) == 2


def s25():
    # Greedy tanpa batas SKS harian. Dosen hanya tersedia Senin dan Rabu, dua MK 6 SKS dan empat MK 3 SKS
    # (24 SKS): seluruh slot kedua hari terpakai, 12 SKS per hari.
    with paksa_greedy():
        r = run([mk(1, sks=6), mk(2, sks=6), mk(3), mk(4), mk(5), mk(6)], [dosen(1)], [ruang(1)], hanya_hari(1, ["Senin", "Rabu"]), {1: [1, 2, 3, 4, 5, 6]})
    per_hari = collections.Counter()
    for x in r["jadwal"]: per_hari[x["hari"]] += 3
    r["per_hari"] = dict(per_hari)
    return r, len(r["jadwal"]) == 8 and dict(per_hari) == {"Senin": 12, "Rabu": 12}


def _acak(rnd):
    nd, nr = rnd.randint(1, 5), rnd.randint(1, 4)
    mks = []
    for i in range(1, rnd.randint(2, 8)):
        sks, n, tipe = rnd.choice([2, 3, 3, 4, 5, 6]), rnd.randint(15, 70), rnd.choice(["luring", "luring", "luring", "daring", "bauran"])
        umum = dict(sks=sks, tipe=tipe, tipe_ruangan=rnd.choice(["Kelas", "Kelas", "Lab"]), is_pilihan=rnd.choice([0, 0, 1]))
        lain = dict(pola_pertemuan=rnd.choice([None, None, {4: "2+2", 5: "2+3", 6: "2+2+2"}.get(sks)]), kuota=rnd.choice([None, None, n + 5]),
                    pertemuan_hari_berbeda=rnd.choice([None, None, 1, 0]),
                    semester_arus_cepat=rnd.choice([None, 1, 2]) if umum["is_pilihan"] else None)
        kelas = rnd.choice([1, 2, 3])
        mks += [{**mk(i, n=n, kelas=None if kelas == 1 else "ABC"[k], **umum), **lain, "semester": 1 + i % 2} for k in range(kelas)]
    cons = [blok(rnd.randint(1, nd), rnd.choice(HARI), *rnd.choice([("07:00", "12:00"), ("12:30", "18:00"), ("07:00", "18:00")])) for _ in range(rnd.randint(0, 5))]
    peta = {d: [i for i in {m["id"] for m in mks} if rnd.random() < 0.5] for d in range(1, nd + 1)}
    return (mks, [dosen(d, rnd.choice([6, 12, 24])) for d in range(1, nd + 1)],
            [ruang(i, rnd.choice([30, 40, 60, 80]), rnd.choice(["Kelas", "Kelas", "Lab"])) for i in range(1, nr + 1)], cons, peta)


def _banyak_acak(jumlah, greedy):
    rnd, salah, sesi, gagal, r = random.Random(20261213), [], 0, 0, None
    for _ in range(jumlah):
        arg = _acak(rnd)
        with (paksa_greedy() if greedy else contextlib.nullcontext()):
            r = run(*arg)
        salah += periksa(r["req"], r["res"].model_dump())
        sesi += len(r["jadwal"]); gagal += len(r["unsched"])
    r = dict(r, jadwal=[], unsched=[], per_hari=dict(kasus=jumlah, sesi_terjadwal=sesi, sesi_dilaporkan_gagal=gagal, pelanggaran=len(salah), contoh=salah[:5]))
    r["res"].message = None
    return r, not salah


def s26():
    return _banyak_acak(500, greedy=True)


def s27():
    return _banyak_acak(60, greedy=False)


def s28():
    # Greedy pada dataset penelitian yang sama dengan eksekusi utama CP-SAT.
    with open(os.path.join(FOLDER, "input.json"), encoding="utf-8") as f:
        req = json.load(f)
    with paksa_greedy():
        res = A.solve(A.SolveRequest(**req))
    salah = periksa(req, res.model_dump())
    un = [j for j in res.jadwal if j.get("unscheduled")]
    with open(os.path.join(FOLDER, "output.json"), encoding="utf-8") as f:
        salah_cp = periksa(req, json.load(f))
    return dict(res=res, req=req, jadwal=[], unsched=un, status="UNKNOWN (dipaksa)", mode="greedy fallback", waktu=0,
                per_hari=dict(terjadwal=len(res.jadwal) - len(un), tidak_terjadwal=len(un), pelanggaran_greedy=salah[:5],
                              pelanggaran_cpsat=salah_cp[:5])), not salah and not salah_cp


FOLDER = os.path.abspath(sys.argv[1]) if __name__ == "__main__" and len(sys.argv) > 1 else None
SKENARIO = [("S19", s19), ("S20", s20), ("S21", s21), ("S22", s22), ("S23", s23), ("S24", s24), ("S25", s25),
            ("S26", s26), ("S27", s27)]

if __name__ == "__main__":
    import tempfile
    os.chdir(tempfile.mkdtemp(prefix="uji_skenario3_"))
    if FOLDER:
        SKENARIO.append(("S28", s28))
    jumlah_lulus = 0
    for nama, fn in SKENARIO:
        r, lulus = fn()
        salah = periksa(r["req"], r["res"].model_dump())
        lulus = bool(lulus) and not salah
        jumlah_lulus += lulus
        print(f"=== {nama}: {'LULUS' if lulus else 'GAGAL'} | solver={r['status']} ({r['mode']}) | {r['waktu']:.2f} dtk {salah[:5] or ''}")
        for x in sorted(r["jadwal"], key=lambda x: (HARI.index(x["hari"]), x["jam_mulai"])):
            print("    ", fmt(x))
        for x in r["unsched"]:
            print("     TIDAK TERJADWAL:", x["kelas"] or "-", "MK", x["mata_kuliah_id"], "-", x.get("unscheduled_reason"))
        if "per_hari" in r:
            print("    ", r["per_hari"])
    print(f"\nLulus {jumlah_lulus}/{len(SKENARIO)}")
    sys.exit(0 if jumlah_lulus == len(SKENARIO) else 1)
