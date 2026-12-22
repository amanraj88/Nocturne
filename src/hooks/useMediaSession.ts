import { useEffect, useRef } from 'react';
import type { PlaybackStatus } from '@/context/LoungeContext';

interface UseMediaSessionParams {
  enabled: boolean;
  title?: string;
  artist?: string;
  artworkUrl?: string;
  playbackStatus: PlaybackStatus;
  isPlaybackAdvancing: boolean;
  onPlay: () => void;
  onPause: () => void;
  onSeekBackward: (offsetSeconds: number) => void;
  onSeekForward: (offsetSeconds: number) => void;
  onSeekTo?: (timeSeconds: number) => void;
  duration?: number;
  position?: number;
  playbackRate?: number;
}

export function useMediaSession(params: UseMediaSessionParams) {
  const {
    enabled,
    title,
    artist,
    artworkUrl,
    playbackStatus,
    isPlaybackAdvancing,
    onPlay,
    onPause,
    onSeekBackward,
    onSeekForward,
    onSeekTo,
    duration,
    position,
    playbackRate,
  } = params;

  const handlersRef = useRef({
    onPlay,
    onPause,
    onSeekBackward,
    onSeekForward,
    onSeekTo,
  });
  handlersRef.current = {
    onPlay,
    onPause,
    onSeekBackward,
    onSeekForward,
    onSeekTo,
  };

  // 1. Metadata & playbackState
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (title && typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title,
        artist: artist || 'NOCTURNE',
        album: 'NOCTURNE Listening Room',
        artwork: artworkUrl ? [{ src: artworkUrl }] : [],
      });
    }
    const isPlayingNow =
      isPlaybackAdvancing && (playbackStatus === 'playing' || playbackStatus === 'muted');
    ms.playbackState = isPlayingNow
      ? 'playing'
      : playbackStatus === 'paused'
        ? 'paused'
        : 'none';
  }, [enabled, title, artist, artworkUrl, playbackStatus, isPlaybackAdvancing]);

  // 2. Position state (guarded against NaN / Infinity / position > duration)
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (
      typeof ms.setPositionState === 'function' &&
      typeof duration === 'number' &&
      Number.isFinite(duration) &&
      duration > 0 &&
      typeof position === 'number' &&
      Number.isFinite(position) &&
      position >= 0
    ) {
      try {
        ms.setPositionState({
          duration,
          playbackRate:
            playbackRate && Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
          position: Math.min(position, duration),
        });
      } catch {
        // Ignore transient range mismatches during track switches
      }
    }
  }, [enabled, duration, position, playbackRate]);

  // 3. Action handlers (always wrapped in try/catch; clear to null on unmount)
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const setSafe = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Action unsupported in this browser
      }
    };
    setSafe('play', () => handlersRef.current.onPlay());
    setSafe('pause', () => handlersRef.current.onPause());
    setSafe('seekbackward', (details) => handlersRef.current.onSeekBackward(details.seekOffset || 10));
    setSafe('seekforward', (details) => handlersRef.current.onSeekForward(details.seekOffset || 10));
    setSafe('seekto', (details) => {
      if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
        handlersRef.current.onSeekTo?.(details.seekTime);
      }
    });

    return () => {
      setSafe('play', null);
      setSafe('pause', null);
      setSafe('seekbackward', null);
      setSafe('seekforward', null);
      setSafe('seekto', null);
      ms.playbackState = 'none';
    };
  }, [enabled]);
}
