import React from 'react';
import { STARTER_TAPES } from '@/data/starterTapes';

interface MarqueeItem {
  index: string;
  label: string;
  detail: string;
  isMix?: boolean;
}

const MARQUEE_ITEMS: MarqueeItem[] = STARTER_TAPES.flatMap((tape, idx) => {
  const num = String(idx + 1).padStart(2, '0');
  const firstTrack = tape.tracks[0];
  const entries: MarqueeItem[] = [
    {
      index: num,
      label: tape.title,
      detail: tape.mood,
      isMix: true,
    },
  ];
  if (firstTrack?.title) {
    entries.push({
      index: `${num}B`,
      label: firstTrack.title,
      detail: firstTrack.artist,
    });
  }
  return entries;
});

/**
 * Pure CSS dual-track infinite marquee populated strictly from STARTER_TAPES.
 * Zero requestAnimationFrame, zero React state per frame, pauses on hover/focus.
 */
export const CrateMarqueeStrip: React.FC = () => {
  const renderSequence = (keyPrefix: string) =>
    MARQUEE_ITEMS.map((item) => (
      <div
        key={`${keyPrefix}-${item.index}`}
        className="flex items-center gap-2.5 pr-8 shrink-0"
      >
        {item.isMix && (
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[#DF4A38] shrink-0"
          />
        )}
        <span className="font-mono text-[10.5px] tabular-nums text-[var(--kissa-muted)]">
          {item.index}
        </span>
        <span className="font-serif text-[14.5px] text-[var(--kissa-ink)] whitespace-nowrap">
          {item.label}
        </span>
        <span className="text-[11.5px] text-[var(--kissa-muted)] whitespace-nowrap">
          {item.detail}
        </span>
      </div>
    ));

  return (
    <section
      aria-label="Curated crate catalog strip"
      className="nocturne-marquee-shell nocturne-plane-tray w-full border-y overflow-x-clip py-3"
    >
      <div className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12">
        <div className="nocturne-marquee-mask overflow-x-clip">
          <div className="nocturne-marquee-track items-center gap-y-2">
            <div className="flex items-center shrink-0">
              {renderSequence('a')}
            </div>
            <div
              aria-hidden="true"
              className="nocturne-marquee-duplicate flex items-center shrink-0"
            >
              {renderSequence('b')}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
