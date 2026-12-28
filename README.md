# Sistem Penjadwalan Perkuliahan Berbasis AI

Sistem penjadwalan otomatis menggunakan algoritma genetika dengan constraint satisfaction untuk mengoptimalkan jadwal perkuliahan.

## 🚀 Fitur Utama

- **AI-Powered Scheduling**: Menggunakan Genetic Algorithm untuk optimasi jadwal
- **Constraint Management**: Mengelola batasan waktu dosen, beban SKS, dan kapasitas ruangan
- **Multi-Mode Support**: Mendukung kuliah daring dan luring
- **Auto Reshuffle**: Generate ulang jadwal otomatis dengan satu klik
- **Real-time Visualization**: Tampilan jadwal yang interaktif dan mudah dipahami

## 📋 Prerequisites

- Node.js 18+
- MySQL (XAMPP/WAMP atau MySQL Server)
- npm atau yarn

## 🛠️ Instalasi

1. **Clone dan Install Dependencies**
```bash
cd PenjadwalanAI
npm install
```

2. **Setup Database MySQL**

   Ikuti panduan di file `SETUP_DATABASE.md` untuk membuat database dan import schema.

3. **Konfigurasi Environment**
   
   Edit file `.env.local` dengan konfigurasi MySQL:
   ```env
   DB_HOST=127.0.0.1
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=penjadwalan_ai
   DB_PORT=3306
   ```

4. **Jalankan Development Server**
   ```bash
   npm run dev
   ```

5. **Akses Aplikasi**
   
   Buka browser dan akses: `http://localhost:3000`

## 📁 Struktur Project

```
PenjadwalanAI/
├── components/          # Komponen React
│   └── Layout.tsx      # Layout utama
├── database/           # Database schema
│   └── schema.sql     
├── lib/                # Library & utilities
│   ├── db.ts          # Database connection
│   ├── types.ts       # TypeScript types
│   └── schedulingAI.ts # AI scheduling engine
├── pages/              # Next.js pages
│   ├── api/           # API routes
│   ├── index.tsx      # Homepage
│   ├── mata-kuliah.tsx
│   ├── dosen.tsx
│   ├── ruangan.tsx
│   └── jadwal.tsx
├── styles/
│   └── globals.css    # Global styles
└── package.json
```

## 🎯 Cara Penggunaan

### 1. Input Data Master

#### Mata Kuliah
- Buka menu "Mata Kuliah"
- Klik "Tambah Mata Kuliah"
- Isi: Nama, Kode, SKS, Tipe (Daring/Luring), Semester, Jumlah Mahasiswa

#### Dosen
- Buka menu "Dosen"  
- Klik "Tambah Dosen"
- Isi: Nama, ID Dosen, Max SKS, Max Hari Mengajar

#### Ruangan
- Buka menu "Ruangan"
- Klik "Tambah Ruangan"
- Isi: Nama, Kode, Kapasitas, Tipe

### 2. Generate Jadwal

1. Buka menu "Jadwal"
2. Pilih Tahun Ajaran dan Semester
3. Klik tombol "🤖 Generate Jadwal AI"
4. Tunggu beberapa saat (AI akan mengoptimalkan jadwal)
5. Jadwal akan muncul secara otomatis

### 3. Reshuffle Jadwal

Jika jadwal tidak sesuai, klik lagi "Generate Jadwal AI" untuk membuat jadwal baru.

## 🧠 Algoritma AI

Sistem menggunakan **Genetic Algorithm** dengan komponen:

### Hard Constraints (Harus Dipenuhi)
- ✅ Tidak ada bentrok jadwal dosen
- ✅ Tidak ada bentrok ruangan
- ✅ Memenuhi constraint waktu tidak tersedia dosen
- ✅ Beban SKS dosen tidak melebihi maksimal
- ✅ Kapasitas ruangan mencukupi

### Soft Constraints (Preferensi)
- 📊 Distribusi jadwal merata per hari
- 🕐 Minimalisasi gap waktu mengajar dosen

### Parameter Algoritma
- Population Size: 100
- Generations: 200
- Mutation Rate: 15%
- Crossover Rate: 80%
- Elite Size: 5

## 🎨 Tema & Design

- **Warna Utama**: Biru (#1E40AF)
- **Warna Sekunder**: Kuning (#EAB308)
- **Framework UI**: Tailwind CSS
- **Design System**: Modern, clean, dan user-friendly

## 📊 Struktur Tabel Database

### Tabel Utama
- `mata_kuliah`: Data mata kuliah
- `dosen`: Data dosen dan constraint
- `ruangan`: Data ruangan
- `jadwal`: Hasil jadwal yang di-generate
- `constraint_dosen`: Waktu tidak tersedia dosen

## 🔧 Teknologi

- **Frontend**: Next.js 14, React 18, TypeScript
- **Styling**: Tailwind CSS
- **Backend**: Next.js API Routes
- **Database**: MySQL
- **AI Algorithm**: Genetic Algorithm (Custom Implementation)

## 📝 API Endpoints

- `GET/POST/PUT/DELETE /api/mata-kuliah` - CRUD Mata Kuliah
- `GET/POST/PUT/DELETE /api/dosen` - CRUD Dosen
- `GET/POST/PUT/DELETE /api/ruangan` - CRUD Ruangan
- `GET /api/jadwal` - Get jadwal
- `POST /api/generate-schedule` - Generate jadwal dengan AI

## 🐛 Troubleshooting

### Database Connection Error
- Pastikan MySQL berjalan di XAMPP/WAMP atau service MySQL lokal
- Cek konfigurasi `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT` di `.env.local`
- Pastikan tabel sudah dibuat dari `database/schema.sql`

### Generate Jadwal Gagal
- Pastikan data mata kuliah, dosen, dan ruangan sudah ada
- Cek apakah jumlah ruangan cukup untuk mata kuliah luring
- Pastikan beban SKS dosen realistis

### Port 3000 Already in Use
```bash
npx kill-port 3000
# atau
npm run dev -- -p 3001
```

## 🎓 Untuk Pengembangan Lebih Lanjut

### Fitur yang Bisa Ditambahkan
- [ ] Export jadwal ke PDF/Excel
- [ ] Notifikasi email ke dosen
- [ ] Dashboard analytics
- [ ] Multi-user authentication
- [ ] Constraint waktu lebih detail (per jam)
- [ ] Integrasi dengan sistem akademik
- [ ] Mobile responsive optimization
- [ ] History perubahan jadwal

### Optimasi AI
- [ ] Tambah parameter tuning untuk algoritma
- [ ] Implementasi algoritma alternatif (Simulated Annealing, Tabu Search)
- [ ] Machine Learning untuk prediksi jadwal optimal
- [ ] Parallel processing untuk generate lebih cepat

## 📄 Lisensi

Project ini dibuat untuk keperluan Tugas Akhir.

## 👨‍💻 Author

Tugas Akhir - Pengembangan Penjadwalan Perkuliahan Berbasis AI

---

**Note**: Sistem ini menggunakan algoritma heuristik, hasil optimasi mungkin berbeda setiap generate karena sifat random dari genetic algorithm.
