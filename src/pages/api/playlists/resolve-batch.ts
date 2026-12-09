import type { NextApiRequest, NextApiResponse } from 'next';
import { searchYouTubeTracks, type YouTubeSearchResult } from '@/lib/server/youtubeSearch';

const MAX_BATCH_SIZE = 20;
const RESOLVE_CONCURRENCY = 4;

export interface BatchResolveInputTrack {
  title: string;
  artist: string;
}

export interface BatchResolvedTrack {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  thumbnail: string;
}

function pickBestNonShortsMatch(
  candidates: YouTubeSearchResult[],
  input: BatchResolveInputTrack
): BatchResolvedTrack | null {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;

  const filtered = candidates.filter((c) => {
    const titleLower = (c.title || '').toLowerCase();
    return !titleLower.includes('#shorts') && !titleLower.includes('#short');
  });
  const pool = filtered.length > 0 ? filtered : candidates;

  // Prefer normal song-length videos (>= 45s) over micro clips
  const fullLength = pool.find((c) => c.durationSeconds === 0 || c.durationSeconds >= 45) || pool[0];
  if (!fullLength?.videoId) return null;

  return {
    videoId: fullLength.videoId,
    title: input.title.trim() || fullLength.title,
    artist: input.artist.trim() || fullLength.channel,
    duration: fullLength.durationSeconds || 180,
    thumbnail: fullLength.thumbnailUrl || `https://i.ytimg.com/vi/${fullLength.videoId}/hqdefault.jpg`,
  };
}

async function resolveSingleTrack(item: BatchResolveInputTrack): Promise<BatchResolvedTrack | null> {
  const title = typeof item?.title === 'string' ? item.title.trim() : '';
  const artist = typeof item?.artist === 'string' ? item.artist.trim() : '';
  if (!title) return null;

  const primaryQuery = `${title} ${artist} audio`.trim().slice(0, 100);
  const { results } = await searchYouTubeTracks(primaryQuery);
  const match = pickBestNonShortsMatch(results, { title, artist });
  if (match) return match;

  if (artist) {
    const fallbackQuery = `${title} ${artist}`.trim().slice(0, 100);
    const { results: fallbackResults } = await searchYouTubeTracks(fallbackQuery);
    return pickBestNonShortsMatch(fallbackResults, { title, artist });
  }

  return null;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const rawTracks = req.body?.tracks;
  if (!Array.isArray(rawTracks) || rawTracks.length === 0) {
    return res.status(400).json({ error: 'tracks array is required.' });
  }
  if (rawTracks.length > MAX_BATCH_SIZE) {
    return res.status(400).json({ error: `Batch size must not exceed ${MAX_BATCH_SIZE} tracks.` });
  }

  const sanitizedInputs: BatchResolveInputTrack[] = rawTracks.map((t: any) => ({
    title: typeof t?.title === 'string' ? t.title.slice(0, 120) : '',
    artist: typeof t?.artist === 'string' ? t.artist.slice(0, 120) : '',
  }));

  const resolved = await runWithConcurrency(
    sanitizedInputs,
    RESOLVE_CONCURRENCY,
    async (track) => {
      try {
        return await resolveSingleTrack(track);
      } catch {
        return null;
      }
    }
  );

  const matchedTracks: BatchResolvedTrack[] = [];
  let skippedCount = 0;

  for (const entry of resolved) {
    if (entry) {
      matchedTracks.push(entry);
    } else {
      skippedCount += 1;
    }
  }

  return res.status(200).json({
    matchedTracks,
    skippedCount,
  });
}
