const mysql = require('mysql2/promise');

(async () => {
  let conn;
  try {
    const connConfig = {
      host: '127.0.0.1',
      port: 3307,
      user: 'root',
      password: '',
      database: 'penjadwalan_ai',
    };
    conn = await mysql.createConnection(connConfig);

    await conn.execute(
      'ALTER TABLE ruangan ADD COLUMN is_aktif TINYINT(1) NOT NULL DEFAULT 1 AFTER tipe'
    );
    console.log('SUCCESS: Kolom is_aktif berhasil ditambahkan ke tabel ruangan');
  } catch (err) {
    if (err.code === 'ER_DUP_FIELDNAME') {
      console.log('INFO: Kolom is_aktif sudah ada, tidak perlu ditambahkan lagi.');
    } else {
      console.error('ERROR:', err.message);
      process.exit(1);
    }
  } finally {
    if (conn) await conn.end();
  }
})();
