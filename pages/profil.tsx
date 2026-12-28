import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';

type AuthUser = {
  id: number;
  nama: string;
  email: string;
};

export default function ProfilPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const savedUser = localStorage.getItem('auth_user');

    if (!savedUser) {
      router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
      return;
    }

    try {
      const parsed = JSON.parse(savedUser) as AuthUser;
      setUser(parsed);
    } catch (error) {
      localStorage.removeItem('auth_user');
      router.replace(`/login?next=${encodeURIComponent(router.asPath)}`);
    }
  }, [router]);

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_user');
    }

    router.replace('/login');
  };

  return (
    <Layout>
      <div className="max-w-2xl mx-auto">
        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-7">
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Profil Akun</h1>
          <p className="text-sm text-gray-500 mb-6">Informasi akun yang sedang login</p>

          <div className="space-y-4 mb-6">
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Nama</p>
              <p className="text-gray-800 font-medium">{user?.nama || '-'}</p>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Email</p>
              <p className="text-gray-800 font-medium">{user?.email || '-'}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition-colors"
          >
            Logout
          </button>
        </div>
      </div>
    </Layout>
  );
}
