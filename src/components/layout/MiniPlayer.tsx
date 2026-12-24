import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Play, Pause, SkipForward, X, Disc } from 'lucide-react';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { PlayingEqualizer } from '@/components/shared/PlayingEqualizer';

export const MiniPlayerBar: React.FC = () => {
  const router = useRouter();
  const {
    currentRoom,
    currentTrack,
    isPlaying,
    progressSeconds,
    volume,
    isMuted,
    isHost,
    togglePlay,
    skipTrack,
    leaveRoom,
    registerYouTubePlayer,
    syncYouTubePlaybackState,
  } = useLounge();

  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  const isActiveMini = Boolean(currentRoom?.id && currentRoom?.slug && currentTrack && !isRoomPage);

  const miniContainerRef = useRef<HTMLDivElement | null>(null);
  const miniPlayerRef = useRef<any>(null);
  const loadedYtIdRef = useRef<string | null>(null);
  const isInitializingRef = useRef(false);

  const currentYtIdRef = useRef<string | undefined>(currentTrack?.youtubeId);
  currentYtIdRef.current = currentTrack?.youtubeId;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const progressRef = useRef(progressSeconds);
  progressRef.current = progressSeconds;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;
  const skipTrackRef = useRef(skipTrack);
  skipTrackRef.current = skipTrack;
  const registerYtRef = useRef(registerYouTubePlayer);
  registerYtRef.current = registerYouTubePlayer;
  const syncYtStateRef = useRef(syncYouTubePlaybackState);
  syncYtStateRef.current = syncYouTubePlaybackState;

  // Keep YouTube audio playing seamlessly in the background when browsing outside /room/[id]
  useEffect(() => {
    if (!isActiveMini || !currentTrack?.youtubeId || typeof window === 'undefined') {
      if (miniPlayerRef.current) {
        try {
          miniPlayerRef.current.destroy();
        } catch {}
        miniPlayerRef.current = null;
        loadedYtIdRef.current = null;
      }
      return;
    }

    if (!window.YT) {
      const existing = document.getElementById('nocturne-yt-api-script');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'nocturne-yt-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
    }

    let destroyed = false;

    const initMiniPlayer = () => {
      if (destroyed || !window.YT?.Player || !miniContainerRef.current) return;
      if (miniPlayerRef.current || isInitializingRef.current) return;
      isInitializingRef.current = true;

      let el = document.getElementById('nocturne-mini-yt-player');
      if (!el) {
        el = document.createElement('div');
        el.id = 'nocturne-mini-yt-player';
        miniContainerRef.current.appendChild(el);
      }

      try {
        const startYtId = currentYtIdRef.current;
        new window.YT.Player('nocturne-mini-yt-player', {
          height: '120',
          width: '120',
          videoId: startYtId,
          playerVars: {
            autoplay: isPlayingRef.current ? 1 : 0,
            controls: 0,
            disablekb: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event: any) => {
              if (destroyed) return;
              isInitializingRef.current = false;
              miniPlayerRef.current = event.target;
              registerYtRef.current(event.target);

              try {
                if (isMutedRef.current || volumeRef.current === 0) {
                  event.target.mute();
                } else {
                  event.target.unMute();
                  event.target.setVolume(Math.round(volumeRef.current));
                }
                if (startYtId) {
                  loadedYtIdRef.current = startYtId;
                  const startSec = Math.floor(progressRef.current || 0);
                  if (isPlayingRef.current) {
                    event.target.loadVideoById({ videoId: startYtId, startSeconds: startSec });
                  } else {
                    event.target.cueVideoById({ videoId: startYtId, startSeconds: startSec });
                  }
                }
              } catch {}
            },
            onStateChange: (event: any) => {
              if (destroyed || !window.YT?.PlayerState) return;
              const state = event.data;
              if (state === window.YT.PlayerState.PLAYING) {
                syncYtStateRef.current(true);
              } else if (state === window.YT.PlayerState.PAUSED) {
                syncYtStateRef.current(false);
              } else if (state === window.YT.PlayerState.ENDED && isHostRef.current) {
                skipTrackRef.current(true, { fromEnded: true });
              }
            },
            onError: (event: any) => {
              const code = event?.data;
              console.warn('[NOCTURNE MiniPlayer] YouTube error code:', code);
              if (isHostRef.current && (code === 100 || code === 101 || code === 150 || code === 2 || code === 5)) {
                window.setTimeout(() => {
                  skipTrackRef.current(true, { fromEnded: true });
                }, 1500);
              }
            },
          },
        });
      } catch {
        isInitializingRef.current = false;
      }
    };

    initMiniPlayer();
    const timer = window.setInterval(() => {
      if (!miniPlayerRef.current && !isInitializingRef.current) {
        initMiniPlayer();
      }
    }, 500);

    return () => {
      destroyed = true;
      isInitializingRef.current = false;
      window.clearInterval(timer);
      if (miniPlayerRef.current) {
        try {
          miniPlayerRef.current.destroy();
        } catch {}
        miniPlayerRef.current = null;
      }
      loadedYtIdRef.current = null;
      registerYtRef.current(null);
    };
  }, [isActiveMini]);

  // Keep mini-player synced to track changes & play/pause state
  useEffect(() => {
    const player = miniPlayerRef.current;
    if (!isActiveMini || !player || !currentTrack?.youtubeId) return;
    try {
      if (loadedYtIdRef.current !== currentTrack.youtubeId) {
        loadedYtIdRef.current = currentTrack.youtubeId;
        const startSec = Math.floor(progressRef.current || 0);
        if (isPlaying) {
          player.loadVideoById?.({ videoId: currentTrack.youtubeId, startSeconds: startSec });
        } else {
          player.cueVideoById?.({ videoId: currentTrack.youtubeId, startSeconds: startSec });
        }
      } else if (isPlaying) {
        player.playVideo?.();
      } else {
        player.pauseVideo?.();
      }
    } catch {}
  }, [isActiveMini, currentTrack?.youtubeId, isPlaying]);

  if (!isActiveMini || !currentTrack) {
    return null;
  }

  const thumbUrl =
    currentTrack.albumArt ||
    (currentTrack.youtubeId ? `https://i.ytimg.com/vi/${currentTrack.youtubeId}/hqdefault.jpg` : '');

  return (
    <>
      <div
        ref={miniContainerRef}
        className="fixed -left-[9999px] top-0 w-[120px] h-[120px] opacity-0 pointer-events-none"
        aria-hidden="true"
      />

      <aside
        aria-label="Active Lounge Mini-Player"
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-96 z-40 rounded-full md:rounded-2xl bg-[#FAF8F3]/[0.92] dark:bg-[#141416]/[0.92] backdrop-blur-xl transform-gpu will-change-transform border border-black/[0.12] dark:border-[#3F3F46] shadow-[0_8px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.7)] px-2 py-1.5 md:p-2.5 flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200"
      >
        {/* Tapping capsule on mobile (or track info on desktop) returns to /room/[id] */}
        <Link
          href={`/room/${currentRoom.slug}`}
          aria-label={`Return to ${currentRoom.title}`}
          className="min-w-0 flex-1 flex items-center gap-2.5 rounded-full md:rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
        >
          {/* Artwork Thumbnail (36px mobile / 40px desktop) */}
          <TrackArtwork
            src={thumbUrl || null}
            videoId={currentTrack.youtubeId}
            alt={currentTrack.title}
            size={36}
            isActive={isPlaying}
            className="w-9 h-9 md:w-10 md:h-10 rounded-[10px] shrink-0"
          />

          {/* Track Title + Live Room Name */}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] md:text-xs font-semibold text-[#181512] dark:text-[#F5F5F4] truncate leading-tight">
              {currentTrack.title}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] md:text-[10px] font-mono text-[#5C564E] dark:text-[#8E8E93] truncate">
              <PlayingEqualizer isPlaying={isPlaying} />
              <span className="truncate">{currentRoom.title}</span>
            </div>
          </div>
        </Link>

        {/* Transport & Room Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (isHost) {
                togglePlay(true);
              } else if (miniPlayerRef.current) {
                try {
                  if (isPlaying) miniPlayerRef.current.pauseVideo?.();
                  else miniPlayerRef.current.playVideo?.();
                } catch {}
              }
            }}
            className="btn-nocturne-primary w-11 h-11 md:w-8 md:h-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform touch-manipulation"
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause track' : 'Play track'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current" />
            ) : (
              <Play className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current translate-x-0.5" />
            )}
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => skipTrack(true)}
              className="btn-nocturne-glass hidden md:flex w-8 h-8 rounded-full items-center justify-center shrink-0"
              title="Next Track"
              aria-label="Next track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          <Link
            href={`/room/${currentRoom.slug}`}
            className="btn-nocturne-glass hidden md:inline-flex h-8 px-2.5 rounded-full text-[11px] font-medium items-center justify-center shrink-0"
            title="Return to Room"
          >
            <span>Return</span>
          </Link>

          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="hidden md:flex w-7 h-7 rounded-full items-center justify-center text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
            title="Leave session"
            aria-label="Leave room session"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    </>
  );
};

export const MiniPlayer = MiniPlayerBar;
