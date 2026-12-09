export type PlaylistProvider = 'spotify' | 'youtube';
export type ExternalMediaKind = 'playlist' | 'album' | 'track';

export interface DetectedPlaylist {
  provider: PlaylistProvider;
  kind: ExternalMediaKind;
  displayProvider: 'Spotify' | 'YouTube' | 'YT Music';
  playlistId: string;
}

/**
 * Detects Spotify (playlist, album, track) and YouTube / YouTube Music
 * playlist & album URLs / URIs — including pasted share strings.
 */
export function detectPlaylistUrl(rawInput: string): DetectedPlaylist | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  // Spotify URI: spotify:playlist:<id>, spotify:album:<id>, spotify:track:<id>
  const spotifyUriMatch = input.match(/\bspotify:(playlist|album|track):([a-zA-Z0-9]{10,40})\b/i);
  if (spotifyUriMatch) {
    const kind = spotifyUriMatch[1].toLowerCase() as ExternalMediaKind;
    return {
      provider: 'spotify',
      kind,
      displayProvider: 'Spotify',
      playlistId: spotifyUriMatch[2],
    };
  }

  // Spotify URL: open.spotify.com/(playlist|album|track)/<id> (with optional intl-xx / embed / user)
  const spotifyUrlMatch = input.match(
    /(?:https?:\/\/)?open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?(?:user\/[^/?#\s]+\/)?(playlist|album|track)\/([a-zA-Z0-9]{10,40})(?:[/?#\s]|$)/i
  );
  if (spotifyUrlMatch) {
    const kind = spotifyUrlMatch[1].toLowerCase() as ExternalMediaKind;
    return {
      provider: 'spotify',
      kind,
      displayProvider: 'Spotify',
      playlistId: spotifyUrlMatch[2],
    };
  }

  // Extract URL candidate if pasted alongside share text, or normalize protocol-less youtube.com links
  const urlCandidateMatch = input.match(/(?:https?:\/\/)?(?:music\.youtube\.com|www\.youtube\.com|m\.youtube\.com|youtube\.com|youtu\.be)\/\S+/i);
  const candidate = urlCandidateMatch ? urlCandidateMatch[0] : input;
  const normalizedUrl = /^https?:\/\//i.test(candidate)
    ? candidate
    : /^(?:music\.|www\.|m\.)?(?:youtube\.com|youtu\.be)\//i.test(candidate)
    ? `https://${candidate}`
    : candidate;

  // YouTube / YouTube Music playlist & album URLs
  try {
    const parsed = new URL(normalizedUrl);
    const host = parsed.hostname.toLowerCase();
    const isYtMusic = host === 'music.youtube.com';
    const isYouTube = isYtMusic || host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
    if (!isYouTube) return null;

    const listId = parsed.searchParams.get('list')?.trim();
    if (!listId || !/^[a-zA-Z0-9_-]{8,120}$/.test(listId)) {
      return null;
    }

    const hasVideoId = Boolean(parsed.searchParams.get('v'));
    const isPlaylistPath = parsed.pathname.includes('/playlist');
    const isStandardPlaylistId = /^(PL|OLAK|UU|FL|LL|WL)/i.test(listId);

    if (isPlaylistPath || isYtMusic || !hasVideoId || isStandardPlaylistId) {
      return {
        provider: 'youtube',
        kind: /^OLAK/i.test(listId) ? 'album' : 'playlist',
        displayProvider: isYtMusic ? 'YT Music' : 'YouTube',
        playlistId: listId,
      };
    }
  } catch {
    return null;
  }

  return null;
}
