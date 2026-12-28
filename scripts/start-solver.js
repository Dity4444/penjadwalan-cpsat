// Menjalankan solver OR-Tools memakai Python dari .venv. Dipanggil oleh "npm run dev".
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { portAktif } = require('./cek-port');

const PORT = 8001; // sama dengan port di python-ortools-service/app.py
const projectDir = path.join(__dirname, '..');

async function main() {
  if (await portAktif(PORT)) {
    console.log(`Solver sudah jalan di port ${PORT}, memakai yang itu.`);
    return;
  }

  // "python" bawaan sistem belum tentu punya FastAPI dan OR-Tools, jadi utamakan .venv
  const python = [
    path.join(projectDir, '.venv', 'Scripts', 'python.exe'),
    path.join(projectDir, '..', '.venv', 'Scripts', 'python.exe')
  ].find(file => fs.existsSync(file)) || 'python';

  const proses = spawn(python, [path.join('python-ortools-service', 'app.py')], {
    cwd: projectDir,
    stdio: 'inherit',
    env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' }
  });
  // Biarkan Python yang menutup diri saat Ctrl+C; skrip ini ikut selesai setelahnya
  process.on('SIGINT', () => {});
  proses.once('error', error => {
    console.error(`Solver gagal dijalankan: ${error.message}`);
    process.exit(1);
  });
  proses.once('exit', kode => process.exit(kode ?? 0));
}

main();
