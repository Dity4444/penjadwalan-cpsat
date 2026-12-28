"""
Uji endpoint /rencana-perubahan: cek rencana pindah satu sesi dan daftar slot sah.

R1-R10 menguji tiap hard constraint satu per satu, R11 menguji catatan soft constraint,
R12 memeriksa konsistensi: setiap slot di daftar slot sah lolos cek rencana, dan setiap kombinasi
hari/jam/ruangan yang tidak ada di daftar ditolak cek rencana. Skrip TIDAK menulis ke database.

Jalankan:  python uji_rencana_perubahan.py
"""
import sys
import app as A


def sesi(id, mk, hari, mulai, selesai, ruang=1, dosen=1, kelas=None, **k):
    dasar = dict(id=id, mata_kuliah_id=mk, kode=f"T{mk}", nama=f"MK{mk}", kelas=kelas, dosen_id=dosen,
                 ruangan_id=ruang, hari=hari, jam_mulai=mulai, jam_selesai=selesai, tipe="luring",
                 tipe_ruangan="Kelas", semester=1, is_pilihan=1, sks_mk=3, jumlah_mahasiswa=30)
    return {**dasar, **k}


def dosen(id, **k):
    return {"id": id, "nama": f"Dosen {id}", "id_dosen": f"D{id}", "max_sks": 24, **k}


def ruang(id, kap=40, tipe="Kelas", aktif=1):
    return {"id": id, "nama": f"R{id}", "kode": f"R{id}", "kapasitas": kap, "tipe": tipe, "is_aktif": aktif}


def minta(jadwal, sesi_id, rencana=None, dosens=None, ruangs=None, constraints=None):
    req = A.RencanaRequest(sesi_id=sesi_id, rencana=rencana, jadwal=jadwal,
                           dosen=dosens or [dosen(1), dosen(2)], ruangan=ruangs or [ruang(1), ruang(2)],
                           constraints=constraints or [])
    return A.rencana_perubahan(req)


def cek(jadwal, sesi_id, hari, jam, ruang_id=1, **k):
    return minta(jadwal, sesi_id, {"hari": hari, "jam_mulai": jam, "ruangan_id": ruang_id}, **k)["cek"]


def berisi(cek_hasil, teks):
    return any(teks in p for p in cek_hasil["pelanggaran"])


DASAR = [sesi(1, 1, "Senin", "07:00", "09:30"), sesi(2, 2, "Senin", "09:30", "12:00", ruang=2, dosen=2)]


def r1():
    # Pindah ke slot kosong: sah, jam selesai mengikuti durasi 3 slot
    c = cek(DASAR, 1, "Rabu", "07:00")
    return c, c["sah"] and c["jam_selesai"] == "09:30"


def r2():
    # Dosen 1 sudah mengajar MK3 di Rabu 07.00 (ruang lain) -> C2
    j = DASAR + [sesi(3, 3, "Rabu", "07:00", "08:40", ruang=2)]
    c = cek(j, 1, "Rabu", "07:00")
    return c, not c["sah"] and berisi(c, "sudah mengajar")


def r3():
    # Ruangan R2 dipakai MK2 Senin 09.30 -> C3
    c = cek(DASAR, 1, "Senin", "09:30", 2)
    return c, not c["sah"] and berisi(c, "Ruangan R2 sudah dipakai")


def r4():
    # C12: MK wajib semester 1 kelas A dan MK wajib lain semester 1 kelas A tidak boleh bersamaan;
    # kelas B (kelompok lain) boleh.
    j = [sesi(1, 1, "Senin", "07:00", "09:30", kelas="A", is_pilihan=0, dosen=1),
         sesi(2, 1, "Senin", "07:00", "09:30", kelas="B", is_pilihan=0, dosen=2, ruang=2),
         sesi(3, 2, "Rabu", "07:00", "09:30", kelas="A", is_pilihan=0, dosen=2, ruang=1),
         sesi(4, 2, "Rabu", "09:30", "12:00", kelas="B", is_pilihan=0, dosen=2, ruang=1)]
    a = cek(j, 1, "Rabu", "07:00", 2)   # bentrok dengan MK2 kelas A
    b = cek(j, 2, "Rabu", "07:00", 2)   # kelas B MK1 vs kelas A MK2: kelompok berbeda, tetapi dosen 2 mengajar -> C2
    j2 = [{**x, "dosen_id": x["id"] + 10} for x in j]
    c = cek(j2, 2, "Rabu", "07:00", 2, dosens=[dosen(i) for i in (11, 12, 13, 14)])
    return [a, b, c], (not a["sah"] and berisi(a, "Kelompok mahasiswa") and berisi(b, "sudah mengajar")
                       and not berisi(b, "Kelompok mahasiswa") and c["sah"])


def r5():
    # C8: dosen 1 berhalangan Rabu 07.00-10.00
    cons = [{"id": 1, "dosen_id": 1, "hari": "Rabu", "jam_mulai": "07:00", "jam_selesai": "10:00"}]
    c = cek(DASAR, 1, "Rabu", "07:50", constraints=cons)
    return c, not c["sah"] and berisi(c, "berhalangan")


def r6():
    # C11: kapasitas, jenis ruangan, ruangan nonaktif
    ruangs = [ruang(1), ruang(2), ruang(3, kap=20), ruang(4, tipe="Lab"), ruang(5, aktif=0)]
    kecil, lab, mati = (cek(DASAR, 1, "Kamis", "07:00", r, ruangs=ruangs) for r in (3, 4, 5))
    return [kecil, lab, mati], (berisi(kecil, "tidak cukup") and berisi(lab, "memerlukan ruang kelas")
                                and berisi(mati, "nonaktif"))


def r7():
    # C9/C10: melintasi istirahat, salat Jumat, hari libur, bukan awal slot
    a = cek(DASAR, 1, "Kamis", "10:20")   # 10.20 + 3 slot melewati 12.00
    b = cek(DASAR, 1, "Jumat", "09:30")   # menabrak salat Jumat
    c = cek(DASAR, 1, "Selasa", "07:00")
    d = cek(DASAR, 1, "Kamis", "07:10")
    return [a, b, c, d], (berisi(a, "istirahat") and berisi(b, "salat Jumat") and berisi(c, "bukan hari")
                          and berisi(d, "bukan awal slot"))


def r8():
    # C4: MK 4 SKS pola 2+2. Pertemuan 2 di hari yang sama harus bersambung langsung di ruangan yang sama.
    j = [sesi(1, 1, "Senin", "07:00", "08:40", kelas="Sesi 1", sks_mk=4),
         sesi(2, 1, "Rabu", "07:00", "08:40", kelas="Sesi 2", sks_mk=4)]
    sambung = cek(j, 2, "Senin", "08:40", 1)
    beda_ruang = cek(j, 2, "Senin", "08:40", 2)
    renggang = cek(j, 2, "Senin", "10:20", 1)
    j_beda = [{**x, "pertemuan_hari_berbeda": 1} for x in j]
    wajib_beda = cek(j_beda, 2, "Senin", "08:40", 1)
    return [sambung, beda_ruang, renggang, wajib_beda], (
        sambung["sah"] and berisi(beda_ruang, "langsung menyambung") and berisi(renggang, "langsung menyambung")
        and berisi(wajib_beda, "hari berbeda"))


def r9():
    # C13: MK tambahan (arus cepat semester 1) punya 1 kelas, Kamis 07.00. Memindahkan paket semester 1 ke
    # waktu itu menghilangkan satu-satunya alternatif; memindahkan ke waktu lain tidak.
    j = [sesi(1, 1, "Senin", "07:00", "09:30", is_pilihan=0, dosen=1),
         sesi(2, 9, "Kamis", "07:00", "09:30", ruang=2, dosen=2, semester=0, semester_arus_cepat=1)]
    a = cek(j, 1, "Kamis", "07:00", 1)
    b = cek(j, 1, "Kamis", "09:30", 1)
    return [a, b], berisi(a, "tidak lagi punya kelas") and b["sah"]


def r10():
    # Daring: tidak memakai ruangan; ruangan yang terisi tetap ditolak
    j = DASAR + [sesi(3, 3, "Kamis", "07:00", "09:30", ruang=None, tipe="daring", dosen=2)]
    a = cek(j, 3, "Kamis", "09:30", None)
    b = cek(j, 3, "Kamis", "09:30", 1)  # ruangan diabaikan untuk daring
    return [a, b], a["sah"] and b["sah"]


def r11():
    # Soft: preferensi waktu dosen dan ruangan khusus hanya catatan, tidak menolak
    d = [dosen(1, preferensi_waktu="sore", ruangan_ids=[2]), dosen(2)]
    c = cek(DASAR, 1, "Kamis", "07:00", 1, dosens=d)
    return c, (c["sah"] and any("preferensi" in x for x in c["catatan"])
               and any("ruangan khusus" in x for x in c["catatan"]))


def r12():
    # Konsistensi daftar slot sah dengan cek rencana pada jadwal yang cukup padat
    j = [sesi(1, 1, "Senin", "07:00", "09:30", kelas="A", is_pilihan=0, dosen=1),
         sesi(2, 1, "Senin", "07:00", "09:30", kelas="B", is_pilihan=0, dosen=2, ruang=2),
         sesi(3, 2, "Rabu", "07:00", "08:40", kelas="A - Sesi 1", is_pilihan=0, dosen=1, sks_mk=4),
         sesi(4, 2, "Rabu", "08:40", "10:20", kelas="A - Sesi 2", is_pilihan=0, dosen=1, sks_mk=4),
         sesi(5, 3, "Kamis", "12:30", "15:00", ruang=2, dosen=2),
         sesi(6, 4, "Jumat", "07:00", "09:30", ruang=1, dosen=3)]
    d = [dosen(1, preferensi_waktu="pagi1,pagi2"), dosen(2), dosen(3)]
    r = [ruang(1), ruang(2), ruang(3, kap=20), ruang(4, tipe="Lab")]
    cons = [{"id": 1, "dosen_id": 1, "hari": "Kamis", "jam_mulai": "07:00", "jam_selesai": "18:00"}]
    salah = []
    for sid in (1, 3, 4, 5):
        hasil = minta(j, sid, dosens=d, ruangs=r, constraints=cons)
        sah = {(x["hari"], x["jam_mulai"], g["id"]) for x in hasil["slot_sah"] for g in x["ruangan"]}
        for hari in hasil["pilihan"]["hari"]:
            for jam in hasil["pilihan"]["jam_mulai"].get(hari, []):
                for rid in (1, 2, 3, 4):
                    c = minta(j, sid, {"hari": hari, "jam_mulai": jam, "ruangan_id": rid}, dosens=d, ruangs=r,
                              constraints=cons)["cek"]
                    if c["sah"] != ((hari, jam, rid) in sah):
                        salah.append((sid, hari, jam, rid, c["pelanggaran"]))
    return salah[:3], not salah


SKENARIO = [(f.__name__.upper(), f) for f in (r1, r2, r3, r4, r5, r6, r7, r8, r9, r10, r11, r12)]

if __name__ == "__main__":
    lulus = 0
    for nama, fn in SKENARIO:
        hasil, ok = fn()
        lulus += bool(ok)
        print(f"=== {nama}: {'LULUS' if ok else 'GAGAL'}")
        if not ok:
            print("    ", hasil)
    print(f"\nLulus {lulus}/{len(SKENARIO)}")
    sys.exit(0 if lulus == len(SKENARIO) else 1)
