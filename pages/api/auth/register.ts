import { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { hashPassword } from '@/lib/auth';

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

  const { nama, email, password } = req.body;

  if (!nama || !email || !password) {
    return res.status(400).json({ error: 'Nama, email, dan password wajib diisi' });
  }

  if (typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ error: 'Format email tidak valid' });
  }

  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password minimal 6 karakter' });
  }

  let connection: Awaited<ReturnType<typeof pool.getConnection>> | null = null;

  try {
    connection = await pool.getConnection();
    await connection.query(CREATE_USERS_TABLE_SQL);

    const [existingRows]: any = await connection.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
      email.trim().toLowerCase()
    ]);

    if (existingRows.length > 0) {
      return res.status(409).json({ error: 'Email sudah terdaftar' });
    }

    const passwordHash = hashPassword(password);

    const [result]: any = await connection.query(
      'INSERT INTO users (nama, email, password_hash) VALUES (?, ?, ?)',
      [nama.trim(), email.trim().toLowerCase(), passwordHash]
    );

    return res.status(201).json({
      message: 'Akun berhasil dibuat',
      user: {
        id: result.insertId,
        nama: nama.trim(),
        email: email.trim().toLowerCase()
      }
    });
  } catch (error: any) {
    console.error('Register error:', error);
    return res.status(500).json({ error: 'Gagal membuat akun' });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}
