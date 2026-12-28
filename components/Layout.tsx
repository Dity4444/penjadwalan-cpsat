import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import Image from 'next/image';

type AuthUser = {
  id: number;
  nama: string;
  email: string;
};

export default function Layout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const savedUser = localStorage.getItem('auth_user');

    if (!savedUser) {
      setIsRedirecting(true);
      setAuthChecked(true);
      router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
      return;
    }

    try {
      const parsedUser = JSON.parse(savedUser) as AuthUser;

      if (!parsedUser?.email) {
        localStorage.removeItem('auth_user');
        setIsRedirecting(true);
        setAuthChecked(true);
        router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
        return;
      }

      setCurrentUser(parsedUser);
      setAuthChecked(true);
    } catch (error) {
      localStorage.removeItem('auth_user');
      setIsRedirecting(true);
      setAuthChecked(true);
      router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
      return;
    }
  }, [router]);

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_user');
    }

    router.replace('/login');
  };

  const menuItems = [
    {
      step: 1,
      href: '/mata-kuliah',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 5.5a1.5 1.5 0 011.5-1.5H20v16.5A1.5 1.5 0 0118.5 22H5.5A1.5 1.5 0 014 20.5V5.5z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 8h8M8 12h8M8 16h5" />
        </svg>
      ),
      label: 'Mata Kuliah',
      sublabel: 'Kelola data MK',
      color: 'text-green-500',
      bgColor: 'bg-green-50',
      borderColor: 'border-green-200',
      activeGradient: 'from-green-600 to-green-500',
    },
    {
      step: 2,
      href: '/dosen',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 12a4 4 0 100-8 4 4 0 000 8z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 20a7 7 0 0114 0" />
        </svg>
      ),
      label: 'Dosen',
      sublabel: 'Data & constraint dosen',
      color: 'text-purple-500',
      bgColor: 'bg-purple-50',
      borderColor: 'border-purple-200',
      activeGradient: 'from-purple-600 to-purple-500',
    },
    {
      step: 3,
      href: '/ruangan',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 7a2 2 0 012-2h12a2 2 0 012 2v13H4V7z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 20v-5h6v5M8 10h.01M12 10h.01M16 10h.01" />
        </svg>
      ),
      label: 'Ruangan',
      sublabel: 'Kapasitas ruang kuliah',
      color: 'text-orange-500',
      bgColor: 'bg-orange-50',
      borderColor: 'border-orange-200',
      activeGradient: 'from-orange-500 to-orange-400',
    },
    {
      step: 4,
      href: '/mahasiswa-angkatan',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 12a4 4 0 100-8 4 4 0 000 8z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 20a8 8 0 0116 0" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 7h4M3 11h4" />
        </svg>
      ),
      label: 'Mahasiswa Angkatan',
      sublabel: 'Jumlah per angkatan',
      color: 'text-blue-500',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200',
      activeGradient: 'from-blue-600 to-blue-500',
    },
    {
      step: 5,
      href: '/set-jadwal',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 3v3M17 3v3M4 8h16M5.5 5h13A1.5 1.5 0 0120 6.5v13A1.5 1.5 0 0118.5 21h-13A1.5 1.5 0 014 19.5v-13A1.5 1.5 0 015.5 5z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M8 12h8M8 16h5" />
        </svg>
      ),
      label: 'Set Jadwal',
      sublabel: 'Pilih MK yang dibuka',
      color: 'text-emerald-500',
      bgColor: 'bg-emerald-50',
      borderColor: 'border-emerald-200',
      activeGradient: 'from-emerald-600 to-emerald-500',
    },
    {
      step: 6,
      href: '/rekap-mk-pilihan',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h16M4 12h16M4 18h10" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 16l2 2 4-4" />
        </svg>
      ),
      label: 'Rekap MK Pilihan',
      sublabel: 'Peminat MK pilihan',
      color: 'text-rose-500',
      bgColor: 'bg-rose-50',
      borderColor: 'border-rose-200',
      activeGradient: 'from-rose-600 to-rose-500',
    },
    {
      step: 7,
      href: '/mahasiswa-pilihan',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM19 8v6M22 11h-6" />
        </svg>
      ),
      label: 'Peminat MK Pilihan',
      sublabel: 'Data mahasiswa peminat',
      color: 'text-teal-500',
      bgColor: 'bg-teal-50',
      borderColor: 'border-teal-200',
      activeGradient: 'from-teal-600 to-teal-500',
    },
    {
      step: 8,
      href: '/mata-kuliah-dosen',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 12a4 4 0 100-8 4 4 0 000 8z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 20a7 7 0 0114 0" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 6h6M4 10h6" />
        </svg>
      ),
      label: 'MK Dosen',
      sublabel: 'Penugasan dosen ke MK',
      color: 'text-indigo-500',
      bgColor: 'bg-indigo-50',
      borderColor: 'border-indigo-200',
      activeGradient: 'from-indigo-600 to-indigo-500',
    },
    {
      step: 9,
      href: '/jadwal',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
      label: 'Generate Jadwal',
      sublabel: 'AI Scheduling ✨',
      color: 'text-yellow-500',
      bgColor: 'bg-yellow-50',
      borderColor: 'border-yellow-300',
      activeGradient: 'from-yellow-500 to-amber-500',
    },
  ];

  const isActive = (path: string) => {
    if (path === '/') {
      return router.pathname === '/';
    }
    return router.pathname === path || router.pathname.startsWith(path + '/');
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-sm text-gray-500">Memeriksa sesi login...</p>
      </div>
    );
  }

  if (isRedirecting) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 text-center">
        <div className="max-w-sm rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <p className="text-lg font-semibold text-gray-800">Mengalihkan ke halaman login...</p>
          <p className="mt-2 text-sm text-gray-500">Sesi login tidak ditemukan, jadi sistem akan membuka halaman login terlebih dahulu.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Top Navigation */}
      <nav className="bg-gradient-to-r from-primary to-primary-dark text-white shadow-lg fixed w-full z-30">
        <div className="px-4">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="p-2 rounded-lg hover:bg-white/10 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <Link href="/" className="text-xl font-bold flex items-center">
                <Image
                  src="/H_FC_BG_B.png" 
                  alt="Logo" 
                  width={100} 
                  height={50}
                  className="w-35 h-17"
                />
                <span className="ml-2"></span>
              </Link>
            </div>
            <div className="flex items-center space-x-4">
              <div className="hidden md:block text-sm">
                <span className="text-secondary font-semibold">AI-Powered</span> Scheduling System
              </div>
              {currentUser && (
                <div className="hidden lg:flex items-center space-x-2 rounded-full bg-white/10 px-4 py-2 border border-white/10">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-sm font-semibold uppercase text-white">
                    {currentUser.nama?.charAt(0) || 'U'}
                  </div>
                  <div className="leading-tight">
                    <p className="text-xs text-white/70">Login sebagai</p>
                    <p className="text-sm font-semibold text-white">{currentUser.nama}</p>
                  </div>
                </div>
              )}
              <div className="flex items-center space-x-2">
                <Link
                  href="/profil"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20"
                  aria-label="Buka profil pengguna"
                  title="Profil"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 19a3 3 0 00-6 0" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 14a4 4 0 100-8 4 4 0 000 8z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M5 20h14" />
                  </svg>
                  <span className="hidden sm:inline">Profil</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-500/90 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-500"
                  aria-label="Logout dari sistem"
                  title="Logout"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12H3m0 0 3.5-3.5M3 12l3.5 3.5" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M10 5V4a1 1 0 011-1h7a1 1 0 011 1v16a1 1 0 01-1 1h-7a1 1 0 01-1-1v-1" />
                  </svg>
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-16 h-[calc(100vh-4rem)] bg-white shadow-xl transition-all duration-300 z-20 ${
          sidebarOpen ? 'w-72' : 'w-20'
        }`}
      >
        <div className="p-3 h-full overflow-y-auto scrollbar-thin">
          {sidebarOpen && (
            <div className="mb-3 px-1">
            
            </div>
          )}
          <nav className="space-y-2">
            {menuItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link key={item.href} href={item.href}>
                  {sidebarOpen ? (
                    /* ── Card mode (sidebar open) ── */
                    <div
                      className={`relative flex items-center gap-3 rounded-xl border px-3 py-3 transition-all duration-200 cursor-pointer group ${
                        active
                          ? 'bg-gradient-to-r from-blue-700 to-blue-500 border-transparent text-white shadow-lg shadow-blue-200'
                          : 'bg-gray-50 border-gray-200 hover:bg-blue-50 hover:border-blue-300 hover:shadow-md hover:scale-[1.01]'
                      }`}
                    >
                      {/* Step badge */}
                      <div className={`flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold transition-all duration-200 ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'text-gray-500 bg-white border border-gray-300 group-hover:border-blue-400 group-hover:text-blue-600 group-hover:bg-blue-50'
                      }`}>
                        {item.step}
                      </div>
                      {/* Icon */}
                      <span className={`flex-shrink-0 transition-all duration-200 ${
                        active ? 'text-white' : `${item.color} group-hover:text-blue-600`
                      }`}>
                        {item.icon}
                      </span>
                      {/* Text */}
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold leading-tight truncate transition-colors duration-200 ${
                          active ? 'text-white' : 'text-gray-800 group-hover:text-blue-800'
                        }`}>{item.label}</p>
                        <p className={`text-[11px] leading-tight truncate mt-0.5 transition-colors duration-200 ${
                          active ? 'text-white/70' : 'text-gray-400 group-hover:text-blue-400'
                        }`}>{item.sublabel}</p>
                      </div>
                      {/* Hover / Active chevron */}
                      {active ? (
                        <svg className="w-4 h-4 text-white/60 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4 text-gray-300 flex-shrink-0 opacity-0 group-hover:opacity-100 group-hover:text-blue-400 transition-all duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      )}
                    </div>
                  ) : (
                    /* ── Icon-only mode (sidebar collapsed) ── */
                    <div
                      title={`${item.step}. ${item.label}`}
                      className={`relative flex flex-col items-center justify-center gap-1 rounded-xl border py-3 transition-all duration-200 cursor-pointer group ${
                        active
                          ? 'bg-gradient-to-b from-blue-700 to-blue-500 border-transparent text-white shadow-lg shadow-blue-200'
                          : 'bg-gray-50 border-gray-200 hover:bg-blue-50 hover:border-blue-300 hover:shadow-md hover:scale-[1.04]'
                      }`}
                    >
                      <span className={`text-[9px] font-bold transition-colors duration-200 ${
                        active ? 'text-white/70' : 'text-gray-400 group-hover:text-blue-500'
                      }`}>{item.step}</span>
                      <span className={`transition-colors duration-200 ${
                        active ? 'text-white' : `${item.color} group-hover:text-blue-600`
                      }`}>
                        {item.icon}
                      </span>
                    </div>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main Content */}
      <main
        className={`pt-16 transition-all duration-300 ${
          sidebarOpen ? 'ml-72' : 'ml-20'
        }`}
      >
        <div className="p-6">
          {children}
        </div>
      </main>
    </div>
  );
}
