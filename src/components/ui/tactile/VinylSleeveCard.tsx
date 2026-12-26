import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { StarterTape } from '@/data/starterTapes';
import { playNeedleDrop } from '@/lib/tactileAudio';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';

export interface VinylSleeveCardProps {
  tape: StarterTape;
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

  return (
    <div
      className="group/sleeve relative flex flex-col min-w-0"
      onPointerEnter={() => {
        setIsHovered(true);
        onPreview?.(tape);
      }}
      onPointerLeave={() => setIsHovered(false)}
    >
      {/* Sleeve + Protruding Vinyl Disc Arena (right-padded so protruding disc stays inside column bounds) */}
      <div className="relative pr-7 sm:pr-9">
        {/* Warm ambient tungsten glow blooming behind sleeve on hover */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 right-4 rounded-[8px] transition-opacity duration-300 ${
            isHovered ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at 46% 52%, rgba(223, 74, 56, 0.16), rgba(198, 128, 66, 0.10) 48%, transparent 74%)',
          }}
        />

        {/* CSS-Grooved Vinyl Disc peeking behind the sleeve */}
        <motion.div
          aria-hidden="true"
          animate={
            shouldReduceMotion
              ? { x: 0, rotate: 0 }
              : isHovered
              ? { x: 16, rotate: 16 }
              : { x: 0, rotate: 0 }
          }
          transition={DISC_SPRING}
          className="nocturne-vinyl-disc pointer-events-none absolute right-0 top-[7%] w-[84%] aspect-square flex items-center justify-center z-0"
        >
          {/* Warm amber center label + spindle hole */}
          <div className="w-[34%] h-[34%] rounded-full bg-gradient-to-br from-[#E75B49] to-[#B53024] border border-[#EFECE4]/25 flex items-center justify-center shadow-inner">
            <span className="w-2 h-2 rounded-full bg-[#12100E] border border-[#EFECE4]/30" />
          </div>
        </motion.div>

        {/* Interactive Unboxed Record Sleeve */}
        <motion.button
          type="button"
          disabled={disabled || isLoading}
          onClick={handleActivate}
          onFocus={() => {
            setIsHovered(true);
            onPreview?.(tape);
          }}
          onBlur={() => setIsHovered(false)}
          animate={
            shouldReduceMotion
              ? { y: 0 }
              : isHovered
              ? { y: -3 }
              : { y: 0 }
          }
          transition={DISC_SPRING}
          className="relative z-10 block w-full aspect-square rounded-[2px] overflow-hidden bg-[var(--kissa-surface)] border border-[var(--kissa-hairline)] shadow-[0_12px_28px_rgba(0,0,0,0.32)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kissa-canvas)] disabled:opacity-60 disabled:cursor-not-allowed"
          aria-label={
            isActive
              ? `Return to ${tape.title}`
              : `Launch ${tape.title}, ${tape.mood} mix`
          }
        >
          <img
            src={tape.coverImage}
            alt=""
            loading="lazy"
            className="w-full h-full object-cover"
          />

          {/* Subtle analog paper edge highlight + corner wear vignette */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),inset_0_0_24px_rgba(18,16,14,0.28)]"
          />

          {/* Bottom Edge Dark Hardware Pill */}
          <span
            className={`absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] bg-[#161310]/90 text-[#EFECE4] border border-[#EFECE4]/15 shadow-lg backdrop-blur-sm transition-all duration-200 ${
              isLoading || isActive || isHovered
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-1.5 group-focus-within/sleeve:opacity-100 group-focus-within/sleeve:translate-y-0'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium truncate">
              {isLoading ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                  <span>Launching…</span>
                </>
              ) : isActive ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38] shrink-0" aria-hidden="true" />
                  <TactileLetterSwap label="Return" trailing="→" />
                </>
              ) : (
                <TactileLetterSwap label="Launch room" trailing="→" />
              )}
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-[#9E978E] shrink-0">
              {tape.mood}
            </span>
          </span>
        </motion.button>
      </div>

      {/* Unboxed Canvas Metadata Directly Below Sleeve */}
      <div className="mt-3.5 min-w-0">
        <h3 className="font-serif text-[18px] font-normal leading-snug tracking-[-0.01em] text-[var(--kissa-ink)] truncate">
          {tape.title}
        </h3>
        <p className="mt-0.5 text-[12.5px] text-[var(--kissa-muted)] truncate">
          {openingTrack ? (
            <>
              <span>{openingTrack.title}</span>
              <span> · {openingTrack.artist}</span>
              <span className="font-mono tabular-nums"> · {tape.tracks.length} tracks · {durationLabel}</span>
            </>
          ) : (
            <span className="font-mono tabular-nums">
              {tape.mood} · {tape.tracks.length} tracks · {durationLabel}
            </span>
          )}
        </p>
      </div>
    </div>
  );
};
