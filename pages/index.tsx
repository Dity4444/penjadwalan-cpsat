import Layout from '@/components/Layout';
import Link from 'next/link';

export default function Home() {
  return (
    <Layout>
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-primary mb-3">
            Dashboard Penjadwalan AI
          </h1>
          <p className="text-gray-600 text-lg">
            Sistem penjadwalan otomatis menggunakan algoritma genetika
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Link href="/mata-kuliah">
            <div className="card hover:shadow-xl cursor-pointer border-l-4 border-green-500 transform hover:-translate-y-1 transition-all">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl mb-2">📚</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Mata Kuliah</h3>
                  <p className="text-sm text-gray-500">Kelola data mata kuliah</p>
                </div>
                <div className="text-3xl font-bold text-green-500">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/set-jadwal">
            <div className="card hover:shadow-xl cursor-pointer border-l-4 border-emerald-500 transform hover:-translate-y-1 transition-all">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl mb-2">🧩</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Set Jadwal</h3>
                  <p className="text-sm text-gray-500">Atur mata kuliah dibuka</p>
                </div>
                <div className="text-3xl font-bold text-emerald-500">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/mahasiswa-angkatan">
            <div className="card hover:shadow-xl cursor-pointer border-l-4 border-blue-500 transform hover:-translate-y-1 transition-all">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl mb-2">🎓</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Mahasiswa Angkatan</h3>
                  <p className="text-sm text-gray-500">Jumlah per angkatan untuk kelas</p>
                </div>
                <div className="text-3xl font-bold text-blue-500">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/rekap-mk-pilihan">
            <div className="card hover:shadow-xl cursor-pointer border-l-4 border-rose-500 transform hover:-translate-y-1 transition-all bg-gradient-to-br from-rose-50 to-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl mb-2">📑</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Rekap MK Pilihan</h3>
                  <p className="text-sm text-gray-500">Hitung mahasiswa yang sudah mengambil</p>
                </div>
                <div className="text-3xl font-bold text-rose-500">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/dosen">
            <div className="card hover:shadow-xl cursor-pointer border-l-4 border-purple-500 transform hover:-translate-y-1 transition-all">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl mb-2">👨‍🏫</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Dosen</h3>
                  <p className="text-sm text-gray-500">Kelola data dosen</p>
                </div>
                <div className="text-3xl font-bold text-purple-500">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/ruangan">
            <div className="card hover:shadow-xl cursor-pointer border-l-4 border-orange-500 transform hover:-translate-y-1 transition-all">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl mb-2">🏫</div>
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Ruangan</h3>
                  <p className="text-sm text-gray-500">Kelola data ruangan</p>
                </div>
                <div className="text-3xl font-bold text-orange-500">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </div>
          </Link>

          <Link href="/jadwal">
            <div className="card hover:shadow-xl cursor-pointer border-l-4 border-secondary transform hover:-translate-y-1 transition-all bg-gradient-to-br from-secondary/5 to-transparent">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-3xl mb-2">📅</div>
                  <h3 className="text-lg font-semibold text-secondary-dark mb-1">Generate Jadwal</h3>
                  <p className="text-sm text-gray-500">AI Scheduling</p>
                </div>
                <div className="text-3xl font-bold text-secondary">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
              </div>
            </div>
          </Link>
        </div>

      </div>
    </Layout>
  );
}
