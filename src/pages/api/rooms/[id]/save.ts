import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabase';
import { getServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { roomManager } from '@/lib/server/rooms';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { id } = req.query;
  if (!id || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(id)) {
    return res.status(400).json({ error: 'Invalid room ID' });
  }

  const saved = Boolean(req.body?.saved);
  const rawPass =
    (typeof req.headers['x-nocturne-listener-pass'] === 'string' && req.headers['x-nocturne-listener-pass']) ||
    (typeof req.body?.listenerPass === 'string' && req.body.listenerPass) ||
    '';
  const normalizedPass = rawPass.trim().toUpperCase();
  const listenerPass = /^NCT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedPass) ? normalizedPass : '';

  if (isSupabaseConfigured()) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    let userId: string | null = null;
    let userClient: any = null;

    if (token) {
      userClient = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userRes } = await userClient.auth.getUser();
      if (userRes?.user?.id) {
        userId = userRes.user.id;
      }
    }

    const admin = getServiceRoleClient() || userClient;
    if (!admin) {
      return res.status(200).json({ ok: false, saved });
    }

    const { data: roomRow } = await admin
      .from('rooms')
      .select('id, host_id, owner_user_id, listener_pass, is_featured')
      .or(`id.eq.${id},slug.eq.${id},id.eq.room-${id}`)
      .maybeSingle();

    if (!roomRow) {
      return res.status(404).json({ error: 'Room not found.' });
    }

    const authorizedByPass = Boolean(
      listenerPass && roomRow.listener_pass && listenerPass === roomRow.listener_pass
    );
    const isOwner = Boolean(
      userId && (roomRow.host_id === userId || roomRow.owner_user_id === userId)
    );

    if (isOwner || authorizedByPass) {
      const { error: updateError } = await admin
        .from('rooms')
        .update({ is_saved: saved, updated_at: new Date().toISOString() })
        .eq('id', roomRow.id);
      if (updateError) {
        return res.status(500).json({ error: updateError.message });
      }
    }

    try {
      roomManager.setRoomSaved(roomRow.id, saved);
    } catch {
      // ignore
    }

    return res.status(200).json({ ok: true, saved });
  }

  roomManager.setRoomSaved(id, saved);
  return res.status(200).json({ ok: true, saved });
}
