// Menyalakan MySQL XAMPP jika belum jalan. Dipanggil oleh "npm run dev".
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { portAktif } = require('./cek-port');

const BATAS_TUNGGU_DETIK = 30;
const XAMPP_DIR = process.env.XAMPP_DIR || 'C:\\xampp';

function bacaEnvLocal() {
  const file = path.join(__dirname, '..', '.env.local');
  const env = {};
  if (!fs.existsSync(file)) return env;
  for (const baris of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const cocok = baris.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/);
    if (cocok) env[cocok[1]] = cocok[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return env;
}

async function main() {
  const env = { ...bacaEnvLocal(), ...process.env };
  const port = parseInt(env.DB_PORT || '3307', 10);
  const host = !env.DB_HOST || env.DB_HOST === 'localhost' ? '127.0.0.1' : env.DB_HOST;

  if (await portAktif(port, host)) {
    console.log(`[mysql] Sudah jalan di port ${port}.`);
    return;
  }

  const mysqld = path.join(XAMPP_DIR, 'mysql', 'bin', 'mysqld.exe');
  const config = path.join(XAMPP_DIR, 'mysql', 'bin', 'my.ini');
  if (host !== '127.0.0.1' || !fs.existsSync(mysqld)) {
    console.warn(`[mysql] Tidak aktif di ${host}:${port} dan tidak bisa dinyalakan otomatis. Nyalakan secara manual.`);
    return;
  }

  console.log('[mysql] Menyalakan MySQL XAMPP...');
  // Dilepas dari terminal ini supaya Ctrl+C tidak mematikan database secara paksa
  const proses = spawn(mysqld, [`--defaults-file=${config}`, '--standalone'], {
    cwd: XAMPP_DIR,
    detached: true,
    stdio: 'ignore',
    windowsHide: true
  });
  let gagal = false;
  proses.once('error', () => { gagal = true; });
  proses.once('exit', () => { gagal = true; });
  proses.unref();

  const batas = Date.now() + BATAS_TUNGGU_DETIK * 1000;
  while (!gagal && Date.now() < batas) {
    if (await portAktif(port, host)) {
      console.log(`[mysql] Siap di port ${port}.`);
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  console.warn(`[mysql] Gagal dinyalakan. Cek ${path.join(XAMPP_DIR, 'mysql', 'data', 'mysql_error.log')}`);
}

main();
