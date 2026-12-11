import type { Track } from '@/types';

export const SAVED_PLAYLISTS_STORAGE_KEY = 'nocturne_saved_playlists_v1';
export const LIKED_SONGS_PLAYLIST_ID = 'pl-liked-songs';
export const LIKED_SONGS_PLAYLIST_NAME = 'Liked Songs';

export type SavedPlaylistSourceProvider = 'spotify' | 'youtube' | 'mixed' | 'room';
export type QueuePlaylistStatus = 'empty' | 'synced' | 'modified' | 'unsaved';

export interface SavedPlaylistEntry {
  id: string;
  name: string;
  sourceRoomId?: string;
  sourceProvider: SavedPlaylistSourceProvider;
  trackCount: number;
  fingerprint: string;
  coverArt: string;
  tracks: Track[];
  createdAt: string;
  updatedAt: string;
}

export function computeQueueFingerprint(tracks: Array<Partial<Track>>): string {
  if (!Array.isArray(tracks) || tracks.length === 0) return '';
  return tracks
    .map((t) => t.youtubeId || (t as any).videoId || t.id || t.title || '')
    .join(',');
}

function sanitizePlaylistTrack(t: Partial<Track>, idx: number): Track {
  const youtubeId = t.youtubeId || ((t as any).videoId as string | undefined);
  const artworkId = t.artworkId || 'noc-01';
  const albumArt =
    t.albumArt ||
    (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : `/artwork/${artworkId}.svg`);
  return {
    id: t.id || `pl-tr-${idx}-${Date.now()}`,
    sourceType: t.sourceType || (youtubeId ? 'youtube' : t.audioUrl ? 'shared-audio' : 'specimen'),
    youtubeId,
    title: String(t.title || 'Untitled Track').trim().slice(0, 120),
    artist: String(t.artist || 'Unknown Artist').trim().slice(0, 120),
    albumArt,
    artworkId,
    durationSeconds: Number.isFinite(t.durationSeconds) ? Math.max(0, Number(t.durationSeconds)) : 0,
    audioUrl: t.audioUrl,
    storagePath: t.storagePath,
    fileName: t.fileName,
    addedBy: t.addedBy || { id: 'saved-playlist', name: 'Saved Playlist' },
    addedAt: t.addedAt || 'Saved',
    upvotes: 1,
    skipVotes: 0,
  };
}

function normalizePlaylistEntry(item: Partial<SavedPlaylistEntry>): SavedPlaylistEntry {
  const tracks = Array.isArray(item.tracks)
    ? item.tracks.slice(0, 250).map((t, i) => sanitizePlaylistTrack(t, i))
    : [];
  const createdAt = item.createdAt || new Date().toISOString();
  const updatedAt = item.updatedAt || createdAt;
  return {
    id: String(item.id || `pl-${Date.now().toString(36)}`),
    name: String(item.name || 'Saved Mix').trim().slice(0, 80) || 'Saved Mix',
    sourceRoomId: item.sourceRoomId || undefined,
    sourceProvider: item.sourceProvider || 'room',
    tracks,
    trackCount: tracks.length || (Number.isFinite(item.trackCount) ? Math.max(0, Number(item.trackCount)) : 0),
    fingerprint: item.fingerprint || computeQueueFingerprint(tracks),
    coverArt: item.coverArt || tracks[0]?.albumArt || '/artwork/noc-01.svg',
    createdAt,
    updatedAt,
  };
}

function sortPlaylistsByRecent(entries: SavedPlaylistEntry[]): SavedPlaylistEntry[] {
  return [...entries].sort((a, b) => {
    const tB = new Date(b.updatedAt || b.createdAt).getTime() || 0;
    const tA = new Date(a.updatedAt || a.createdAt).getTime() || 0;
    return tB - tA;
  });
}

function readPlaylistStorage(): SavedPlaylistEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedPlaylistEntry => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'))
      .map((item) => normalizePlaylistEntry(item));
  } catch {
    return [];
  }
}

function writePlaylistStorage(entries: SavedPlaylistEntry[]): SavedPlaylistEntry[] {
  const sorted = sortPlaylistsByRecent(entries).slice(0, 40);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_PLAYLISTS_STORAGE_KEY, JSON.stringify(sorted));
      window.dispatchEvent(new CustomEvent('nocturne:saved-playlists-changed'));
    } catch {
      // ignore storage quota errors
    }
  }
  return sorted;
}

export function getLikedTrackKey(track?: Partial<Track> | null): string {
  if (!track) return '';
  return String(
    track.youtubeId || (track as any).videoId || track.audioUrl || track.storagePath || track.id || ''
  ).trim();
}

function isLikedSongsPlaylist(entry: Partial<SavedPlaylistEntry>): boolean {
  return (
    entry.id === LIKED_SONGS_PLAYLIST_ID ||
    String(entry.name || '').trim().toLowerCase() === LIKED_SONGS_PLAYLIST_NAME.toLowerCase()
  );
}

export function isTrackLikedInPlaylists(
  playlists: SavedPlaylistEntry[],
  track?: Partial<Track> | null
): boolean {
  const key = getLikedTrackKey(track);
  if (!key || !Array.isArray(playlists)) return false;
  const likedPl = playlists.find(isLikedSongsPlaylist);
  if (!likedPl || !Array.isArray(likedPl.tracks)) return false;
  return likedPl.tracks.some((t) => getLikedTrackKey(t) === key);
}

export function toggleTrackInLikedSongsPlaylist(
  existingPlaylists: SavedPlaylistEntry[],
  track: Partial<Track>
): { playlists: SavedPlaylistEntry[]; liked: boolean } {
  const key = getLikedTrackKey(track);
  if (!key) {
    return { playlists: existingPlaylists, liked: false };
  }

  const baseList = Array.isArray(existingPlaylists) && existingPlaylists.length > 0
    ? existingPlaylists
    : readPlaylistStorage();
  const existingLiked = baseList.find(isLikedSongsPlaylist);
  const others = baseList.filter((p) => !isLikedSongsPlaylist(p));
  const nowIso = new Date().toISOString();

  if (existingLiked) {
    const alreadyInList = existingLiked.tracks.some((t) => getLikedTrackKey(t) === key);
    if (alreadyInList) {
      const remainingTracks = existingLiked.tracks.filter((t) => getLikedTrackKey(t) !== key);
      if (remainingTracks.length === 0) {
        return {
          playlists: writePlaylistStorage(others),
          liked: false,
        };
      }
      const updatedEntry = normalizePlaylistEntry({
        ...existingLiked,
        id: existingLiked.id || LIKED_SONGS_PLAYLIST_ID,
        name: existingLiked.name || LIKED_SONGS_PLAYLIST_NAME,
        tracks: remainingTracks,
        trackCount: remainingTracks.length,
        fingerprint: computeQueueFingerprint(remainingTracks),
        coverArt: remainingTracks[0]?.albumArt || existingLiked.coverArt,
        updatedAt: nowIso,
      });
      return {
        playlists: writePlaylistStorage([updatedEntry, ...others]),
        liked: false,
      };
    }
  }

  const sanitized = sanitizePlaylistTrack(track, 0);
  const prevTracks = existingLiked?.tracks || [];
  const nextTracks = [sanitized, ...prevTracks.filter((t) => getLikedTrackKey(t) !== key)].slice(0, 250);
  const nextEntry = normalizePlaylistEntry({
    id: existingLiked?.id || LIKED_SONGS_PLAYLIST_ID,
    name: existingLiked?.name || LIKED_SONGS_PLAYLIST_NAME,
    sourceProvider: 'mixed',
    tracks: nextTracks,
    trackCount: nextTracks.length,
    fingerprint: computeQueueFingerprint(nextTracks),
    coverArt: sanitized.albumArt || existingLiked?.coverArt || '/artwork/noc-01.svg',
    createdAt: existingLiked?.createdAt || nowIso,
    updatedAt: nowIso,
  });

  return {
    playlists: writePlaylistStorage([nextEntry, ...others]),
    liked: true,
  };
}

export function loadSavedPlaylists(): SavedPlaylistEntry[] {
  return sortPlaylistsByRecent(readPlaylistStorage());
}

export function upsertSavedPlaylist(entry: Partial<SavedPlaylistEntry> & { id: string; name: string }): SavedPlaylistEntry[] {
  const existingList = readPlaylistStorage();
  const prev = existingList.find((item) => item.id === entry.id);
  const filtered = existingList.filter((item) => item.id !== entry.id);
  const nextEntry = normalizePlaylistEntry({
    ...prev,
    ...entry,
    createdAt: entry.createdAt || prev?.createdAt || new Date().toISOString(),
    updatedAt: entry.updatedAt || new Date().toISOString(),
  });
  return writePlaylistStorage([nextEntry, ...filtered]);
}

export function removeSavedPlaylist(id: string): SavedPlaylistEntry[] {
  const filtered = readPlaylistStorage().filter((item) => item.id !== id);
  return writePlaylistStorage(filtered);
}

export function mergeSavedPlaylists(
  remoteList: SavedPlaylistEntry[],
  localList: SavedPlaylistEntry[]
): SavedPlaylistEntry[] {
  const map = new Map<string, SavedPlaylistEntry>();
  for (const item of localList) {
    if (item?.id) map.set(item.id, normalizePlaylistEntry(item));
  }
  for (const item of remoteList) {
    if (!item?.id) continue;
    const normalized = normalizePlaylistEntry(item);
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, normalized);
      continue;
    }
    const remoteTime = new Date(normalized.updatedAt || normalized.createdAt).getTime() || 0;
    const localTime = new Date(existing.updatedAt || existing.createdAt).getTime() || 0;
    if (remoteTime > localTime) {
      map.set(item.id, normalized);
    }
  }
  return writePlaylistStorage(Array.from(map.values()));
}

export function deriveQueuePlaylistState(params: {
  queue: Array<Partial<Track>>;
  savedPlaylists: SavedPlaylistEntry[];
  linkedPlaylistId: string | null;
  activeRoomId?: string | null;
}): {
  fingerprint: string;
  linkedPlaylist: SavedPlaylistEntry | null;
  status: QueuePlaylistStatus;
} {
  const { queue, savedPlaylists, linkedPlaylistId, activeRoomId } = params;
  const fingerprint = computeQueueFingerprint(queue);

  const explicitMatch = linkedPlaylistId
    ? savedPlaylists.find((p) => p.id === linkedPlaylistId) || null
    : null;
  const roomMatch =
    !explicitMatch && activeRoomId
      ? savedPlaylists.find((p) => Boolean(p.sourceRoomId) && p.sourceRoomId === activeRoomId) || null
      : null;
  const linkedPlaylist = explicitMatch || roomMatch;

  if (!Array.isArray(queue) || queue.length === 0) {
    return { fingerprint, linkedPlaylist, status: 'empty' };
  }

  if (linkedPlaylist) {
    const isExactMatch =
      linkedPlaylist.fingerprint === fingerprint ||
      Boolean(
        activeRoomId &&
          savedPlaylists.some((p) => p.sourceRoomId === activeRoomId && p.fingerprint === fingerprint)
      );
    return {
      fingerprint,
      linkedPlaylist,
      status: isExactMatch ? 'synced' : 'modified',
    };
  }

  return {
    fingerprint,
    linkedPlaylist: null,
    status: 'unsaved',
  };
}

export function saveQueueToPlaylists(params: {
  queue: Track[];
  existingPlaylists: SavedPlaylistEntry[];
  linkedPlaylistId: string | null;
  activeRoomId?: string;
  name?: string;
  sourceProvider?: SavedPlaylistSourceProvider;
  coverArt?: string;
}): {
  playlists: SavedPlaylistEntry[];
  savedEntry: SavedPlaylistEntry | null;
} {
  const {
    queue,
    existingPlaylists,
    linkedPlaylistId,
    activeRoomId,
    name,
    sourceProvider,
    coverArt,
  } = params;

  if (!Array.isArray(queue) || queue.length === 0) {
    return { playlists: existingPlaylists, savedEntry: null };
  }

  const fingerprint = computeQueueFingerprint(queue);
  const nowIso = new Date().toISOString();
  const cleanTracks = queue.slice(0, 250).map((t, i) => sanitizePlaylistTrack(t, i));
  const resolvedCover =
    coverArt ||
    cleanTracks[0]?.albumArt ||
    (cleanTracks[0]?.youtubeId
      ? `https://i.ytimg.com/vi/${cleanTracks[0].youtubeId}/hqdefault.jpg`
      : '/artwork/noc-01.svg');
  const inferredProvider: SavedPlaylistSourceProvider =
    sourceProvider ||
    (cleanTracks.every((t) => t.sourceType === 'youtube' || Boolean(t.youtubeId))
      ? 'youtube'
      : 'mixed');

  const explicitTarget = linkedPlaylistId
    ? existingPlaylists.find((p) => p.id === linkedPlaylistId) || null
    : null;
  const sameRoomExactTarget =
    !explicitTarget && activeRoomId
      ? existingPlaylists.find(
          (p) => p.sourceRoomId === activeRoomId && p.fingerprint === fingerprint
        ) || null
      : null;
  const sameRoomTarget =
    !explicitTarget && !sameRoomExactTarget && activeRoomId
      ? existingPlaylists.find((p) => p.sourceRoomId === activeRoomId) || null
      : null;

  const target = explicitTarget || sameRoomExactTarget || sameRoomTarget;
  const trimmedName = (name || '').trim().slice(0, 80);

  if (target) {
    const updatedEntry = normalizePlaylistEntry({
      ...target,
      name: trimmedName || target.name,
      sourceRoomId: target.sourceRoomId || activeRoomId || undefined,
      sourceProvider: inferredProvider || target.sourceProvider,
      trackCount: cleanTracks.length,
      fingerprint,
      coverArt: resolvedCover,
      tracks: cleanTracks,
      createdAt: target.createdAt,
      updatedAt: nowIso,
    });
    const remaining = existingPlaylists.filter((p) => p.id !== target.id);
    return {
      playlists: writePlaylistStorage([updatedEntry, ...remaining]),
      savedEntry: updatedEntry,
    };
  }

  const createdEntry = normalizePlaylistEntry({
    id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmedName || 'Nocturne Mix',
    sourceRoomId: activeRoomId || undefined,
    sourceProvider: inferredProvider,
    trackCount: cleanTracks.length,
    fingerprint,
    coverArt: resolvedCover,
    tracks: cleanTracks,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return {
    playlists: writePlaylistStorage([createdEntry, ...existingPlaylists]),
    savedEntry: createdEntry,
  };
}
