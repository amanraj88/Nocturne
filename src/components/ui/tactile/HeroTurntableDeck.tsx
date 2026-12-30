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
  const displayThumb = isRoomMode
    ? roomTrack?.albumArt || deckTape.coverImage
    : deckTape.coverImage;
  const statusChipLabel = isBuffering
    ? 'Buffering'
    : isRoomMode
    ? 'In sync'
    : isPlaying
    ? 'Playing'
    : 'Preview';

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
      className="relative w-full max-w-[440px] xl:max-w-[468px] select-none"
    >
      {/* Subtle studio rim glow pool under deck chassis (desktop only, single media host) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none hidden md:block absolute -inset-4 rounded-[28px] blur-2xl transition-opacity duration-500 ${
          isPlaying ? 'opacity-100' : 'opacity-70'
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 50% 34%, rgba(239, 236, 228, 0.14), rgba(164, 154, 140, 0.07) 48%, transparent 76%)',
        }}
      />

      {/* Unified Stacked Hi-Fi Deck Chassis (Plinth + Transport Faceplate) */}
      <div className="nocturne-deck-chassis relative z-10 w-full rounded-[14px] overflow-hidden">
        {/* Top Deck Plinth (Strobe Platter + Jet-Obsidian Vinyl + S-Shaped Tonearm) */}
        <div className="relative px-4 pt-3.5 pb-3 flex items-center justify-center">
          {/* Four machined corner hex-screw caps */}
          {['top-2.5 left-2.5', 'top-2.5 right-2.5', 'bottom-2.5 left-2.5', 'bottom-2.5 right-2.5'].map((pos) => (
            <span
              key={pos}
              aria-hidden="true"
              className={`pointer-events-none absolute ${pos} w-1.5 h-1.5 rounded-full bg-[#A8A095] dark:bg-[#3A342E] border border-[#181512]/35 dark:border-[#EFECE4]/25 shadow-[inset_0_1px_0_rgba(255,252,244,0.65),0_1px_1px_rgba(0,0,0,0.28)] dark:shadow-[inset_0_1px_0_rgba(248,245,238,0.35),0_1px_1px_rgba(0,0,0,0.45)]`}
            />
          ))}

          {/* Left plinth status LED + engraved RPM stamp */}
          <div className="pointer-events-none hidden sm:flex items-center gap-1.5 absolute bottom-3 left-6">
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                isPlaying
                  ? 'bg-[#E55343] shadow-[0_0_7px_rgba(229,83,67,0.85)]'
                  : 'bg-[#7A7268]/70 dark:bg-[#9C9488]/60 shadow-[inset_0_1px_1px_rgba(0,0,0,0.5)]'
              }`}
            />
            <span className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-[#5C544B] dark:text-[#8E867B]">
              33⅓ RPM
            </span>
          </div>

          {/* Right plinth model stamp */}
          <span
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute top-3 left-6 font-mono text-[8.5px] uppercase tracking-[0.18em] text-[#6B6257] dark:text-[#7D756B]"
          >
            MK-I DIRECT DRIVE
          </span>

          {/* Machined Platter Rim with Strobe Dots */}
          <div className="relative z-10 w-[212px] h-[212px] sm:w-[224px] sm:h-[224px] xl:w-[234px] xl:h-[234px] rounded-full p-[6px] nocturne-platter-strobe border border-[#181512]/25 dark:border-[#EFECE4]/16 flex items-center justify-center sm:-translate-x-5">
            {/* Inner recessed felt mat bevel */}
            <div className="w-full h-full rounded-full p-[5px] bg-[#0B0A09] shadow-[inset_0_3px_10px_rgba(0,0,0,0.92),0_0_0_1px_rgba(239,236,228,0.08)] flex items-center justify-center">
              <div
                className="nocturne-vinyl-disc w-full h-full flex items-center justify-center animate-spin"
                style={{
                  animationDuration: '12s',
                  animationPlayState: isPlaying && !shouldReduceMotion ? 'running' : 'paused',
                  willChange: isPlaying && !shouldReduceMotion ? 'transform' : 'auto',
                  backfaceVisibility: 'hidden',
                }}
              >
                {/* Warm Linen Paper Center Label + 3D Shaded Chrome Spindle */}
                <div
                  className="relative w-[39%] h-[39%] rounded-full border border-[#181512]/35 flex flex-col items-center justify-center text-center px-1.5 shadow-[inset_0_1px_2px_rgba(255,252,244,0.6),inset_0_-2px_5px_rgba(24,20,16,0.28)]"
                  style={{
                    background: 'radial-gradient(circle at 38% 32%, #EFE9DD 0%, #DED5C4 58%, #C4B8A4 100%)',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-[5px] rounded-full border border-[#181512]/14"
                  />
                  <span className="font-serif text-[7px] uppercase tracking-[0.2em] leading-none text-[#1C1815] font-medium">
                    NOCTURNE
                  </span>
                  {/* 3D Shaded Chrome Center Spindle Pin + Offset Shadow */}
                  <span
                    aria-hidden="true"
                    className="relative w-3 h-3 rounded-full my-1.5 flex items-center justify-center bg-[#1A1613]/25"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#181512]/45 shadow-[1.5px_2px_3px_rgba(0,0,0,0.45)]"
                      style={{
                        background:
                          'radial-gradient(circle at 32% 28%, #FAF7F2 0%, #B8B0A4 42%, #504A43 78%, #26221E 100%)',
                      }}
                    />
                  </span>
                  <span className="text-[6.5px] font-mono uppercase tracking-[0.14em] text-[#5C5348] leading-none max-w-full truncate">
                    {discLabelText}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Static Armrest Cradle mounted on plinth beneath parked tonearm */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-[58px] sm:right-[74px] xl:right-[80px] bottom-[44px] w-4 h-3 rounded-[2px] bg-[#2D2823] border border-[#EFECE4]/18 shadow-[0_2px_4px_rgba(0,0,0,0.55)] z-[15]"
          >
            <div className="mx-auto w-1.5 h-full bg-[#171411] border-x border-[#EFECE4]/10" />
          </div>

          {/* Multi-Layered Machined Metallic S-Shaped Tonearm + Cast Shadow */}
          <motion.div
            aria-hidden="true"
            animate={{ rotate: isPlaying ? 23 : 0 }}
            transition={shouldReduceMotion ? { duration: 0.01 } : TONEARM_SPRING}
            style={{ transformOrigin: '78% 21%' }}
            className="pointer-events-none absolute top-1 right-2 sm:right-5 xl:right-6 w-[118px] h-[192px] z-20"
          >
            <svg viewBox="0 0 118 192" fill="none" className="w-full h-full">
              <defs>
                <linearGradient id="kissa-arm-metal" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#6D665D" />
                  <stop offset="32%" stopColor="#EAE5DB" />
                  <stop offset="56%" stopColor="#B8B0A4" />
                  <stop offset="85%" stopColor="#5B544C" />
                  <stop offset="100%" stopColor="#2A2622" />
                </linearGradient>
                <radialGradient id="kissa-gimbal-cap" cx="35%" cy="32%" r="68%">
                  <stop offset="0%" stopColor="#D8D1C6" />
                  <stop offset="48%" stopColor="#7A736A" />
                  <stop offset="100%" stopColor="#24201C" />
                </radialGradient>
                <linearGradient id="kissa-counterweight" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#221E1B" />
                  <stop offset="34%" stopColor="#6F6860" />
                  <stop offset="68%" stopColor="#3B3530" />
                  <stop offset="100%" stopColor="#191613" />
                </linearGradient>
              </defs>

              {/* Soft cast shadow offset down-right beneath arm across vinyl */}
              <g transform="translate(5, 8)" opacity="0.46">
                <path
                  d="M92 40 C93 74, 73 84, 75 112 C76 128, 66 140, 56 151"
                  stroke="#000000"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                />
                <g transform="translate(46, 144) rotate(28)">
                  <rect x="0" y="0" width="14" height="25" rx="2" fill="#000000" />
                </g>
              </g>

              {/* Recessed Gimbal Base Housing & Collar */}
              <circle cx="92" cy="40" r="20" fill="#181512" stroke="rgba(239,236,228,0.16)" strokeWidth="1" />
              <circle cx="92" cy="40" r="16" fill="#2B2622" stroke="rgba(239,236,228,0.22)" strokeWidth="1" />

              {/* Rear Counterweight Barrel with Tracking-Force Ring */}
              <rect x="83" y="8" width="18" height="20" rx="2.5" fill="url(#kissa-counterweight)" stroke="rgba(239,236,228,0.24)" strokeWidth="0.9" />
              <line x1="84" y1="15" x2="100" y2="15" stroke="rgba(239,236,228,0.42)" strokeWidth="0.9" />
              <line x1="84" y1="21" x2="100" y2="21" stroke="rgba(0,0,0,0.45)" strokeWidth="0.8" />

              {/* Tubular Shaded S-Shaped Tonearm + Specular Rim */}
              <path
                d="M92 40 C93 74, 73 84, 75 112 C76 128, 66 140, 56 151"
                stroke="#181512"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <path
                d="M92 40 C93 74, 73 84, 75 112 C76 128, 66 140, 56 151"
                stroke="url(#kissa-arm-metal)"
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              <path
                d="M91 40 C92 74, 72 84, 74 112 C75 128, 65 140, 55 151"
                stroke="rgba(255,253,249,0.52)"
                strokeWidth="1"
                strokeLinecap="round"
              />

              {/* Gimbal Bearing Cap + Micro Pivot Pins */}
              <circle cx="92" cy="40" r="8.5" fill="url(#kissa-gimbal-cap)" stroke="#141210" strokeWidth="1" />
              <circle cx="92" cy="40" r="2.2" fill="#231F1C" />
              <circle cx="79" cy="40" r="1.4" fill="#CFCAC2" />
              <circle cx="105" cy="40" r="1.4" fill="#CFCAC2" />

              {/* Angled Headshell, Finger Lift, Cartridge & Vermilion Stylus */}
              <g transform="translate(46, 144) rotate(28)">
                <path d="M13 8 L20 12" stroke="#D8D1C6" strokeWidth="1.8" strokeLinecap="round" />
                <rect x="0" y="0" width="14" height="24" rx="2" fill="#1F1B18" stroke="rgba(239,236,228,0.28)" strokeWidth="0.9" />
                <rect x="2" y="2" width="10" height="3" rx="0.8" fill="#8C847A" opacity="0.65" />
                <rect x="3" y="16" width="8" height="6" rx="1" fill="#E55343" />
                <circle cx="7" cy="21" r="1.2" fill="#FAF6F0" />
              </g>
            </svg>
          </motion.div>
        </div>

        {/* Milled Horizontal Seam Separating Plinth & Transport Faceplate */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-[#181512]/16 dark:bg-black/75 shadow-[0_1px_0_rgba(255,252,244,0.65)] dark:shadow-[0_1px_0_rgba(239,236,228,0.09)]"
        />

        {/* Bottom Recessed Transport Faceplate (Full Chassis Width, Zero Dead Gap) */}
        <div className="px-3.5 py-2.5 flex flex-col gap-2 bg-[#E3DBCC]/55 dark:bg-[#12100E]/82">
          {/* Row 1: Mini Recessed Sleeve Thumbnail + Track Meta + Status & Time */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[4px] overflow-hidden shrink-0 bg-[#1B1815] border border-[#181512]/20 dark:border-[#EFECE4]/16 shadow-[inset_0_1px_2px_rgba(0,0,0,0.45),0_1px_2px_rgba(0,0,0,0.22)]">
              <img
                src={displayThumb}
                alt=""
                width={40}
                height={40}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="font-serif text-[14.5px] leading-tight text-[var(--kissa-ink)] truncate">
                {displayTitle}
              </p>
              <p className="text-[11.5px] leading-tight text-[var(--kissa-muted)] truncate mt-0.5">
                {displayArtist}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] px-1.5 py-0.5 rounded-[3px] border border-[#181512]/16 dark:border-[#EFECE4]/14 bg-[#EFECE4]/65 dark:bg-[#1E1A17] text-[#4C453D] dark:text-[#BFB8AE]">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPlaying ? 'bg-[#E55343]' : 'bg-[#8A8278]/70'
                  }`}
                />
                {statusChipLabel}
              </span>
              <span className="inline-flex items-baseline font-mono text-[10.5px] tabular-nums text-[var(--kissa-muted)]">
                <SlidingNumber value={elapsedMins} padStart={2} />:
                <SlidingNumber value={elapsedSecs} padStart={2} />
                <span className="opacity-55">
                  /{String(totalMins).padStart(2, '0')}:{String(totalSecs).padStart(2, '0')}
                </span>
              </span>
            </div>
          </div>

          {/* Row 2: Beveled Metallic Transport Keycaps + Waveform + Mute / Return */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              {!isRoomMode && (
                <button
                  type="button"
                  onClick={() => stepPreviewTrack(-1)}
                  aria-label="Previous preview track"
                  className="nocturne-hw-btn w-7 h-7 rounded-[5px] inline-flex items-center justify-center text-[#3D352D] dark:text-[#CFC8BE] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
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
                  className="nocturne-hw-btn-primary w-8 h-8 rounded-[6px] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  {isBuffering ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                  )}
                </button>
              </Magnetic>

              {!isRoomMode ? (
                <button
                  type="button"
                  onClick={() => stepPreviewTrack(1)}
                  aria-label="Next preview track"
                  className="nocturne-hw-btn w-7 h-7 rounded-[5px] inline-flex items-center justify-center text-[#3D352D] dark:text-[#CFC8BE] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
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
                  className="nocturne-hw-btn w-7 h-7 rounded-[5px] inline-flex items-center justify-center text-[#3D352D] dark:text-[#CFC8BE] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : null}

              {/* Real 4-bar waveform */}
              <div className="flex items-end gap-[2.5px] h-4 w-4 shrink-0 ml-1" aria-hidden="true">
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
              {isRoomMode && (
                <Link
                  href={`/room/${encodeURIComponent(currentRoom.slug)}`}
                  aria-label={`Return to ${activeRoomTitle}`}
                  className="nocturne-hw-btn h-7 px-2.5 rounded-[5px] inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  <Maximize2 className="w-3 h-3" aria-hidden="true" />
                  <span>Return to room</span>
                </Link>
              )}

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                title={isMuted ? 'Unmute audio' : 'Mute audio'}
                className="nocturne-hw-btn min-h-[28px] min-w-[28px] w-7 h-7 rounded-[5px] inline-flex items-center justify-center text-[#3D352D] dark:text-[#CFC8BE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Row 3: Recessed Groove Scrub Rail / Error Row */}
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
              <div className="w-full h-[3px] rounded-full bg-[#181512]/[0.16] dark:bg-black/75 shadow-[inset_0_1px_2px_rgba(0,0,0,0.45),0_1px_0_rgba(255,255,255,0.08)] relative">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[#E55343]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[4px] h-3 rounded-[1px] bg-[#E55343] border border-[#FAF6F0]/45 shadow-[0_0_8px_rgba(229,83,67,0.6)]"
                style={{ left: `${progressPct}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
