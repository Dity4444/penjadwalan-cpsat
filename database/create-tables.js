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
  console.log('Using database configuration:');
  console.log(`Host: ${config.DB_HOST}`);
  console.log(`User: ${config.DB_USER}`);
  console.log(`Database: ${config.DB_NAME}`);
  console.log(`Port: ${config.DB_PORT}`);

  const connection = await mysql.createConnection({
    host: config.DB_HOST === 'localhost' ? '127.0.0.1' : config.DB_HOST,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    port: parseInt(config.DB_PORT),
  });

  console.log('Connected to MySQL successfully.');

  // Create mahasiswa_angkatan table
  console.log('Creating table "mahasiswa_angkatan"...');
  await connection.query(`
    CREATE TABLE IF NOT EXISTS mahasiswa_angkatan (
        id INT AUTO_INCREMENT PRIMARY KEY,
        angkatan INT NOT NULL,
        jumlah_mahasiswa INT NOT NULL DEFAULT 0,
        jumlah_ipk_tinggi INT NOT NULL DEFAULT 0,
        status_aktif TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_angkatan (angkatan)
    )
  `);
  console.log('Table "mahasiswa_angkatan" created successfully.');

  // Create mahasiswa table
  console.log('Creating table "mahasiswa"...');
  await connection.query(`
    CREATE TABLE IF NOT EXISTS mahasiswa (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nim VARCHAR(50) NOT NULL,
        nama VARCHAR(255) NOT NULL,
        angkatan INT NOT NULL,
        ipk DECIMAL(4, 2) NOT NULL DEFAULT 0.00,
        status ENUM('aktif', 'tidak_aktif') NOT NULL DEFAULT 'aktif',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uniq_nim (nim),
        INDEX idx_angkatan (angkatan),
        INDEX idx_status (status),
        INDEX idx_ipk (ipk)
    )
  `);
  console.log('Table "mahasiswa" created successfully.');

  await connection.end();
  console.log('All migrations completed successfully! 🎉');
}

run().catch(err => {
  console.error('Error running migrations:', err);
  process.exit(1);
});
