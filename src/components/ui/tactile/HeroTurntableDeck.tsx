import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { NOCTURNE_EASE, NOCTURNE_DURATION } from '@/lib/motion';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Loader2,
  Maximize2,
} from 'lucide-react';
import { StarterTape } from '@/data/starterTapes';
import { useLounge } from '@/context/LoungeContext';
import { usePreviewAudio } from '@/context/PreviewAudioContext';
import { formatRoomTitle } from '@/lib/utils';
import { playClick } from '@/lib/tactileAudio';
import { Magnetic } from '@/components/ui/tactile/Magnetic';
import { SlidingNumber } from '@/components/ui/tactile/SlidingNumber';

export interface HeroTurntableDeckProps {
  previewTape?: StarterTape;
  onLaunchPreview?: (tape: StarterTape) => void;
}

const TONEARM_SPRING = {
  type: 'spring' as const,
  stiffness: 240,
  damping: 26,
};

export const HeroTurntableDeck: React.FC<HeroTurntableDeckProps> = ({
  previewTape,
  onLaunchPreview,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const scrubTrackRef = useRef<HTMLDivElement | null>(null);

  const {
    currentRoom,
    currentTrack: roomTrack,
    isPlaying: roomIsPlaying,
    playbackStatus: roomPlaybackStatus,
    isPlaybackAdvancing: roomIsAdvancing,
    progressSeconds: roomProgressSeconds,
    durationSeconds: roomDurationSeconds,
    isMuted: roomIsMuted,
    isHost,
    canControlPlayback,
    togglePlay: toggleRoomPlay,
    seekTo: seekRoomTo,
    toggleMute: toggleRoomMute,
    skipTrack: skipRoomTrack,
    localTogglePersistentPlayer,
  } = useLounge();

  const {
    deckTape,
    currentTrack: previewTrack,
    playerStatus: previewStatus,
    elapsedSeconds: previewElapsed,
    totalSeconds: previewTotal,
    isMuted: previewIsMuted,
    selectTape,
    togglePlay: togglePreviewPlay,
    stepTrack: stepPreviewTrack,
    seekTo: seekPreviewTo,
    toggleMute: togglePreviewMute,
  } = usePreviewAudio();

  const isRoomMode = Boolean(currentRoom?.id && currentRoom?.slug);

  // Sync hovered curated sleeve ONLY when NOT in an active room
  useEffect(() => {
    if (isRoomMode || !previewTape) return;
    selectTape(previewTape);
  }, [isRoomMode, previewTape, selectTape]);

  const activeRoomTitle = isRoomMode
    ? formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug
    : '';

  const isRoomBuffering =
    isRoomMode &&
    roomIsPlaying &&
    !roomIsAdvancing &&
    roomPlaybackStatus === 'loading';
  const isRoomActivelyPlaying =
    isRoomMode &&
    roomIsPlaying &&
    roomIsAdvancing &&
    (roomPlaybackStatus === 'playing' || roomPlaybackStatus === 'muted');

  const isPlaying = isRoomMode ? isRoomActivelyPlaying : previewStatus === 'playing';
  const isBuffering = isRoomMode ? isRoomBuffering : previewStatus === 'buffering';
  const isMuted = isRoomMode ? roomIsMuted : previewIsMuted;
  const elapsedSeconds = isRoomMode ? Math.max(0, Math.floor(roomProgressSeconds || 0)) : previewElapsed;
  const totalSeconds = isRoomMode
    ? Math.max(1, Math.round(roomDurationSeconds || roomTrack?.durationSeconds || 240))
    : previewTotal;

  const displayTitle = isRoomMode
    ? roomTrack?.title || activeRoomTitle
    : previewTrack?.title || deckTape.title;
  const displayArtist = isRoomMode
    ? isRoomBuffering
      ? 'Buffering…'
      : roomTrack?.artist || activeRoomTitle
    : previewStatus === 'buffering'
    ? 'Buffering…'
    : previewTrack?.artist || deckTape.subtitle;
  const discLabelText = isRoomMode
    ? activeRoomTitle.slice(0, 14)
    : deckTape.mood;

  const canSeek = isRoomMode ? Boolean(canControlPlayback || isHost) : true;

  const handleTogglePlay = () => {
    playClick();
    if (isRoomMode) {
      if (canControlPlayback || isHost) {
        toggleRoomPlay(true);
      } else {
        localTogglePersistentPlayer();
      }
      return;
    }
    togglePreviewPlay();
  };

  const handleToggleMute = () => {
    if (isRoomMode) {
      playClick();
      toggleRoomMute();
      return;
    }
    togglePreviewMute();
  };

  const handleScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canSeek || !scrubTrackRef.current) return;
    const rect = scrubTrackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = Math.round(pct * totalSeconds);
    if (isRoomMode) {
      seekRoomTo(targetSec, true);
    } else {
      seekPreviewTo(targetSec);
    }
  };

  const elapsedMins = Math.floor(elapsedSeconds / 60);
  const elapsedSecs = elapsedSeconds % 60;
  const totalMins = Math.floor(totalSeconds / 60);
  const totalSecs = totalSeconds % 60;
  const progressPct = Math.min(100, Math.max(0, (elapsedSeconds / totalSeconds) * 100));

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: NOCTURNE_DURATION.slow, delay: 0.06, ease: NOCTURNE_EASE }}
      className="relative w-full max-w-[440px] xl:max-w-[476px] flex flex-col items-center gap-3 select-none"
    >
      {/* 1. Un-Boxed Platter Breathing Directly on Warm Canvas (Single Media Host — Zero Duplicate Iframe) */}
      <div className="relative w-full flex items-center justify-center py-1">
        <div
          aria-hidden="true"
          className={`pointer-events-none hidden md:block absolute -inset-2 rounded-full blur-2xl transition-opacity duration-500 ${
            isPlaying ? 'opacity-100' : 'opacity-75'
          }`}
          style={{
            background:
              'radial-gradient(circle at 48% 36%, rgba(239, 236, 228, 0.14), rgba(164, 154, 140, 0.08) 44%, transparent 72%)',
          }}
        />

        <div className="relative z-10 w-[236px] h-[236px] sm:w-[248px] sm:h-[248px] xl:w-[258px] xl:h-[258px] rounded-full p-2.5 bg-gradient-to-b from-[#F2ECE0] to-[#DAD0C0] dark:from-[#2C2621] dark:to-[#161310] border border-[#181512]/[0.18] dark:border-[#EFECE4]/[0.16] border-t-[#FAF7F1] dark:border-t-[#EFECE4]/[0.28] shadow-[inset_0_1px_0_rgba(255,253,249,0.85),0_20px_44px_-8px_rgba(42,34,25,0.22)] lg:shadow-[inset_0_1px_0_rgba(255,253,249,0.88),0_26px_54px_-12px_rgba(42,34,25,0.26)] dark:shadow-[inset_0_1px_0_rgba(239,236,228,0.22),0_24px_52px_-8px_rgba(0,0,0,0.72)] lg:dark:shadow-[inset_0_1px_0_rgba(239,236,228,0.26),0_30px_62px_-12px_rgba(0,0,0,0.82)] flex items-center justify-center">
          <div className="w-full h-full rounded-full p-1.5 bg-[#12100E] shadow-[inset_0_3px_10px_rgba(0,0,0,0.85)] flex items-center justify-center">
            <div
              className="nocturne-vinyl-disc w-full h-full flex items-center justify-center animate-spin"
              style={{
                animationDuration: '12s',
                animationPlayState: isPlaying && !shouldReduceMotion ? 'running' : 'paused',
                willChange: isPlaying && !shouldReduceMotion ? 'transform' : 'auto',
                backfaceVisibility: 'hidden',
              }}
            >
              <div className="w-[40%] h-[40%] rounded-full bg-gradient-to-br from-[#F4EAD8] to-[#DFCFAF] border border-[#181512]/25 flex flex-col items-center justify-center text-center px-2 shadow-inner">
                <span className="font-serif italic text-[11px] leading-none text-[#181512] tracking-[-0.01em]">
                  nocturne
                </span>
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full bg-[#181512] border border-[#EFECE4]/40 my-1.5"
                />
                <span className="text-[7px] font-mono uppercase tracking-[0.14em] text-[#6E675E] leading-none max-w-full truncate">
                  {discLabelText}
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
          className="pointer-events-none absolute top-0 right-2 sm:right-6 xl:right-10 w-[112px] h-[182px] z-20"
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
        {/* Track Title / Artist + Active Room Return Header */}
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="min-w-0 flex-1">
            <p className="font-serif text-[14.5px] leading-snug text-[var(--kissa-ink)] truncate">
              {displayTitle}
            </p>
            <p className="text-[11.5px] leading-snug text-[var(--kissa-muted)] break-words line-clamp-1 mt-0.5">
              {displayArtist}
            </p>
          </div>

          {isRoomMode && (
            <Link
              href={`/room/${encodeURIComponent(currentRoom.slug)}`}
              aria-label={`Return to ${activeRoomTitle}`}
              className="nocturne-hw-btn h-7 px-2.5 rounded-[4px] inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
            >
              <Maximize2 className="w-3 h-3" aria-hidden="true" />
              <span>Return to room</span>
            </Link>
          )}
        </div>

        {/* Transport Row */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            {!isRoomMode && (
              <button
                type="button"
                onClick={() => stepPreviewTrack(-1)}
                aria-label="Previous preview track"
                className="w-7 h-7 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
              >
                <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <Magnetic maxOffset={4}>
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={
                  isRoomMode
                    ? isPlaying
                      ? 'Pause active room playback'
                      : 'Play active room playback'
                    : isPlaying
                    ? 'Pause turntable preview'
                    : 'Play turntable preview'
                }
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

            {!isRoomMode ? (
              <button
                type="button"
                onClick={() => stepPreviewTrack(1)}
                aria-label="Next preview track"
                className="w-7 h-7 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : isHost ? (
              <button
                type="button"
                onClick={() => {
                  playClick();
                  skipRoomTrack(true);
                }}
                aria-label="Next room track"
                className="w-7 h-7 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}

            {/* Real 4-bar waveform */}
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
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="inline-flex items-baseline font-mono text-[11px] tabular-nums text-[var(--kissa-muted)]">
              <SlidingNumber value={elapsedMins} padStart={2} />:
              <SlidingNumber value={elapsedSecs} padStart={2} />
              <span className="opacity-55">
                /{String(totalMins).padStart(2, '0')}:{String(totalSecs).padStart(2, '0')}
              </span>
            </span>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              title={isMuted ? 'Unmute audio' : 'Mute audio'}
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

        {/* Scrubber / Error Row */}
        {!isRoomMode && previewStatus === 'error' ? (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11.5px] text-[var(--kissa-muted)]">
              Preview unavailable
            </span>
            <button
              type="button"
              onClick={() => onLaunchPreview?.(deckTape)}
              className="text-[11.5px] font-medium text-[#DF4A38] hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DF4A38] rounded-[2px]"
            >
              Open room
            </button>
          </div>
        ) : (
          <div
            ref={scrubTrackRef}
            role={canSeek ? 'slider' : 'progressbar'}
            tabIndex={canSeek ? 0 : -1}
            aria-label={isRoomMode ? 'Room playback position' : 'Turntable preview position'}
            aria-valuemin={0}
            aria-valuemax={totalSeconds}
            aria-valuenow={elapsedSeconds}
            onClick={canSeek ? handleScrub : undefined}
            onKeyDown={
              canSeek
                ? (e) => {
                    if (e.key === 'ArrowRight') {
                      const next = Math.min(totalSeconds, elapsedSeconds + 5);
                      if (isRoomMode) seekRoomTo(next, true);
                      else seekPreviewTo(next);
                    } else if (e.key === 'ArrowLeft') {
                      const next = Math.max(0, elapsedSeconds - 5);
                      if (isRoomMode) seekRoomTo(next, true);
                      else seekPreviewTo(next);
                    }
                  }
                : undefined
            }
            className={`relative h-3 flex items-center rounded-[2px] ${
              canSeek
                ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DF4A38]'
                : 'cursor-default'
            }`}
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
    </motion.div>
  );
};
