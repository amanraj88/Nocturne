import { useEffect } from 'react';
import type { PlaybackStatus } from '@/context/LoungeContext';

export interface LiveDocumentTitleOptions {
  isActiveRoom: boolean;
  isPlaying: boolean;
  isPlaybackAdvancing: boolean;
  playbackStatus: PlaybackStatus;
  trackTitle?: string | null;
  fallbackTitle: string;
}

const DEFAULT_APP_TITLE = 'NOCTURNE | Listen to YouTube together';

export function resolveLiveDocumentTitle({
  isActiveRoom,
  isPlaying,
  isPlaybackAdvancing,
  playbackStatus,
  trackTitle,
  fallbackTitle,
}: LiveDocumentTitleOptions): string {
  const cleanTrack = (trackTitle || '').trim();
  const isActivelyPlaying =
    isActiveRoom &&
    isPlaying &&
    isPlaybackAdvancing &&
    (playbackStatus === 'playing' || playbackStatus === 'muted') &&
    cleanTrack.length > 0;

  if (isActivelyPlaying) {
    return `▸ ${cleanTrack} · NOCTURNE`;
  }
  return fallbackTitle || DEFAULT_APP_TITLE;
}

export function useLiveDocumentTitle(options: LiveDocumentTitleOptions): string {
  const {
    isActiveRoom,
    isPlaying,
    isPlaybackAdvancing,
    playbackStatus,
    trackTitle,
    fallbackTitle,
  } = options;

  const resolvedTitle = resolveLiveDocumentTitle({
    isActiveRoom,
    isPlaying,
    isPlaybackAdvancing,
    playbackStatus,
    trackTitle,
    fallbackTitle,
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = resolvedTitle;
  }, [resolvedTitle]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.title = DEFAULT_APP_TITLE;
      }
    };
  }, []);

  return resolvedTitle;
}
