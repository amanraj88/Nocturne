import type { Track } from '@/types';

const isBrowserLocalTrack = (track?: Partial<Track> | null): boolean =>
  Boolean(track && (track.isLocalFile || track.audioUrl?.startsWith('blob:') || track.sourceType === 'local'));

const getTrackYoutubeId = (track?: Partial<Track> | null): string | undefined => {
  if (!track) return undefined;
  if (track.youtubeId) return track.youtubeId;
  if (track.id?.startsWith('yt-') && track.id.length === 14) {
    return track.id.slice(3);
  }
  return undefined;
};

const matchesTrackIdentity = (
  track: Partial<Track> | undefined,
  trackId?: string,
  youtubeId?: string
): boolean => {
  if (!track) return false;
  if (trackId && track.id === trackId) return true;
  if (youtubeId) {
    const tYt = getTrackYoutubeId(track);
    if (tYt && tYt === youtubeId) return true;
  }
  return false;
};

/**
 * Computes a monotonically increasing queue `position` for newly appended tracks.
 * Prevents position collisions after middle-of-queue deletions.
 */
export function computeNextSequentialPosition(queue: Track[]): number {
  let maxPos = -1;
  for (let i = 0; i < queue.length; i++) {
    const rawPos = queue[i]?.position;
    const candidate = typeof rawPos === 'number' && Number.isFinite(rawPos) ? rawPos : i;
    if (candidate > maxPos) maxPos = candidate;
  }
  return maxPos + 1;
}

export interface ReconcileQueueParams {
  remoteQueue: Track[];
  localQueue: Track[];
  pendingImportedTrackIds?: Iterable<string>;
  preserveLocalOrder?: boolean;
  activeTrackId?: string;
  activeYoutubeId?: string;
}

export interface ReconcileQueueResult {
  queue: Track[];
  activeIndex: number;
  confirmedImportedIds: string[];
}

/**
 * Reconciles a remote `room_queue` / `tracks` snapshot with local browser tracks
 * and in-flight / recently imported tracks so chunked playlist imports and queue
 * reorders are never wiped or reverted by stale snapshots.
 */
export function reconcileIncomingQueueSnapshot({
  remoteQueue,
  localQueue,
  pendingImportedTrackIds,
  preserveLocalOrder = false,
  activeTrackId,
  activeYoutubeId,
}: ReconcileQueueParams): ReconcileQueueResult {
  const pendingSet = new Set<string>(pendingImportedTrackIds || []);
  const remoteIdSet = new Set<string>(remoteQueue.map((t) => t.id));
  const confirmedImportedIds: string[] = [];

  pendingSet.forEach((pendingId) => {
    if (remoteIdSet.has(pendingId)) {
      confirmedImportedIds.push(pendingId);
    }
  });

  let merged: Track[];
  if (preserveLocalOrder && localQueue.length > 0) {
    merged = [...localQueue];
  } else {
    const localBrowserTracks = localQueue.filter(isBrowserLocalTrack);
    const remoteNonLocal = remoteQueue.filter((t) => !isBrowserLocalTrack(t));
    const preservedPendingTracks = localQueue.filter(
      (t) => !isBrowserLocalTrack(t) && pendingSet.has(t.id) && !remoteIdSet.has(t.id)
    );
    merged = [...localBrowserTracks, ...remoteNonLocal, ...preservedPendingTracks];
  }

  let activeIndex = -1;
  if (activeTrackId || activeYoutubeId) {
    activeIndex = activeTrackId ? merged.findIndex((t) => t.id === activeTrackId) : -1;
    if (activeIndex < 0) {
      activeIndex = merged.findIndex((t) => matchesTrackIdentity(t, activeTrackId, activeYoutubeId));
    }
  }

  return {
    queue: merged,
    activeIndex,
    confirmedImportedIds,
  };
}

export interface EndAdvanceStamp {
  trackKey: string;
  at: number;
}

/**
 * Idempotency guard against duplicate track-end events (e.g., YouTube ENDED +
 * HTMLAudio ended or host/member overlap) skipping `#1 -> #3` within a short window.
 */
export function shouldIgnoreDuplicateEndAdvance(
  lastAdvance: EndAdvanceStamp | null,
  trackKey: string,
  nowMs: number,
  dedupeWindowMs = 2000
): boolean {
  if (!lastAdvance || !trackKey) return false;
  return lastAdvance.trackKey === trackKey && nowMs - lastAdvance.at < dedupeWindowMs;
}
