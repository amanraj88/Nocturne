import type { Track } from '@/types';

export interface PersistedReceiptState {
  roomKey: string;
  listenedSeconds: number;
  playedHistory: Track[];
  updatedAt: number;
}

const STORAGE_PREFIX = 'nocturne_room_receipt_v1_';

export function normalizeReceiptRoomKey(roomKey: string | null | undefined): string {
  return (roomKey || '').trim().toLowerCase();
}

export function getTrackIdentityKey(track: Pick<Track, 'id' | 'youtubeId'> | null | undefined): string {
  if (!track) return '';
  return (track.youtubeId || track.id || '').trim();
}

export function mergePlayedTracks(existing: Track[], incoming: Track[]): Track[] {
  const merged: Track[] = [];
  const seen = new Set<string>();
  for (const track of [...existing, ...incoming]) {
    if (!track) continue;
    const key = getTrackIdentityKey(track);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(track);
  }
  return merged;
}

export function loadPersistedReceiptState(
  roomKey: string | null | undefined,
  storage?: Pick<Storage, 'getItem'> | null
): PersistedReceiptState {
  const normalized = normalizeReceiptRoomKey(roomKey);
  const empty: PersistedReceiptState = {
    roomKey: normalized,
    listenedSeconds: 0,
    playedHistory: [],
    updatedAt: 0,
  };
  if (!normalized) return empty;

  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return empty;

  try {
    const raw = store.getItem(`${STORAGE_PREFIX}${normalized}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<PersistedReceiptState>;
    const listenedSeconds =
      typeof parsed.listenedSeconds === 'number' && Number.isFinite(parsed.listenedSeconds)
        ? Math.max(0, Math.floor(parsed.listenedSeconds))
        : 0;
    const playedHistory = Array.isArray(parsed.playedHistory)
      ? mergePlayedTracks([], parsed.playedHistory)
      : [];
    return {
      roomKey: normalized,
      listenedSeconds,
      playedHistory,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return empty;
  }
}

export function savePersistedReceiptState(
  roomKey: string | null | undefined,
  state: { listenedSeconds: number; playedHistory: Track[] },
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const normalized = normalizeReceiptRoomKey(roomKey);
  if (!normalized) return;

  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return;

  const payload: PersistedReceiptState = {
    roomKey: normalized,
    listenedSeconds: Math.max(0, Math.floor(state.listenedSeconds || 0)),
    playedHistory: mergePlayedTracks([], state.playedHistory || []),
    updatedAt: Date.now(),
  };

  try {
    store.setItem(`${STORAGE_PREFIX}${normalized}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearPersistedReceiptState(
  roomKey: string | null | undefined,
  storage?: Pick<Storage, 'removeItem'> | null
): void {
  const normalized = normalizeReceiptRoomKey(roomKey);
  if (!normalized) return;

  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return;

  try {
    store.removeItem(`${STORAGE_PREFIX}${normalized}`);
  } catch {
    // Ignore storage errors
  }
}
