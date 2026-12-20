import type { NextApiRequest, NextApiResponse } from 'next';
import { roomManager } from '@/lib/server/rooms';
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from '@/lib/supabase';
import { getServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { createClient } from '@supabase/supabase-js';
import { mapDbRoomToRoom, mapDbTrackToTrack, mapDbPlaybackToPlayback, mapDbChatToChat } from '@/lib/server/mappers';

// Fallback dummy WebSocket on server if needed
if (typeof window === 'undefined' && typeof globalThis.WebSocket === 'undefined') {
  globalThis.WebSocket = class WebSocket {} as any;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;
  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Room ID is required' });
  }
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id)) {
    return res.status(404).json({ error: 'Room not found' });
  }
  res.setHeader('Cache-Control', 'private, no-store');

  // 1. Strict Supabase Mode (No split-brain fallback)
  if (isSupabaseConfigured()) {
    try {
      const authorization = req.headers.authorization;
      const bearerToken = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
      const client = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
        global: { headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {} },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const rawPass =
        (typeof req.headers['x-nocturne-listener-pass'] === 'string' && req.headers['x-nocturne-listener-pass']) ||
        '';
      const normalizedPass = rawPass.trim().toUpperCase();
      const listenerPass = /^NCT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedPass) ? normalizedPass : '';

      const preflightClient = getServiceRoleClient() || client;
      {
        const { data: preflightRoom } = await preflightClient
          .from('rooms')
          .select('id, is_private, is_active, is_saved, ended_at')
          .or(`slug.eq.${id},id.eq.${id},id.eq.room-${id}`)
          .maybeSingle();
        if (
          preflightRoom &&
          !preflightRoom.is_private &&
          preflightRoom.ended_at &&
          preflightRoom.is_active === false
        ) {
          return res.status(410).json({ status: 'closed', error: 'This room has been closed.' });
        }
      }

      if (bearerToken && listenerPass) {
        try {
          await client.rpc('claim_room_access_with_pass', {
            p_slug_or_id: id,
            p_listener_pass: listenerPass,
          });
        } catch {
          // ignore if migration/function unavailable
        }
      }

      if (bearerToken) {
        try {
          await client.rpc('join_room_by_exact_invite', {
            p_slug_or_id: id,
          });
        } catch {
          // ignore if migration/function unavailable
        }
      }

      const { data: dbRoom, error: roomError } = await client
        .from('rooms')
        .select('id,slug,title,vibe_tag,description,artwork_id,ambient_color,accent_color,mode,is_private,is_public,is_active,is_saved,mood,owner_user_id,listener_pass,host_id,host_name,created_at,ended_at')
        .or(`slug.eq.${id},id.eq.${id},id.eq.room-${id}`)
        .maybeSingle();

      if (roomError) {
        // If remote database connection has a network error, check local fallback
        const localFallback = roomManager.getRoomState(id);
        if (localFallback) {
          return res.status(200).json({
            room: { ...localFallback.room, listenerCount: localFallback.participants.size },
            queue: localFallback.queue,
            playback: localFallback.playback,
            participants: Array.from(localFallback.participants.values()),
            chatMessages: localFallback.chatMessages,
          });
        }
        return res.status(503).json({ error: 'Database service unavailable. Please try again shortly.' });
      }

      if (dbRoom && dbRoom.ended_at && dbRoom.is_active === false) {
        return res.status(410).json({ status: 'closed', error: 'This room has been closed.' });
      }

      if (!dbRoom) {
        // Distinguish closed public rooms (ended_at IS NOT NULL) from genuine 404s / unauthorized private rooms
        const admin = getServiceRoleClient();
        if (admin) {
          const { data: closedCheck } = await admin
            .from('rooms')
            .select('id, is_private, is_active, ended_at')
            .or(`slug.eq.${id},id.eq.${id},id.eq.room-${id}`)
            .maybeSingle();
          if (closedCheck && !closedCheck.is_private && closedCheck.ended_at && closedCheck.is_active === false) {
            return res.status(410).json({ status: 'closed', error: 'This room has been closed.' });
          }
        }
        // Genuine missing room or unauthorized private room -> 404 Not Found
        return res.status(404).json({ error: `Room "${id}" not found` });
      }

      // Check active status and transparently reactivate dormant persisted rooms on relaunch
      let wasDormant = dbRoom.is_active === false;
      try {
        const { data: isActive, error: activeError } = await client.rpc('is_room_active', { p_room_id: dbRoom.id });
        if (!activeError && (isActive === false || dbRoom.is_active === false)) {
          wasDormant = true;
          await client.rpc('reactivate_dormant_room', { p_room_id: dbRoom.id });
        }
      } catch (e) {
        // If RPC fails, continue returning persisted room state
      }

      // The visitor-scoped client applies the room RLS policies to every read.
      // Fetch related records in parallel (+ server clock to cancel DB-vs-client clock skew)
      // Purge expired (>15m) chat messages and resolve caller's first_joined_at visibility cutoff
      const nowMs = Date.now();
      const fifteenMinutesAgoMs = nowMs - 15 * 60 * 1000;
      let callerId: string | null = null;
      let firstJoinedAtMs: number = nowMs;

      if (bearerToken && typeof client.auth?.getUser === 'function') {
        try {
          const { data: userRes } = await client.auth.getUser();
          callerId = userRes?.user?.id || null;
        } catch {}
      }

      if (typeof (client as any).rpc === 'function') {
        try {
          await (client as any).rpc('purge_expired_chat_messages', { p_room_id: dbRoom.id });
        } catch {}
      }

      const [tracksRes, playbackRes, chatRes, pgNowRes] = await Promise.all([
        client.from('tracks').select('*').eq('room_id', dbRoom.id).order('position', { ascending: true }),
        client.from('room_playback').select('*').eq('room_id', dbRoom.id).maybeSingle(),
        client.from('chat_messages').select('*').eq('room_id', dbRoom.id).order('created_at', { ascending: false }).limit(100),
        Promise.resolve(
          typeof (client as any).rpc === 'function'
            ? (client as any).rpc('get_server_now_ms')
            : { data: null, error: null }
        ).catch(() => ({ data: null, error: null })),
      ]);

      if (tracksRes.error || playbackRes.error || chatRes.error) {
        return res.status(503).json({ error: 'Database service unavailable while fetching room details.' });
      }

      const rawTracks = tracksRes.data || [];
      const storagePaths = rawTracks
        .map((t) => t.storage_path)
        .filter((p): p is string => typeof p === 'string' && p.length > 0);

      const signedUrlMap = new Map<string, string>();
      if (storagePaths.length > 0) {
        try {
          const { data: signedResults } = await client.storage
            .from('nocturne-audio')
            .createSignedUrls(storagePaths, 300);
          if (Array.isArray(signedResults)) {
            for (const item of signedResults) {
              if (item.signedUrl && item.path) {
                signedUrlMap.set(item.path, item.signedUrl);
              }
            }
          }
        } catch (e) {
          console.warn('[NOCTURNE State] Signed URL generation warning:', e);
        }
      }

      let activeListeners = 0;
      const participants: Array<{ id: string; name: string; role: string; isHost: boolean; joinedAt: number; avatar?: string }> = [];
      try {
        const cutoffIso = new Date(Date.now() - 75 * 1000).toISOString();
        const { data: memberRows, count } = await client
          .from('room_memberships')
          .select('user_id, display_name, role, joined_at, first_joined_at, last_seen', { count: 'exact' })
          .eq('room_id', dbRoom.id)
          .eq('is_active', true)
          .gte('last_seen', cutoffIso)
          .order('joined_at', { ascending: true });

        if (Array.isArray(memberRows)) {
          const seen = new Set<string>();
          for (const m of memberRows) {
            if (!m.user_id || seen.has(m.user_id)) continue;
            seen.add(m.user_id);
            participants.push({
              id: m.user_id,
              name: m.display_name || 'Anonymous Listener',
              role: m.role === 'host' || m.user_id === dbRoom.host_id ? 'host' : (m.role || 'listener'),
              isHost: m.role === 'host' || m.user_id === dbRoom.host_id,
              joinedAt: m.joined_at ? new Date(m.joined_at).getTime() : Date.now(),
            });
          }
          activeListeners = participants.length;
        } else if (typeof count === 'number') {
          activeListeners = count;
        }
      } catch (e) {}

      const room = {
        ...mapDbRoomToRoom(dbRoom, activeListeners),
        isActive: true,
      };
      const queue = rawTracks.map((row) => {
        const mapped = mapDbTrackToTrack(row);
        if (row.storage_path && signedUrlMap.has(row.storage_path)) {
          mapped.audioUrl = signedUrlMap.get(row.storage_path);
        } else if (row.storage_path) {
          mapped.audioUrl = `/api/rooms/${dbRoom.id}/media/${row.id}`;
        }
        return mapped;
      });
      const playback = mapDbPlaybackToPlayback(playbackRes.data);
      const pgNowMs = pgNowRes && !pgNowRes.error && pgNowRes.data != null ? Number(pgNowRes.data) : NaN;
      if (Number.isFinite(pgNowMs) && playbackRes.data?.updated_at) {
        const pgUpdatedMs = new Date(playbackRes.data.updated_at).getTime();
        if (Number.isFinite(pgUpdatedMs)) {
          const elapsedMs = Math.max(0, pgNowMs - pgUpdatedMs);
          playback.lastUpdatedTimestamp = Date.now() - elapsedMs;
        }
      }
      if (callerId && callerId === dbRoom.host_id) {
        const roomCreatedMs = dbRoom.created_at ? new Date(dbRoom.created_at).getTime() : fifteenMinutesAgoMs;
        firstJoinedAtMs = Math.max(fifteenMinutesAgoMs, Number.isFinite(roomCreatedMs) ? roomCreatedMs : fifteenMinutesAgoMs);
      } else if (callerId) {
        try {
          const { data: selfMembership } = await client
            .from('room_memberships')
            .select('first_joined_at, joined_at')
            .eq('room_id', dbRoom.id)
            .eq('user_id', callerId)
            .maybeSingle();
          const rawFirst = selfMembership?.first_joined_at || selfMembership?.joined_at;
          if (rawFirst) {
            const parsed = new Date(rawFirst).getTime();
            if (Number.isFinite(parsed)) {
              firstJoinedAtMs = parsed;
            }
          }
        } catch {}
      }

      const chatCutoffMs = Math.max(fifteenMinutesAgoMs, firstJoinedAtMs);
      const chatMessages = (chatRes.data || [])
        .filter((row: any) => {
          const createdMs = row?.created_at ? new Date(row.created_at).getTime() : NaN;
          return Number.isFinite(createdMs) ? createdMs >= chatCutoffMs : true;
        })
        .slice().reverse().map(mapDbChatToChat);

      return res.status(200).json({
        room,
        queue,
        playback,
        participants,
        chatMessages,
        firstJoinedAt: new Date(firstJoinedAtMs).toISOString(),
        wasDormant,
      });
    } catch (err: any) {
      return res.status(503).json({ error: 'Database connection failed.' });
    }
  }

  // 2. Strict Local Development Mode (When Supabase is not configured)
  const roomState = roomManager.getRoomState(id);
  if (!roomState) {
    return res.status(404).json({ error: `Room "${id}" not found` });
  }
  const localWasDormant = roomState.room.isActive === false;
  if (localWasDormant) {
    roomManager.setRoomDormant(roomState.room.id, false);
  }

  return res.status(200).json({
    room: {
      ...roomState.room,
      isActive: true,
      listenerCount: roomState.participants.size,
    },
    queue: roomState.queue,
    playback: roomState.playback,
    participants: Array.from(roomState.participants.values()),
    chatMessages: roomState.chatMessages,
    wasDormant: localWasDormant,
  });
}
