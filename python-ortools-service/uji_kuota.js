/**
 * Uji kuota kelas: kuota pengguna -> pembentukan kelas (lib/pembagianKelas.ts) -> kandidat ruang (CP-SAT dan greedy).
 * Data diambil dari input.json satu eksekusi; database tidak disentuh.
 *
 * Jalankan:  node uji_kuota.js <folder log_eksekusi/...>     (PYTHON = path python, bawaan "python")
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const ts = require('typescript');

require.extensions['.ts'] = (modul, file) => modul._compile(
  ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file);
const { bagiKelasDenganPaket } = require('../lib/pembagianKelas.ts');

const input = { ...JSON.parse(fs.readFileSync(path.join(process.argv[2], 'input.json'), 'utf8')), toleransi_kapasitas: 0 };
// Kembalikan daftar kelas menjadi mata kuliah utuh
const mataKuliah = new Map();
input.mata_kuliah.forEach(k => {
  const ada = mataKuliah.get(k.id);
  if (ada) ada.jumlah_mahasiswa += k.jumlah_mahasiswa;
  else mataKuliah.set(k.id, { ...k, kelas: null, kelas_paket: null, kuota: null, kuota_kelas: null });
});

// kode -> kuota: kecil di lab, besar di ruang kelas, di atas jumlah mahasiswa, daring, dan dua kuota yang tidak muat
// (SIF204 di lab, SIF202 di ruang kelas) sehingga kelasnya harus dibagi lagi
const KUOTA = { IF606: 30, IF404: 60, SIF201: 50, IF2020: 60, IF1515: 100, SIF204: 45, SIF202: 100 };
const terbesar = tipe => Math.max(...input.ruangan.filter(r => (r.tipe === 'Lab') === (tipe === 'Lab')).map(r => r.kapasitas));
const tanpa = bagiKelasDenganPaket([...mataKuliah.values()], input.ruangan, input.toleransi_kapasitas).kelas;
const daftar = [...mataKuliah.values()].map(mk => ({ ...mk, kuota_kelas: KUOTA[mk.kode] ?? null }));
const hasilBagi = bagiKelasDenganPaket(daftar, input.ruangan, input.toleransi_kapasitas);
const dengan = hasilBagi.kelas;

let gagal = 0;
const cek = (syarat, pesan) => { if (!syarat) gagal += 1; console.log(`${syarat ? 'LULUS' : 'GAGAL'} ${pesan}`); };
const isi = (kelas, kode) => kelas.filter(k => k.kode === kode).map(k => k.jumlah_mahasiswa);

// Kuota yang berlaku setelah disesuaikan dengan ruang terbesar yang sejenis
const berlaku = Object.fromEntries(Object.entries(KUOTA).map(([kode, kuota]) => {
  const mk = daftar.find(m => m.kode === kode);
  return [kode, mk.tipe === 'daring' ? kuota : Math.min(kuota, terbesar(mk.tipe_ruangan))];
}));
for (const [kode, asal] of Object.entries(KUOTA)) {
  const kuota = berlaku[kode], mk = daftar.find(m => m.kode === kode), bagian = isi(dengan, kode);
  cek(Math.max(...bagian) - Math.min(...bagian) <= 1, `${mk.nama}: isi kelas rata`);
  cek(hasilBagi.kuotaDisesuaikan.some(k => k.kode === kode) === (kuota < asal), `${mk.nama}: kuota ${asal} ${kuota < asal ? `tidak muat, dilaporkan menjadi ${kuota}` : 'muat, tidak diubah'}`);
  cek(bagian.length === Math.ceil(mk.jumlah_mahasiswa / kuota) && bagian.every(n => n <= kuota)
    && bagian.reduce((a, b) => a + b, 0) === mk.jumlah_mahasiswa && dengan.filter(k => k.kode === kode).every(k => k.kuota === kuota),
  `${mk.nama}: ${mk.jumlah_mahasiswa} mahasiswa, kuota ${kuota} -> ${bagian.length} kelas (${bagian.join(', ')}); tanpa kuota ${isi(tanpa, kode).length} kelas`);
}
cek(dengan.filter(k => !KUOTA[k.kode]).every(k => k.kuota === null), 'mata kuliah lain tidak memperoleh kuota');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'uji_kuota_'));
fs.writeFileSync(path.join(folder, 'req.json'), JSON.stringify({ ...input, mata_kuliah: dengan }));
const skrip = `
import json, os, sys
sys.path.insert(0, ${JSON.stringify(__dirname)})
import app as A
from uji_skenario3 import periksa, paksa_greedy
os.chdir(${JSON.stringify(folder)})
req = json.load(open('req.json', encoding='utf-8'))
hasil = {'cpsat': A.solve(A.SolveRequest(**req))}
with paksa_greedy():
    hasil['greedy'] = A.solve(A.SolveRequest(**req))
keluar = {n: dict(jadwal=r.jadwal, status=r.solver, salah=periksa(req, r.model_dump())) for n, r in hasil.items()}
json.dump(keluar, open('hasil.json', 'w', encoding='utf-8'))
`;
execFileSync(process.env.PYTHON || 'python', ['-c', skrip], { stdio: ['ignore', 'ignore', 'inherit'] });

const ruang = new Map(input.ruangan.map(r => [r.id, r]));
for (const [nama, h] of Object.entries(JSON.parse(fs.readFileSync(path.join(folder, 'hasil.json'), 'utf8')))) {
  const terjadwal = h.jadwal.filter(j => !j.unscheduled);
  console.log(`\n${nama}: ${terjadwal.length} dari ${h.jadwal.length} sesi terjadwal (${h.status.status}, ${h.status.mode})`);
  cek(h.salah.length === 0, `tidak ada pelanggaran hard constraint ${h.salah.slice(0, 3).join('; ')}`);
  for (const [kode, kuota] of Object.entries(berlaku)) {
    const mk = daftar.find(m => m.kode === kode), sesi = terjadwal.filter(j => j.mata_kuliah_id === mk.id);
    const kapasitas = [...new Set(sesi.map(j => ruang.get(j.ruangan_id)?.kapasitas))].sort((a, b) => a - b);
    cek(sesi.length > 0 && sesi.every(j => j.kuota === kuota)
      && (mk.tipe === 'daring' ? sesi.every(j => !j.ruangan_id) : kapasitas.every(k => k >= kuota)),
    `${mk.nama}: kuota ${kuota}, kapasitas ruang yang dipakai ${mk.tipe === 'daring' ? '- (daring)' : kapasitas.join(', ')}`);
  }
}
console.log(gagal ? `\n${gagal} pemeriksaan gagal` : '\nSemua pemeriksaan lulus');
process.exitCode = gagal ? 1 : 0;
