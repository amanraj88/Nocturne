import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { StarterTape } from '@/data/starterTapes';
import { playNeedleDrop } from '@/lib/tactileAudio';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';

export interface VinylSleeveCardProps {
  tape: StarterTape;
  variant?: 'compact' | 'directory';
  isActive?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  onLaunch: () => void;
  onPreview?: (tape: StarterTape) => void;
}

const DISC_SPRING = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 28,
};

export const VinylSleeveCard: React.FC<VinylSleeveCardProps> = ({
  tape,
  variant = 'directory',
  isActive = false,
  isLoading = false,
  disabled = false,
  onLaunch,
  onPreview,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [isHovered, setIsHovered] = useState(false);

  const openingTrack = tape.tracks[0];
  const durationMatch = tape.totalDurationLabel?.match(/\d+m/);
  const durationLabel = durationMatch ? durationMatch[0] : '52m';

  const handleActivate = () => {
    if (disabled || isLoading) return;
    playNeedleDrop();
    onLaunch();
  };

  const isDirectory = variant === 'directory';

  return (
    <div
      className={`group/sleeve relative flex w-full min-w-0 ${
        isDirectory
          ? 'flex-col sm:flex-row sm:items-center sm:gap-3.5 xl:gap-4 rounded-[6px] sm:p-2 sm:-m-2 sm:hover:bg-[var(--kissa-hover)] transition-colors duration-200'
          : 'flex-col max-w-[292px]'
      }`}
      onPointerEnter={() => {
        setIsHovered(true);
        onPreview?.(tape);
      }}
      onPointerLeave={() => setIsHovered(false)}
    >
      {/* Sleeve + Separated CSS-Grooved Vinyl Disc */}
      <button
        type="button"
        disabled={disabled || isLoading}
        onClick={handleActivate}
        onFocus={() => {
          setIsHovered(true);
          onPreview?.(tape);
        }}
        onBlur={() => setIsHovered(false)}
        className={`relative isolate text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--kissa-canvas)] rounded-[2px] disabled:opacity-60 disabled:cursor-not-allowed ${
          isDirectory
            ? 'w-full sm:w-[54%] sm:max-w-[232px] shrink-0 mb-3 sm:mb-0'
            : 'w-full mb-2.5'
        }`}
        aria-label={
          isActive
            ? `Return to ${tape.title}`
            : `Launch ${tape.title}, ${tape.mood} mix`
        }
      >
        {/* Soft warm tungsten glow behind the sleeve on hover */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 rounded-[8px] transition-opacity duration-300 ${
            isHovered ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at 38% 52%, rgba(223, 74, 56, 0.16), rgba(198, 128, 66, 0.10) 48%, transparent 74%)',
          }}
        />

        {/* Vinyl Disc (z-0, static vertical-center wrapper so Motion transform never clobbers -translate-y-1/2) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-0 top-1/2 -translate-y-1/2 aspect-square ${
            isDirectory ? 'left-[22%] w-[68%]' : 'left-[24%] w-[66%]'
          }`}
        >
          <motion.div
            animate={
              shouldReduceMotion
                ? { x: '0%', rotate: 0 }
                : isHovered
                ? { x: isDirectory ? '13%' : '14%', rotate: 18 }
                : { x: '0%', rotate: 0 }
            }
            transition={DISC_SPRING}
            className="nocturne-vinyl-disc w-full h-full rounded-full overflow-hidden flex items-center justify-center"
          >
            {/* Warm bronze-paper center label + dark spindle hole */}
            <div className="w-[34%] h-[34%] rounded-full overflow-hidden bg-gradient-to-br from-[#D9C3A3] to-[#C89B6E] border border-[#141210]/25 flex items-center justify-center shadow-inner">
              <span className="w-2 h-2 rounded-full bg-[#12100E] border border-[#EFECE4]/35" />
            </div>
          </motion.div>
        </div>

        {/* Record Sleeve (z-10, isolated overflow-hidden image) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? { y: 0 }
              : isHovered
              ? { y: -3 }
              : { y: 0 }
          }
          transition={DISC_SPRING}
          className={`relative z-10 aspect-square overflow-hidden rounded-[2px] bg-[#161311] shadow-[0_12px_28px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/10 ${
            isDirectory ? 'w-[74%]' : 'w-[68%]'
          }`}
        >
          <img
            src={tape.coverImage}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover object-center"
          />

          {/* Subtle folded sleeve rim & analog edge wear */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.20),inset_0_0_20px_rgba(18,16,14,0.26)]"
          />

          {/* Compact Machined Launch Pill near bottom edge */}
          <span
            className={`absolute z-20 bottom-2 left-2 right-2 flex items-center justify-between gap-1.5 px-2 py-1 rounded-[4px] bg-[#141210]/90 text-[#EFECE4] border border-[#EFECE4]/15 shadow-lg backdrop-blur-sm transition-all duration-200 ${
              isLoading || isActive || isHovered
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-1.5 group-focus-within/sleeve:opacity-100 group-focus-within/sleeve:translate-y-0'
            }`}
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-medium truncate">
              {isLoading ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                  <span>Launching…</span>
                </>
              ) : isActive ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38] shrink-0" aria-hidden="true" />
                  <TactileLetterSwap label="Return" />
                </>
              ) : (
                <TactileLetterSwap label="Launch room" />
              )}
            </span>
          </span>
        </motion.div>
      </button>

      {/* Unboxed Canvas Metadata (3 Clean Lines, Zero Track-Count Truncation) */}
      <div
        className={`relative z-20 min-w-0 ${
          isDirectory
            ? 'flex-1 flex flex-col justify-center space-y-1 sm:py-1'
            : 'w-full space-y-0.5'
        }`}
      >
        {isDirectory && (
          <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--kissa-muted)]">
            {tape.mood}
          </p>
        )}
        <h3
          className={`font-serif font-normal leading-snug tracking-[-0.01em] text-[var(--kissa-ink)] ${
            isDirectory ? 'text-[18px] xl:text-[19px] line-clamp-2' : 'text-[16px] truncate'
          }`}
        >
          {tape.title}
        </h3>
        <p
          className={`text-[12.5px] text-[var(--kissa-muted)] ${
            isDirectory ? 'line-clamp-2 leading-snug' : 'truncate'
          }`}
        >
          {openingTrack ? `${openingTrack.title}, ${openingTrack.artist}` : tape.mood}
        </p>
        <p className="font-mono tabular-nums text-[11.5px] text-[var(--kissa-muted)] pt-0.5">
          {tape.tracks.length} tracks, {durationLabel}
        </p>
      </div>
    </div>
  );
};
