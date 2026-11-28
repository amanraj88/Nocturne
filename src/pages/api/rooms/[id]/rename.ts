import type { NextApiRequest, NextApiResponse } from 'next';
import { isSupabaseConfigured, getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabase';
import { createClient } from '@supabase/supabase-js';
import { getServiceRoleClient } from '@/lib/server/supabaseAdmin';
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

  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id)) {
    return res.status(404).json({ error: 'Room not found' });
  }

  const rawName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
  if (!rawName || rawName.length > 60) {
    return res.status(400).json({ error: 'Valid display name (1-60 characters) is required' });
  }

  if (isSupabaseConfigured()) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required to update display name' });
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

    const { data: room, error: roomError } = await client
      .from('rooms')
      .select('id, host_id')
      .or(`id.eq.${id},slug.eq.${id},id.eq.room-${id}`)
      .maybeSingle();

    if (roomError || !room) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const admin = getServiceRoleClient();
    const db = admin || client;

    // 1. Upsert membership display name
    await db
      .from('room_memberships')
      .upsert(
        {
          room_id: room.id,
          user_id: userId,
          display_name: rawName,
          role: room.host_id === userId ? 'host' : 'listener',
          is_active: true,
          last_seen: new Date().toISOString(),
        },
        { onConflict: 'room_id,user_id' }
      );

    // 2. Propagate display name to past chat messages and queued tracks
    if (admin) {
      await Promise.all([
        admin
          .from('chat_messages')
          .update({ user_name: rawName })
          .eq('room_id', room.id)
          .eq('user_id', userId)
          .eq('is_system', false),
        admin
          .from('tracks')
          .update({ added_by_name: rawName })
          .eq('room_id', room.id)
          .eq('added_by_id', userId),
        ...(room.host_id === userId
          ? [admin.from('rooms').update({ host_name: rawName }).eq('id', room.id)]
          : []),
      ]);
    }

    return res.status(200).json({ ok: true, userId, displayName: rawName });
  }

  // Local dev fallback
  const state = roomManager.getRoomState(id);
  if (!state) {
    return res.status(404).json({ error: `Room "${id}" not found` });
  }

  const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
  if (userId) {
    const member = state.participants.get(userId);
    if (member) {
      member.name = rawName;
    }
    if (state.room.host?.id === userId) {
      state.room.host.name = rawName;
    }
    for (const msg of state.chatMessages) {
      if (msg.user?.id === userId && !msg.isSystem) {
        msg.user.name = rawName;
      }
    }
    for (const track of state.queue) {
      if (track.addedBy?.id === userId) {
        track.addedBy.name = rawName;
      }
    }
  }

  return res.status(200).json({ ok: true, userId, displayName: rawName });
}
