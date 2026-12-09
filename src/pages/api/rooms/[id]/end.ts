import type { NextApiRequest, NextApiResponse } from 'next';
import { isSupabaseConfigured, getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabase';
import { getServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { createClient } from '@supabase/supabase-js';
import { roomManager } from '@/lib/server/rooms';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { id } = req.query;
  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Room ID is required' });
  }

  const rawPass =
    (typeof req.headers['x-nocturne-listener-pass'] === 'string' && req.headers['x-nocturne-listener-pass']) ||
    (typeof req.body?.listenerPass === 'string' && req.body.listenerPass) ||
    '';
  const normalizedPass = rawPass.trim().toUpperCase();
  const listenerPass = /^NCT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedPass) ? normalizedPass : '';

  // Strict Supabase Mode
  if (isSupabaseConfigured()) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required to end room' });
    }

    const client = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userRes, error: userError } = await client.auth.getUser();
    if (userError || !userRes?.user?.id) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    const userId = userRes.user.id;
    const admin = getServiceRoleClient() || client;

    // Check room host (supports either full ID or slug)
    const { data: room, error: roomError } = await admin
      .from('rooms')
      .select('id, host_id, owner_user_id, listener_pass, is_featured, is_saved')
      .or(`id.eq.${id},slug.eq.${id},id.eq.room-${id}`)
      .maybeSingle();

    if (roomError || !room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    if (room.is_featured) {
      return res.status(403).json({ error: 'Editorial featured lounges cannot be closed.' });
    }

    const authorizedByPass = Boolean(
      listenerPass && room.listener_pass && listenerPass === room.listener_pass
    );
    const isOwner = room.host_id === userId || room.owner_user_id === userId;

    if (!isOwner && !authorizedByPass) {
      return res.status(403).json({ error: 'Only the room host can close this room.' });
    }

    const nowIso = new Date().toISOString();
    const shouldSave =
      typeof req.body?.isSaved === 'boolean' ? req.body.isSaved : Boolean(room.is_saved);

    // Mark room dormant (is_active = false) so it disappears from All Rooms
    // while preserving the room & tracks for Saved Rooms / cross-device relaunch.
    const { error: deactivateError } = await admin
      .from('rooms')
      .update({
        is_active: false,
        is_saved: shouldSave,
        ended_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', room.id);

    if (deactivateError) {
      return res.status(500).json({ error: 'Failed to close room: ' + deactivateError.message });
    }

    await admin
      .from('room_playback')
      .update({ is_playing: false, updated_at: nowIso })
      .eq('room_id', room.id);

    await admin
      .from('room_memberships')
      .update({ is_active: false, last_seen: nowIso })
      .eq('room_id', room.id);

    return res.status(200).json({ ok: true, message: 'Room successfully closed', dormant: true });
  }

  // In-memory fallback mode
  const closed = roomManager.setRoomDormant(id, true);
  return res.status(200).json({ ok: closed, dormant: true });
}
