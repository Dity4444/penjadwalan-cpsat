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

    const [result] = await conn.execute(
      `UPDATE mata_kuliah
       SET semester = 0
       WHERE is_pilihan = 1
         AND LOWER(nama) <> 'fundamen sains data'`
    );

    const [fundamenResult] = await conn.execute(
      `UPDATE mata_kuliah
       SET semester = 3,
           is_pilihan = 1
       WHERE LOWER(nama) = 'fundamen sains data'`
    );

    console.log(`SUCCESS: ${result.affectedRows} mata kuliah pilihan diubah ke semester = 0 (Bebas)`);
    console.log(`SUCCESS: ${fundamenResult.affectedRows} data Fundamen Sains Data diset semester = 3 dan tetap pilihan`);
  } catch (err) {
    console.error('ERROR:', err.message);
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
})();
