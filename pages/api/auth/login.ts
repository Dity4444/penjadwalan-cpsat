import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { verifyPassword } from '@/lib/auth';

const CREATE_USERS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )
`;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email dan password wajib diisi' });
  }

  let connection: Awaited<ReturnType<typeof pool.getConnection>> | null = null;

  try {
    connection = await pool.getConnection();
    await connection.query(CREATE_USERS_TABLE_SQL);

    const [rows]: any = await connection.query(
      'SELECT id, nama, email, password_hash FROM users WHERE email = ? LIMIT 1',
      [String(email).trim().toLowerCase()]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Email atau password salah' });
    }

    const user = rows[0];
    const validPassword = verifyPassword(String(password), user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Email atau password salah' });
    }

    return res.status(200).json({
      message: 'Login berhasil',
      user: {
        id: user.id,
        nama: user.nama,
        email: user.email
      }
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Gagal login' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}
