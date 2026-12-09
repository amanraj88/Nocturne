export type PlaylistProvider = 'spotify' | 'youtube';

export interface DetectedPlaylist {
  provider: PlaylistProvider;
  displayProvider: 'Spotify' | 'YouTube' | 'YT Music';
  playlistId: string;
}

/**
 * Detects Spotify, YouTube, and YouTube Music playlist URLs / URIs.
 */
export function detectPlaylistUrl(rawInput: string): DetectedPlaylist | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  // Spotify URI: spotify:playlist:<id>
  const spotifyUriMatch = input.match(/^spotify:playlist:([a-zA-Z0-9]{10,40})$/i);
  if (spotifyUriMatch) {
    return {
      provider: 'spotify',
      displayProvider: 'Spotify',
      playlistId: spotifyUriMatch[1],
    };
  }

  // Spotify URL: https://open.spotify.com/playlist/<id> (or /intl-xx/playlist/<id>)
  const spotifyUrlMatch = input.match(
    /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?playlist\/([a-zA-Z0-9]{10,40})(?:[/?#]|$)/i
  );
  if (spotifyUrlMatch) {
    return {
      provider: 'spotify',
      displayProvider: 'Spotify',
      playlistId: spotifyUrlMatch[1],
    };
  }

  // YouTube / YouTube Music playlist URLs
  try {
    const parsed = new URL(input);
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
        displayProvider: isYtMusic ? 'YT Music' : 'YouTube',
        playlistId: listId,
      };
    }
  } catch {
    return null;
  }

  return null;
}
