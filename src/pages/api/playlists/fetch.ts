import dns from 'node:dns';
import type { NextApiRequest, NextApiResponse } from 'next';
import { detectPlaylistUrl, type ExternalMediaKind } from '@/lib/playlistParser';
import { parseIso8601Duration } from '@/lib/utils';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // ignore
}

export const MAX_PLAYLIST_TRACKS = 200;
const FETCH_TIMEOUT_MS = 8500;
const PRIVATE_PLAYLIST_ERROR = 'Playlist is private or unavailable. Set it to Public and try again.';

export interface ResolvedPlaylistTrack {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  thumbnail: string;
}

export interface UnresolvedPlaylistTrack {
  title: string;
  artist: string;
}

function parseDurationLabel(label?: string): number {
  if (!label || typeof label !== 'string') return 0;
  const parts = label
    .trim()
    .split(':')
    .map((p) => Number(p.replace(/[^0-9]/g, '')));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return 0;
}

function extractText(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node.trim();
  if (typeof node.simpleText === 'string') return node.simpleText.trim();
  if (Array.isArray(node.runs)) {
    return node.runs.map((r: any) => (typeof r?.text === 'string' ? r.text : '')).join('').trim();
  }
  return '';
}

function collectYouTubePlaylistRenderers(
  node: unknown,
  out: ResolvedPlaylistTrack[],
  seenIds: Set<string>,
  continuations: string[]
) {
  if (!node || typeof node !== 'object' || out.length >= MAX_PLAYLIST_TRACKS) return;
  if (Array.isArray(node)) {
    for (const item of node) {
      if (out.length >= MAX_PLAYLIST_TRACKS) break;
      collectYouTubePlaylistRenderers(item, out, seenIds, continuations);
    }
    return;
  }

  const record = node as Record<string, any>;

  if (record.playlistVideoRenderer && typeof record.playlistVideoRenderer === 'object') {
    const r = record.playlistVideoRenderer;
    const videoId = typeof r.videoId === 'string' ? r.videoId.trim() : '';
    if (/^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seenIds.has(videoId)) {
      seenIds.add(videoId);
      const title = extractText(r.title) || 'YouTube Track';
      const artist =
        extractText(r.shortBylineText) ||
        extractText(r.longBylineText) ||
        'YouTube';
      const duration =
        Number.parseInt(String(r.lengthSeconds || '0'), 10) ||
        parseDurationLabel(extractText(r.lengthText)) ||
        0;
      out.push({
        videoId,
        title,
        artist,
        duration,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      });
    }
  } else if (record.lockupViewModel && typeof record.lockupViewModel === 'object') {
    const l = record.lockupViewModel;
    const str = JSON.stringify(l);
    const idMatch = str.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    const videoId = idMatch?.[1] || '';
    if (videoId && !seenIds.has(videoId)) {
      seenIds.add(videoId);
      const title =
        l.metadata?.lockupMetadataViewModel?.title?.content ||
        'YouTube Track';
      out.push({
        videoId,
        title: String(title).trim(),
        artist: 'YouTube',
        duration: 0,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      });
    }
  } else if (record.continuationItemRenderer && typeof record.continuationItemRenderer === 'object') {
    const token =
      record.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token ||
      record.continuationItemRenderer?.button?.buttonRenderer?.command?.continuationCommand?.token;
    if (typeof token === 'string' && token.length > 0 && !continuations.includes(token)) {
      continuations.push(token);
    }
  }

  for (const key of Object.keys(record)) {
    if (out.length >= MAX_PLAYLIST_TRACKS) break;
    collectYouTubePlaylistRenderers(record[key], out, seenIds, continuations);
  }
}

async function fetchYouTubeWithDataApi(playlistId: string, apiKey: string): Promise<{
  playlistTitle: string;
  resolvedTracks: ResolvedPlaylistTrack[];
  inaccessible?: boolean;
} | null> {
  try {
    const metaRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlists?part=snippet&id=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
    );
    if (metaRes.status === 403 || metaRes.status === 404) {
      return { playlistTitle: 'YouTube Playlist', resolvedTracks: [], inaccessible: true };
    }
    if (!metaRes.ok) return null;

    const metaJson = await metaRes.json();
    const playlistItem = Array.isArray(metaJson?.items) ? metaJson.items[0] : null;
    if (!playlistItem) {
      return { playlistTitle: 'YouTube Playlist', resolvedTracks: [], inaccessible: true };
    }
    const playlistTitle = String(playlistItem.snippet?.title || 'YouTube Playlist').trim();

    const collected: ResolvedPlaylistTrack[] = [];
    const seen = new Set<string>();
    let pageToken = '';

    while (collected.length < MAX_PLAYLIST_TRACKS) {
      const itemsUrl =
        `https://www.googleapis.com/youtube/v3/playlistItems` +
        `?part=snippet,contentDetails&maxResults=50&playlistId=${encodeURIComponent(playlistId)}` +
        (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '') +
        `&key=${encodeURIComponent(apiKey)}`;

      const itemsRes = await fetch(itemsUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!itemsRes.ok) break;
      const itemsJson = await itemsRes.json();
      const rows = Array.isArray(itemsJson?.items) ? itemsJson.items : [];

      for (const row of rows) {
        if (collected.length >= MAX_PLAYLIST_TRACKS) break;
        const videoId = String(
          row?.contentDetails?.videoId || row?.snippet?.resourceId?.videoId || ''
        ).trim();
        if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId) || seen.has(videoId)) continue;

        const title = String(row?.snippet?.title || '').trim();
        if (title === 'Private video' || title === 'Deleted video') continue;

        seen.add(videoId);
        const artist = String(
          row?.snippet?.videoOwnerChannelTitle || row?.snippet?.channelTitle || 'YouTube'
        )
          .replace(/\s*-\s*Topic$/i, '')
          .trim();
        collected.push({
          videoId,
          title: title || 'YouTube Track',
          artist: artist || 'YouTube',
          duration: 0,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
      }

      pageToken = typeof itemsJson?.nextPageToken === 'string' ? itemsJson.nextPageToken : '';
      if (!pageToken) break;
    }

    // Batch-enrich durations and filter out non-embeddable items in chunks of 50
    const durationMap = new Map<string, { duration: number; embeddable: boolean }>();
    for (let i = 0; i < collected.length; i += 50) {
      const sliceIds = collected.slice(i, i + 50).map((t) => t.videoId);
      const vidRes = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status&id=${encodeURIComponent(sliceIds.join(','))}&key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
      ).catch(() => null);
      if (vidRes?.ok) {
        const vidJson = await vidRes.json();
        for (const item of vidJson?.items || []) {
          if (!item?.id) continue;
          durationMap.set(item.id, {
            duration: parseIso8601Duration(item.contentDetails?.duration) || 180,
            embeddable: item.status?.embeddable !== false,
          });
        }
      }
    }

    const resolvedTracks = collected
      .filter((t) => {
        const info = durationMap.get(t.videoId);
        return !info || info.embeddable;
      })
      .map((t) => ({
        ...t,
        duration: durationMap.get(t.videoId)?.duration || t.duration || 180,
      }));

    return { playlistTitle, resolvedTracks };
  } catch {
    return null;
  }
}

async function fetchYouTubePlaylistFallback(playlistId: string): Promise<{
  playlistTitle: string;
  resolvedTracks: ResolvedPlaylistTrack[];
}> {
  let playlistTitle = 'YouTube Playlist';
  const tracks: ResolvedPlaylistTrack[] = [];
  const seen = new Set<string>();
  const continuations: string[] = [];

  try {
    const htmlRes = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const docTitle = html.match(/<title>([^<]+)<\/title>/);
      if (docTitle) {
        playlistTitle = docTitle[1].replace(/\s*-\s*YouTube\s*$/i, '').trim() || playlistTitle;
      }

      const dataMatch = html.match(/var ytInitialData = ({[\s\S]*?});<\/script>/);
      if (dataMatch) {
        try {
          const initialData = JSON.parse(dataMatch[1]);
          collectYouTubePlaylistRenderers(initialData, tracks, seen, continuations);
        } catch {}
      }

      // Paginate up to 200 tracks if continuation token is present (for >100 video playlists)
      const apiKeyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
      if (apiKeyMatch?.[1] && continuations.length > 0 && tracks.length < MAX_PLAYLIST_TRACKS) {
        let nextToken = continuations.shift();
        let hops = 0;
        while (nextToken && tracks.length < MAX_PLAYLIST_TRACKS && hops < 3) {
          hops += 1;
          try {
            const contRes = await fetch(
              `https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(apiKeyMatch[1])}`,
              {
                method: 'POST',
                signal: AbortSignal.timeout(5500),
                headers: {
                  'Content-Type': 'application/json',
                  'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                },
                body: JSON.stringify({
                  context: {
                    client: {
                      clientName: 'WEB',
                      clientVersion: '2.20240416.05.00',
                      hl: 'en',
                      gl: 'US',
                    },
                  },
                  continuation: nextToken,
                }),
              }
            );
            if (!contRes.ok) break;
            const contJson = await contRes.json();
            const moreTokens: string[] = [];
            collectYouTubePlaylistRenderers(contJson, tracks, seen, moreTokens);
            nextToken = moreTokens[0];
          } catch {
            break;
          }
        }
      }
    }
  } catch {}

  if (tracks.length === 0) {
    try {
      const feedRes = await fetch(
        `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (feedRes.ok) {
        const xml = await feedRes.text();
        const titleMatch = xml.match(/<title>([^<]+)<\/title>/);
        if (titleMatch) playlistTitle = titleMatch[1].trim() || playlistTitle;

        const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
        let match: RegExpExecArray | null;
        while ((match = entryRegex.exec(xml)) !== null && tracks.length < MAX_PLAYLIST_TRACKS) {
          const entry = match[1];
          const idMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
          const tMatch = entry.match(/<title>([^<]+)<\/title>/);
          const authorMatch = entry.match(/<author>\s*<name>([^<]+)<\/name>/);
          const videoId = idMatch?.[1]?.trim() || '';
          if (/^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
            seen.add(videoId);
            tracks.push({
              videoId,
              title: tMatch?.[1]?.trim() || 'YouTube Track',
              artist: authorMatch?.[1]?.trim() || 'YouTube',
              duration: 180,
              thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            });
          }
        }
      }
    } catch {}
  }

  return {
    playlistTitle,
    resolvedTracks: tracks.slice(0, MAX_PLAYLIST_TRACKS),
  };
}

async function fetchSpotifyWithCredentials(
  spotifyId: string,
  kind: ExternalMediaKind,
  clientId: string,
  clientSecret: string
): Promise<{
  playlistTitle: string;
  unresolvedTracks: UnresolvedPlaylistTrack[];
  truncatedByEmbedLimit: boolean;
  inaccessible?: boolean;
} | null> {
  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(6000),
    });
    if (!tokenRes.ok) return null;
    const tokenJson = await tokenRes.json();
    const accessToken = tokenJson?.access_token;
    if (!accessToken) return null;

    if (kind === 'track') {
      const trackRes = await fetch(
        `https://api.spotify.com/v1/tracks/${encodeURIComponent(spotifyId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        }
      );
      if (trackRes.status === 401 || trackRes.status === 403 || trackRes.status === 404) {
        return {
          playlistTitle: 'Spotify Track',
          unresolvedTracks: [],
          truncatedByEmbedLimit: false,
          inaccessible: true,
        };
      }
      if (!trackRes.ok) return null;
      const trackJson = await trackRes.json();
      const title = String(trackJson?.name || '').trim();
      const artist = Array.isArray(trackJson?.artists)
        ? trackJson.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
        : 'Spotify Artist';
      return {
        playlistTitle: title || 'Spotify Track',
        unresolvedTracks: title ? [{ title, artist: artist || 'Spotify Artist' }] : [],
        truncatedByEmbedLimit: false,
      };
    }

    if (kind === 'album') {
      const albumRes = await fetch(
        `https://api.spotify.com/v1/albums/${encodeURIComponent(spotifyId)}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        }
      );
      if (albumRes.status === 401 || albumRes.status === 403 || albumRes.status === 404) {
        return {
          playlistTitle: 'Spotify Album',
          unresolvedTracks: [],
          truncatedByEmbedLimit: false,
          inaccessible: true,
        };
      }
      if (!albumRes.ok) return null;
      const albumJson = await albumRes.json();
      const albumTitle = String(albumJson?.name || 'Spotify Album').trim();
      const albumArtist = Array.isArray(albumJson?.artists)
        ? albumJson.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
        : 'Spotify Artist';
      const unresolvedTracks: UnresolvedPlaylistTrack[] = [];

      const firstPageItems = Array.isArray(albumJson?.tracks?.items) ? albumJson.tracks.items : [];
      for (const track of firstPageItems) {
        if (unresolvedTracks.length >= MAX_PLAYLIST_TRACKS) break;
        if (!track || typeof track.name !== 'string' || !track.name.trim()) continue;
        const artist = Array.isArray(track.artists)
          ? track.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
          : albumArtist;
        unresolvedTracks.push({
          title: track.name.trim(),
          artist: artist || albumArtist || 'Spotify Artist',
        });
      }

      if (albumJson?.tracks?.next) {
        for (let offset = firstPageItems.length; offset < MAX_PLAYLIST_TRACKS; offset += 50) {
          const pageRes = await fetch(
            `https://api.spotify.com/v1/albums/${encodeURIComponent(spotifyId)}/tracks?limit=50&offset=${offset}`,
            {
              headers: { Authorization: `Bearer ${accessToken}` },
              signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            }
          );
          if (!pageRes.ok) break;
          const pageJson = await pageRes.json();
          const items = Array.isArray(pageJson?.items) ? pageJson.items : [];
          for (const track of items) {
            if (unresolvedTracks.length >= MAX_PLAYLIST_TRACKS) break;
            if (!track || typeof track.name !== 'string' || !track.name.trim()) continue;
            const artist = Array.isArray(track.artists)
              ? track.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
              : albumArtist;
            unresolvedTracks.push({
              title: track.name.trim(),
              artist: artist || albumArtist || 'Spotify Artist',
            });
          }
          if (!pageJson?.next || items.length === 0) break;
        }
      }

      return {
        playlistTitle: albumTitle,
        unresolvedTracks,
        truncatedByEmbedLimit: false,
      };
    }

    const metaRes = await fetch(
      `https://api.spotify.com/v1/playlists/${encodeURIComponent(spotifyId)}?fields=name,tracks.total`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }
    );
    if (metaRes.status === 401 || metaRes.status === 403 || metaRes.status === 404) {
      return {
        playlistTitle: 'Spotify Playlist',
        unresolvedTracks: [],
        truncatedByEmbedLimit: false,
        inaccessible: true,
      };
    }
    if (!metaRes.ok) return null;

    const metaJson = await metaRes.json();
    const playlistTitle = String(metaJson?.name || 'Spotify Playlist').trim();
    const unresolvedTracks: UnresolvedPlaylistTrack[] = [];

    for (let offset = 0; offset < MAX_PLAYLIST_TRACKS; offset += 100) {
      const pageRes = await fetch(
        `https://api.spotify.com/v1/playlists/${encodeURIComponent(spotifyId)}/tracks?limit=100&offset=${offset}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        }
      );
      if (!pageRes.ok) break;
      const pageJson = await pageRes.json();
      const items = Array.isArray(pageJson?.items) ? pageJson.items : [];

      for (const item of items) {
        if (unresolvedTracks.length >= MAX_PLAYLIST_TRACKS) break;
        const track = item?.track;
        if (!track || typeof track.name !== 'string' || !track.name.trim()) continue;
        const artist = Array.isArray(track.artists)
          ? track.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
          : 'Spotify Artist';
        unresolvedTracks.push({
          title: track.name.trim(),
          artist: artist || 'Spotify Artist',
        });
      }

      if (!pageJson?.next || items.length === 0) break;
    }

    return {
      playlistTitle,
      unresolvedTracks,
      truncatedByEmbedLimit: false,
    };
  } catch {
    return null;
  }
}

async function fetchSpotifyEmbedFallback(
  spotifyId: string,
  kind: ExternalMediaKind
): Promise<{
  playlistTitle: string;
  unresolvedTracks: UnresolvedPlaylistTrack[];
  truncatedByEmbedLimit: boolean;
  inaccessible?: boolean;
}> {
  const defaultTitle =
    kind === 'album' ? 'Spotify Album' : kind === 'track' ? 'Spotify Track' : 'Spotify Playlist';

  try {
    const embedRes = await fetch(
      `https://open.spotify.com/embed/${kind}/${encodeURIComponent(spotifyId)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }
    );

    if (embedRes.status === 403 || embedRes.status === 404 || !embedRes.ok) {
      return {
        playlistTitle: defaultTitle,
        unresolvedTracks: [],
        truncatedByEmbedLimit: false,
        inaccessible: true,
      };
    }

    const html = await embedRes.text();
    const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
    if (nextDataMatch?.[1]) {
      const nextData = JSON.parse(nextDataMatch[1]);
      const entity = nextData?.props?.pageProps?.state?.data?.entity;
      if (entity && typeof entity === 'object') {
        const entityTitle = String(entity.name || entity.title || defaultTitle).trim();
        const entityArtists = Array.isArray(entity.artists)
          ? entity.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
          : '';
        const entitySubtitle = String(entity.subtitle || entityArtists || '')
          .replace(/\s*\u00a0\s*/g, ' ')
          .trim();

        if (kind === 'track' || !Array.isArray(entity.trackList)) {
          const trackTitle = String(entity.name || entity.title || '').trim();
          const trackArtist = (entityArtists || entitySubtitle || 'Spotify Artist')
            .replace(/\s*\u00a0\s*/g, ' ')
            .trim();
          if (trackTitle) {
            return {
              playlistTitle: trackTitle,
              unresolvedTracks: [{ title: trackTitle, artist: trackArtist || 'Spotify Artist' }],
              truncatedByEmbedLimit: false,
            };
          }
        }

        if (Array.isArray(entity.trackList)) {
          const unresolvedTracks: UnresolvedPlaylistTrack[] = [];
          for (const item of entity.trackList) {
            if (unresolvedTracks.length >= MAX_PLAYLIST_TRACKS) break;
            const title = String(item?.title || item?.name || '').trim();
            if (!title) continue;
            const artist = String(
              item?.subtitle ||
                (Array.isArray(item?.artists)
                  ? item.artists.map((a: any) => a?.name).filter(Boolean).join(', ')
                  : '') ||
                entitySubtitle ||
                'Spotify Artist'
            )
              .replace(/\s*\u00a0\s*/g, ' ')
              .trim();
            unresolvedTracks.push({ title, artist: artist || 'Spotify Artist' });
          }

          return {
            playlistTitle: entityTitle || defaultTitle,
            unresolvedTracks,
            truncatedByEmbedLimit: entity.trackList.length >= 100 || Boolean(entity.isTruncated),
          };
        }
      }
    }

    // Minimal HTML <title> fallback for single Spotify track embeds
    if (kind === 'track') {
      const titleTagMatch = html.match(/<title>([^<]+)<\/title>/i);
      const rawTitle = titleTagMatch?.[1]?.replace(/\s*\|\s*Spotify\s*$/i, '').trim() || '';
      const songSplit = rawTitle.match(/^(.+?)\s+-\s+(?:song(?:\s+and\s+lyrics)?\s+by|single\s+by)\s+(.+)$/i);
      if (songSplit?.[1]) {
        return {
          playlistTitle: songSplit[1].trim(),
          unresolvedTracks: [
            {
              title: songSplit[1].trim(),
              artist: songSplit[2].trim() || 'Spotify Artist',
            },
          ],
          truncatedByEmbedLimit: false,
        };
      }
    }

    return {
      playlistTitle: defaultTitle,
      unresolvedTracks: [],
      truncatedByEmbedLimit: false,
      inaccessible: true,
    };
  } catch {
    return {
      playlistTitle: defaultTitle,
      unresolvedTracks: [],
      truncatedByEmbedLimit: false,
      inaccessible: true,
    };
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  const detected = detectPlaylistUrl(rawUrl);

  if (!detected) {
    return res.status(400).json({
      error: 'Unsupported playlist link. Paste a public Spotify, YouTube, or YouTube Music playlist URL.',
    });
  }

  if (detected.provider === 'youtube') {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    let result = apiKey ? await fetchYouTubeWithDataApi(detected.playlistId, apiKey) : null;

    if (result?.inaccessible) {
      return res.status(404).json({ error: PRIVATE_PLAYLIST_ERROR });
    }

    if (!result || result.resolvedTracks.length === 0) {
      const fallback = await fetchYouTubePlaylistFallback(detected.playlistId);
      result = {
        playlistTitle: fallback.playlistTitle,
        resolvedTracks: fallback.resolvedTracks,
      };
    }

    if (result.resolvedTracks.length === 0) {
      return res.status(404).json({ error: PRIVATE_PLAYLIST_ERROR });
    }

    const capped = result.resolvedTracks.slice(0, MAX_PLAYLIST_TRACKS);
    return res.status(200).json({
      provider: 'youtube',
      kind: detected.kind,
      playlistTitle: result.playlistTitle || 'YouTube Playlist',
      totalFound: capped.length,
      resolvedTracks: capped,
      unresolvedTracks: [],
      truncatedByEmbedLimit: false,
    });
  }

  // Spotify (playlist, album, or single track)
  const spClientId = process.env.SPOTIFY_CLIENT_ID?.trim();
  const spClientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim();
  let spResult =
    spClientId && spClientSecret
      ? await fetchSpotifyWithCredentials(
          detected.playlistId,
          detected.kind,
          spClientId,
          spClientSecret
        )
      : null;

  if (spResult?.inaccessible) {
    return res.status(404).json({ error: PRIVATE_PLAYLIST_ERROR });
  }

  if (!spResult || spResult.unresolvedTracks.length === 0) {
    spResult = await fetchSpotifyEmbedFallback(detected.playlistId, detected.kind);
  }

  if (spResult.inaccessible || spResult.unresolvedTracks.length === 0) {
    return res.status(404).json({ error: PRIVATE_PLAYLIST_ERROR });
  }

  const cappedUnresolved = spResult.unresolvedTracks.slice(0, MAX_PLAYLIST_TRACKS);
  return res.status(200).json({
    provider: 'spotify',
    kind: detected.kind,
    playlistTitle:
      spResult.playlistTitle ||
      (detected.kind === 'album'
        ? 'Spotify Album'
        : detected.kind === 'track'
        ? 'Spotify Track'
        : 'Spotify Playlist'),
    totalFound: cappedUnresolved.length,
    resolvedTracks: [],
    unresolvedTracks: cappedUnresolved,
    truncatedByEmbedLimit: Boolean(spResult.truncatedByEmbedLimit),
  });
}
