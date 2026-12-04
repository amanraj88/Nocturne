import type { NextApiRequest, NextApiResponse } from 'next';
import { createClient } from '@supabase/supabase-js';
import { isSupabaseConfigured, getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabase';
import { getServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { roomManager } from '@/lib/server/rooms';
import { mapDbRoomToRoom } from '@/lib/server/mappers';
import type { Room } from '@/types';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (isSupabaseConfigured()) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(200).json({ rooms: [] });
    }

    const client = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userRes, error: userError } = await client.auth.getUser();
    if (userError || !userRes?.user?.id) {
      return res.status(200).json({ rooms: [] });
    }

    const userId = userRes.user.id;
    const admin = getServiceRoleClient() || client;

    let rows: any[] = [];
    const richQuery = await admin
      .from('rooms')
      .select('id,slug,title,vibe_tag,description,artwork_id,ambient_color,accent_color,is_private,is_public,mood,owner_user_id,host_id,host_name,created_at,updated_at,is_featured')
      .or(`owner_user_id.eq.${userId},host_id.eq.${userId}`)
      .eq('is_featured', false)
      .order('updated_at', { ascending: false })
      .limit(50);

    if (!richQuery.error && Array.isArray(richQuery.data)) {
      rows = richQuery.data;
    } else {
      const basicQuery = await admin
        .from('rooms')
        .select('id,slug,title,vibe_tag,description,artwork_id,ambient_color,accent_color,is_private,host_id,host_name,created_at,is_featured')
        .eq('host_id', userId)
        .eq('is_featured', false)
        .order('created_at', { ascending: false })
        .limit(50);
      rows = Array.isArray(basicQuery.data) ? basicQuery.data : [];
    }

    // Fetch track counts per owned room cleanly
    const roomIds = rows.map((r) => r.id).filter(Boolean);
    const trackCounts = new Map<string, number>();
    if (roomIds.length > 0) {
      const { data: trackRows } = await admin
        .from('tracks')
        .select('room_id')
        .in('room_id', roomIds);
      if (Array.isArray(trackRows)) {
        for (const row of trackRows) {
          if (row.room_id) {
            trackCounts.set(row.room_id, (trackCounts.get(row.room_id) || 0) + 1);
          }
        }
      }
    }

    const rooms: Room[] = rows.map((row) => ({
      ...mapDbRoomToRoom(row, 0),
      trackCount: trackCounts.get(row.id) ?? 0,
    }));

    return res.status(200).json({ rooms });
  }

  const clientHeader = req.headers['x-nocturne-client-id'];
  const clientId = typeof clientHeader === 'string' ? clientHeader.trim() : '';
  return res.status(200).json({ rooms: roomManager.getMyRooms(clientId) });
}
