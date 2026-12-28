import type { NextApiRequest, NextApiResponse } from 'next';
import pool from '@/lib/db';
import { GalatRencana, periksaRencana } from '@/lib/rencanaJadwal';

/**
 * Rencana perubahan satu sesi jadwal. Body: { jadwal_id, rencana?: { hari, jam_mulai, ruangan_id } }.
 * Mengembalikan daftar slot sah untuk sesi itu dan, bila rencana dikirim, hasil pemeriksaannya.
 * Tidak mengubah data; perubahan diterapkan lewat PUT /api/jadwal.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const jadwalId = Number(req.body?.jadwal_id);
  if (!Number.isInteger(jadwalId) || jadwalId <= 0) return res.status(400).json({ error: 'jadwal_id wajib diisi.' });

  const r = req.body?.rencana;
  const rencana = r && r.hari && r.jam_mulai
    ? { hari: String(r.hari), jam_mulai: String(r.jam_mulai), ruangan_id: r.ruangan_id ? Number(r.ruangan_id) : null }
    : undefined;
  try {
    return res.status(200).json(await periksaRencana(pool, jadwalId, rencana));
  } catch (error) {
    if (error instanceof GalatRencana) return res.status(error.status).json({ error: error.message });
    console.error('[jadwal-rencana]', error);
    return res.status(500).json({ error: 'Gagal memeriksa rencana perubahan jadwal.' });
  }
}
