const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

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
  console.log('Connecting to database...');
  const connection = await mysql.createConnection({
    host: config.DB_HOST === 'localhost' ? '127.0.0.1' : config.DB_HOST,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    port: parseInt(config.DB_PORT),
  });

  console.log('Altering "jadwal" table columns to be NULLable...');

  await connection.query('ALTER TABLE jadwal MODIFY dosen_id INT NULL');
  console.log('✔ dosen_id is now NULLable');

  await connection.query("ALTER TABLE jadwal MODIFY hari ENUM('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu') NULL");
  console.log('✔ hari is now NULLable');

  await connection.query('ALTER TABLE jadwal MODIFY jam_mulai TIME NULL');
  console.log('✔ jam_mulai is now NULLable');

  await connection.query('ALTER TABLE jadwal MODIFY jam_selesai TIME NULL');
  console.log('✔ jam_selesai is now NULLable');

  await connection.end();
  console.log('Database modification successful! 🎉');
}

run().catch(err => {
  console.error('Error modifying table:', err);
  process.exit(1);
});
