import type { Room, Track } from '@/types';

export interface DirectoryTrackSummary {
  id?: string;
  title: string;
  artist?: string;
  albumArt?: string;
  thumbnailUrl?: string;
  youtubeId?: string;
}

type RoomWithOptionalQueue = Room & {
  currentTrack?: DirectoryTrackSummary | null;
  queue?: DirectoryTrackSummary[];
};

function normalizeTrackSummary(raw?: DirectoryTrackSummary | Track | null): DirectoryTrackSummary | null {
  if (!raw || typeof raw.title !== 'string') return null;
  const title = raw.title.trim();
  if (!title) return null;
  const artist = typeof raw.artist === 'string' && raw.artist.trim() ? raw.artist.trim() : undefined;
  const youtubeId =
    typeof raw.youtubeId === 'string' && raw.youtubeId.trim() ? raw.youtubeId.trim() : undefined;
  const albumArt =
    typeof raw.albumArt === 'string' && raw.albumArt.trim() ? raw.albumArt.trim() : undefined;
  const thumbnailUrl =
    'thumbnailUrl' in raw && typeof raw.thumbnailUrl === 'string' && raw.thumbnailUrl.trim()
      ? raw.thumbnailUrl.trim()
      : undefined;

  return {
    id: raw.id,
    title,
    artist,
    albumArt,
    thumbnailUrl,
    youtubeId,
  };
}

/**
 * Resolves the display track for a listed room on `/` and `/rooms`.
 * Priority:
 * 1. Live active track from LoungeContext when this room matches the user's current active room
 * 2. Server-projected `room.currentTrack` from `/api/rooms`
 * 3. Fallback to `room.queue` entry matching `currentTrackId`, or `room.queue[0]`
 * 4. `null` only when the room genuinely has no active or queued track
 */
export function resolveDirectoryRoomTrack(
  room: RoomWithOptionalQueue,
  activeRoom?: { id?: string; slug?: string } | null,
  activeTrack?: Track | null
): DirectoryTrackSummary | null {
  const isSameActiveRoom = Boolean(
    activeRoom?.id &&
      ((room.id && room.id === activeRoom.id) ||
        (activeRoom.slug && room.slug && room.slug === activeRoom.slug))
  );

  if (isSameActiveRoom) {
    const live = normalizeTrackSummary(activeTrack);
    if (live) return live;
  }

  const projected = normalizeTrackSummary(room.currentTrack);
  if (projected) return projected;

  if (Array.isArray(room.queue) && room.queue.length > 0) {
    const matched = room.currentTrackId
      ? room.queue.find((t) => t.id === room.currentTrackId)
      : undefined;
    return normalizeTrackSummary(matched) || normalizeTrackSummary(room.queue[0]);
  }

  return null;
}

/**
 * Formats a resolved track into clean `Title, Artist` copy (no em-dashes or middots).
 */
export function formatTrackDisplayLine(track: DirectoryTrackSummary | null): {
  text: string;
  isEmpty: boolean;
} {
  if (!track?.title) {
    return {
      text: 'Waiting for first track',
      isEmpty: true,
    };
  }
  return {
    text: track.artist ? `${track.title}, ${track.artist}` : track.title,
    isEmpty: false,
  };
}

export function resolveDirectoryTrackThumbnail(track: DirectoryTrackSummary | null): string | null {
  if (!track) return null;
  if (track.thumbnailUrl) return track.thumbnailUrl;
  if (track.albumArt && !track.albumArt.startsWith('/artwork/')) return track.albumArt;
  if (track.youtubeId) return `https://i.ytimg.com/vi/${track.youtubeId}/hqdefault.jpg`;
  if (track.albumArt) return track.albumArt;
  return null;
}
