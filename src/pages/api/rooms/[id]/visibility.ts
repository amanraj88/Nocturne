import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabase';
import { getServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { roomManager } from '@/lib/server/rooms';
import { mapDbRoomToRoom } from '@/lib/server/mappers';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST' && req.method !== 'PATCH') {
    res.setHeader('Allow', ['POST', 'PATCH']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { id } = req.query;
  if (!id || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,120}$/.test(id)) {
    return res.status(400).json({ error: 'Invalid room ID' });
  }

  const body = req.body || {};
  const rawPass =
    (typeof req.headers['x-nocturne-listener-pass'] === 'string' && req.headers['x-nocturne-listener-pass']) ||
    (typeof body.listenerPass === 'string' && body.listenerPass) ||
    '';
  const normalizedPass = rawPass.trim().toUpperCase();
  const listenerPass = /^NCT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedPass) ? normalizedPass : '';
  const isPublic =
    typeof body.isPublic === 'boolean'
      ? body.isPublic
      : typeof body.isPrivate === 'boolean'
        ? !body.isPrivate
        : null;

  if (isPublic === null) {
    return res.status(400).json({ error: 'isPublic boolean is required.' });
  }

  if (isSupabaseConfigured()) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required to update room visibility.' });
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
    const admin = getServiceRoleClient() || client;

    const { data: roomRow, error: fetchError } = await admin
      .from('rooms')
      .select('id,slug,title,vibe_tag,description,artwork_id,ambient_color,accent_color,is_private,host_id,host_name,created_at,is_featured')
      .or(`id.eq.${id},slug.eq.${id},id.eq.room-${id}`)
      .maybeSingle();

    if (fetchError || !roomRow) {
      return res.status(404).json({ error: 'Room not found.' });
    }

    if (roomRow.is_featured) {
      return res.status(403).json({ error: 'Featured starter rooms remain public.' });
    }

    // Check optional owner_user_id and listener_pass cleanly in case migration ran
    let ownerUserId: string | null = roomRow.host_id || null;
    let roomListenerPass: string | null = null;
    try {
      const { data: ownerMeta } = await admin
        .from('rooms')
        .select('owner_user_id, listener_pass')
        .eq('id', roomRow.id)
        .maybeSingle();
      if (ownerMeta?.owner_user_id) {
        ownerUserId = ownerMeta.owner_user_id;
      }
      if (ownerMeta?.listener_pass) {
        roomListenerPass = ownerMeta.listener_pass;
      }
    } catch {
      // fallback if migration not yet applied
    }

    const authorizedByPass = Boolean(listenerPass && roomListenerPass && listenerPass === roomListenerPass);
    if (roomRow.host_id !== userId && ownerUserId !== userId && !authorizedByPass) {
      return res.status(403).json({ error: 'Only the room host can change room visibility.' });
    }

    const nowIso = new Date().toISOString();
    let updatedRow: any = null;
    let updateErr: any = null;

    // Try updating both is_public and is_private first; fallback to is_private if column missing
    const fullAttempt = await admin
      .from('rooms')
      .update({ is_public: isPublic, is_private: !isPublic, updated_at: nowIso })
      .eq('id', roomRow.id)
      .select('id,slug,title,vibe_tag,description,artwork_id,ambient_color,accent_color,is_private,is_public,mood,owner_user_id,host_id,host_name,created_at,updated_at,is_featured')
      .maybeSingle();

    if (!fullAttempt.error && fullAttempt.data) {
      updatedRow = fullAttempt.data;
    } else {
      const fallbackAttempt = await admin
        .from('rooms')
        .update({ is_private: !isPublic })
        .eq('id', roomRow.id)
        .select('id,slug,title,vibe_tag,description,artwork_id,ambient_color,accent_color,is_private,host_id,host_name,created_at,is_featured')
        .maybeSingle();
      updatedRow = fallbackAttempt.data;
      updateErr = fallbackAttempt.error;
    }

    if (updateErr || !updatedRow) {
      return res.status(500).json({ error: updateErr?.message || 'Could not update room visibility.' });
    }

    // Keep in-memory state synced if loaded
    try {
      roomManager.setRoomVisibility(roomRow.id, userId, isPublic);
    } catch {
      // ignore if room only resides in Supabase
    }

    return res.status(200).json({
      room: mapDbRoomToRoom(updatedRow, 0),
      isPublic,
    });
  }

  // Offline / In-memory RoomManager fallback
  const actorHeader = req.headers['x-nocturne-client-id'];
  const actorId =
    (typeof actorHeader === 'string' && actorHeader.trim()) ||
    (typeof body.actorId === 'string' && body.actorId.trim()) ||
    '';

  const result = roomManager.setRoomVisibility(id, actorId, isPublic, listenerPass);
  if (result.error) {
    return res.status(result.status || 400).json({ error: result.error });
  }
  return res.status(200).json({ room: result.room, isPublic });
}
