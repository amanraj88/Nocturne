import type { NextApiRequest, NextApiResponse } from 'next';
import { roomManager } from '@/lib/server/rooms';
import { isSupabaseConfigured } from '@/lib/supabase';
import { getServiceRoleClient } from '@/lib/server/supabaseAdmin';
import { mapDbRoomToRoom } from '@/lib/server/mappers';
import { createClient } from '@supabase/supabase-js';
import { Room } from '@/types';

// Fallback dummy WebSocket on server if needed
if (typeof window === 'undefined' && typeof globalThis.WebSocket === 'undefined') {
  globalThis.WebSocket = class WebSocket {} as any;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

  if (req.method === 'GET') {
    // 1. Strict Supabase Mode (with graceful fallback if database service is offline/unmigrated)
    if (isSupabaseConfigured()) {
      try {
        const admin = getServiceRoleClient();
        if (admin) {
          const hydrateRoomTracks = async (rooms: Room[]): Promise<Room[]> => {
            const roomIds = rooms.map((r) => r.id).filter(Boolean);
            if (roomIds.length === 0) return rooms;
            try {
              const [playbackRes, tracksRes] = await Promise.all([
                admin
                  .from('room_playback')
                  .select('room_id,current_track_id,is_playing')
                  .in('room_id', roomIds),
                admin
                  .from('tracks')
                  .select('id,room_id,title,artist,album_art,youtube_id,position')
                  .in('room_id', roomIds)
                  .order('position', { ascending: true }),
              ]);

              const playbackByRoom = new Map<string, { current_track_id?: string | null }>();
              if (Array.isArray(playbackRes.data)) {
                for (const pb of playbackRes.data) {
                  if (pb?.room_id) playbackByRoom.set(pb.room_id, pb);
                }
              }

              const tracksByRoom = new Map<string, any[]>();
              if (Array.isArray(tracksRes.data)) {
                for (const tr of tracksRes.data) {
                  if (!tr?.room_id) continue;
                  const bucket = tracksByRoom.get(tr.room_id);
                  if (bucket) bucket.push(tr);
                  else tracksByRoom.set(tr.room_id, [tr]);
                }
              }

              return rooms.map((room) => {
                const roomTracks = tracksByRoom.get(room.id) || [];
                const playbackRow = playbackByRoom.get(room.id);
                const activeId = playbackRow?.current_track_id || room.currentTrackId || '';
                const resolvedTrack =
                  (activeId ? roomTracks.find((t) => t.id === activeId) : undefined) ||
                  roomTracks[0] ||
                  null;

                if (!resolvedTrack || !resolvedTrack.title) {
                  return roomTracks.length > 0 ? { ...room, trackCount: roomTracks.length } : room;
                }

                const ytId = resolvedTrack.youtube_id || undefined;
                const albumArt = resolvedTrack.album_art || undefined;
                const thumbnailUrl = ytId
                  ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
                  : albumArt;

                return {
                  ...room,
                  currentTrackId: resolvedTrack.id || activeId,
                  trackCount: roomTracks.length > 0 ? roomTracks.length : room.trackCount,
                  currentTrack: {
                    id: resolvedTrack.id,
                    title: resolvedTrack.title,
                    artist: resolvedTrack.artist || undefined,
                    albumArt,
                    thumbnailUrl,
                    youtubeId: ytId,
                  },
                };
              });
            } catch {
              return rooms;
            }
          };

          // Use active room lifecycle function (enforcing 5-min grace policy & honest presence)
          const { data: dbRooms, error } = await admin.rpc('get_active_rooms');

          if (!error && Array.isArray(dbRooms)) {
            const baseRooms: Room[] = dbRooms.map((dbR: any) =>
              mapDbRoomToRoom(dbR, Number(dbR.listener_count) || 0)
            );
            const rooms = await hydrateRoomTracks(baseRooms);
            return res.status(200).json({ rooms });
          }

          // Fallback query if RPC is unmigrated
          const { data: fallbackRooms, error: fbError } = await admin
            .from('rooms')
            .select('id,slug,title,vibe_tag,description,artwork_id,ambient_color,accent_color,is_private,host_id,host_name,created_at,is_featured')
            .eq('is_private', false)
            .eq('is_featured', false)
            .not('host_id', 'is', null)
            .gte('created_at', new Date(Date.now() - 5 * 60 * 1000).toISOString())
            .order('created_at', { ascending: false });

          if (!fbError && Array.isArray(fallbackRooms)) {
            const baseRooms: Room[] = fallbackRooms.map((dbR) => mapDbRoomToRoom(dbR, 0));
            const rooms = await hydrateRoomTracks(baseRooms);
            return res.status(200).json({ rooms });
          }
        }
      } catch {
        // Fall through to in-memory manager
      }
    }

    // 2. Local In-Memory Development Mode
    const rooms = roomManager.getAllRooms();
    return res.status(200).json({ rooms });
  }

  if (req.method === 'POST') {
    const { name, description, slug, artworkId, tags, host, vibeTag, mode, isPrivate, isPublic, mood, listenerPass, recoveryKeyHash } = req.body || {};
    const resolvedIsPrivate = typeof isPublic === 'boolean' ? !isPublic : Boolean(isPrivate);
    const cleanMood = typeof mood === 'string' && mood.trim() ? mood.trim().slice(0, 60) : undefined;
    const rawPass =
      (typeof req.headers['x-nocturne-listener-pass'] === 'string' && req.headers['x-nocturne-listener-pass']) ||
      (typeof listenerPass === 'string' && listenerPass) ||
      '';
    const normalizedPass = rawPass.trim().toUpperCase();
    const cleanListenerPass = /^NCT-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedPass) ? normalizedPass : undefined;
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 60) {
      return res.status(400).json({ error: 'Room name must be between 2 and 60 characters.' });
    }

    const cleanSlug = typeof slug === 'string'
      ? slug.trim().toLowerCase()
      : name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    if (!cleanSlug || cleanSlug.length > 70 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      return res.status(400).json({ error: 'Room link must use lowercase letters, numbers, and hyphens.' });
    }

    if (mode !== undefined && mode !== 'collaborative') {
      return res.status(400).json({ error: 'Choose a valid listening mode.' });
    }

    const validArtwork = ['noc-01', 'noc-02', 'noc-03'];
    const chosenArtwork = validArtwork.includes(artworkId) ? artworkId : 'noc-01';

    const cleanHost = host && typeof host === 'object'
      ? {
          id: typeof host.id === 'string' ? host.id.slice(0, 80) : `usr-${Date.now().toString(36)}`,
          name: typeof host.name === 'string' ? host.name.trim().slice(0, 60) || 'Guest Curator' : 'Guest Curator',
          role: 'host' as const,
          isListening: true,
          joinedAt: 'Just now',
        }
      : undefined;

    // 1. Supabase Mode (Atomic RPC Execution)
    if (isSupabaseConfigured()) {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Authentication required to create a lounge.' });
      }

      try {
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Authorization: authHeader } },
          auth: { persistSession: false, autoRefreshToken: false },
        });

        const syncCreatedRoomMeta = async (createdRow: any) => {
          const admin = getServiceRoleClient();
          if (admin && createdRow?.id) {
            try {
              await admin
                .from('rooms')
                .update({
                  is_public: !resolvedIsPrivate,
                  is_private: resolvedIsPrivate,
                  is_saved: true,
                  owner_user_id: createdRow.host_id || null,
                  ...(cleanMood ? { mood: cleanMood } : {}),
                  ...(cleanListenerPass ? { listener_pass: cleanListenerPass } : {}),
                })
                .eq('id', createdRow.id);

              // Deactivate any older lingering active rooms owned by this same host so
              // rapid retries or room switches never leave ghost "1 person live" rooms behind.
              if (createdRow.host_id) {
                const nowIso = new Date().toISOString();
                const { data: staleHostRooms } = await admin
                  .from('rooms')
                  .select('id')
                  .eq('host_id', createdRow.host_id)
                  .eq('is_active', true)
                  .eq('is_featured', false)
                  .neq('id', createdRow.id);

                const staleIds = Array.isArray(staleHostRooms)
                  ? staleHostRooms.map((r: any) => r.id).filter(Boolean)
                  : [];

                if (staleIds.length > 0) {
                  await admin
                    .from('rooms')
                    .update({
                      is_active: false,
                      ended_at: nowIso,
                      updated_at: nowIso,
                    })
                    .in('id', staleIds);

                  await admin
                    .from('room_playback')
                    .update({ is_playing: false, updated_at: nowIso })
                    .in('room_id', staleIds);
                }

                await admin
                  .from('room_memberships')
                  .update({ is_active: false, last_seen: nowIso })
                  .eq('user_id', createdRow.host_id)
                  .neq('room_id', createdRow.id)
                  .eq('is_active', true);
              }
            } catch {
              // ignore if new columns are not yet migrated
            }
          }
          const mapped = mapDbRoomToRoom(createdRow, 0);
          return {
            ...mapped,
            isPrivate: resolvedIsPrivate,
            isPublic: !resolvedIsPrivate,
            ...(cleanMood ? { mood: cleanMood } : {}),
            ...(cleanListenerPass ? { listenerPass: cleanListenerPass } : {}),
          };
        };

        // Atomic RPC: Inserts room, host membership, initial playback row, and system message in 1 transaction
        let { data: dbRoom, error } = await userClient.rpc('create_room_with_host', {
          p_slug: cleanSlug,
          p_title: name.trim(),
          p_vibe_tag: typeof vibeTag === 'string' ? vibeTag.trim().slice(0, 80) : 'Ambient & Modular',
          p_description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
          p_artwork_id: chosenArtwork,
          p_mode: 'collaborative',
          p_is_private: resolvedIsPrivate,
          p_host_name: cleanHost?.name || 'Guest Curator',
          p_recovery_key_hash: typeof recoveryKeyHash === 'string' && /^[0-9a-f]{64}$/i.test(recoveryKeyHash)
            ? recoveryKeyHash.toLowerCase()
            : null,
        });

        if (error) {
          // Check duplicate slug collision: disambiguate and retry transparently
          if (error.code === '23505' || error.message?.includes('already exists') || error.message?.includes('duplicate')) {
            const disambiguatedSlug = `${cleanSlug}-${Date.now().toString(36).slice(-4)}`;
            const retryRes = await userClient.rpc('create_room_with_host', {
              p_slug: disambiguatedSlug,
              p_title: name.trim(),
              p_vibe_tag: typeof vibeTag === 'string' ? vibeTag.trim().slice(0, 80) : 'Ambient & Modular',
              p_description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
              p_artwork_id: chosenArtwork,
              p_mode: 'collaborative',
              p_is_private: resolvedIsPrivate,
              p_host_name: cleanHost?.name || 'Guest Curator',
              p_recovery_key_hash: typeof recoveryKeyHash === 'string' && /^[0-9a-f]{64}$/i.test(recoveryKeyHash)
                ? recoveryKeyHash.toLowerCase()
                : null,
            });

            if (!retryRes.error && retryRes.data) {
              const room = await syncCreatedRoomMeta(retryRes.data);
              return res.status(201).json({ room });
            }
            return res.status(409).json({ error: 'A room with that name already exists. Choose a different title.' });
          }
          if (error.message?.includes('Authentication required')) {
            return res.status(401).json({ error: 'Authentication required to create a lounge.' });
          }
          if (error.message?.includes('limit reached')) {
            return res.status(429).json({
              error: 'You have reached the limit of 5 active listening lounges. Please end one of your active rooms before creating a new one.',
            });
          }
          console.warn('[NOCTURNE Room Creation] Database request returned error:', error.message || error.code);
          return res.status(500).json({ error: error.message || 'Failed to create room in database.' });
        } else if (dbRoom) {
          const room = await syncCreatedRoomMeta(dbRoom);
          return res.status(201).json({ room });
        }
      } catch (dbErr: any) {
        console.warn('[NOCTURNE Room Creation] Database invocation failed:', dbErr);
        return res.status(503).json({ error: 'Database service unavailable. Please try again shortly.' });
      }
    }

    // 2. In-Memory Mode / Resilient Local Fallback
    const finalSlug = roomManager.getAvailableSlug(cleanSlug);
    const roomId = `room-${finalSlug}`;

    const room = roomManager.createRoom({
      id: roomId,
      name: name.trim(),
      description: typeof description === 'string' ? description.trim().slice(0, 500) : undefined,
      slug: finalSlug,
      vibeTag: typeof vibeTag === 'string' ? vibeTag.trim().slice(0, 80) : undefined,
      mood: cleanMood,
      isPrivate: resolvedIsPrivate,
      isPublic: !resolvedIsPrivate,
      listenerPass: cleanListenerPass,
      mode: 'collaborative',
      artworkId: chosenArtwork,
      tags: Array.isArray(tags) ? tags : undefined,
      host: cleanHost,
    });

    return res.status(201).json({ room });
  }

  res.setHeader('Allow', ['GET', 'POST']);
  return res.status(405).json({ error: `Method ${req.method} Not Allowed` });
}
