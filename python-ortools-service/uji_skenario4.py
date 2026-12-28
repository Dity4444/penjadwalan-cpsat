"""
Uji skenario S29–S41: kelas paket dengan MKWU, jadwal terkunci (termasuk pasangan 6 SKS), arus cepat (C13),
dan jenis ruangan Kelas/Lab (C11).

Setiap keluaran diperiksa oleh periksa() dari uji_skenario3 (pemeriksa hard constraint independen).
Skrip TIDAK menulis ke database.

Jalankan:  python uji_skenario4.py
"""
import os
import sys
import tempfile
import app as A
from uji_skenario import mk, dosen, ruang, hanya_hari, run, overlap, fmt, tm, HARI
from uji_skenario3 import periksa, paksa_greedy


def wajib(id, **k):
    return {**mk(id, is_pilihan=0, **k)}


def mkwu(id, **k):
    return {**mk(id, **{"is_pilihan": 0, "tipe": "daring", "sks": 2, **k}), "is_mkwu": 1}


def kunci(mk_id, hari, mulai, selesai, kelas=None, ruangan_id=None):
    return dict(mata_kuliah_id=mk_id, kelas=kelas, hari=hari, jam_mulai=mulai, jam_selesai=selesai, ruangan_id=ruangan_id)


def cari(r, mk_id):
    return next(j for j in r["jadwal"] if j["mata_kuliah_id"] == mk_id)


def s29():
    # Jadwal MKWU terkunci Rabu 07.00-08.40. MK paket semester yang sama hanya bisa Rabu pagi
    # (dosen hanya tersedia Rabu 07.00-12.00), jadi harus mulai setelah 08.40. Dosen MKWU NULL.
    t = [kunci(1, "Rabu", "07:00", "08:40")]
    r = run([mkwu(1), wajib(2)], [dosen(1), dosen(2)], [ruang(1)], hanya_hari(2, ["Rabu"], "07:00", "12:00"),
            {1: [1], 2: [2]}, sesi_terkunci=t)
    a, b = cari(r, 1), cari(r, 2)
    return r, (a["hari"], a["jam_mulai"], a["jam_selesai"], a["dosen_id"]) == ("Rabu", "07:00", "08:40", None) \
        and not overlap(a, b) and b["hari"] == "Rabu"


def s30():
    # Jam mulai terkunci bukan awal slot resmi (07.30) dan sesi terkunci yang melintasi jeda: keduanya dilaporkan.
    t = [kunci(1, "Senin", "07:30", "09:10"), kunci(2, "Senin", "11:10", "12:50")]
    r = run([mkwu(1), mkwu(2)], [dosen(1)], [], [], {}, sesi_terkunci=t)
    alasan = [x.get("unscheduled_reason", "") for x in r["unsched"]]
    return r, len(r["jadwal"]) == 0 and len(alasan) == 2 and all("jadwal terkunci tidak valid" in x for x in alasan)


def s31():
    # Dua jadwal MKWU terkunci untuk kelas paket yang sama saling bentrok: yang kedua dilaporkan, bukan dipaksakan.
    t = [kunci(1, "Kamis", "07:00", "08:40"), kunci(2, "Kamis", "07:50", "09:30")]
    r = run([mkwu(1), mkwu(2)], [dosen(1)], [], [], {}, sesi_terkunci=t)
    return r, [j["mata_kuliah_id"] for j in r["jadwal"]] == [1] and len(r["unsched"]) == 1 \
        and "bentrok dengan jadwal terkunci" in r["unsched"][0]["unscheduled_reason"]


def _arus(semester_arus_cepat):
    # MK paket semester 1 (dosen 1) dan MK pilihan (dosen 2); keduanya hanya bisa Senin 07.00-09.30.
    pilihan = {**mk(2), "semester_arus_cepat": semester_arus_cepat}
    cons = hanya_hari(1, ["Senin"], "07:00", "09:30") + hanya_hari(2, ["Senin"], "07:00", "09:30")
    return run([wajib(1), pilihan], [dosen(1), dosen(2)], [ruang(1), ruang(2)], cons, {1: [1], 2: [2]})


def s32():
    # C13: MK tambahan semester 1 yang hanya punya satu kelas tidak boleh bersamaan dengan paket semester 1
    # -> salah satu dilaporkan.
    # Kontrol: tanpa arus cepat, keduanya boleh bersamaan.
    kontrol, r = _arus(None), _arus(1)
    return r, len(kontrol["jadwal"]) == 2 and len(r["jadwal"]) == 1 and len(r["unsched"]) == 1


def s33():
    # C13 hanya terhadap paket semester yang sama: arus cepat semester 3 boleh bersamaan dengan paket semester 1.
    r = _arus(3)
    return r, len(r["jadwal"]) == 2 and overlap(*r["jadwal"])


def s34():
    # Arus cepat tersebar di SEMUA kelas paket: paket semester 1 punya kelas A dan B pada slot berbeda,
    # sesi arus cepat tidak boleh beririsan dengan keduanya.
    # Semua dosen hanya tersedia Senin 07.00-12.00 (6 slot): satu-satunya cara adalah kelas A dan B
    # berlangsung bersamaan (dosen berbeda) sehingga sesi arus cepat mendapat sisa slot.
    mks = [wajib(1, kelas="A", n=30), wajib(1, kelas="B", n=30), {**mk(2), "semester_arus_cepat": 1}]
    cons = sum((hanya_hari(d, ["Senin"], "07:00", "12:00") for d in (1, 2, 3)), [])
    r = run(mks, [dosen(1), dosen(2), dosen(3)], [ruang(1), ruang(2), ruang(3)], cons, {1: [1], 3: [1], 2: [2]})
    p = cari(r, 2)
    paket = [j for j in r["jadwal"] if j["mata_kuliah_id"] == 1]
    return r, len(r["jadwal"]) == 3 and not any(overlap(p, q) for q in paket)


def s35():
    # Greedy fallback menghormati jadwal terkunci dan C13 (kombinasi S29 dan S32).
    with paksa_greedy():
        a, _ = s29()
        b = _arus(1)
    r = dict(b, jadwal=a["jadwal"] + b["jadwal"], unsched=b["unsched"])
    salah = periksa(a["req"], a["res"].model_dump()) + periksa(b["req"], b["res"].model_dump())
    r["per_hari"] = dict(greedy_s29=[fmt(j) for j in a["jadwal"]], greedy_c13_terjadwal=len(b["jadwal"]), pelanggaran=salah)
    ok_a = cari(a, 1)["jam_mulai"] == "07:00" and not overlap(cari(a, 1), cari(a, 2))
    return r, ok_a and len(b["jadwal"]) == 1 and len(b["unsched"]) == 1 and not salah


def s36():
    # MKWU yang punya pemetaan dosen tetap tanpa dosen (ditentukan universitas) dan tidak dihitung ke batas SKS:
    # dosen 1 (batas 3 SKS) tetap bisa mengampu MK prodi 3 SKS.
    r = run([mkwu(1, sks=3), wajib(2)], [dosen(1, max_sks=3)], [ruang(1)], [], {1: [1, 2]})
    return r, cari(r, 1)["dosen_id"] is None and cari(r, 2)["dosen_id"] == 1 and not overlap(cari(r, 1), cari(r, 2))


def _pasangan_terkunci(sesi, max_sks=24):
    # MK 1 (6 SKS) salah satu sesinya terkunci Senin 07.00-09.30; MK 2 (3 SKS) diampu dosen yang sama.
    t = [kunci(1, "Senin", "07:00", "09:30", kelas=f"Sesi {sesi}", ruangan_id=1)]
    return run([wajib(1, sks=6), wajib(2)], [dosen(1, max_sks=max_sks), dosen(2)], [ruang(1)], [],
               {1: [1, 2], 2: [1]}, sesi_terkunci=t)


def s37():
    # Greedy, MK 6 SKS dengan satu sesi terkunci: sesi lainnya tetap dijadwalkan di hari lain dengan dosen sama.
    with paksa_greedy():
        hasil = [_pasangan_terkunci(1), _pasangan_terkunci(2)]
    salah = [x for r in hasil for x in periksa(r["req"], r["res"].model_dump())]
    return dict(hasil[0], per_hari=dict(kunci_sesi_2=[fmt(j) for j in hasil[1]["jadwal"]], pelanggaran=salah)), \
        all(len(r["jadwal"]) == 3 and not r["unsched"] for r in hasil) and not salah


def s38():
    # Greedy, C6: SKS MK 6 SKS yang satu sesinya terkunci dihitung tepat satu kali (6, bukan 0 atau 12).
    # Batas 6 -> MK 2 dilaporkan; batas 9 -> semua terjadwal.
    with paksa_greedy():
        r, kontrol = _pasangan_terkunci(1, max_sks=6), _pasangan_terkunci(1, max_sks=9)
    salah = periksa(kontrol["req"], kontrol["res"].model_dump())
    return r, [x["mata_kuliah_id"] for x in r["unsched"]] == [2] and len(r["jadwal"]) == 2 \
        and len(kontrol["jadwal"]) == 3 and not salah


def _dua_mode(*arg, **opsi):
    """Jalankan kasus yang sama di CP-SAT dan greedy."""
    cp = run(*arg, **opsi)
    with paksa_greedy():
        return cp, run(*arg, **opsi)


def s39():
    # MK Kelas tidak boleh dipindah ke Lab walaupun hanya Lab yang kosong atau cukup besar: dilaporkan gagal.
    hasil = _dua_mode([mk(1, n=30), mk(2, n=30, tipe_ruangan="Lab")], [dosen(1)], [ruang(1, 60, "Lab"), ruang(2, 20)], [], {1: [1, 2]})
    return hasil[0], all([j["mata_kuliah_id"] for j in r["jadwal"]] == [2] and len(r["unsched"]) == 1
                         and "ruang kelas" in r["unsched"][0]["unscheduled_reason"] for r in hasil)


def s40():
    # Ruangan khusus dosen hanya dipakai jika jenisnya sesuai. Dosen memilih Lab (1) dan Kelas (2):
    # MK Kelas -> 2, MK Lab -> 1. Dosen 2 hanya memilih Lab: MK Kelas-nya tetap di ruang kelas.
    d1, d2 = {**dosen(1), "ruangan_ids": [1, 2]}, {**dosen(2), "ruangan_ids": [1]}
    hasil = _dua_mode([mk(1), mk(2, tipe_ruangan="Lab"), mk(3)], [d1, d2],
                      [ruang(1, 40, "Lab"), ruang(2), ruang(3), ruang(4, 40, "Lab")], [], {1: [1, 2], 2: [3]})
    return hasil[0], all(cari(r, 1)["ruangan_id"] == 2 and cari(r, 2)["ruangan_id"] == 1 and cari(r, 3)["ruangan_id"] in (2, 3)
                         for r in hasil)


def s41():
    # Jadwal terkunci dengan jenis ruangan yang salah dilaporkan, bukan diterima. MK 2 dengan jenis benar tetap terkunci.
    t = [kunci(1, "Senin", "07:00", "08:40", ruangan_id=1), kunci(2, "Rabu", "07:00", "08:40", ruangan_id=2)]
    hasil = _dua_mode([mkwu(1, tipe="luring"), mkwu(2, tipe="luring")], [dosen(1)], [ruang(1, 40, "Lab"), ruang(2)], [], {},
                      sesi_terkunci=t)
    return hasil[0], all([j["mata_kuliah_id"] for j in r["jadwal"]] == [2] and "bertipe Lab" in r["unsched"][0]["unscheduled_reason"]
                         for r in hasil)


SKENARIO = [("S29", s29), ("S30", s30), ("S31", s31), ("S32", s32), ("S33", s33), ("S34", s34), ("S35", s35), ("S36", s36),
            ("S37", s37), ("S38", s38), ("S39", s39), ("S40", s40), ("S41", s41)]

if __name__ == "__main__":
    os.chdir(tempfile.mkdtemp(prefix="uji_skenario4_"))
    jumlah_lulus = 0
    for nama, fn in SKENARIO:
        r, lulus = fn()
        salah = periksa(r["req"], r["res"].model_dump())
        lulus = bool(lulus) and not salah
        jumlah_lulus += lulus
        print(f"=== {nama}: {'LULUS' if lulus else 'GAGAL'} | solver={r['status']} ({r['mode']}) | {r['waktu']:.2f} dtk {salah[:5] or ''}")
        for x in sorted(r["jadwal"], key=lambda x: (HARI.index(x["hari"]), x["jam_mulai"])):
            print("    ", f'MK{x["mata_kuliah_id"]}', fmt(x))
        for x in r["unsched"]:
            print("     TIDAK TERJADWAL:", x["kelas"] or "-", "MK", x["mata_kuliah_id"], "-", x.get("unscheduled_reason"))
        if "per_hari" in r:
            print("    ", r["per_hari"])
    print(f"\nLulus {jumlah_lulus}/{len(SKENARIO)}")
    sys.exit(0 if jumlah_lulus == len(SKENARIO) else 1)
