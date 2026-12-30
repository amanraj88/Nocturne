import React from 'react';

const PROPERTY_ITEMS = [
  'Exact second sync',
  'No sign-up needed',
  'Spotify and YouTube playlists',
  'Vinyl or video stage',
  'Audio persists across pages',
  'Private invite rooms',
  'Tear-off session receipt',
] as const;

const USE_CASE_ITEMS = [
  'LONG-DISTANCE NIGHTS',
  'LATE-NIGHT STUDY',
  'HOUSE PARTY AUX',
  'NO MORE PLAY ON 3, 2, 1',
  'CODING SPRINTS',
  'HOSTEL HANGOUTS',
  'SHARED QUEUE NIGHTS',
] as const;

/**
 * Pure CSS dual-row opposing editorial marquee.
 * Top serif row highlights real NOCTURNE properties drifting left;
 * bottom mono row highlights listener use cases drifting right.
 * Zero requestAnimationFrame, zero React state per frame, pauses on hover/focus.
 */
export const CrateMarqueeStrip: React.FC = () => {
  const renderProperties = (keyPrefix: string) =>
    PROPERTY_ITEMS.map((item, idx) => (
      <div
        key={`${keyPrefix}-prop-${idx}`}
        className="flex items-center shrink-0"
      >
        <span className="font-serif text-[17px] sm:text-[20px] tracking-[-0.01em] text-[#181512] dark:text-[#EFECE4] whitespace-nowrap">
          {item}
        </span>
        <span
          aria-hidden="true"
          className={`mx-5 sm:mx-7 select-none font-serif text-[16px] sm:text-[18px] ${
            idx === 0
              ? 'text-[#E55343]/85'
              : 'text-[#181512]/25 dark:text-[#EFECE4]/22'
          }`}
        >
          /
        </span>
      </div>
    ));

  const renderUseCases = (keyPrefix: string) =>
    USE_CASE_ITEMS.map((item, idx) => (
      <div
        key={`${keyPrefix}-use-${idx}`}
        className="flex items-center shrink-0"
      >
        <span className="font-mono text-[11px] sm:text-xs tracking-[0.14em] uppercase text-[#534C44] dark:text-[#B0A89D] whitespace-nowrap">
          {item}
        </span>
        <span
          aria-hidden="true"
          className={`mx-5 sm:mx-6 select-none font-mono text-[11px] ${
            idx === 0
              ? 'text-[#E55343]/85'
              : 'text-[#181512]/25 dark:text-[#EFECE4]/22'
          }`}
        >
          /
        </span>
      </div>
    ));

  return (
    <section
      aria-label="NOCTURNE highlights and use cases"
      className="nocturne-marquee-shell nocturne-plane-tray w-full border-y overflow-x-clip py-5 sm:py-6"
    >
      <div className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 space-y-2.5">
        {/* Row 1: Properties drifting left */}
        <div className="nocturne-marquee-mask overflow-x-clip">
          <div className="nocturne-marquee-track items-center gap-y-2">
            <div className="flex items-center shrink-0">
              {renderProperties('a')}
            </div>
            <div
              aria-hidden="true"
              className="nocturne-marquee-duplicate flex items-center shrink-0"
            >
              {renderProperties('b')}
            </div>
          </div>
        </div>

        {/* Row 2: Use cases drifting right */}
        <div className="nocturne-marquee-mask overflow-x-clip">
          <div className="nocturne-marquee-track-reverse items-center gap-y-2">
            <div className="flex items-center shrink-0">
              {renderUseCases('a')}
            </div>
            <div
              aria-hidden="true"
              className="nocturne-marquee-duplicate flex items-center shrink-0"
            >
              {renderUseCases('b')}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
