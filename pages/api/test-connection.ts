import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';

const dbHost = process.env.DB_HOST || '127.0.0.1';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      // Test database connection
      const connection = await pool.getConnection();
      
      // Get database name
      const [rows]: any = await connection.query('SELECT DATABASE() as db_name');
      const dbName = rows[0].db_name;
      
      // Get list of tables
      const [tables]: any = await connection.query('SHOW TABLES');
      
      connection.release();
      
      res.status(200).json({
        status: 'success',
        message: 'Database connected successfully! 🎉',
        database: dbName,
        tables: tables.map((t: any) => Object.values(t)[0]),
        connection_info: {
          host: dbHost === 'localhost' ? '127.0.0.1' : dbHost,
          user: process.env.DB_USER || 'root',
          database: process.env.DB_NAME || 'penjadwalan_ai',
          port: process.env.DB_PORT || '3306'
        }
      });
    } catch (error: any) {
      console.error('Database connection error:', error);
      
      res.status(500).json({
        status: 'error',
        message: 'Failed to connect to database',
        error: error.message,
        hint: {
          message: 'Pastikan MySQL sudah running dan kredensial di .env.local sudah benar',
          steps: [
            '1. Buka XAMPP/WAMP dan pastikan MySQL running (hijau)',
            '2. Buka phpMyAdmin di http://localhost/phpmyadmin',
            '3. Buat database bernama "penjadwalan_ai"',
            '4. Import file database/schema.sql',
            '5. Cek file .env.local di root project'
          ]
        },
        connection_config: {
          host: dbHost === 'localhost' ? '127.0.0.1' : dbHost,
          user: process.env.DB_USER || 'root',
          database: process.env.DB_NAME || 'penjadwalan_ai',
          port: process.env.DB_PORT || '3306',
          password_set: !!process.env.DB_PASSWORD
        }
      });
    }
  } else {
    res.status(405).json({ error: 'Method not allowed' });
  }
}
