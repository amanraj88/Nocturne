import React from 'react';

interface PlayingEqualizerProps {
  isPlaying: boolean;
  className?: string;
}

/**
 * Minimal 3-bar CSS equalizer using GPU-composited scaleY keyframes.
 * Uses semantic Needle Vermilion (#B53024 light / #E55343 dark).
 * Animates strictly when `isPlaying === true`, pausing flat otherwise.
 * Static under `prefers-reduced-motion: reduce`.
 */
export const PlayingEqualizer: React.FC<PlayingEqualizerProps> = ({
  isPlaying,
  className = '',
}) => {
  return (
    <span
      aria-hidden="true"
      data-playing={isPlaying ? 'true' : 'false'}
      className={`inline-flex items-end gap-[2px] h-3 w-3 shrink-0 ${className}`}
    >
      <span
        className={`nocturne-eq-bar-v2 w-[2px] h-full rounded-[1px] bg-[#B53024] dark:bg-[#E55343] origin-bottom ${
          isPlaying ? 'is-playing' : ''
        }`}
      />
      <span
        className={`nocturne-eq-bar-v2 w-[2px] h-full rounded-[1px] bg-[#B53024] dark:bg-[#E55343] origin-bottom ${
          isPlaying ? 'is-playing' : ''
        }`}
      />
      <span
        className={`nocturne-eq-bar-v2 w-[2px] h-full rounded-[1px] bg-[#B53024] dark:bg-[#E55343] origin-bottom ${
          isPlaying ? 'is-playing' : ''
        }`}
      />
    </span>
  );
};
