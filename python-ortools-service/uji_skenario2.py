"""
Uji skenario lanjutan S11–S18: kondisi batas dan kombinasi hard constraint.

Memakai pembuat data dan fungsi run() dari uji_skenario.py. Skrip TIDAK menulis
ke database. Jalankan:  python uji_skenario2.py
"""
from uji_skenario import mk, dosen, ruang, blok, hanya_hari, run, overlap, fmt, tm, HARI


def s11():
    # Batas kapasitas C11: n=40 di ruang 40 boleh, n=41 tidak boleh (kelas harus muat penuh).
    a = run([mk(1, n=40)], [dosen(1)], [ruang(1, 40)], [], {1: [1]})
    b = run([mk(2, n=41)], [dosen(1)], [ruang(1, 40), ruang(2, 80)], [], {1: [2]})
    lulus = (len(a["jadwal"]) == 1 and a["jadwal"][0]["ruangan_id"] == 1
             and len(b["jadwal"]) == 1 and b["jadwal"][0]["ruangan_id"] == 2)
    b["jadwal"] = a["jadwal"] + b["jadwal"]
    b["waktu"] += a["waktu"]
    return b, lulus


def s12():
    # Tidak ada ruang yang memenuhi kapasitas (n=100): sesi dilaporkan tidak terjadwal,
    # tidak dipaksakan ke ruang terbesar.
    r = run([mk(1, n=100)], [dosen(1)], [ruang(1, 30), ruang(2, 50), ruang(3, 60), ruang(4, 70)], [], {1: [1]})
    lulus = not r["jadwal"] and len(r["unsched"]) == 1 and "ruang kelas" in r["unsched"][0]["unscheduled_reason"]
    return r, lulus


def s13():
    # Praktikum 60 mhs, lab terbesar 40 (tidak cukup): sesi dilaporkan tidak terjadwal,
    # tidak dipindahkan ke ruang kelas biasa (id 2).
    r = run([mk(1, n=60, tipe_ruangan="Lab", nama="Praktikum Jaringan")], [dosen(1)],
            [ruang(1, 40, "Lab"), ruang(2, 60, "Kelas")], [], {1: [1]})
    lulus = not r["jadwal"] and len(r["unsched"]) == 1 and "laboratorium" in r["unsched"][0]["unscheduled_reason"]
    return r, lulus


def s14():
    # Batas C6 tepat pada maksimum + MK 6 SKS dihitung sekali:
    # dosen max 6 SKS mengampu satu MK 6 SKS (dua sesi 3 SKS). Jika dihitung dua kali (12)
    # model infeasible; seharusnya kedua sesi terjadwal dengan dosen yang sama.
    r = run([mk(1, sks=6, kelas="A")], [dosen(1, max_sks=6)], [ruang(1), ruang(2)], [], {1: [1]})
    j = r["jadwal"]
    lulus = (r["status"] in ("OPTIMAL", "FEASIBLE") and len(j) == 2
             and all(x["dosen_id"] == 1 for x in j) and j[0]["hari"] != j[1]["hari"])
    return r, lulus


def s15():
    # Batas SKS per semester (C6) berbeda untuk tiap dosen: dosen 1 maksimal 6 SKS, dosen 2 maksimal 12 SKS.
    # Enam MK 3 SKS (18 SKS) dapat diampu keduanya, sehingga pembagiannya harus tepat 6 dan 12.
    r = run([mk(i) for i in range(1, 7)], [dosen(1, max_sks=6), dosen(2, max_sks=12)], [ruang(1), ruang(2)], [],
            {1: list(range(1, 7)), 2: list(range(1, 7))})
    sks = {d: 3 * sum(x["dosen_id"] == d for x in r["jadwal"]) for d in (1, 2)}
    lulus = r["status"] in ("OPTIMAL", "FEASIBLE") and sks == {1: 6, 2: 12}
    r["per_hari"] = {"sks_dosen_1": sks[1], "sks_dosen_2": sks[2]}
    return r, lulus


def s16():
    # Kombinasi C4 + C5 + C8: dosen hanya tersedia Senin dan Rabu, mengampu satu MK 6 SKS
    # dan dua MK 3 SKS (total 12 SKS dalam dua hari). Sesi 6 SKS harus di hari berbeda,
    # dosen sama, dan tidak di luar Senin/Rabu.
    cons = hanya_hari(1, ["Senin", "Rabu"])
    r = run([mk(1, sks=6, kelas="A"), mk(2), mk(3)], [dosen(1)], [ruang(1), ruang(2)], cons, {1: [1, 2, 3]})
    j = r["jadwal"]
    sesi = [x for x in j if x["mata_kuliah_id"] == 1]
    per_hari = {}
    for x in j:
        per_hari[x["hari"]] = per_hari.get(x["hari"], 0) + 3
    lulus = (len(j) == 4 and len(sesi) == 2 and sesi[0]["hari"] != sesi[1]["hari"]
             and sesi[0]["dosen_id"] == sesi[1]["dosen_id"] == 1
             and all(x["hari"] in ("Senin", "Rabu") for x in j))
    r["per_hari"] = per_hari
    return r, lulus


def s17():
    # Dosen 2 berhalangan sepanjang minggu (C8): MK 2 tidak memiliki kandidat sama sekali
    # sehingga dilaporkan tidak terjadwal, sedangkan MK 1 tetap dijadwalkan oleh CP-SAT.
    cons = [blok(2, h, "07:00", "18:00") for h in HARI]
    r = run([mk(1), mk(2)], [dosen(1), dosen(2)], [ruang(1), ruang(2)], cons, {1: [1], 2: [2]})
    lulus = (r["status"] in ("OPTIMAL", "FEASIBLE") and len(r["jadwal"]) == 1
             and r["jadwal"][0]["mata_kuliah_id"] == 1
             and len(r["unsched"]) == 1 and r["unsched"][0]["mata_kuliah_id"] == 2 and r["res"].status == "PARTIAL")
    return r, lulus


def s18():
    # Kejenuhan ruang: satu ruang hanya menampung 14 sesi 3 SKS per minggu
    # (Senin, Rabu, Kamis 4 sesi/hari; Jumat 2 sesi). Diberikan 15 MK luring dengan dosen berbeda:
    # CP-SAT INFEASIBLE -> greedy fallback menempatkan 14 sesi tanpa bentrok ruang dan
    # melaporkan 1 sesi tidak terjadwal. Kontrol: 14 MK harus OPTIMAL seluruhnya.
    def bangun(n):
        return run([mk(i) for i in range(1, n + 1)], [dosen(i) for i in range(1, n + 1)], [ruang(1)], [],
                   {i: [i] for i in range(1, n + 1)})
    kontrol = bangun(14)
    r = bangun(15)
    j = r["jadwal"]
    lulus = (kontrol["status"] == "OPTIMAL" and len(kontrol["jadwal"]) == 14
             and r["mode"] == "greedy fallback" and len(j) == 14 and len(r["unsched"]) == 1
             and not any(overlap(a, b) for i, a in enumerate(j) for b in j[i + 1:]))
    r["per_hari"] = {"kontrol_14_status": kontrol["status"], "kontrol_14_terjadwal": len(kontrol["jadwal"])}
    return r, lulus


SKENARIO = [("S11", s11), ("S12", s12), ("S13", s13), ("S14", s14),
            ("S15", s15), ("S16", s16), ("S17", s17), ("S18", s18)]

if __name__ == "__main__":
    import os, tempfile
    os.chdir(tempfile.mkdtemp(prefix="uji_skenario2_"))
    jumlah_lulus = 0
    for nama, fn in SKENARIO:
        r, lulus = fn()
        jumlah_lulus += lulus
        print(f"=== {nama}: {'LULUS' if lulus else 'GAGAL'} | solver={r['status']} ({r['mode']}) | {r['waktu']:.2f} dtk")
        for x in sorted(r["jadwal"], key=lambda x: (HARI.index(x["hari"]), x["jam_mulai"])):
            print("    ", fmt(x))
        for x in r["unsched"]:
            print("     TIDAK TERJADWAL:", x["kelas"] or "-", "MK", x["mata_kuliah_id"], "-", x.get("unscheduled_reason"))
        if "per_hari" in r:
            print("     per_hari =", r["per_hari"])
        if r["res"].message:
            print("     pesan:", r["res"].message)
    print(f"\nLulus {jumlah_lulus}/{len(SKENARIO)} ({jumlah_lulus / len(SKENARIO) * 100:.0f}%)")
