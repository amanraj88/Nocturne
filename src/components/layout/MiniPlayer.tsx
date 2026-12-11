import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Play, Pause, SkipForward, X, ArrowUpRight, Disc } from 'lucide-react';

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
        className="fixed bottom-[76px] md:bottom-4 inset-x-3 sm:left-auto sm:right-5 sm:w-96 z-40 rounded-xl bg-white/95 dark:bg-[#13131A]/95 backdrop-blur-md transform-gpu will-change-transform border border-black/10 dark:border-white/15 shadow-2xl p-2.5 flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200"
      >
        {/* Artwork Thumbnail */}
        <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#181324] border border-white/10 shrink-0 flex items-center justify-center">
          {thumbUrl ? (
            <img src={thumbUrl} alt={currentTrack.title} className="w-full h-full object-cover" />
          ) : (
            <Disc className="w-4 h-4 text-[#FB7185]" />
          )}
        </div>

        {/* Track Title + Live Room Pill */}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--text-primary)] truncate leading-tight">
            {currentTrack.title}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-mono text-[var(--text-muted)] truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="truncate">{currentRoom.title}</span>
          </div>
        </div>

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
            className="btn-nocturne-primary w-8 h-8 rounded-full flex items-center justify-center shrink-0"
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause track' : 'Play track'}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current translate-x-0.5" />
            )}
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => skipTrack(true)}
              className="btn-nocturne-glass w-8 h-8 rounded-full flex items-center justify-center shrink-0"
              title="Next Track"
              aria-label="Next track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          <Link
            href={`/room/${currentRoom.slug}`}
            className="btn-nocturne-glass h-8 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 shrink-0"
            title="Return to Room"
          >
            <span>Return</span>
            <ArrowUpRight className="w-3 h-3" />
          </Link>

          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
            title="Leave session"
            aria-label="Leave lounge session"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    </>
  );
};

export const MiniPlayer = MiniPlayerBar;
