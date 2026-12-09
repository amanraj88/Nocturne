import type { Track } from '@/types';

export const SAVED_PLAYLISTS_STORAGE_KEY = 'nocturne_saved_playlists_v1';

export type SavedPlaylistSourceProvider = 'spotify' | 'youtube' | 'mixed' | 'room';

export interface SavedPlaylistEntry {
  id: string;
  name: string;
  sourceProvider: SavedPlaylistSourceProvider;
  trackCount: number;
  coverArt: string;
  tracks: Track[];
  createdAt: string;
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

function readPlaylistStorage(): SavedPlaylistEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedPlaylistEntry => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'))
      .map((item) => {
        const tracks = Array.isArray(item.tracks)
          ? item.tracks.slice(0, 250).map((t, i) => sanitizePlaylistTrack(t, i))
          : [];
        return {
          ...item,
          sourceProvider: item.sourceProvider || 'room',
          tracks,
          trackCount: tracks.length || (Number.isFinite(item.trackCount) ? Math.max(0, Number(item.trackCount)) : 0),
          coverArt: item.coverArt || tracks[0]?.albumArt || '/artwork/noc-01.svg',
          createdAt: item.createdAt || new Date().toISOString(),
        };
      });
  } catch {
    return [];
  }
}

function writePlaylistStorage(entries: SavedPlaylistEntry[]): SavedPlaylistEntry[] {
  const trimmed = entries
    .slice(0, 40)
    .sort((a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVED_PLAYLISTS_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage quota errors
    }
  }
  return trimmed;
}

export function loadSavedPlaylists(): SavedPlaylistEntry[] {
  return readPlaylistStorage().sort(
    (a, b) => (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0)
  );
}

export function upsertSavedPlaylist(entry: SavedPlaylistEntry): SavedPlaylistEntry[] {
  const existing = readPlaylistStorage().filter((item) => item.id !== entry.id);
  const cleanTracks = (entry.tracks || []).slice(0, 250).map((t, i) => sanitizePlaylistTrack(t, i));
  const nextEntry: SavedPlaylistEntry = {
    ...entry,
    tracks: cleanTracks,
    trackCount: cleanTracks.length,
    coverArt: entry.coverArt || cleanTracks[0]?.albumArt || '/artwork/noc-01.svg',
    createdAt: entry.createdAt || new Date().toISOString(),
  };
  return writePlaylistStorage([nextEntry, ...existing]);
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
    if (item?.id) map.set(item.id, item);
  }
  for (const item of remoteList) {
    if (!item?.id || map.has(item.id)) continue;
    map.set(item.id, item);
  }
  return writePlaylistStorage(Array.from(map.values()));
}
