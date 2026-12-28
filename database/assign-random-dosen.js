const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

// Parse .env.local file to get db credentials
function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env.local');
  if (!fs.existsSync(envPath)) {
    console.error('.env.local file not found at:', envPath);
    process.exit(1);
  }

  const content = fs.readFileSync(envPath, 'utf8');
  const config = {
    DB_HOST: '127.0.0.1',
    DB_USER: 'root',
    DB_PASSWORD: '',
    DB_NAME: 'penjadwalan_ai',
    DB_PORT: '3307',
  };

  content.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const parts = trimmed.split('=');
    if (parts.length >= 2) {
      const key = parts[0].trim();
      const val = parts.slice(1).join('=').trim();
      config[key] = val;
    }
  });

  return config;
}

async function run() {
  const config = loadEnv();
  const connection = await mysql.createConnection({
    host: config.DB_HOST === 'localhost' ? '127.0.0.1' : config.DB_HOST,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    port: parseInt(config.DB_PORT),
  });

  console.log('Connected to MySQL successfully.');

  // Fetch all dosen and mata_kuliah
  const [dosenRows] = await connection.query('SELECT id, nama FROM dosen');
  const [mataKuliahRows] = await connection.query('SELECT id, nama FROM mata_kuliah');

  if (dosenRows.length === 0 || mataKuliahRows.length === 0) {
    console.error('Harap pastikan tabel dosen dan mata_kuliah tidak kosong.');
    await connection.end();
    process.exit(1);
  }

  console.log(`Ditemukan ${dosenRows.length} dosen dan ${mataKuliahRows.length} mata kuliah.`);

  // Clear existing assignments
  console.log('Mengosongkan tabel mata_kuliah_dosen...');
  await connection.query('DELETE FROM mata_kuliah_dosen');

  // Assign random dosen to each mata_kuliah
  console.log('Memulai proses pengisian acak...');
  const insertValues = [];

  for (const mk of mataKuliahRows) {
    // Tentukan jumlah dosen acak (1 sampai 3 dosen)
    const numDosen = Math.floor(Math.random() * 3) + 1; // 1, 2, atau 3 dosen
    
    // Shuffle dosen dan pilih numDosen pertama
    const shuffledDosen = [...dosenRows].sort(() => 0.5 - Math.random());
    const selectedDosen = shuffledDosen.slice(0, numDosen);

    for (const d of selectedDosen) {
      insertValues.push([mk.id, d.id]);
    }
    console.log(`Mata Kuliah "${mk.nama}" diampu oleh ${numDosen} dosen: ${selectedDosen.map(d => d.nama).join(', ')}`);
  }

  if (insertValues.length > 0) {
    await connection.query(
      'INSERT INTO mata_kuliah_dosen (mata_kuliah_id, dosen_id) VALUES ?',
      [insertValues]
    );
  }

  console.log(`\nBerhasil memetakan secara acak! Total ${insertValues.length} relasi mata_kuliah-dosen disimpan.`);
  await connection.end();
}

run().catch(err => {
  console.error('Error seeding assignments:', err);
  process.exit(1);
});
