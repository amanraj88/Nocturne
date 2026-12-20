import dns from 'node:dns';
import { parseIso8601Duration } from '@/lib/utils';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // ignore
}

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  channel: string;
  durationSeconds: number;
  thumbnailUrl: string;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const SEARCH_TIMEOUT_MS = 6500;
const MAX_RESULTS = 6;

const searchCache = new Map<string, { results: YouTubeSearchResult[]; expiresAt: number }>();

function getCachedResults(cacheKey: string): YouTubeSearchResult[] | null {
  const entry = searchCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(cacheKey);
    return null;
  }
  searchCache.delete(cacheKey);
  searchCache.set(cacheKey, entry);
  return entry.results;
}

function setCachedResults(cacheKey: string, results: YouTubeSearchResult[]) {
  if (searchCache.has(cacheKey)) {
    searchCache.delete(cacheKey);
  } else if (searchCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey !== undefined) {
      searchCache.delete(oldestKey);
    }
  }
  searchCache.set(cacheKey, {
    results,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function parseDurationLabel(label?: string): number {
  if (!label || typeof label !== 'string') return 0;
  const parts = label
    .trim()
    .split(':')
    .map((part) => Number(part.replace(/[^0-9]/g, '')));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 1) {
    return parts[0];
  }
  return 0;
}

function extractTextFromRuns(node: any): string {
  if (!node) return '';
  if (typeof node.simpleText === 'string') return node.simpleText.trim();
  if (Array.isArray(node.runs)) {
    return node.runs
      .map((run: any) => (typeof run?.text === 'string' ? run.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function collectVideoRenderers(node: unknown, out: any[], seenIds: Set<string>) {
  if (!node || typeof node !== 'object' || out.length >= MAX_RESULTS) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      if (out.length >= MAX_RESULTS) break;
      collectVideoRenderers(item, out, seenIds);
    }
    return;
  }

  const record = node as Record<string, any>;
  if (record.videoRenderer && typeof record.videoRenderer === 'object') {
    const renderer = record.videoRenderer;
    const videoId = typeof renderer.videoId === 'string' ? renderer.videoId.trim() : '';
    if (/^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seenIds.has(videoId)) {
      seenIds.add(videoId);
      out.push(renderer);
      if (out.length >= MAX_RESULTS) return;
    }
  }

  for (const key of Object.keys(record)) {
    if (out.length >= MAX_RESULTS) break;
    collectVideoRenderers(record[key], out, seenIds);
  }
}

async function searchWithDataApi(query: string, apiKey: string): Promise<YouTubeSearchResult[] | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);

  try {
    const searchUrl =
      `https://www.googleapis.com/youtube/v3/search` +
      `?part=snippet&type=video&videoEmbeddable=true&maxResults=${MAX_RESULTS}` +
      `&q=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}`;

    const searchRes = await fetch(searchUrl, { signal: controller.signal });
    if (!searchRes.ok) {
      return null;
    }

    const searchData = await searchRes.json();
    const items = Array.isArray(searchData?.items) ? searchData.items : [];
    const videoIds = items
      .map((item: any) => item?.id?.videoId)
      .filter((id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(id));

    if (videoIds.length === 0) {
      return [];
    }

    const detailsUrl =
      `https://www.googleapis.com/youtube/v3/videos` +
      `?part=contentDetails,status,snippet&id=${encodeURIComponent(videoIds.join(','))}&key=${encodeURIComponent(apiKey)}`;
    const detailsRes = await fetch(detailsUrl, { signal: controller.signal });
    const detailsMap = new Map<string, { durationSeconds: number; embeddable: boolean }>();

    if (detailsRes.ok) {
      const detailsData = await detailsRes.json();
      for (const item of detailsData?.items || []) {
        if (!item?.id) continue;
        detailsMap.set(item.id, {
          durationSeconds: parseIso8601Duration(item.contentDetails?.duration) || 180,
          embeddable: item.status?.embeddable !== false,
        });
      }
    }

    const results: YouTubeSearchResult[] = [];
    for (const item of items) {
      const videoId = item?.id?.videoId;
      if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) continue;
      const details = detailsMap.get(videoId);
      if (details && !details.embeddable) continue;
      const snippet = item?.snippet || {};
      results.push({
        videoId,
        title: String(snippet.title || 'YouTube Track').trim(),
        channel: String(snippet.channelTitle || 'YouTube').trim(),
        durationSeconds: details?.durationSeconds || 180,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      });
      if (results.length >= MAX_RESULTS) break;
    }

    return results;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function searchWithYouTubeInnerTube(query: string): Promise<YouTubeSearchResult[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);

  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20240416.05.00',
            hl: 'en',
            gl: 'IN',
          },
        },
        query,
      }),
    });

    if (!res.ok) {
      return [];
    }

    const data = await res.json();
    const renderers: any[] = [];
    collectVideoRenderers(data, renderers, new Set<string>());

    return renderers.map((renderer) => {
      const videoId = String(renderer.videoId).trim();
      const title = extractTextFromRuns(renderer.title) || 'YouTube Track';
      const channel =
        extractTextFromRuns(renderer.ownerText) ||
        extractTextFromRuns(renderer.longBylineText) ||
        extractTextFromRuns(renderer.shortBylineText) ||
        'YouTube';
      const durationLabel = extractTextFromRuns(renderer.lengthText);
      const durationSeconds = parseDurationLabel(durationLabel) || 180;

      return {
        videoId,
        title,
        channel,
        durationSeconds,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

const thumbCache = new Map<string, { url: string; expiresAt: number }>();
const THUMB_PROBE_TIMEOUT_MS = 1200;

async function resolveBestYouTubeThumbnail(videoId: string): Promise<string> {
  const hq = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  const cached = thumbCache.get(videoId);
  if (cached && Date.now() <= cached.expiresAt) {
    return cached.url;
  }
  const maxres = `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), THUMB_PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(maxres, { method: 'HEAD', signal: controller.signal });
    const size = Number(res.headers.get('content-length') || 0);
    const chosen = res.ok && size > 10000 ? maxres : hq;
    if (thumbCache.size >= 500) {
      const oldest = thumbCache.keys().next().value;
      if (oldest !== undefined) thumbCache.delete(oldest);
    }
    thumbCache.set(videoId, { url: chosen, expiresAt: Date.now() + CACHE_TTL_MS });
    return chosen;
  } catch {
    return hq;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchYouTubeTracks(rawQuery: string): Promise<{
  results: YouTubeSearchResult[];
  cached: boolean;
  source: 'youtube-api' | 'youtube-innertube';
}> {
  const sanitized = rawQuery
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (sanitized.length < 2) {
    return { results: [], cached: false, source: 'youtube-innertube' };
  }

  const cacheKey = sanitized.toLowerCase();
  const cached = getCachedResults(cacheKey);
  if (cached) {
    return { results: cached, cached: true, source: 'youtube-innertube' };
  }

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  let results: YouTubeSearchResult[] | null = null;
  let source: 'youtube-api' | 'youtube-innertube' = 'youtube-innertube';

  if (apiKey) {
    results = await searchWithDataApi(sanitized, apiKey);
    if (results !== null) {
      source = 'youtube-api';
    }
  }

  if (results === null) {
    results = await searchWithYouTubeInnerTube(sanitized);
    source = 'youtube-innertube';
  }

  if (results.length > 0) {
    const resolvedThumbs = await Promise.all(
      results.map((r) => resolveBestYouTubeThumbnail(r.videoId))
    );
    results = results.map((r, i) => ({ ...r, thumbnailUrl: resolvedThumbs[i] }));
    setCachedResults(cacheKey, results);
  }

  return { results, cached: false, source };
}
