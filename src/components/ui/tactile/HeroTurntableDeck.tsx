import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Loader2 } from 'lucide-react';
import { STARTER_TAPES, StarterTape } from '@/data/starterTapes';
import { playClick, playNeedleDrop } from '@/lib/tactileAudio';
import { Magnetic } from '@/components/ui/tactile/Magnetic';
import { SlidingNumber } from '@/components/ui/tactile/SlidingNumber';

export interface HeroTurntableDeckProps {
  previewTape?: StarterTape;
  onLaunchPreview?: (tape: StarterTape) => void;
}

type PreviewStatus = 'idle' | 'buffering' | 'playing' | 'paused' | 'error';

const TONEARM_SPRING = {
  type: 'spring' as const,
  stiffness: 240,
  damping: 26,
};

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

export const HeroTurntableDeck: React.FC<HeroTurntableDeckProps> = ({
  previewTape,
  onLaunchPreview,
}) => {
  const shouldReduceMotion = useReducedMotion();

  const [deckTape, setDeckTape] = useState<StarterTape>(previewTape || STARTER_TAPES[0]);
  const [trackIndex, setTrackIndex] = useState(0);
  const [playerStatus, setPlayerStatus] = useState<PreviewStatus>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [trackDuration, setTrackDuration] = useState<number>(
    deckTape.tracks[0]?.durationSeconds || 240
  );
  const [isMuted, setIsMuted] = useState(false);

  const ytSlotRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const scrubTrackRef = useRef<HTMLDivElement | null>(null);

  const statusRef = useRef<PreviewStatus>(playerStatus);
  statusRef.current = playerStatus;
  const deckTapeRef = useRef<StarterTape>(deckTape);
  deckTapeRef.current = deckTape;
  const trackIndexRef = useRef<number>(trackIndex);
  trackIndexRef.current = trackIndex;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const pendingAutoPlayRef = useRef(false);
  const switchingTrackRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const mountedRef = useRef(true);

  const currentTrack = deckTape.tracks[trackIndex] || deckTape.tracks[0];
  const totalSeconds = Math.max(1, Math.round(trackDuration || currentTrack?.durationSeconds || 240));
  const isPlaying = playerStatus === 'playing';
  const isBuffering = playerStatus === 'buffering';

  const destroyPlayer = useCallback(() => {
    pendingAutoPlayRef.current = false;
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

  // Only sync hovered sleeve onto the turntable while not actively playing/buffering
  useEffect(() => {
    if (!previewTape) return;
    if (statusRef.current === 'playing' || statusRef.current === 'buffering') return;
    if (previewTape.id !== deckTapeRef.current.id) {
      setDeckTape(previewTape);
      setTrackIndex(0);
      setElapsedSeconds(0);
      setTrackDuration(previewTape.tracks[0]?.durationSeconds || 240);
      setPlayerStatus('idle');
      destroyPlayer();
    }
  }, [previewTape, destroyPlayer]);

  // Destroy preview player on unmount or if resized below desktop md breakpoint
  useEffect(() => {
    mountedRef.current = true;
    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(min-width: 768px)')
        : null;

    const handleBreakpoint = () => {
      if (mq && !mq.matches) {
        destroyPlayer();
        setPlayerStatus('idle');
        setElapsedSeconds(0);
      }
    };
    mq?.addEventListener?.('change', handleBreakpoint);

    return () => {
      mountedRef.current = false;
      mq?.removeEventListener?.('change', handleBreakpoint);
      destroyPlayer();
    };
  }, [destroyPlayer]);

  // Poll real elapsed time (~250ms) strictly while YT.PlayerState.PLAYING
  useEffect(() => {
    if (playerStatus !== 'playing') return;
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
  }, [playerStatus]);

  const loadVideoInPlayer = useCallback(
    async (videoId: string, autoplay: boolean) => {
      pendingAutoPlayRef.current = autoplay;
      if (autoplay) {
        setPlayerStatus('buffering');
      }
      try {
        await ensureYouTubeIframeAPI();
        if (!mountedRef.current || !ytSlotRef.current) return;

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
              if (!mountedRef.current) return;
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
              if (!mountedRef.current || !window.YT?.PlayerState) return;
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
                  setPlayerStatus(st === YTState.CUED && statusRef.current === 'idle' ? 'idle' : 'paused');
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
              if (!mountedRef.current) return;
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
        if (mountedRef.current) {
          pendingAutoPlayRef.current = false;
          setPlayerStatus('error');
        }
      }
    },
    []
  );

  const togglePlay = () => {
    if (!currentTrack) return;
    if (playerStatus === 'playing') {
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

    if (playerStatus === 'error') {
      consecutiveErrorsRef.current = 0;
    }

    playNeedleDrop();
    if (ytPlayerRef.current && playerStatus === 'paused') {
      pendingAutoPlayRef.current = true;
      setPlayerStatus('buffering');
      try {
        ytPlayerRef.current.playVideo?.();
        return;
      } catch {
        // Fall through to full load
      }
    }
    void loadVideoInPlayer(currentTrack.youtubeId, true);
  };

  const handleStepTrack = (delta: -1 | 1) => {
    const tracks = deckTape.tracks;
    if (tracks.length === 0) return;
    playClick();
    consecutiveErrorsRef.current = 0;
    const nextIdx = (trackIndex + delta + tracks.length) % tracks.length;
    const nextTrack = tracks[nextIdx];
    setTrackIndex(nextIdx);
    setElapsedSeconds(0);
    setTrackDuration(nextTrack?.durationSeconds || 240);

    const shouldAutoPlay = playerStatus === 'playing' || playerStatus === 'buffering';
    if (shouldAutoPlay && nextTrack) {
      void loadVideoInPlayer(nextTrack.youtubeId, true);
    } else if (ytPlayerRef.current && nextTrack) {
      void loadVideoInPlayer(nextTrack.youtubeId, false);
    } else if (playerStatus === 'error') {
      setPlayerStatus('idle');
    }
  };

  const toggleMute = () => {
    playClick();
    const next = !isMuted;
    setIsMuted(next);
    try {
      if (next) ytPlayerRef.current?.mute?.();
      else ytPlayerRef.current?.unMute?.();
    } catch {
      // Ignore
    }
  };

  const handleScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubTrackRef.current) return;
    const rect = scrubTrackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = Math.round(pct * totalSeconds);
    setElapsedSeconds(targetSec);
    try {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
        ytPlayerRef.current.seekTo(targetSec, true);
      }
    } catch {
      // Ignore
    }
  };

  const elapsedMins = Math.floor(elapsedSeconds / 60);
  const elapsedSecs = elapsedSeconds % 60;
  const totalMins = Math.floor(totalSeconds / 60);
  const totalSecs = totalSeconds % 60;
  const progressPct = Math.min(100, Math.max(0, (elapsedSeconds / totalSeconds) * 100));

  return (
    <div className="relative w-full max-w-[420px] flex flex-col items-center gap-4 select-none">
      {/* Isolated Non-Throttled 200x200 YT Audio Host (destroyed on unmount / < 768px) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -z-10 bottom-0 right-0 w-[200px] h-[200px] opacity-[0.01] overflow-hidden"
      >
        <div ref={ytSlotRef} />
      </div>

      {/* 1. Un-Boxed Platter Breathing Directly on Warm Canvas */}
      <div className="relative w-full flex items-center justify-center py-2">
        {/* Soft warm tungsten atmospheric bloom beneath platter */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-4 rounded-full blur-2xl transition-opacity duration-500 ${
            isPlaying ? 'opacity-100' : 'opacity-60'
          }`}
          style={{
            background:
              'radial-gradient(circle at 46% 52%, rgba(223, 74, 56, 0.18), rgba(198, 128, 66, 0.12) 48%, transparent 72%)',
          }}
        />

        {/* Circular Brushed Bronze Plinth Ring + Platter Well */}
        <div className="relative z-10 w-[244px] h-[244px] sm:w-[266px] sm:h-[266px] rounded-full p-2.5 bg-gradient-to-b from-[#EDE6D8] to-[#D8CFC0] dark:from-[#26211D] dark:to-[#151210] border border-[#181512]/[0.14] dark:border-[#EFECE4]/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_20px_44px_rgba(24,21,18,0.16)] dark:shadow-[inset_0_1px_0_rgba(239,236,228,0.15),0_24px_48px_rgba(0,0,0,0.58)] flex items-center justify-center">
          <div className="w-full h-full rounded-full p-1.5 bg-[#12100E] shadow-[inset_0_3px_10px_rgba(0,0,0,0.85)] flex items-center justify-center">
            {/* Spinning CSS Micro-Grooved Vinyl Disc */}
            <div
              className="nocturne-vinyl-disc w-full h-full flex items-center justify-center animate-spin"
              style={{
                animationDuration: '12s',
                animationPlayState: isPlaying && !shouldReduceMotion ? 'running' : 'paused',
              }}
            >
              {/* Clean Archival Paper Center Label (zero sideways truncated track text) */}
              <div className="w-[40%] h-[40%] rounded-full bg-gradient-to-br from-[#F4EAD8] to-[#DFCFAF] border border-[#181512]/25 flex flex-col items-center justify-center text-center px-2 shadow-inner">
                <span className="font-serif italic text-[11px] leading-none text-[#181512] tracking-[-0.01em]">
                  nocturne
                </span>
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full bg-[#181512] border border-[#EFECE4]/40 my-1.5"
                />
                <span className="text-[7.5px] font-mono uppercase tracking-[0.16em] text-[#6E675E] leading-none">
                  {deckTape.mood}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Articulated Metallic Tonearm SVG pivoted cleanly onto outer groove when playing */}
        <motion.div
          aria-hidden="true"
          animate={{ rotate: isPlaying ? 23 : 0 }}
          transition={shouldReduceMotion ? { duration: 0.01 } : TONEARM_SPRING}
          style={{ transformOrigin: '78% 18%' }}
          className="pointer-events-none absolute top-0 right-2 sm:right-6 w-[112px] h-[182px] z-20"
        >
          <svg viewBox="0 0 112 182" fill="none" className="w-full h-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]">
            <circle cx="87" cy="32" r="14" fill="#2A2622" stroke="rgba(239,236,228,0.22)" strokeWidth="1.2" />
            <circle cx="87" cy="32" r="6" fill="#B8AFA4" />
            <rect x="81" y="6" width="12" height="14" rx="2" fill="#3D3732" stroke="rgba(239,236,228,0.2)" strokeWidth="1" />
            <path
              d="M87 32 L82 96 L56 144"
              stroke="#C9C0B5"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M87 32 L82 96 L56 144"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="1.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g transform="translate(46, 138) rotate(28)">
              <rect x="0" y="0" width="13" height="22" rx="2" fill="#221E1B" stroke="rgba(239,236,228,0.25)" strokeWidth="1" />
              <rect x="3" y="16" width="7" height="5" rx="1" fill="#DF4A38" />
            </g>
          </svg>
        </motion.div>
      </div>

      {/* 2. Recessed Anodized Hardware Transport Strip */}
      <div className="nocturne-hw-well w-full rounded-[8px] px-3.5 py-2.5 flex flex-col gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {/* Borderless Prev Track */}
          <button
            type="button"
            onClick={() => handleStepTrack(-1)}
            aria-label="Previous preview track"
            className="w-7 h-7 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
          >
            <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {/* Machined Play / Pause (only Pause when YT.PlayerState.PLAYING) */}
          <Magnetic maxOffset={4}>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause turntable preview' : 'Play turntable preview'}
              className="nocturne-hw-btn w-9 h-9 rounded-[6px] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
              )}
            </button>
          </Magnetic>

          {/* Borderless Next Track */}
          <button
            type="button"
            onClick={() => handleStepTrack(1)}
            aria-label="Next preview track"
            className="w-7 h-7 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {/* Real 4-bar waveform (moves ONLY while YT.PlayerState.PLAYING) */}
          <div className="flex items-end gap-[2.5px] h-4 w-4 shrink-0 ml-0.5" aria-hidden="true">
            {[0.45, 0.95, 0.65, 0.8].map((peak, i) => (
              <motion.span
                key={i}
                animate={
                  isPlaying && !shouldReduceMotion
                    ? { scaleY: [0.3, peak, 0.35, 1, 0.3] }
                    : { scaleY: 0.28 }
                }
                transition={
                  isPlaying && !shouldReduceMotion
                    ? {
                        duration: 0.85 + i * 0.14,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                    : { duration: 0.2 }
                }
                style={{ transformOrigin: 'bottom' }}
                className={`w-[2px] h-full rounded-full ${
                  isPlaying ? 'bg-[#DF4A38]' : 'bg-[#6E675E]/60 dark:bg-[#9E978E]/50'
                }`}
              />
            ))}
          </div>

          <div className="min-w-0 flex-1">
            <p className="font-serif text-[14px] leading-tight text-[var(--kissa-ink)] truncate">
              {currentTrack?.title || deckTape.title}
            </p>
            <p className="text-[11px] text-[var(--kissa-muted)] truncate mt-0.5">
              {isBuffering ? 'Buffering…' : currentTrack?.artist || deckTape.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="inline-flex items-baseline font-mono text-[11px] tabular-nums text-[var(--kissa-muted)]">
              <SlidingNumber value={elapsedMins} padStart={2} />:
              <SlidingNumber value={elapsedSecs} padStart={2} />
              <span className="opacity-55">
                /{String(totalMins).padStart(2, '0')}:{String(totalSecs).padStart(2, '0')}
              </span>
            </span>

            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute preview audio' : 'Mute preview audio'}
              title={isMuted ? 'Unmute preview audio' : 'Mute preview audio'}
              className="min-h-[30px] min-w-[30px] w-7 h-7 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {playerStatus === 'error' ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11.5px] text-[var(--kissa-muted)]">
              Preview unavailable
            </span>
            <button
              type="button"
              onClick={() => onLaunchPreview?.(deckTape)}
              className="text-[11.5px] font-medium text-[#DF4A38] hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DF4A38] rounded-[2px]"
            >
              Open room to play →
            </button>
          </div>
        ) : (
          <div
            ref={scrubTrackRef}
            role="slider"
            tabIndex={0}
            aria-label="Turntable preview position"
            aria-valuemin={0}
            aria-valuemax={totalSeconds}
            aria-valuenow={elapsedSeconds}
            onClick={handleScrub}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                const next = Math.min(totalSeconds, elapsedSeconds + 5);
                setElapsedSeconds(next);
                try { ytPlayerRef.current?.seekTo?.(next, true); } catch {}
              } else if (e.key === 'ArrowLeft') {
                const next = Math.max(0, elapsedSeconds - 5);
                setElapsedSeconds(next);
                try { ytPlayerRef.current?.seekTo?.(next, true); } catch {}
              }
            }}
            className="relative h-3 flex items-center cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DF4A38] rounded-[2px]"
          >
            <div className="w-full h-[2px] rounded-full bg-[#181512]/[0.14] dark:bg-[#EFECE4]/[0.14] relative">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-[#DF4A38]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span
              aria-hidden="true"
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[2px] h-3 rounded-full bg-[#DF4A38] shadow-[0_0_6px_rgba(223,74,56,0.5)]"
              style={{ left: `${progressPct}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
