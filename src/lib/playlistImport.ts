import type { ExternalMediaKind } from '@/lib/playlistParser';
import type { Track } from '@/types';

export interface PlaylistPreviewData {
  url: string;
  provider: 'spotify' | 'youtube';
  kind: ExternalMediaKind;
  displayProvider: 'Spotify' | 'YouTube' | 'YT Music';
  playlistTitle: string;
  totalFound: number;
  resolvedTracks: Array<{
    videoId: string;
    title: string;
    artist: string;
    duration: number;
    thumbnail: string;
  }>;
  unresolvedTracks: Array<{
    title: string;
    artist: string;
  }>;
  truncatedByEmbedLimit: boolean;
}

export interface PlaylistImportProgress {
  active: boolean;
  playlistTitle: string;
  provider: string;
  imported: number;
  total: number;
}

export async function fetchPlaylistPreview(params: {
  url: string;
  displayProvider: 'Spotify' | 'YouTube' | 'YT Music';
  fallbackKind?: ExternalMediaKind;
  signal?: AbortSignal;
}): Promise<{ ok: true; preview: PlaylistPreviewData } | { ok: false; error: string; aborted?: boolean }> {
  const { url, displayProvider, fallbackKind = 'playlist', signal } = params;
  try {
    const res = await fetch('/api/playlists/fetch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal,
    });
    const data = await res.json().catch(() => ({}));
    if (signal?.aborted) {
      return { ok: false, error: '', aborted: true };
    }

    if (!res.ok) {
      return {
        ok: false,
        error: data?.error || 'Playlist is private or unavailable. Set it to Public and try again',
      };
    }

    const resolvedKind: ExternalMediaKind =
      data.kind === 'album' || data.kind === 'track' ? data.kind : fallbackKind;

    return {
      ok: true,
      preview: {
        url,
        provider: data.provider === 'spotify' ? 'spotify' : 'youtube',
        kind: resolvedKind,
        displayProvider,
        playlistTitle:
          data.playlistTitle ||
          (data.provider === 'spotify'
            ? resolvedKind === 'album'
              ? 'Spotify Album'
              : resolvedKind === 'track'
              ? 'Spotify Track'
              : 'Spotify Playlist'
            : 'YouTube Playlist'),
        totalFound: Number(data.totalFound) || 0,
        resolvedTracks: Array.isArray(data.resolvedTracks) ? data.resolvedTracks : [],
        unresolvedTracks: Array.isArray(data.unresolvedTracks) ? data.unresolvedTracks : [],
        truncatedByEmbedLimit: Boolean(data.truncatedByEmbedLimit),
      },
    };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: '', aborted: true };
    }
    return {
      ok: false,
      error: 'Could not load playlist. Make sure it is Public and try again',
    };
  }
}

export async function runProgressivePlaylistImport(params: {
  preview: PlaylistPreviewData;
  artworkId?: 'noc-01' | 'noc-02' | 'noc-03';
  signal?: AbortSignal;
  isCancelled: () => boolean;
  addTracksBatch: (tracks: Array<Partial<Track>>, options?: { silent?: boolean }) => Promise<number>;
  onProgress: (imported: number, total: number) => void;
}): Promise<{ importedTotal: number; error?: string }> {
  const { preview, artworkId = 'noc-01', signal, isCancelled, addTracksBatch, onProgress } = params;
  const total =
    preview.provider === 'youtube' ? preview.resolvedTracks.length : preview.unresolvedTracks.length;
  let importedTotal = 0;

  if (total === 0) {
    return { importedTotal: 0, error: 'No playable tracks found in this playlist' };
  }

  try {
    if (preview.provider === 'youtube') {
      const CHUNK_SIZE = 50;
      for (let i = 0; i < preview.resolvedTracks.length; i += CHUNK_SIZE) {
        if (isCancelled() || signal?.aborted) break;
        const chunk = preview.resolvedTracks.slice(i, i + CHUNK_SIZE);
        const added = await addTracksBatch(
          chunk.map((t) => ({
            title: t.title,
            artist: t.artist || preview.playlistTitle,
            youtubeId: t.videoId,
            durationSeconds: t.duration || 180,
            artworkId,
            albumArt: t.thumbnail || `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
            sourceType: 'youtube',
          })),
          { silent: true }
        );
        importedTotal += added;
        onProgress(Math.min(total, importedTotal), total);
      }
    } else {
      // Spotify progressive resolution in chunks of 15 via /api/playlists/resolve-batch
      const CHUNK_SIZE = 15;
      for (let i = 0; i < preview.unresolvedTracks.length; i += CHUNK_SIZE) {
        if (isCancelled() || signal?.aborted) break;
        const chunk = preview.unresolvedTracks.slice(i, i + CHUNK_SIZE);

        const res = await fetch('/api/playlists/resolve-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tracks: chunk }),
          signal,
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson?.error || 'Could not resolve playlist batch');
        }
        const data = await res.json();
        if (isCancelled() || signal?.aborted) break;

        const matched = Array.isArray(data?.matchedTracks) ? data.matchedTracks : [];
        if (matched.length > 0) {
          const added = await addTracksBatch(
            matched.map((t: any) => ({
              title: t.title,
              artist: t.artist,
              youtubeId: t.videoId,
              durationSeconds: t.duration || 180,
              artworkId,
              albumArt: t.thumbnail || `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
              sourceType: 'youtube',
            })),
            { silent: true }
          );
          importedTotal += added;
        }
        onProgress(Math.min(total, importedTotal), total);
      }
    }

    return { importedTotal };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { importedTotal };
    }
    return {
      importedTotal,
      error: err instanceof Error ? err.message : 'Playlist import interrupted',
    };
  }
}
