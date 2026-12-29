import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { STARTER_TAPES, StarterTape } from '@/data/starterTapes';
import { useLounge } from '@/context/LoungeContext';
import { playClick, playNeedleDrop } from '@/lib/tactileAudio';

export type PreviewStatus = 'idle' | 'buffering' | 'playing' | 'paused' | 'error';

export interface PreviewTrack {
  id?: string;
  youtubeId: string;
  title: string;
  artist?: string;
  durationSeconds?: number;
}

interface PreviewAudioContextValue {
  deckTape: StarterTape;
  trackIndex: number;
  currentTrack: PreviewTrack | undefined;
  playerStatus: PreviewStatus;
  isPreviewActive: boolean;
  elapsedSeconds: number;
  totalSeconds: number;
  isMuted: boolean;
  selectTape: (tape: StarterTape) => void;
  togglePlay: () => void;
  stepTrack: (delta: -1 | 1) => void;
  seekTo: (seconds: number) => void;
  toggleMute: () => void;
  stopPreview: () => void;
  registerSlot: (el: HTMLDivElement | null) => void;
}

const PreviewAudioContext = createContext<PreviewAudioContextValue | undefined>(undefined);

function ensureYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
      resolve();
    };

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // Ignore existing callback errors
      }
      if (window.YT && typeof window.YT.Player === 'function') {
        finish();
      }
    };

    if (!document.getElementById('nocturne-yt-api-script')) {
      const existingScript = Array.from(document.getElementsByTagName('script')).find(
        (s) => s.src && s.src.includes('youtube.com/iframe_api')
      );
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.id = 'nocturne-yt-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.body.appendChild(tag);
      }
    }

    const pollTimer = window.setInterval(() => {
      if (window.YT && typeof window.YT.Player === 'function') {
        finish();
      }
    }, 80);

    const timeoutTimer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      window.clearInterval(pollTimer);
      reject(new Error('YouTube API timed out'));
    }, 7000);
  });
}

export const PreviewAudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentRoom } = useLounge();
  const hasActiveRoom = Boolean(currentRoom?.id && currentRoom?.slug);

  const [deckTape, setDeckTape] = useState<StarterTape>(STARTER_TAPES[0]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [playerStatus, setPlayerStatus] = useState<PreviewStatus>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [trackDuration, setTrackDuration] = useState<number>(
    STARTER_TAPES[0].tracks[0]?.durationSeconds || 240
  );
  const [isMuted, setIsMuted] = useState(false);

  const ytSlotRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const statusRef = useRef<PreviewStatus>(playerStatus);
  statusRef.current = playerStatus;
  const deckTapeRef = useRef<StarterTape>(deckTape);
  deckTapeRef.current = deckTape;
  const trackIndexRef = useRef<number>(trackIndex);
  trackIndexRef.current = trackIndex;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const hasActiveRoomRef = useRef<boolean>(hasActiveRoom);
  hasActiveRoomRef.current = hasActiveRoom;
  const pendingAutoPlayRef = useRef(false);
  const switchingTrackRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const mountedRef = useRef(true);

  const currentTrack = deckTape.tracks[trackIndex] || deckTape.tracks[0];
  const totalSeconds = Math.max(1, Math.round(trackDuration || currentTrack?.durationSeconds || 240));
  const isPreviewActive =
    !hasActiveRoom &&
    (playerStatus === 'playing' ||
      playerStatus === 'buffering' ||
      playerStatus === 'paused' ||
      playerStatus === 'error');

  const destroyPlayer = useCallback(() => {
    pendingAutoPlayRef.current = false;
    switchingTrackRef.current = false;
    try {
      ytPlayerRef.current?.destroy?.();
    } catch {
      // Ignore cleanup errors
    }
    ytPlayerRef.current = null;
    if (ytSlotRef.current) {
      ytSlotRef.current.innerHTML = '';
    }
  }, []);

  const stopPreview = useCallback(() => {
    destroyPlayer();
    consecutiveErrorsRef.current = 0;
    setPlayerStatus('idle');
    setElapsedSeconds(0);
    setTrackDuration(deckTapeRef.current.tracks[trackIndexRef.current]?.durationSeconds || 240);
  }, [destroyPlayer]);

  // Strict mutual exclusion: immediately destroy preview player whenever an active room exists
  useEffect(() => {
    if (hasActiveRoom) {
      destroyPlayer();
      consecutiveErrorsRef.current = 0;
      setPlayerStatus('idle');
      setElapsedSeconds(0);
    }
  }, [hasActiveRoom, destroyPlayer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      destroyPlayer();
    };
  }, [destroyPlayer]);

  // Poll real elapsed time (~250ms) strictly while YT.PlayerState.PLAYING
  useEffect(() => {
    if (playerStatus !== 'playing' || hasActiveRoom) return;
    const interval = window.setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p || typeof p.getCurrentTime !== 'function') return;
      try {
        const cur = Number(p.getCurrentTime());
        if (Number.isFinite(cur) && cur >= 0) {
          setElapsedSeconds(Math.floor(cur));
        }
        const dur = typeof p.getDuration === 'function' ? Number(p.getDuration()) : 0;
        if (Number.isFinite(dur) && dur > 0) {
          setTrackDuration(Math.floor(dur));
        }
      } catch {
        // Ignore transient YT getters
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [playerStatus, hasActiveRoom]);

  const registerSlot = useCallback((el: HTMLDivElement | null) => {
    ytSlotRef.current = el;
  }, []);

  const loadVideoInPlayer = useCallback(async (videoId: string, autoplay: boolean) => {
    if (hasActiveRoomRef.current) return;
    pendingAutoPlayRef.current = autoplay;
    if (autoplay) {
      setPlayerStatus('buffering');
    }
    try {
      await ensureYouTubeIframeAPI();
      if (!mountedRef.current || !ytSlotRef.current || hasActiveRoomRef.current) return;

      const existing = ytPlayerRef.current;
      if (existing && typeof existing.loadVideoById === 'function') {
        switchingTrackRef.current = true;
        if (autoplay) {
          existing.loadVideoById(videoId);
        } else if (typeof existing.cueVideoById === 'function') {
          existing.cueVideoById(videoId);
        }
        window.setTimeout(() => {
          switchingTrackRef.current = false;
        }, 300);
        return;
      }

      ytSlotRef.current.innerHTML = '';
      const hostNode = document.createElement('div');
      ytSlotRef.current.appendChild(hostNode);

      ytPlayerRef.current = new window.YT.Player(hostNode, {
        height: '200',
        width: '200',
        videoId,
        playerVars: {
          autoplay: autoplay ? 1 : 0,
          controls: 0,
          rel: 0,
          playsinline: 1,
          modestbranding: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            if (!mountedRef.current || hasActiveRoomRef.current) {
              try {
                event.target?.destroy?.();
              } catch {
                // Ignore
              }
              return;
            }
            const p = event.target;
            try {
              if (isMutedRef.current) p.mute?.();
              else p.unMute?.();
              if (pendingAutoPlayRef.current) {
                p.playVideo?.();
              }
            } catch {
              // Ignore player race
            }
          },
          onStateChange: (event: any) => {
            if (!mountedRef.current || hasActiveRoomRef.current || !window.YT?.PlayerState) return;
            const st = event.data;
            const YTState = window.YT.PlayerState;
            if (st === YTState.PLAYING) {
              switchingTrackRef.current = false;
              consecutiveErrorsRef.current = 0;
              setPlayerStatus('playing');
              try {
                const dur = Number(event.target?.getDuration?.());
                if (Number.isFinite(dur) && dur > 0) setTrackDuration(Math.floor(dur));
                const cur = Number(event.target?.getCurrentTime?.());
                if (Number.isFinite(cur) && cur >= 0) setElapsedSeconds(Math.floor(cur));
              } catch {
                // Ignore
              }
            } else if (st === YTState.BUFFERING) {
              setPlayerStatus('buffering');
            } else if (st === YTState.PAUSED || st === YTState.CUED) {
              if (!switchingTrackRef.current && statusRef.current !== 'error') {
                setPlayerStatus(
                  st === YTState.CUED && statusRef.current === 'idle' ? 'idle' : 'paused'
                );
              }
            } else if (st === YTState.ENDED) {
              const tracks = deckTapeRef.current.tracks;
              if (tracks.length > 0) {
                const nextIdx = (trackIndexRef.current + 1) % tracks.length;
                setTrackIndex(nextIdx);
                setElapsedSeconds(0);
                setTrackDuration(tracks[nextIdx]?.durationSeconds || 240);
                void loadVideoInPlayer(tracks[nextIdx].youtubeId, true);
              } else {
                setPlayerStatus('paused');
              }
            }
          },
          onError: () => {
            if (!mountedRef.current || hasActiveRoomRef.current) return;
            consecutiveErrorsRef.current += 1;
            const tracks = deckTapeRef.current.tracks;
            if (consecutiveErrorsRef.current < 3 && tracks.length > 1) {
              const nextIdx = (trackIndexRef.current + 1) % tracks.length;
              setTrackIndex(nextIdx);
              setElapsedSeconds(0);
              setTrackDuration(tracks[nextIdx]?.durationSeconds || 240);
              void loadVideoInPlayer(tracks[nextIdx].youtubeId, true);
            } else {
              pendingAutoPlayRef.current = false;
              setPlayerStatus('error');
            }
          },
        },
      });
    } catch {
      if (mountedRef.current && !hasActiveRoomRef.current) {
        pendingAutoPlayRef.current = false;
        setPlayerStatus('error');
      }
    }
  }, []);

  const selectTape = useCallback(
    (tape: StarterTape) => {
      if (hasActiveRoomRef.current) return;
      if (statusRef.current === 'playing' || statusRef.current === 'buffering') return;
      if (tape.id === deckTapeRef.current.id) return;
      setDeckTape(tape);
      setTrackIndex(0);
      setElapsedSeconds(0);
      setTrackDuration(tape.tracks[0]?.durationSeconds || 240);
      setPlayerStatus('idle');
      destroyPlayer();
    },
    [destroyPlayer]
  );

  const togglePlay = useCallback(() => {
    if (hasActiveRoomRef.current) return;
    const track = deckTapeRef.current.tracks[trackIndexRef.current] || deckTapeRef.current.tracks[0];
    if (!track) return;

    if (statusRef.current === 'playing') {
      playClick();
      pendingAutoPlayRef.current = false;
      try {
        ytPlayerRef.current?.pauseVideo?.();
      } catch {
        // Ignore
      }
      setPlayerStatus('paused');
      return;
    }

    if (statusRef.current === 'error') {
      consecutiveErrorsRef.current = 0;
    }

    playNeedleDrop();
    if (ytPlayerRef.current && statusRef.current === 'paused') {
      pendingAutoPlayRef.current = true;
      setPlayerStatus('buffering');
      try {
        ytPlayerRef.current.playVideo?.();
        return;
      } catch {
        // Fall through to full load
      }
    }
    void loadVideoInPlayer(track.youtubeId, true);
  }, [loadVideoInPlayer]);

  const stepTrack = useCallback(
    (delta: -1 | 1) => {
      if (hasActiveRoomRef.current) return;
      const tracks = deckTapeRef.current.tracks;
      if (tracks.length === 0) return;
      playClick();
      consecutiveErrorsRef.current = 0;
      const nextIdx = (trackIndexRef.current + delta + tracks.length) % tracks.length;
      const nextTrack = tracks[nextIdx];
      setTrackIndex(nextIdx);
      setElapsedSeconds(0);
      setTrackDuration(nextTrack?.durationSeconds || 240);

      const shouldAutoPlay =
        statusRef.current === 'playing' || statusRef.current === 'buffering';
      if (shouldAutoPlay && nextTrack) {
        void loadVideoInPlayer(nextTrack.youtubeId, true);
      } else if (ytPlayerRef.current && nextTrack) {
        void loadVideoInPlayer(nextTrack.youtubeId, false);
      } else if (statusRef.current === 'error') {
        setPlayerStatus('idle');
      }
    },
    [loadVideoInPlayer]
  );

  const seekTo = useCallback((seconds: number) => {
    if (hasActiveRoomRef.current) return;
    const clamped = Math.max(0, Math.round(seconds));
    setElapsedSeconds(clamped);
    try {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
        ytPlayerRef.current.seekTo(clamped, true);
      }
    } catch {
      // Ignore
    }
  }, []);

  const toggleMute = useCallback(() => {
    playClick();
    setIsMuted((prev) => {
      const next = !prev;
      try {
        if (next) ytPlayerRef.current?.mute?.();
        else ytPlayerRef.current?.unMute?.();
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  return (
    <PreviewAudioContext.Provider
      value={{
        deckTape,
        trackIndex,
        currentTrack,
        playerStatus,
        isPreviewActive,
        elapsedSeconds,
        totalSeconds,
        isMuted,
        selectTape,
        togglePlay,
        stepTrack,
        seekTo,
        toggleMute,
        stopPreview,
        registerSlot,
      }}
    >
      {children}
    </PreviewAudioContext.Provider>
  );
};

export function usePreviewAudio(): PreviewAudioContextValue {
  const ctx = useContext(PreviewAudioContext);
  if (!ctx) {
    throw new Error('usePreviewAudio must be used within a PreviewAudioProvider');
  }
  return ctx;
}
