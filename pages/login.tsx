import Image from 'next/image';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';

type AuthUser = {
  id: number;
  nama: string;
  email: string;
};

type AuthMode = 'login' | 'register';

const AUTH_STORAGE_KEY = 'auth_user';

function resolveNextPath(nextValue: string | string[] | undefined): string {
  const rawValue = Array.isArray(nextValue) ? nextValue[0] : nextValue;

  if (!rawValue || typeof rawValue !== 'string') {
    return '/';
  }

  if (!rawValue.startsWith('/') || rawValue.startsWith('//')) {
    return '/';
  }

  return rawValue;
}

function isValidAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as AuthUser;
  return Boolean(candidate.email && candidate.nama);
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>('login');
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const nextPath = resolveNextPath(router.query.next);

  useEffect(() => {
    if (!router.isReady || typeof window === 'undefined') {
      return;
    }

    const savedUser = localStorage.getItem(AUTH_STORAGE_KEY);

    if (!savedUser) {
      return;
    }

    try {
      const parsedUser = JSON.parse(savedUser) as unknown;

      if (isValidAuthUser(parsedUser)) {
        router.replace(nextPath);
        return;
      }

      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  }, [router, nextPath]);

  const resetFeedback = () => {
    setError('');
    setMessage('');
  };

  const resetForm = () => {
    setNama('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const onSwitchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    resetFeedback();
    setShowPassword(false);
    setShowConfirmPassword(false);
    if (nextMode === 'register') {
      setMessage('');
    }
  };

  const readResponsePayload = async (response: Response) => {
    const rawBody = await response.text();

    if (!rawBody) {
      return {} as Record<string, unknown>;
    }

    try {
      return JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return { error: rawBody };
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    resetFeedback();

    if (mode === 'register' && password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok dengan password.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload = mode === 'login'
        ? { email, password }
        : { nama, email, password };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await readResponsePayload(response);

      if (!response.ok) {
        const fallbackError = mode === 'login' ? 'Gagal login' : 'Gagal membuat akun';
        setError(String(result.error || fallbackError));
        return;
      }

      if (mode === 'register') {
        setMessage('Akun berhasil dibuat. Silakan login dengan akun yang baru dibuat.');
        setMode('login');
        resetForm();
        return;
      }

      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(result.user));
      setMessage('Login berhasil. Mengalihkan ke sistem...');
      router.replace(nextPath);
    } catch {
      setError('Gagal terhubung ke server. Periksa koneksi Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>Login — Sistem Penjadwalan AI | Informatika UII</title>
        <meta name="description" content="Masuk ke Sistem Penjadwalan Perkuliahan Otomatis Berbasis AI Program Studi Informatika UII" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet" />
      </Head>

      <style suppressHydrationWarning>{`
        * { box-sizing: border-box; }

        .login-root {
          min-height: 100vh;
          display: flex;
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          background:
            radial-gradient(circle at top left, rgba(59, 130, 246, 0.22), transparent 28%),
            radial-gradient(circle at 80% 20%, rgba(14, 165, 233, 0.18), transparent 26%),
            linear-gradient(135deg, #081120 0%, #0b1630 45%, #05101d 100%);
          overflow: hidden;
          position: relative;
        }

        .bg-grid {
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px);
          background-size: 56px 56px;
          z-index: 0;
          opacity: 0.55;
        }

        .orb {
          position: absolute;
          border-radius: 50%;
          filter: blur(96px);
          opacity: 0.35;
          animation: floatOrb 8s ease-in-out infinite alternate;
          z-index: 0;
        }
        .orb-1 {
          width: 460px; height: 460px;
          background: radial-gradient(circle, rgba(37, 99, 235, 0.95) 0%, transparent 72%);
          top: -140px; left: -120px;
          animation-duration: 9s;
        }
        .orb-2 {
          width: 380px; height: 380px;
          background: radial-gradient(circle, rgba(14, 165, 233, 0.9) 0%, transparent 72%);
          bottom: -120px; right: -80px;
          animation-duration: 11s;
          animation-delay: -3s;
        }
        .orb-3 {
          width: 260px; height: 260px;
          background: radial-gradient(circle, rgba(59, 130, 246, 0.8) 0%, transparent 72%);
          top: 36%; left: 42%;
          opacity: 0.18;
          animation-duration: 13s;
          animation-delay: -6s;
        }

        @keyframes floatOrb {
          0% { transform: translate(0, 0) scale(1); }
          100% { transform: translate(40px, 30px) scale(1.08); }
        }

        .left-panel {
          flex: 1;
          display: flex;
          flex-direction: column;
          justify-content: center;
          padding: 64px 72px;
          position: relative;
          z-index: 1;
        }

        .logo-wrap {
          margin-bottom: 26px;
          max-width: 220px;
        }

        .logo-image {
          width: 100%;
          height: auto;
          object-fit: contain;
          filter: drop-shadow(0 12px 30px rgba(0, 0, 0, 0.22));
        }

        @media (max-width: 900px) {
          .left-panel { display: none; }
          .right-panel { flex: 1; }
        }

        .brand-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          background: rgba(10, 24, 51, 0.62);
          border: 1px solid rgba(148, 163, 184, 0.16);
          border-radius: 100px;
          padding: 6px 16px;
          margin-bottom: 32px;
          width: fit-content;
          backdrop-filter: blur(16px);
        }
        .brand-badge span {
          font-size: 12px;
          font-weight: 600;
          color: #93c5fd;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }
        .brand-dot {
          width: 6px; height: 6px;
          border-radius: 50%;
          background: #38bdf8;
          animation: pulse 2s infinite;
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.6; transform: scale(0.85); }
        }

        .brand-title {
          font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
          font-size: 44px;
          font-weight: 800;
          color: #ffffff;
          line-height: 1.15;
          margin-bottom: 16px;
          letter-spacing: -0.5px;
        }
        .brand-title .highlight {
          background: linear-gradient(135deg, #38bdf8, #60a5fa 45%, #93c5fd 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .brand-desc,
        .features,
        .mini-kpi-row,
        .uii-logo {
          display: none;
        }

        .right-panel {
          width: 480px;
          min-width: 480px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 40px 48px;
          position: relative;
          z-index: 1;
          background: rgba(255,255,255,0.04);
          backdrop-filter: blur(22px);
          border-left: 1px solid rgba(255,255,255,0.08);
        }

        @media (max-width: 900px) {
          .right-panel {
            width: 100%; min-width: unset;
            border-left: none;
            padding: 40px 24px;
          }
        }

        .form-card {
          width: 100%;
          max-width: 380px;
        }

        .tab-bar {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 4px;
          background: rgba(255,255,255,0.06);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 12px;
          padding: 4px;
          margin-bottom: 18px;
        }

        .tab-btn {
          padding: 10px;
          border-radius: 9px;
          font-size: 13px;
          font-weight: 700;
          border: none;
          cursor: pointer;
          transition: all 0.25s ease;
          letter-spacing: 0.1px;
        }

        .tab-btn.active {
          background: linear-gradient(135deg, #1d4ed8, #0284c7);
          color: #ffffff;
          box-shadow: 0 4px 12px rgba(3, 105, 161, 0.35);
        }

        .tab-btn.inactive {
          background: transparent;
          color: rgba(226, 232, 240, 0.58);
        }

        .tab-btn.inactive:hover {
          color: rgba(255,255,255,0.85);
          background: rgba(255,255,255,0.05);
        }

        .form-logo {
          width: 52px; height: 52px;
          border-radius: 16px;
          background: linear-gradient(135deg, #1d4ed8, #38bdf8);
          display: flex; align-items: center; justify-content: center;
          font-size: 24px;
          margin-bottom: 24px;
          box-shadow: 0 16px 30px rgba(3, 105, 161, 0.34);
        }

        .login-note {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 18px;
          padding: 8px 12px;
          border-radius: 999px;
          background: rgba(15, 23, 42, 0.44);
          border: 1px solid rgba(148, 163, 184, 0.16);
          color: rgba(226, 232, 240, 0.76);
          font-size: 12px;
        }

        .login-note-dot {
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: #38bdf8;
          box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.12);
        }

        .login-title {
          font-size: 24px;
          font-weight: 700;
          color: #ffffff;
          margin-bottom: 8px;
          letter-spacing: -0.3px;
          font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
        }

        .login-subtitle {
          color: rgba(226, 232, 240, 0.64);
          font-size: 14px;
          line-height: 1.65;
          margin-bottom: 18px;
        }

        .field-group {
          display: flex;
          flex-direction: column;
          gap: 16px;
          margin-bottom: 20px;
        }
        .field {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }
        .field-label {
          font-size: 12px;
          font-weight: 600;
          color: rgba(226, 232, 240, 0.66);
          letter-spacing: 0.3px;
          text-transform: uppercase;
        }
        .input-wrap { position: relative; }
        .input-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: rgba(226, 232, 240, 0.35);
          font-size: 15px;
          pointer-events: none;
        }
        .field-input {
          width: 100%;
          background: rgba(255,255,255,0.06);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 11px;
          padding: 12px 14px 12px 42px;
          font-size: 14px;
          color: #ffffff;
          font-family: inherit;
          transition: all 0.2s ease;
          outline: none;
          -webkit-appearance: none;
        }
        .field-input::placeholder { color: rgba(226, 232, 240, 0.28); }
        .field-input:focus {
          border-color: rgba(56, 189, 248, 0.6);
          background: rgba(56, 189, 248, 0.08);
          box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.14);
        }
        .field-input:-webkit-autofill,
        .field-input:-webkit-autofill:hover,
        .field-input:-webkit-autofill:focus {
          -webkit-box-shadow: 0 0 0 1000px rgba(15, 30, 70, 0.95) inset;
          -webkit-text-fill-color: #ffffff;
          border-color: rgba(56, 189, 248, 0.4);
        }
        .eye-btn {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          background: none;
          border: none;
          cursor: pointer;
          color: rgba(226, 232, 240, 0.35);
          font-size: 16px;
          padding: 4px;
          transition: color 0.2s;
          display: flex; align-items: center;
        }
        .eye-btn:hover { color: rgba(255,255,255,0.8); }

        .alert {
          border-radius: 10px;
          padding: 11px 14px;
          font-size: 13px;
          display: flex;
          align-items: flex-start;
          gap: 9px;
          margin-bottom: 18px;
          line-height: 1.5;
        }
        .alert-error {
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid rgba(239, 68, 68, 0.25);
          color: #fca5a5;
        }
        .alert-success {
          background: rgba(34, 197, 94, 0.1);
          border: 1px solid rgba(34, 197, 94, 0.25);
          color: #86efac;
        }
        .alert-icon { font-size: 14px; flex-shrink: 0; margin-top: 1px; }

        .submit-btn {
          width: 100%;
          padding: 13px;
          border-radius: 11px;
          font-size: 14px;
          font-weight: 700;
          border: none;
          cursor: pointer;
          font-family: inherit;
          letter-spacing: 0.3px;
          position: relative;
          overflow: hidden;
          transition: all 0.25s ease;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
        }
        .submit-btn:not(:disabled) {
          background: linear-gradient(135deg, #1d4ed8 0%, #0284c7 100%);
          color: #ffffff;
          box-shadow: 0 10px 24px rgba(3, 105, 161, 0.35);
        }
        .submit-btn:not(:disabled):hover {
          transform: translateY(-1px);
          box-shadow: 0 14px 30px rgba(3, 105, 161, 0.42);
        }
        .submit-btn:not(:disabled):active {
          transform: translateY(0);
        }
        .submit-btn:disabled {
          background: rgba(255,255,255,0.08);
          color: rgba(255,255,255,0.3);
          cursor: not-allowed;
        }
        .btn-shimmer {
          position: absolute;
          inset: 0;
          background: linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.12) 50%, transparent 60%);
          animation: shimmer 2.5s infinite;
        }
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }

        .spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,0.25);
          border-top-color: #fff;
          border-radius: 50%;
          animation: spin 0.6s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        .login-meta {
          margin-top: 18px;
          padding-top: 18px;
          border-top: 1px solid rgba(148, 163, 184, 0.12);
          color: rgba(226, 232, 240, 0.52);
          font-size: 12px;
          line-height: 1.6;
        }

        .login-link {
          color: #93c5fd;
          text-decoration: none;
        }

        .login-link:hover {
          text-decoration: underline;
        }

        .form-footer {
          margin-top: 20px;
          text-align: center;
          font-size: 12px;
          color: rgba(226, 232, 240, 0.34);
        }

        .fade-in {
          animation: fadeIn 0.3s ease;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div className="login-root">
        <div className="bg-grid" />
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />

        <div className="left-panel">
          <div className="logo-wrap">
            <Image
              src="/H_FC_BG_B.png"
              alt="Logo Sistem Penjadwalan AI"
              width={220}
              height={110}
              priority
              className="logo-image"
            />
          </div>

          <h1 className="brand-title">
            Sistem Penjadwalan<br />
            <span className="highlight">Berbasis AI</span> &amp; Constraint
          </h1>

          <p className="brand-desc">
            Masuk untuk mengelola data dosen, mata kuliah, ruangan, dan jadwal dari sistem penjadwalan
            yang terhubung ke database MySQL dan layanan API yang sudah disiapkan.
          </p>

          <div className="features">
            {[
              { icon: '🔐', title: 'Login Terpusat', desc: 'Satu sesi browser dipakai untuk seluruh halaman yang diproteksi' },
              { icon: '🗄️', title: 'MySQL Backend', desc: 'Autentikasi membaca tabel users dari koneksi database yang aktif' },
              { icon: '🧭', title: 'Arah Navigasi', desc: 'Setelah login, pengguna diarahkan kembali ke halaman tujuan sebelumnya' },
              { icon: '🛠️', title: 'Terintegrasi', desc: 'Cocok dengan layout, profil, dan guard yang sudah ada di sistem' },
            ].map((f) => (
              <div className="feature-item" key={f.title}>
                <div className="feature-icon">{f.icon}</div>
                <div className="feature-text">
                  <b>{f.title}</b> — {f.desc}
                </div>
              </div>
            ))}
          </div>

          <div className="mini-kpi-row">
            <div className="mini-kpi">
              <div className="mini-kpi-value">/api/auth/login</div>
              <div className="mini-kpi-label">Endpoint yang dipakai form ini</div>
            </div>
            <div className="mini-kpi">
              <div className="mini-kpi-value">auth_user</div>
              <div className="mini-kpi-label">Session lokal di browser</div>
            </div>
          </div>

          <div className="uii-logo">
            Universitas Islam Indonesia · Fakultas MIPA · Sistem Akademik
          </div>
        </div>

        <div className="right-panel">
          <div className="form-card">
            <div className="form-logo">📅</div>
            <div className="login-title">Selamat Datang</div>
            <div className="login-subtitle">
              {mode === 'login'
                ? 'Masuk ke sistem menggunakan akun yang sudah Anda buat.'
                : 'Buat akun terlebih dahulu, lalu gunakan akun tersebut untuk login.'}
            </div>

            <div className="tab-bar">
              <button
                type="button"
                className={`tab-btn ${mode === 'login' ? 'active' : 'inactive'}`}
                onClick={() => onSwitchMode('login')}
              >
                Masuk
              </button>
              <button
                type="button"
                className={`tab-btn ${mode === 'register' ? 'active' : 'inactive'}`}
                onClick={() => onSwitchMode('register')}
              >
                Daftar Akun
              </button>
            </div>

            {error && (
              <div className="alert alert-error fade-in" role="alert">
                <span className="alert-icon">⚠</span>
                <span>{error}</span>
              </div>
            )}
            {message && (
              <div className="alert alert-success fade-in" role="alert">
                <span className="alert-icon">✓</span>
                <span>{message}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="field-group">
                {mode === 'register' && (
                  <div className="field fade-in">
                    <label className="field-label" htmlFor="inp-nama">Nama Lengkap</label>
                    <div className="input-wrap">
                      <span className="input-icon">👤</span>
                      <input
                        id="inp-nama"
                        type="text"
                        className="field-input"
                        placeholder="Masukkan nama lengkap"
                        value={nama}
                        onChange={(e) => setNama(e.target.value)}
                        required
                        autoComplete="name"
                      />
                    </div>
                  </div>
                )}

                <div className="field">
                  <label className="field-label" htmlFor="inp-email">Email</label>
                  <div className="input-wrap">
                    <span className="input-icon">✉</span>
                    <input
                      id="inp-email"
                      type="email"
                      className="field-input"
                      placeholder="nama@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="inp-password">Password</label>
                  <div className="input-wrap">
                    <span className="input-icon">🔒</span>
                    <input
                      id="inp-password"
                      type={showPassword ? 'text' : 'password'}
                      className="field-input"
                      placeholder={mode === 'login' ? 'Masukkan password' : 'Buat password minimal 6 karakter'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={6}
                      required
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      style={{ paddingRight: '44px' }}
                    />
                    <button
                      type="button"
                      className="eye-btn"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    >
                      {showPassword ? '🙈' : '👁'}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div className="field fade-in">
                    <label className="field-label" htmlFor="inp-confirm">Konfirmasi Password</label>
                    <div className="input-wrap">
                      <span className="input-icon">🔒</span>
                      <input
                        id="inp-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        className="field-input"
                        placeholder="Ulangi password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        minLength={6}
                        required
                        autoComplete="new-password"
                        style={{ paddingRight: '44px' }}
                      />
                      <button
                        type="button"
                        className="eye-btn"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Sembunyikan password konfirmasi' : 'Tampilkan password konfirmasi'}
                      >
                        {showConfirmPassword ? '🙈' : '👁'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                id="btn-submit"
                type="submit"
                className="submit-btn"
                disabled={loading}
              >
                {!loading && <div className="btn-shimmer" />}
                {loading ? (
                  <>
                    <div className="spinner" />
                    <span>{mode === 'login' ? 'Memproses login...' : 'Membuat akun...'}</span>
                  </>
                ) : (
                  <>
                    <span>{mode === 'login' ? 'Masuk ke Sistem' : 'Buat Akun'}</span>
                    <span>{mode === 'login' ? '→' : '✓'}</span>
                  </>
                )}
              </button>
            </form>

            <div className="form-footer">
              {mode === 'login'
                ? 'Sudah punya akun? Login sekarang.'
                : 'Setelah akun dibuat, kembali ke tab Masuk untuk login.'}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
