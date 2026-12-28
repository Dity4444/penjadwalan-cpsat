import { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import axios from 'axios';

export default function DatabaseStatus() {
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkConnection();
  }, []);

  const checkConnection = async () => {
    setLoading(true);
    try {
      const response = await axios.get('/api/test-connection');
      setStatus(response.data);
    } catch (error: any) {
      setStatus(error.response?.data || { status: 'error', message: 'Connection failed' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-primary mb-2">Status Koneksi Database</h1>
          <p className="text-gray-600">Cek koneksi MySQL dan tabel yang tersedia</p>
        </div>

        <div className="card mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-800">Test Koneksi</h2>
            <button
              onClick={checkConnection}
              disabled={loading}
              className="btn-primary disabled:opacity-50"
            >
              {loading ? '🔄 Testing...' : '🔄 Test Ulang'}
            </button>
          </div>

          {loading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-gray-600">Mengecek koneksi database...</p>
            </div>
          ) : status ? (
            <>
              {status.status === 'success' ? (
                <div className="space-y-4">
                  <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded">
                    <div className="flex items-center">
                      <span className="text-3xl mr-3">✅</span>
                      <div>
                        <h3 className="font-semibold text-green-800 text-lg">
                          {status.message}
                        </h3>
                        <p className="text-green-700 text-sm mt-1">
                          Database <span className="font-mono font-bold">{status.database}</span> berhasil terhubung
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-gray-200 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-3 flex items-center">
                      <span className="mr-2">🔌</span>
                      Informasi Koneksi
                    </h4>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <span className="text-gray-500">Host:</span>
                        <span className="ml-2 font-mono text-gray-800">{status.connection_info.host}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Port:</span>
                        <span className="ml-2 font-mono text-gray-800">{status.connection_info.port}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">User:</span>
                        <span className="ml-2 font-mono text-gray-800">{status.connection_info.user}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Database:</span>
                        <span className="ml-2 font-mono text-gray-800">{status.connection_info.database}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-gray-200 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-3 flex items-center">
                      <span className="mr-2">📊</span>
                      Tabel Database ({status.tables?.length || 0})
                    </h4>
                    {status.tables && status.tables.length > 0 ? (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                        {status.tables.map((table: string, index: number) => (
                          <div key={index} className="bg-primary/5 border border-primary/20 rounded px-3 py-2 text-sm font-mono text-primary">
                            {table}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-gray-500 text-sm italic">Tidak ada tabel</p>
                    )}
                  </div>

                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="font-semibold text-blue-800 mb-2 flex items-center">
                      <span className="mr-2">🎉</span>
                      Siap Digunakan!
                    </h4>
                    <p className="text-sm text-blue-700">
                      Database sudah terhubung dengan baik. Anda bisa mulai menggunakan aplikasi untuk input data dan generate jadwal.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded">
                    <div className="flex items-start">
                      <span className="text-3xl mr-3">❌</span>
                      <div>
                        <h3 className="font-semibold text-red-800 text-lg mb-2">
                          Koneksi Database Gagal
                        </h3>
                        <p className="text-red-700 text-sm mb-2">
                          <span className="font-semibold">Error:</span> {status.message || status.error}
                        </p>
                        {status.connection_config && (
                          <div className="text-xs text-red-600 mt-2 bg-red-100 p-2 rounded font-mono">
                            Host: {status.connection_config.host}:{status.connection_config.port} |
                            User: {status.connection_config.user} |
                            DB: {status.connection_config.database}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {status.hint && (
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                      <h4 className="font-semibold text-yellow-800 mb-3 flex items-center">
                        <span className="mr-2">💡</span>
                        Langkah-langkah Perbaikan
                      </h4>
                      <ol className="space-y-2 text-sm text-yellow-800">
                        {status.hint.steps?.map((step: string, index: number) => (
                          <li key={index} className="flex items-start">
                            <span className="font-semibold mr-2">{step.split('.')[0]}.</span>
                            <span>{step.split('.').slice(1).join('.')}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="bg-white border border-gray-200 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-3 flex items-center">
                      <span className="mr-2">📖</span>
                      Panduan Setup
                    </h4>
                    <p className="text-sm text-gray-700 mb-3">
                      Baca panduan lengkap setup database di file <code className="bg-gray-100 px-2 py-1 rounded text-primary">SETUP_DATABASE.md</code>
                    </p>
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center text-gray-600">
                        <span className="mr-2">1️⃣</span>
                        <span>Pastikan XAMPP/WAMP sudah running</span>
                      </div>
                      <div className="flex items-center text-gray-600">
                        <span className="mr-2">2️⃣</span>
                        <span>Buka phpMyAdmin dan pastikan database tersedia</span>
                      </div>
                      <div className="flex items-center text-gray-600">
                        <span className="mr-2">3️⃣</span>
                        <span>Import file <code className="text-primary">database/schema.sql</code></span>
                      </div>
                      <div className="flex items-center text-gray-600">
                        <span className="mr-2">4️⃣</span>
                        <span>Konfigurasi file <code className="text-primary">.env.local</code></span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="card bg-gray-50">
          <h3 className="font-semibold text-gray-800 mb-3 flex items-center">
            <span className="mr-2">ℹ️</span>
            Informasi Tambahan
          </h3>
          <div className="space-y-2 text-sm text-gray-600">
            <p>
              <span className="font-semibold">phpMyAdmin:</span> Akses di{' '}
              <a href="http://localhost/phpmyadmin" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                http://localhost/phpmyadmin
              </a>
            </p>
            <p>
              <span className="font-semibold">Provider:</span> MySQL
            </p>
            <p>
              <span className="font-semibold">Konfigurasi:</span> DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_PORT
            </p>
            <p>
              <span className="font-semibold">Tabel utama:</span> mata_kuliah, dosen, ruangan, constraint_dosen, jadwal
            </p>
          </div>
        </div>
      </div>
    </Layout>
  );
}
