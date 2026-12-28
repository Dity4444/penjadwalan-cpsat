import { useState } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';
import { useRouter } from 'next/router';

export default function SampleDataPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleLoadSampleData = async () => {
    if (!confirm('⚠️ Ini akan menghapus semua data yang ada dan menggantinya dengan data contoh. Lanjutkan?')) {
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const response = await axios.post('/api/load-sample-data');
      setResult(response.data);
    } catch (error: any) {
      setResult({
        status: 'error',
        message: error.response?.data?.message || 'Gagal memuat data contoh',
        error: error.message
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateSchedule = () => {
    router.push('/jadwal');
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-primary mb-3">
            Muat Data Contoh
          </h1>
          <p className="text-gray-600">
            Muat data sample untuk testing dan demo sistem penjadwalan AI
          </p>
        </div>

        <div className="card mb-6 bg-gradient-to-br from-blue-50 to-yellow-50 border-l-4 border-secondary">
          <div className="flex items-start">
            <span className="text-4xl mr-4">📊</span>
            <div>
              <h3 className="text-lg font-semibold text-gray-800 mb-2">
                Data Sample yang Akan Dimuat
              </h3>
              <div className="grid md:grid-cols-3 gap-4 mt-4">
                <div className="bg-white rounded-lg p-4 shadow-sm">
                  <div className="text-3xl mb-2">📚</div>
                  <div className="text-2xl font-bold text-primary">12</div>
                  <div className="text-sm text-gray-600">Mata Kuliah</div>
                </div>
                <div className="bg-white rounded-lg p-4 shadow-sm">
                  <div className="text-3xl mb-2">👨‍🏫</div>
                  <div className="text-2xl font-bold text-primary">8</div>
                  <div className="text-sm text-gray-600">Dosen</div>
                </div>
                <div className="bg-white rounded-lg p-4 shadow-sm">
                  <div className="text-3xl mb-2">🏫</div>
                  <div className="text-2xl font-bold text-primary">8</div>
                  <div className="text-sm text-gray-600">Ruangan</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="card mb-6">
          <h3 className="font-semibold text-gray-800 mb-4">📋 Rincian Data Contoh</h3>
          
          <div className="space-y-4">
            <div>
              <h4 className="font-medium text-primary mb-2 flex items-center">
                <span className="mr-2">📚</span>
                Mata Kuliah (12 mata kuliah)
              </h4>
              <div className="bg-gray-50 rounded p-3 text-sm text-gray-700 space-y-1">
                <div>• Pemrograman Web, Basis Data, Kecerdasan Buatan</div>
                <div>• Pemrograman Mobile, Jaringan Komputer, Sistem Operasi</div>
                <div>• Algoritma & Struktur Data, Matematika Diskrit</div>
                <div>• Statistika Komputasi, Machine Learning, Cloud Computing</div>
                <div>• Keamanan Informasi</div>
                <div className="text-xs text-gray-500 mt-2">✓ Mencakup kuliah daring dan luring</div>
              </div>
            </div>

            <div>
              <h4 className="font-medium text-primary mb-2 flex items-center">
                <span className="mr-2">👨‍🏫</span>
                Dosen (8 dosen)
              </h4>
              <div className="bg-gray-50 rounded p-3 text-sm text-gray-700 space-y-1">
                <div>• Dr. Ahmad Santoso, Prof. Siti Nurhaliza, Dr. Budi Hartono</div>
                <div>• Ir. Dewi Lestari, Dr. Eko Prasetyo, Prof. Fitri Rahmawati</div>
                <div>• Dr. Gunawan Wijaya, Hendra Kurniawan</div>
              </div>
            </div>

            <div>
              <h4 className="font-medium text-primary mb-2 flex items-center">
                <span className="mr-2">🏫</span>
                Ruangan (8 ruangan)
              </h4>
              <div className="bg-gray-50 rounded p-3 text-sm text-gray-700 space-y-1">
                <div>• 2 Lab Komputer (kapasitas 35-40)</div>
                <div>• 6 Ruang Kelas (kapasitas 45-50)</div>
                <div className="text-xs text-gray-500 mt-2">✓ Tipe: Kelas dan Lab</div>
              </div>
            </div>
          </div>
        </div>

        <div className="card bg-yellow-50 border border-yellow-200 mb-6">
          <div className="flex items-start">
            <span className="text-2xl mr-3">⚠️</span>
            <div>
              <h4 className="font-semibold text-yellow-800 mb-2">Peringatan</h4>
              <p className="text-sm text-yellow-700">
                Memuat data contoh akan <strong>menghapus semua data yang ada</strong> (mata kuliah, dosen, ruangan, dan jadwal). 
                Pastikan Anda sudah backup data penting sebelum melanjutkan.
              </p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex flex-col items-center justify-center py-6">
            {!result ? (
              <>
                <button
                  onClick={handleLoadSampleData}
                  disabled={loading}
                  className="btn-primary text-lg px-8 py-4 disabled:opacity-50 mb-4"
                >
                  {loading ? '⏳ Memuat Data...' : '📥 Muat Data Contoh'}
                </button>
                <p className="text-sm text-gray-500">
                  Klik tombol di atas untuk memuat data sample
                </p>
              </>
            ) : (
              <div className="w-full">
                {result.status === 'success' ? (
                  <div className="space-y-4">
                    <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded">
                      <div className="flex items-center mb-3">
                        <span className="text-3xl mr-3">✅</span>
                        <div>
                          <h3 className="font-semibold text-green-800 text-lg">
                            {result.message}
                          </h3>
                          <p className="text-sm text-green-700 mt-1">
                            Data contoh berhasil dimuat ke database
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-4 mt-4">
                        <div className="bg-white rounded p-3 text-center">
                          <div className="text-2xl font-bold text-green-600">{result.data.mata_kuliah}</div>
                          <div className="text-xs text-gray-600">Mata Kuliah</div>
                        </div>
                        <div className="bg-white rounded p-3 text-center">
                          <div className="text-2xl font-bold text-green-600">{result.data.dosen}</div>
                          <div className="text-xs text-gray-600">Dosen</div>
                        </div>
                        <div className="bg-white rounded p-3 text-center">
                          <div className="text-2xl font-bold text-green-600">{result.data.ruangan}</div>
                          <div className="text-xs text-gray-600">Ruangan</div>
                        </div>
                      </div>
                    </div>

                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <h4 className="font-semibold text-blue-800 mb-3 flex items-center">
                        <span className="mr-2">🚀</span>
                        Langkah Selanjutnya
                      </h4>
                      <div className="space-y-2 text-sm text-blue-700">
                        <div className="flex items-center">
                          <span className="mr-2">1️⃣</span>
                          <span>Lihat data yang sudah dimuat di menu Mata Kuliah, Dosen, atau Ruangan</span>
                        </div>
                        <div className="flex items-center">
                          <span className="mr-2">2️⃣</span>
                          <span>Klik tombol di bawah untuk generate jadwal dengan AI</span>
                        </div>
                        <div className="flex items-center">
                          <span className="mr-2">3️⃣</span>
                          <span>Lihat hasil jadwal yang telah dioptimalkan</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-3 justify-center">
                      <button
                        onClick={handleGenerateSchedule}
                        className="btn-secondary text-lg px-6 py-3"
                      >
                        📅 Generate Jadwal Sekarang
                      </button>
                      <button
                        onClick={() => setResult(null)}
                        className="btn-primary text-lg px-6 py-3"
                      >
                        🔄 Muat Ulang Data
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded">
                      <div className="flex items-start">
                        <span className="text-3xl mr-3">❌</span>
                        <div>
                          <h3 className="font-semibold text-red-800 text-lg mb-2">
                            Gagal Memuat Data
                          </h3>
                          <p className="text-sm text-red-700">
                            {result.message}
                          </p>
                          {result.error && (
                            <p className="text-xs text-red-600 mt-2 font-mono bg-red-100 p-2 rounded">
                              {result.error}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-center">
                      <button
                        onClick={() => setResult(null)}
                        className="btn-primary"
                      >
                        🔄 Coba Lagi
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="card bg-gray-50 mt-6">
          <h4 className="font-semibold text-gray-800 mb-3 flex items-center">
            <span className="mr-2">💡</span>
            Tips Penggunaan
          </h4>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-start">
              <span className="mr-2">•</span>
              <span>Gunakan data contoh ini untuk testing dan memahami cara kerja sistem</span>
            </li>
            <li className="flex items-start">
              <span className="mr-2">•</span>
              <span>Setelah generate jadwal, Anda bisa melakukan reshuffle untuk hasil yang berbeda</span>
            </li>
            <li className="flex items-start">
              <span className="mr-2">•</span>
              <span>Data contoh bisa diedit atau dihapus seperti data biasa</span>
            </li>
            <li className="flex items-start">
              <span className="mr-2">•</span>
              <span>Untuk production, ganti dengan data real dari institusi Anda</span>
            </li>
          </ul>
        </div>
      </div>
    </Layout>
  );
}
