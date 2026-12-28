/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts}', // palet warna jadwal (lib/warnaJadwal.ts)
  ],
  safelist: [
    // Sidebar card active gradients (dynamically constructed)
    'from-green-600', 'to-green-500',
    'from-purple-600', 'to-purple-500',
    'from-orange-500', 'to-orange-400',
    'from-blue-600', 'to-blue-500',
    'from-emerald-600', 'to-emerald-500',
    'from-rose-600', 'to-rose-500',
    'from-teal-600', 'to-teal-500',
    'from-indigo-600', 'to-indigo-500',
    'from-yellow-500', 'to-amber-500',
    'from-cyan-600', 'to-cyan-500',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1E40AF', // Blue
          light: '#3B82F6',
          dark: '#1E3A8A',
        },
        secondary: {
          DEFAULT: '#EAB308', // Yellow
          light: '#FCD34D',
          dark: '#CA8A04',
        },
      },
    },
  },
  plugins: [],
}
