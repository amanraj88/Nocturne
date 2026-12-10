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

  const body = req.body || {};
  const actionType = body.action;
  if (actionType !== 'reorder' && actionType !== 'clear_upcoming') {
    return res.status(400).json({ error: 'Unsupported queue action.' });
  }

  if (isSupabaseConfigured()) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required to manage room queue.' });
    }

    const client = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userRes, error: userError } = await client.auth.getUser();
    if (userError || !userRes?.user?.id) {
      return res.status(401).json({ error: 'Invalid or expired session.' });
    }
    const userId = userRes.user.id;

    const admin = getServiceRoleClient();
    const db = admin || client;

    const { data: room, error: roomError } = await db
      .from('rooms')
      .select('id, host_id, listener_pass')
      .or(`id.eq.${id},slug.eq.${id},id.eq.room-${id}`)
      .maybeSingle();

    if (roomError || !room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const rawPass =
      (typeof req.headers['x-nocturne-listener-pass'] === 'string' && req.headers['x-nocturne-listener-pass']) ||
      (typeof body.listenerPass === 'string' && body.listenerPass) ||
      '';
    const normalizedPass = rawPass.trim().toUpperCase();
    const isHostById = room.host_id === userId;
    const isHostByPass = Boolean(
      normalizedPass &&
      room.listener_pass &&
      room.listener_pass === normalizedPass
    );

    let isAdminMember = false;
    if (!isHostById && !isHostByPass) {
      const { data: membership } = await db
        .from('room_memberships')
        .select('role')
        .eq('room_id', room.id)
        .eq('user_id', userId)
        .eq('is_active', true)
        .maybeSingle();
      isAdminMember = membership?.role === 'cohost' || membership?.role === 'admin';
    }

    if (!isHostById && !isHostByPass && !isAdminMember) {
      return res.status(403).json({ error: 'Only the room host or admin can modify queue order.' });
    }

    if (!admin) {
      return res.status(503).json({ error: 'Queue admin service unavailable.' });
    }

    if (actionType === 'reorder') {
      const trackIds: string[] = Array.isArray(body.trackIds)
        ? Array.from(
            new Set(
              body.trackIds.filter((t: unknown): t is string => typeof t === 'string' && t.length > 0)
            )
          )
        : [];
      if (trackIds.length === 0) {
        return res.status(400).json({ error: 'trackIds array is required.' });
      }

      const results = await Promise.all(
        trackIds.map((trackId: string, index: number) =>
          admin
            .from('tracks')
            .update({ position: index })
            .eq('id', trackId)
            .eq('room_id', room.id)
        )
      );

      const firstError = results.find((r) => r.error)?.error;
      if (firstError) {
        // Gracefully report when position column grant migration hasn't been applied yet
        if (firstError.code === '42501') {
          return res.status(200).json({ ok: true, migrationPending: true });
        }
        return res.status(500).json({ error: firstError.message });
      }
      return res.status(200).json({ ok: true });
    }

    // actionType === 'clear_upcoming'
    const removeIds = Array.isArray(body.removeTrackIds)
      ? body.removeTrackIds.filter((t: unknown): t is string => typeof t === 'string' && t.length > 0)
      : [];
    if (removeIds.length > 0) {
      const { error: deleteError } = await admin
        .from('tracks')
        .delete()
        .in('id', removeIds)
        .eq('room_id', room.id);
      if (deleteError) {
        return res.status(500).json({ error: deleteError.message });
      }
    }
    return res.status(200).json({ ok: true });
  }

  // Local dev fallback
  const state = roomManager.getRoomState(id);
  if (!state) {
    return res.status(404).json({ error: 'Room not found' });
  }

  if (actionType === 'reorder') {
    const trackIds = Array.isArray(body.trackIds)
      ? body.trackIds.filter((t: unknown): t is string => typeof t === 'string')
      : [];
    const orderMap = new Map<string, number>();
    trackIds.forEach((tid: string, idx: number) => {
      if (!orderMap.has(tid)) orderMap.set(tid, idx);
    });
    const reordered = [...state.queue].sort((a, b) => {
      const ia = orderMap.has(a.id) ? (orderMap.get(a.id) as number) : Number.MAX_SAFE_INTEGER;
      const ib = orderMap.has(b.id) ? (orderMap.get(b.id) as number) : Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
    roomManager.updateQueue(state.room.id, reordered);
    return res.status(200).json({ ok: true });
  }

  const currentTrackId = typeof body.currentTrackId === 'string' && body.currentTrackId
    ? body.currentTrackId
    : state.playback.currentTrackId;
  const activeIdx = currentTrackId
    ? state.queue.findIndex((t) => t.id === currentTrackId || t.youtubeId === currentTrackId)
    : 0;
  const keepCount = activeIdx >= 0 ? activeIdx + 1 : (state.queue.length > 0 ? 1 : 0);
  roomManager.updateQueue(state.room.id, state.queue.slice(0, keepCount));
  return res.status(200).json({ ok: true });
}
