import React, { useCallback } from 'react';
import { usePreviewAudio } from '@/context/PreviewAudioContext';

/**
 * Root-mounted persistent YouTube iframe slot for homepage preview audio.
 * Stays pinned in the DOM across /, /rooms, and /rooms?tab=my so preview playback
 * never unmounts or restarts during navigation.
 */
export const PersistentPreviewHost: React.FC = () => {
  const { registerSlot } = usePreviewAudio();

  const slotCallbackRef = useCallback(
    (node: HTMLDivElement | null) => {
      registerSlot(node);
    },
    [registerSlot]
  );

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: '-9999px',
        top: '-9999px',
        width: '200px',
        height: '200px',
        opacity: 0.001,
        pointerEvents: 'none',
        zIndex: -1,
        overflow: 'hidden',
      }}
    >
      <div ref={slotCallbackRef} />
    </div>
  );
};
