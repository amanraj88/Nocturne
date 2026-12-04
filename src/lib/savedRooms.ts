export const SAVED_ROOMS_STORAGE_KEY = 'nocturne_saved_rooms_v1';

export interface SavedRoomEntry {
  id: string;
  slug: string;
  title: string;
  mood?: string;
  vibeTag?: string;
  isPublic: boolean;
  trackCount: number;
  updatedAt: string;
  coverUrl?: string;
  isOwned?: boolean;
}

function readStorage(): SavedRoomEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ROOMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedRoomEntry => Boolean(item && typeof item.slug === 'string' && typeof item.title === 'string'))
      .map((item) => ({
        ...item,
        isPublic: item.isPublic !== false,
        trackCount: Number.isFinite(item.trackCount) ? Math.max(0, Number(item.trackCount)) : 0,
        updatedAt: item.updatedAt || new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

function writeStorage(entries: SavedRoomEntry[]): SavedRoomEntry[] {
  if (typeof window === 'undefined') return entries;
  try {
    window.localStorage.setItem(SAVED_ROOMS_STORAGE_KEY, JSON.stringify(entries.slice(0, 60)));
  } catch {
    // ignore storage quota failures
  }
  return entries;
}

export function loadSavedRooms(): SavedRoomEntry[] {
  return readStorage().sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function isRoomSaved(roomIdOrSlug: string): boolean {
  if (!roomIdOrSlug) return false;
  const target = roomIdOrSlug.trim().toLowerCase();
  return readStorage().some(
    (item) => item.id.toLowerCase() === target || item.slug.toLowerCase() === target
  );
}

export function upsertSavedRoom(entry: SavedRoomEntry): SavedRoomEntry[] {
  const existing = readStorage();
  const filtered = existing.filter(
    (item) => item.slug !== entry.slug && item.id !== entry.id
  );
  const nextEntry: SavedRoomEntry = {
    ...entry,
    isPublic: entry.isPublic !== false,
    trackCount: Number.isFinite(entry.trackCount) ? Math.max(0, entry.trackCount) : 0,
    updatedAt: entry.updatedAt || new Date().toISOString(),
  };
  return writeStorage([nextEntry, ...filtered]);
}

export function removeSavedRoom(roomIdOrSlug: string): SavedRoomEntry[] {
  const target = roomIdOrSlug.trim().toLowerCase();
  const filtered = readStorage().filter(
    (item) => item.id.toLowerCase() !== target && item.slug.toLowerCase() !== target
  );
  return writeStorage(filtered);
}

export function updateSavedRoomVisibility(roomIdOrSlug: string, isPublic: boolean): SavedRoomEntry[] {
  const target = roomIdOrSlug.trim().toLowerCase();
  const next = readStorage().map((item) => {
    if (item.id.toLowerCase() === target || item.slug.toLowerCase() === target) {
      return {
        ...item,
        isPublic,
        updatedAt: new Date().toISOString(),
      };
    }
    return item;
  });
  return writeStorage(next);
}

export function mergeServerAndLocalSavedRooms(
  serverRooms: SavedRoomEntry[],
  localRooms: SavedRoomEntry[]
): SavedRoomEntry[] {
  const bySlug = new Map<string, SavedRoomEntry>();
  for (const item of localRooms) {
    bySlug.set(item.slug, item);
  }
  for (const item of serverRooms) {
    const existing = bySlug.get(item.slug);
    if (!existing) {
      bySlug.set(item.slug, item);
      continue;
    }
    const serverTime = new Date(item.updatedAt).getTime() || 0;
    const localTime = new Date(existing.updatedAt).getTime() || 0;
    bySlug.set(item.slug, {
      ...(serverTime >= localTime ? item : existing),
      isPublic: serverTime >= localTime ? item.isPublic : existing.isPublic,
      trackCount: Math.max(item.trackCount || 0, existing.trackCount || 0),
      isOwned: Boolean(item.isOwned || existing.isOwned),
    });
  }
  return Array.from(bySlug.values()).sort(
    (a, b) => (new Date(b.updatedAt).getTime() || 0) - (new Date(a.updatedAt).getTime() || 0)
  );
}
