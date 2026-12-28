"""
Uji skenario S42–S62: kelompok mahasiswa (angkatan, kelas paket), pola pertemuan, kuota kelas,
kelas alternatif MK tambahan (C13), dan jadwal terkunci.

Tiap kasus dijalankan di CP-SAT DAN greedy fallback, lalu diperiksa oleh periksa() dari uji_skenario3
(pemeriksa hard constraint independen). Skrip TIDAK menulis ke database.

Jalankan:  python uji_skenario5.py
"""
import os
import sys
import tempfile
import app as A
from uji_skenario import mk, dosen, ruang, blok, hanya_hari, run, overlap, fmt, tm, HARI
from uji_skenario3 import periksa, paksa_greedy
from uji_skenario4 import kunci, mkwu


def kasus(*arg, **opsi):
    """Jalankan kasus yang sama di CP-SAT dan greedy fallback."""
    cp = run(*arg, **opsi)
    with paksa_greedy():
        return [cp, run(*arg, **opsi)]


def wajib(id, semester=1, **k):
    lain = {x: k.pop(x) for x in ("pola_pertemuan", "pertemuan_hari_berbeda", "kuota") if x in k}
    return {**mk(id, is_pilihan=0, **k), "semester": semester, **lain}


def tambahan(id, semester, **k):
    return {**mk(id, **k), "semester": 0, "semester_arus_cepat": semester}


def senin_pagi(*dosen_ids, selesai="09:30"):
    return sum((hanya_hari(d, ["Senin"], "07:00", selesai) for d in dosen_ids), [])


def durasi(j):
    return (tm(j["jam_selesai"]) - tm(j["jam_mulai"])) // 50


def bersambung(r):
    """Sesi 1 dan 2 di hari Senin: sesi 2 langsung dimulai saat sesi 1 selesai, di ruang yang sama."""
    a, b = sorted(r["jadwal"], key=lambda j: j["kelas"])
    return (a["hari"], a["jam_selesai"], a["ruangan_id"]) == ("Senin", b["jam_mulai"], b["ruangan_id"]) and b["hari"] == "Senin"


def s42():
    # Kelas A dua MK paket yang sama hanya bisa Senin 07.00-09.30 -> salah satu dilaporkan.
    # Kelas A dan kelas B adalah kelompok berbeda -> boleh bersamaan.
    sama = kasus([wajib(1, kelas="A"), wajib(1, kelas="B"), wajib(2, kelas="A"), wajib(2, kelas="B")],
                 [dosen(i) for i in (1, 2, 3, 4)], [ruang(i) for i in (1, 2, 3, 4)], senin_pagi(1, 2, 3, 4), {1: [1], 2: [1], 3: [2], 4: [2]})
    return sama, all(len(r["jadwal"]) == 2 and len(r["unsched"]) == 2 and
                     {j["kelas"] for j in r["jadwal"]} == {"A", "B"} for r in sama)


def s45():
    # Identitas kelompok: angkatan (dari tahun ajaran dan semester) dan kelas paket.
    mks = [A.MataKuliah(**m) for m in [wajib(1, kelas="A"), wajib(1, kelas="B"), wajib(2, semester=3)]]
    label = [k["label"] for k in A.kelompok_paket_berlabel(mks, "2026/2027", "Ganjil")]
    r = run([mk(1)], [dosen(1)], [ruang(1)], [], {1: [1]})
    r["per_hari"] = label
    return [r], label == ["Angkatan 2026 kelompok A", "Angkatan 2026 kelompok B", "Angkatan 2025 kelompok A"]


def s46():
    # Jumlah mahasiswa dua MK paket berbeda (190 dan 60) tetapi jumlah kelasnya sama: kelas A hanya beririsan dengan kelas A.
    mks = [A.MataKuliah(**m) for m in [wajib(i, kelas=k, n=n) for i, n in ((1, 38), (2, 12)) for k in "ABCDE"]]
    grup = sorted(map(sorted, A.bangun_kelompok_paket(mks)))
    r = run([mk(1)], [dosen(1)], [ruang(1)], [], {1: [1]})
    return [r], grup == [[i, i + 5] for i in range(5)]


def s47():
    # Pola 2+2 (Pemikiran Desain), 3+3 (Fundamen Matematika), 3+2 (Algoritma dan Struktur Data).
    mks = [wajib(1, sks=4, pola_pertemuan="2+2"), wajib(2, sks=6), wajib(3, sks=5, pola_pertemuan="3+2")]
    hasil = kasus(mks, [dosen(1), dosen(2)], [ruang(1), ruang(2)], [], {1: [1, 2, 3], 2: [1, 2, 3]})

    def benar(r):
        per_mk = {i: sorted((j for j in r["jadwal"] if j["mata_kuliah_id"] == i), key=lambda j: j["kelas"]) for i in (1, 2, 3)}
        return ([[durasi(j) for j in per_mk[i]] for i in (1, 2, 3)] == [[2, 2], [3, 3], [3, 2]]
                and all(len({j["dosen_id"] for j in p}) == 1 for p in per_mk.values())
                and len({j["hari"] for j in per_mk[2]}) == 2  # 6 SKS: diutamakan hari berbeda; lainnya diperiksa periksa()
                and [j["sks_pertemuan"] for j in per_mk[3]] == [3, 2] and [j["pertemuan"] for j in per_mk[3]] == [1, 2])
    return hasil, all(benar(r) for r in hasil)


def s48():
    # Hari berbeda vs boleh sama. Dosen hanya tersedia Senin: pola 2+2 dengan hari berbeda dilaporkan,
    # sedangkan yang boleh di hari sama terjadwal langsung berurutan.
    arg = lambda beda: ([wajib(1, sks=4, pola_pertemuan="2+2", pertemuan_hari_berbeda=beda)], [dosen(1)], [ruang(1), ruang(2)],
                        hanya_hari(1, ["Senin"]), {1: [1]})
    beda, sama = kasus(*arg(1)), kasus(*arg(0))
    return beda + sama, all(len(r["unsched"]) == 2 for r in beda) and all(
        len(r["jadwal"]) == 2 and bersambung(r) for r in sama)


def s49():
    # Tanpa dosen (dosen belum ditugaskan), pertemuan yang boleh di hari sama tetap tidak boleh bersamaan.
    hasil = kasus([{**mk(1, sks=6), "pola_pertemuan": "2+2+2", "pertemuan_hari_berbeda": 0}], [dosen(1)], [ruang(i) for i in (1, 2, 3)], [], {})
    return hasil, all(len(r["jadwal"]) == 3 and not any(overlap(a, b) for i, a in enumerate(r["jadwal"]) for b in r["jadwal"][i + 1:])
                      for r in hasil)


def s50():
    # C6 menghitung SKS mata kuliah satu kali, bukan per pertemuan: batas 9 SKS memuat 5 SKS (3+2) dan 4 SKS (2+2), batas 8 tidak.
    arg = lambda m: ([wajib(1, sks=5, pola_pertemuan="3+2"), wajib(2, sks=4, pola_pertemuan="2+2")], [dosen(1, max_sks=m)], [ruang(1)], [], {1: [1, 2]})
    cukup, kurang = kasus(*arg(9)), kasus(*arg(8))
    return cukup + kurang, all(len(r["jadwal"]) == 4 for r in cukup) and all(len(r["unsched"]) == 2 for r in kurang)


def s51():
    # Pola yang jumlahnya tidak sama dengan SKS ditolak.
    ditolak = []
    for pola in ("3+3", "2+x", "0+5", ""):
        try:
            A.MataKuliah(**wajib(1, sks=5, pola_pertemuan=pola))
            ditolak.append(False)
        except ValueError:
            ditolak.append(True)
    r = run([mk(1)], [dosen(1)], [ruang(1)], [], {1: [1]})
    return [r], ditolak == [True, True, True, False]  # kosong = pola bawaan


def s52():
    # Kuota 50 dengan 35 mahasiswa: ruang 40 tidak boleh dipakai walaupun mahasiswanya muat; tanpa kuota boleh.
    arg = lambda kuota, kap: ([wajib(1, n=35, kuota=kuota)], [dosen(1)], [ruang(1, 40)] + ([ruang(2, 50)] if kap else []), [], {1: [1]})
    dengan, tanpa, gagal = kasus(*arg(50, True)), kasus(*arg(None, True)), kasus(*arg(50, False))
    return dengan + tanpa + gagal, (all(r["jadwal"][0]["ruangan_id"] == 2 and r["jadwal"][0]["kuota"] == 50 for r in dengan)
                                    and all(len(r["jadwal"]) == 1 for r in tanpa)
                                    and all("menampung 50" in r["unsched"][0]["unscheduled_reason"] for r in gagal))


def s53():
    # C13 kelas alternatif: paket semester 1 kelas A dan B serta MK tambahan kelas A dan B, semua hanya Senin 07.00-12.00.
    # Semua tetap terjadwal karena tiap kelompok cukup punya satu kelas alternatif. Dengan satu kelas saja dan paket
    # yang memenuhi seluruh waktu, MK tambahan tidak punya alternatif sehingga ada yang dilaporkan.
    mks = [wajib(1, kelas="A"), wajib(1, kelas="B"), tambahan(2, 1, kelas="A"), tambahan(2, 1, kelas="B")]
    d = [dosen(i) for i in (1, 2, 3, 4)]
    cons = (hanya_hari(1, ["Senin"], "07:00", "09:30") + hanya_hari(2, ["Senin"], "09:30", "12:00")
            + hanya_hari(3, ["Senin"], "07:00", "12:00"))
    dua = kasus(mks, d, [ruang(i) for i in (1, 2, 3, 4)], cons, {1: [1], 2: [1], 3: [2]})
    satu = kasus(mks[:3], d, [ruang(i) for i in (1, 2, 3, 4)], cons, {1: [1], 2: [1], 3: [2]})
    return dua + satu, all(len(r["jadwal"]) == 4 for r in dua) and all(len(r["unsched"]) == 1 for r in satu)


def s55():
    # Jadwal terkunci tetap memenuhi hard constraint: ruang terlalu kecil, dosen berhalangan, dan dua pertemuan
    # satu kelas di hari yang sama dilaporkan; yang sah (MK 4, pola 2+2) dipertahankan persis.
    t = [kunci(1, "Senin", "07:00", "08:40", ruangan_id=1), kunci(2, "Senin", "07:00", "09:30", ruangan_id=2),
         kunci(3, "Rabu", "07:00", "08:40", kelas="Sesi 1"), kunci(3, "Rabu", "12:30", "14:10", kelas="Sesi 2"),
         kunci(4, "Kamis", "07:00", "08:40", kelas="Sesi 1"), kunci(4, "Jumat", "07:00", "08:40", kelas="Sesi 2")]
    pola = {"pola_pertemuan": "2+2"}
    mks = [mkwu(1, tipe="luring", n=40), mk(2), {**mkwu(3, sks=4), **pola, "pertemuan_hari_berbeda": 1}, {**mkwu(4, sks=4), **pola}]
    hasil = kasus(mks, [dosen(1)], [ruang(1, 20), ruang(2)], hanya_hari(1, ["Kamis"]), {1: [2]}, sesi_terkunci=t)
    return hasil, all(sorted((j["mata_kuliah_id"], j["kelas"]) for j in r["jadwal"]) == [(3, "Sesi 1"), (4, "Sesi 1"), (4, "Sesi 2")]
                      for r in hasil)


def s56():
    # Aturan bawaan tanpa pengaturan pengguna, dosen hanya tersedia Senin: 2+2 dan 3+2 terjadwal bersambung,
    # sedangkan MK 6 SKS (3+3) yang oleh pengguna diwajibkan di hari berbeda dilaporkan.
    arg = lambda sks, pola, beda=None: ([wajib(1, sks=sks, pola_pertemuan=pola, pertemuan_hari_berbeda=beda)], [dosen(1)], [ruang(1), ruang(2)], hanya_hari(1, ["Senin"]), {1: [1]})
    empat, lima, enam = kasus(*arg(4, "2+2")), kasus(*arg(5, None)), kasus(*arg(6, None, 1))
    return empat + lima + enam, (all(len(r["jadwal"]) == 2 and bersambung(r) for r in empat + lima)
                                 and all(len(r["unsched"]) == 2 for r in enam))


def s57():
    # Satu hari tetapi tidak bisa bersambung: dosen hanya tersedia Senin 07.00-08.40 dan 15.30-17.10 -> dilaporkan.
    # Bila tersedia juga di hari Rabu, kedua pertemuan boleh di hari berbeda.
    senin = hanya_hari(1, ["Senin", "Rabu"], "07:00", "17:10")
    tengah = [blok(1, "Senin", "08:40", "15:30")]
    arg = lambda cons: ([wajib(1, sks=4, pola_pertemuan="2+2")], [dosen(1)], [ruang(1)], cons, {1: [1]})
    satu = kasus(*arg(senin + tengah + [blok(1, "Rabu", "07:00", "18:00")]))
    dua = kasus(*arg(senin + tengah + [blok(1, "Rabu", "08:40", "18:00")]))
    return satu + dua, all(len(r["unsched"]) == 2 for r in satu) and all({j["hari"] for j in r["jadwal"]} == {"Senin", "Rabu"} for r in dua)


def s58():
    # Jeda istirahat memutus kesinambungan: dosen hanya tersedia Senin 10.20-14.10 (jeda 12.00-12.30) -> dilaporkan.
    hasil = kasus([wajib(1, sks=4, pola_pertemuan="2+2")], [dosen(1)], [ruang(1)], hanya_hari(1, ["Senin"], "10:20", "14:10"), {1: [1]})
    return hasil, all(len(r["unsched"]) == 2 for r in hasil)


def s59():
    # Ruang harus sama: tiap ruang hanya kosong untuk satu pertemuan pada Senin 07.00-10.20 -> tidak boleh pindah ruang.
    t = [kunci(2, "Senin", "07:00", "08:40", ruangan_id=1), kunci(3, "Senin", "08:40", "10:20", ruangan_id=2)]
    mks = [mk(1, sks=4), mkwu(2, sks=2, tipe="luring"), mkwu(3, sks=2, tipe="luring")]
    mks[0]["pola_pertemuan"] = "2+2"
    arg = lambda ruangan: (mks, [dosen(1)], ruangan, hanya_hari(1, ["Senin"], "07:00", "10:20"), {1: [1]})
    dua = kasus(*arg([ruang(1), ruang(2)]), sesi_terkunci=t)
    tiga = kasus(*arg([ruang(1), ruang(2), ruang(3)]), sesi_terkunci=t)
    return dua + tiga, (all(sum(j["mata_kuliah_id"] == 1 for j in r["unsched"]) == 2 for r in dua)
                        and all([j["ruangan_id"] for j in r["jadwal"] if j["mata_kuliah_id"] == 1] == [3, 3] for r in tiga))


def s60():
    # Sesi 1 terkunci Senin 07.00-08.40, dosen hanya tersedia Senin: sesi 2 harus langsung menyusul pukul 08.40 di ruang sama.
    hasil = kasus([{**mk(1, sks=4), "pola_pertemuan": "2+2"}], [dosen(1)], [ruang(1), ruang(2)], hanya_hari(1, ["Senin"]), {1: [1]},
                  sesi_terkunci=[kunci(1, "Senin", "07:00", "08:40", kelas="Sesi 1", ruangan_id=2)])
    return hasil, all(len(r["jadwal"]) == 2 and bersambung(r) for r in hasil)


def s61():
    # MK 6 SKS diutamakan di hari berbeda. Dosen hanya tersedia Senin: kedua sesi tetap terjadwal, bersambung di hari itu.
    hasil = kasus([wajib(1, sks=6)], [dosen(1)], [ruang(1), ruang(2)], hanya_hari(1, ["Senin"]), {1: [1]})
    return hasil, (all(len(r["jadwal"]) == 2 and bersambung(r) for r in hasil)
                   and hasil[0]["res"].solver["enam_sks_satu_hari"] == ["T1"])


def s62():
    # Bila hari lain tersedia, MK 6 SKS ditempatkan di hari berbeda walaupun hari mengajar dosen bertambah (penalti -400).
    # MK 4 SKS (2+2) pada kondisi yang sama dikumpulkan CP-SAT di satu hari.
    arg = lambda sks, pola: ([wajib(1, sks=sks, pola_pertemuan=pola)], [dosen(1)], [ruang(1)], hanya_hari(1, ["Senin", "Rabu"]), {1: [1]})
    enam, empat = kasus(*arg(6, None)), kasus(*arg(4, "2+2"))
    hari = lambda r: len({j["hari"] for j in r["jadwal"]})
    return enam + empat, all(hari(r) == 2 for r in enam) and all(hari(r) == 1 for r in empat)


def s63():
    # Preferensi waktu (soft): dosen 1 memilih Sore, dosen 2 Pagi 1 + Siang, dosen 3 fleksibel.
    # Semua kelas terjadwal di dalam rentang pilihan dosennya dan tidak ada yang tercatat di luar preferensi.
    d = [{**dosen(1), "preferensi_waktu": "sore"}, {**dosen(2), "preferensi_waktu": "pagi1,siang"}, dosen(3)]
    mks = [wajib(1), wajib(2, semester=3), wajib(3, sks=2, semester=5), wajib(4, semester=7)]
    hasil = kasus(mks, d, [ruang(1), ruang(2)], [], {1: [1], 2: [2, 3], 3: [4]})

    def benar(r):
        jam = {j["mata_kuliah_id"]: (A.time_to_minutes(j["jam_mulai"]), A.time_to_minutes(j["jam_selesai"])) for j in r["jadwal"]}
        return (len(r["jadwal"]) == 4 and jam[1][0] >= A.time_to_minutes("15:30")
                and all(A.sesuai_preferensi(A.Dosen(**d[1]), *jam[i]) for i in (2, 3))
                and r["res"].solver["sesi_di_luar_preferensi_waktu"] == []
                and r["res"].solver["sesi_dengan_preferensi_waktu"] == 3)
    return hasil, all(benar(r) for r in hasil)


def s64():
    # Preferensi tidak dapat dipenuhi: dosen memilih Sore tetapi berhalangan setiap sore (hard constraint C8).
    # Kelas tetap terjadwal di luar preferensi dan dilaporkan di sesi_di_luar_preferensi_waktu.
    d = [{**dosen(1), "preferensi_waktu": "sore"}]
    hasil = kasus([wajib(1)], d, [ruang(1)], hanya_hari(1, HARI, "07:00", "15:00"), {1: [1]})
    return hasil, all(len(r["jadwal"]) == 1 and len(r["res"].solver["sesi_di_luar_preferensi_waktu"]) == 1 for r in hasil)


def s65():
    # Preferensi dicentang semua = fleksibel; satu sesi melintasi dua rentang pilihan (Pagi 1 + Pagi 2) tetap sesuai.
    dua = A.Dosen(**{**dosen(1), "preferensi_waktu": "pagi1,pagi2"})
    satu = A.Dosen(**{**dosen(1), "preferensi_waktu": "pagi1"})
    m = A.time_to_minutes
    cek = [A.sesuai_preferensi(dua, m("08:40"), m("11:10")), not A.sesuai_preferensi(satu, m("08:40"), m("11:10")),
           A.sesuai_preferensi(A.Dosen(**dosen(1)), m("17:10"), m("18:00")),
           not A.sesuai_preferensi(satu, m("12:30"), m("13:20"))]
    r = run([mk(1)], [dosen(1)], [ruang(1)], [], {1: [1]})
    return [r], all(cek)


SKENARIO = [(f.__name__.upper(), f) for f in (s42, s45, s46, s47, s48, s49, s50, s51, s52, s53, s55,
                                              s56, s57, s58, s59, s60, s61, s62, s63, s64, s65)]

if __name__ == "__main__":
    os.chdir(tempfile.mkdtemp(prefix="uji_skenario5_"))
    jumlah_lulus = 0
    for nama, fn in SKENARIO:
        hasil, lulus = fn()
        salah = [x for r in hasil for x in periksa(r["req"], r["res"].model_dump())]
        lulus = bool(lulus) and not salah
        jumlah_lulus += lulus
        print(f"=== {nama}: {'LULUS' if lulus else 'GAGAL'} {salah[:5] or ''}")
        for r in hasil:
            print(f"   [{r['status']} ({r['mode']}), {r['waktu']:.2f} dtk]")
            for x in sorted(r["jadwal"], key=lambda x: (HARI.index(x["hari"]), x["jam_mulai"])):
                print(f'      MK{x["mata_kuliah_id"]}', fmt(x))
            for x in r["unsched"]:
                print(f'      TIDAK TERJADWAL: MK{x["mata_kuliah_id"]} {x["kelas"] or "-"} -', x.get("unscheduled_reason"))
            if "per_hari" in r:
                print("     ", r["per_hari"])
    print(f"\nLulus {jumlah_lulus}/{len(SKENARIO)}")
    sys.exit(0 if jumlah_lulus == len(SKENARIO) else 1)
