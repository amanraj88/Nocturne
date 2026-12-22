import React from 'react';
import type { PlaybackStatus } from '@/context/LoungeContext';

interface BarVisualizerProps {
  playbackStatus: PlaybackStatus;
  isPlaybackAdvancing: boolean;
  className?: string;
}

/**
 * Minimal 3-bar equalizer synced strictly to verified playback state.
 * Uses GPU-composited `transform: scaleY(...)` (never animating `height`).
 * Static and legible under `prefers-reduced-motion: reduce`.
 */
export const BarVisualizer: React.FC<BarVisualizerProps> = ({
  playbackStatus,
  isPlaybackAdvancing,
  className = '',
}) => {
  const isActive =
    isPlaybackAdvancing &&
    (playbackStatus === 'playing' || playbackStatus === 'muted');
  const isLoading = !isActive && playbackStatus === 'loading';

  const barStateClass = isActive
    ? 'is-playing'
    : isLoading
    ? 'is-loading'
    : '';

  return (
    <span
      aria-hidden="true"
      data-status={playbackStatus}
      data-advancing={isPlaybackAdvancing ? 'true' : 'false'}
      className={`inline-flex items-end gap-[2px] h-3 w-3 shrink-0 ${className}`}
    >
      <span
        className={`nocturne-bar-vis w-[2px] h-full rounded-[1px] bg-[#B53024] dark:bg-[#E55343] origin-bottom ${barStateClass}`}
      />
      <span
        className={`nocturne-bar-vis w-[2px] h-full rounded-[1px] bg-[#B53024] dark:bg-[#E55343] origin-bottom ${barStateClass}`}
      />
      <span
        className={`nocturne-bar-vis w-[2px] h-full rounded-[1px] bg-[#B53024] dark:bg-[#E55343] origin-bottom ${barStateClass}`}
      />
    </span>
  );
};
