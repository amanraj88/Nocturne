import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Play, Pause, Volume2, VolumeX } from 'lucide-react';
import { STARTER_TAPES, StarterTape } from '@/data/starterTapes';
import {
  isSfxMuted,
  setSfxMuted,
  playClick,
  playNeedleDrop,
  startAmbientCrackle,
  stopAmbientCrackle,
} from '@/lib/tactileAudio';
import { Magnetic } from '@/components/ui/tactile/Magnetic';
import { SlidingNumber } from '@/components/ui/tactile/SlidingNumber';

export interface HeroTurntableDeckProps {
  previewTape?: StarterTape;
}

const TONEARM_SPRING = {
  type: 'spring' as const,
  stiffness: 240,
  damping: 26,
};

export const HeroTurntableDeck: React.FC<HeroTurntableDeckProps> = ({ previewTape }) => {
  const shouldReduceMotion = useReducedMotion();
  const activeTape = previewTape || STARTER_TAPES[0];
  const openingTrack = activeTape.tracks[0];
  const totalSeconds = Math.max(120, openingTrack?.durationSeconds || 248);

  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(24);
  const [sfxMutedState, setSfxMutedState] = useState(false);
  const scrubTrackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSfxMutedState(isSfxMuted());
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const handleResize = () => {
      if (!mq.matches) {
        setIsPlaying(false);
        stopAmbientCrackle();
      }
    };
    mq.addEventListener?.('change', handleResize);
    return () => mq.removeEventListener?.('change', handleResize);
  }, []);

  // Reset preview elapsed counter nicely when switching featured crate preview
  useEffect(() => {
    setElapsedSeconds(18);
  }, [activeTape.id]);

  // Safe local preview timer (no YouTube iframe or audio file streams)
  useEffect(() => {
    if (!isPlaying) {
      stopAmbientCrackle();
      return;
    }

    startAmbientCrackle();
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => (prev + 1 >= totalSeconds ? 0 : prev + 1));
    }, 1000);

    return () => {
      window.clearInterval(timer);
      stopAmbientCrackle();
    };
  }, [isPlaying, totalSeconds]);

  // Stop crackle cleanly on unmount
  useEffect(() => {
    return () => {
      stopAmbientCrackle();
    };
  }, []);

  const togglePlay = () => {
    const next = !isPlaying;
    if (next) {
      playNeedleDrop();
    } else {
      playClick();
    }
    setIsPlaying(next);
  };

  const toggleSfxMute = () => {
    const next = !sfxMutedState;
    setSfxMuted(next);
    setSfxMutedState(next);
    if (!next) {
      playClick();
      if (isPlaying) startAmbientCrackle();
    }
  };

  const handleScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubTrackRef.current) return;
    const rect = scrubTrackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setElapsedSeconds(Math.round(pct * totalSeconds));
  };

  const elapsedMins = Math.floor(elapsedSeconds / 60);
  const elapsedSecs = elapsedSeconds % 60;
  const totalMins = Math.floor(totalSeconds / 60);
  const totalSecs = totalSeconds % 60;
  const progressPct = Math.min(100, Math.max(0, (elapsedSeconds / totalSeconds) * 100));

  return (
    <div className="w-full max-w-[420px] flex flex-col gap-3 select-none">
      {/* 1. Brushed Anodized Plinth + Spinning Platter + Articulated Tonearm */}
      <div className="relative rounded-[14px] p-5 sm:p-6 bg-gradient-to-b from-[#EDE6D8] to-[#DDD4C4] dark:from-[#221E1A] dark:to-[#161310] border border-[#181512]/[0.14] dark:border-[#EFECE4]/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_22px_48px_rgba(24,21,18,0.14)] dark:shadow-[inset_0_1px_0_rgba(239,236,228,0.14),0_26px_54px_rgba(0,0,0,0.48)] overflow-hidden">
        {/* Soft warm tungsten under-platter atmospheric bloom */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
            isPlaying ? 'opacity-100' : 'opacity-55'
          }`}
          style={{
            background:
              'radial-gradient(circle at 46% 52%, rgba(223, 74, 56, 0.14), rgba(198, 128, 66, 0.09) 48%, transparent 72%)',
          }}
        />

        {/* Top right platter indicator & tonearm pivot bay */}
        <div className="relative z-10 flex items-center justify-between text-[11px] font-mono text-[#6E675E] dark:text-[#9E978E] mb-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full transition-colors ${
                isPlaying ? 'bg-[#DF4A38]' : 'bg-[#6E675E]/55 dark:bg-[#9E978E]/45'
              }`}
            />
            <span>{isPlaying ? 'Spinning preview' : 'Turntable ready'}</span>
          </span>
          <span className="tabular-nums opacity-75">{activeTape.mood}</span>
        </div>

        {/* Platter + Tonearm Stage */}
        <div className="relative z-10 flex items-center justify-center py-1">
          {/* Recessed Platter Well */}
          <div className="relative w-[212px] h-[212px] sm:w-[236px] sm:h-[236px] rounded-full p-2.5 bg-[#12100E] border border-[#181512]/20 dark:border-[#EFECE4]/12 shadow-[inset_0_3px_12px_rgba(0,0,0,0.8)] flex items-center justify-center">
            {/* Spinning CSS-Grooved Vinyl Disc */}
            <div
              className="nocturne-vinyl-disc w-full h-full flex items-center justify-center animate-spin"
              style={{
                animationDuration: '12s',
                animationPlayState: isPlaying && !shouldReduceMotion ? 'running' : 'paused',
              }}
            >
              {/* Warm Archival Paper Center Label */}
              <div className="w-[43%] h-[43%] rounded-full bg-gradient-to-br from-[#F4EAD8] to-[#DFCFAF] border border-[#181512]/25 flex flex-col items-center justify-center text-center px-2 shadow-inner">
                <span className="text-[7px] font-mono tracking-[0.18em] text-[#6E675E] uppercase leading-none">
                  NOCTURNE
                </span>
                <span className="font-serif text-[11px] leading-tight text-[#181512] truncate max-w-[88%] mt-1">
                  {openingTrack?.title || activeTape.title}
                </span>
                <span className="text-[8px] text-[#6E675E] truncate max-w-[84%] mt-0.5">
                  {openingTrack?.artist || activeTape.mood}
                </span>
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full bg-[#181512] border border-[#EFECE4]/40 mt-1.5"
                />
              </div>
            </div>
          </div>

          {/* Articulated Metallic Tonearm SVG pivoted top-right */}
          <motion.div
            aria-hidden="true"
            animate={{ rotate: isPlaying ? 22 : 0 }}
            transition={shouldReduceMotion ? { duration: 0.01 } : TONEARM_SPRING}
            style={{ transformOrigin: '78% 18%' }}
            className="pointer-events-none absolute -top-1 right-2 sm:right-4 w-[112px] h-[178px] z-20"
          >
            <svg viewBox="0 0 112 178" fill="none" className="w-full h-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]">
              {/* Machined Gimbal Base */}
              <circle cx="87" cy="32" r="14" fill="#2A2622" stroke="rgba(239,236,228,0.22)" strokeWidth="1.2" />
              <circle cx="87" cy="32" r="6" fill="#B8AFA4" />
              {/* Counterweight */}
              <rect x="81" y="6" width="12" height="14" rx="2" fill="#3D3732" stroke="rgba(239,236,228,0.2)" strokeWidth="1" />
              {/* Brushed Metal Arm Tube */}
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
              {/* Headshell & Studio Vermilion Stylus Cart */}
              <g transform="translate(46, 138) rotate(28)">
                <rect x="0" y="0" width="13" height="22" rx="2" fill="#221E1B" stroke="rgba(239,236,228,0.25)" strokeWidth="1" />
                <rect x="3" y="16" width="7" height="5" rx="1" fill="#DF4A38" />
              </g>
            </svg>
          </motion.div>
        </div>
      </div>

      {/* 2. Recessed Anodized Hardware Transport Strip */}
      <div className="nocturne-hw-well rounded-[8px] px-3.5 py-2.5 flex flex-col gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <Magnetic maxOffset={4}>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause turntable preview' : 'Play turntable preview'}
              className="nocturne-hw-btn w-10 h-10 rounded-[6px] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
              )}
            </button>
          </Magnetic>

          {/* Animated 4-bar equalizer waveform */}
          <div className="flex items-end gap-[2.5px] h-4 w-4 shrink-0" aria-hidden="true">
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
            <p className="font-serif text-[14.5px] leading-tight text-[var(--kissa-ink)] truncate">
              {openingTrack?.title || activeTape.title}
            </p>
            <p className="text-[11.5px] text-[var(--kissa-muted)] truncate mt-0.5">
              {openingTrack?.artist || activeTape.subtitle}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="font-mono text-[11px] tabular-nums text-[var(--kissa-muted)]">
              <SlidingNumber value={elapsedMins} padStart={2} />:
              <SlidingNumber value={elapsedSecs} padStart={2} />
              <span className="opacity-55">
                /{String(totalMins).padStart(2, '0')}:{String(totalSecs).padStart(2, '0')}
              </span>
            </span>

            <button
              type="button"
              onClick={toggleSfxMute}
              aria-label={sfxMutedState ? 'Unmute mechanical audio' : 'Mute mechanical audio'}
              title={sfxMutedState ? 'Unmute mechanical audio' : 'Mute mechanical audio'}
              className="min-h-[32px] min-w-[32px] w-8 h-8 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
            >
              {sfxMutedState ? (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Hairline Scrub Track with Studio Vermilion Needle */}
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
              setElapsedSeconds((s) => Math.min(totalSeconds, s + 5));
            } else if (e.key === 'ArrowLeft') {
              setElapsedSeconds((s) => Math.max(0, s - 5));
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
      </div>
    </div>
  );
};
