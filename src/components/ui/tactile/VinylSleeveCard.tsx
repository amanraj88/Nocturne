import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { NOCTURNE_SPRING_TACTILE } from '@/lib/motion';
import { Loader2, Play } from 'lucide-react';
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

const DISC_SPRING = NOCTURNE_SPRING_TACTILE;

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
      className={`group/sleeve relative flex flex-col w-full min-w-0 ${
        isDirectory
          ? 'rounded-[8px]'
          : 'max-w-[268px] rounded-[8px] md:p-2 md:-m-2 md:hover:bg-[#FAF7F1]/80 md:dark:hover:bg-[#1E1A16]/60 md:border md:border-transparent md:hover:border-[#181512]/[0.12] md:dark:hover:border-[#EFECE4]/[0.12] transition-colors duration-200'
      }`}
      onPointerEnter={() => {
        setIsHovered(true);
        onPreview?.(tape);
      }}
      onPointerLeave={() => setIsHovered(false)}
    >
      {/* Sleeve + Separated Glossy Pressed Vinyl Disc (Open directly on warm stage) */}
      <button
        type="button"
        disabled={disabled || isLoading}
        onClick={handleActivate}
        onFocus={() => {
          setIsHovered(true);
          onPreview?.(tape);
        }}
        onBlur={() => setIsHovered(false)}
        className={`relative isolate w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--kissa-canvas)] rounded-[2px] disabled:opacity-60 disabled:cursor-not-allowed ${
          isDirectory ? 'max-w-[304px] mb-2.5' : 'mb-2.5'
        }`}
        aria-label={
          isActive
            ? `Return to ${tape.title}`
            : `Launch ${tape.title}, ${tape.mood} mix`
        }
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none hidden md:block absolute -inset-2 rounded-[8px] transition-opacity duration-300 ${
            isHovered ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at 42% 50%, rgba(239, 236, 228, 0.14), rgba(182, 172, 158, 0.05) 48%, transparent 74%)',
          }}
        />

        {/* Vinyl Disc (z-0, static vertical-center wrapper so Motion transform never clobbers -translate-y-1/2) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute z-0 top-1/2 -translate-y-1/2 aspect-square ${
            isDirectory ? 'left-[26%] w-[64%]' : 'left-[24%] w-[66%]'
          }`}
        >
          <motion.div
            animate={
              shouldReduceMotion
                ? { x: '0%', rotate: 0 }
                : isHovered
                ? { x: '14%', rotate: 18 }
                : { x: '0%', rotate: 0 }
            }
            transition={DISC_SPRING}
            className="nocturne-vinyl-disc relative w-full h-full rounded-full overflow-hidden flex items-center justify-center"
          >
            {/* Deep sleeve-pocket ambient occlusion shadow over emerging left side of disc */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[44%]"
              style={{
                background: 'linear-gradient(90deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.42) 48%, rgba(0,0,0,0) 100%)',
              }}
            />
            {/* Warm archival paper center label + dark spindle hole */}
            <div className="relative z-10 w-[34%] h-[34%] rounded-full overflow-hidden bg-gradient-to-br from-[#E6E0D3] to-[#C8BEB0] border border-[#141210]/35 flex items-center justify-center shadow-[inset_0_1px_2px_rgba(0,0,0,0.28)]">
              <span className="w-2 h-2 rounded-full bg-[#12100E] border border-[#EFECE4]/45" />
            </div>
          </motion.div>
        </div>

        {/* Record Sleeve (z-10, matte cardboard lamination + spine crease + satin sheen sweep) */}
        <motion.div
          animate={
            shouldReduceMotion
              ? { y: 0 }
              : isHovered
              ? { y: -3 }
              : { y: 0 }
          }
          transition={DISC_SPRING}
          className={`relative z-10 aspect-square overflow-hidden rounded-[2px] bg-[#14110F] shadow-[0_14px_30px_rgba(0,0,0,0.58),0_2px_6px_rgba(0,0,0,0.38)] ring-1 ring-inset ring-white/10 ${
            isDirectory ? 'w-[66%]' : 'w-[68%]'
          }`}
        >
          <img
            src={tape.coverImage}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover object-center"
          />

          {/* Matte cardboard spine crease shadow on left edge + subtle top-left lamination rim */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(0,0,0,0.32) 0px, rgba(255,253,249,0.09) 3px, rgba(0,0,0,0) 11px)',
              boxShadow:
                'inset 0 1px 0 rgba(255,253,249,0.18), inset 1px 0 0 rgba(255,253,249,0.10), inset -1px 0 0 rgba(0,0,0,0.38), inset 0 0 22px rgba(14,12,10,0.28)',
            }}
          />

          {/* Restrained diagonal satin sheen across matte sleeve on hover */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${
              isHovered ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'linear-gradient(125deg, rgba(255,253,249,0.12) 0%, rgba(255,253,249,0.02) 38%, rgba(255,253,249,0) 60%)',
            }}
          />

          {/* Subtle frosted hover preview cue on corner */}
          {isDirectory && (
            <span
              aria-hidden="true"
              className={`absolute top-2 right-2 z-20 inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#141210]/80 text-[#EFECE4] border border-[#EFECE4]/20 backdrop-blur-sm transition-[transform,opacity] duration-[180ms] ease-[var(--nocturne-ease)] ${
                isHovered && !isLoading
                  ? 'opacity-100 scale-100'
                  : 'opacity-0 scale-90'
              }`}
            >
              <Play className="w-3 h-3 fill-current translate-x-[0.5px]" />
            </span>
          )}

          {/* Compact Machined Launch Pill near bottom edge */}
          <span
            className={`absolute z-20 bottom-2 left-2 right-2 flex items-center justify-between gap-1.5 px-2 py-1 rounded-[4px] bg-[#141210]/90 text-[#EFECE4] border border-[#EFECE4]/15 shadow-lg backdrop-blur-sm transition-[transform,opacity] duration-[180ms] ease-[var(--nocturne-ease)] ${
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

      {/* Open Full-Width Canvas Metadata (Single Straight Baseline Per Card) */}
      <div className="relative z-20 w-full min-w-0 space-y-0.5">
        <h3
          className={`font-serif font-normal leading-snug tracking-[-0.01em] text-[var(--kissa-ink)] truncate ${
            isDirectory ? 'text-[18px] xl:text-[19px]' : 'text-[16px]'
          }`}
        >
          {tape.title}
        </h3>
        <p className="text-[12.5px] text-[var(--kissa-muted)] truncate">
          {openingTrack ? `${openingTrack.title}, ${openingTrack.artist}` : tape.mood}
        </p>
        <div className="flex items-center gap-2.5 pt-0.5 min-w-0">
          <span className="font-mono tabular-nums text-[11.5px] text-[var(--kissa-muted)] whitespace-nowrap">
            {tape.tracks.length} tracks, {durationLabel}
          </span>
          {isDirectory && (
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--kissa-muted)] opacity-75 whitespace-nowrap">
              {tape.mood}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
