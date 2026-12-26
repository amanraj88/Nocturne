import React from 'react';

const SAMPLE_TRACKS = [
  { index: '01', title: 'Aayat', artist: 'Arijit Singh', duration: '04:22' },
  { index: '02', title: 'Raabta', artist: 'Arijit Singh', duration: '04:03' },
  { index: '03', title: 'Feather', artist: 'Nujabes', duration: '02:55' },
  { index: '04', title: 'Tum Se Hi', artist: 'Mohit Chauhan', duration: '05:21' },
] as const;

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 2, 2, 1, 2, 1, 3, 1, 2, 1];

export const SessionReceiptPreview: React.FC = () => {
  return (
    <div className="w-full max-w-[336px] flex flex-col items-center">
      <div
        aria-label="Sample session receipt preview"
        className="w-full origin-center lg:rotate-[2deg] lg:hover:rotate-0 lg:hover:-translate-y-1 transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transform-none motion-reduce:transition-none"
      >
        <div className="bg-[#F3EFE6] text-[#181512] px-6 pt-6 pb-5 border-t border-x border-[#181512]/[0.12] dark:border-transparent shadow-[0_20px_44px_-14px_rgba(24,21,18,0.18)] dark:shadow-[0_24px_56px_-16px_rgba(0,0,0,0.65)]">
          {/* Header */}
          <div className="pb-4 border-b border-dashed border-[#181512]/20">
            <p className="font-mono text-[10.5px] tracking-[0.14em] uppercase text-[#6E675E]">
              NOCTURNE · LATE NIGHT SESSION
            </p>
            <h2 className="mt-1.5 font-serif text-[22px] leading-tight tracking-[-0.015em] text-[#181512]">
              Session Receipt
            </h2>
            <p className="mt-1 text-[12.5px] text-[#6E675E] nocturne-tabular">
              Hosted by Aman · 4 listeners
            </p>
          </div>

          {/* Archival Tracklist */}
          <ol className="py-4 border-b border-dashed border-[#181512]/20 space-y-2.5">
            {SAMPLE_TRACKS.map((track) => (
              <li
                key={track.index}
                className="flex items-baseline justify-between gap-3 text-[13px] leading-snug"
              >
                <div className="flex items-baseline gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] tabular-nums text-[#6E675E] shrink-0">
                    {track.index}
                  </span>
                  <span className="truncate text-[#181512]">
                    <span className="font-serif text-[14.5px]">{track.title}</span>
                    <span className="text-[#6E675E]"> — {track.artist}</span>
                  </span>
                </div>
                <span className="font-mono text-[11.5px] tabular-nums text-[#6E675E] shrink-0">
                  {track.duration}
                </span>
              </li>
            ))}
          </ol>

          {/* Barcode Strip */}
          <div className="pt-4 flex flex-col items-center gap-2">
            <div
              aria-hidden="true"
              className="w-full h-8 flex items-stretch justify-between gap-[2px] opacity-85"
            >
              {BARCODE_WIDTHS.map((weight, idx) => (
                <span
                  key={idx}
                  className="bg-[#181512] rounded-[0.5px]"
                  style={{ flexGrow: weight }}
                />
              ))}
            </div>
            <div className="w-full flex items-center justify-between font-mono text-[10px] tabular-nums tracking-[0.08em] text-[#6E675E]">
              <span>4 TRACKS</span>
              <span>16:41 TOTAL</span>
            </div>
          </div>
        </div>

        {/* Crisp serrated thermal paper bottom edge */}
        <div aria-hidden="true" className="nocturne-receipt-serrated" />
      </div>

      <p className="mt-4 text-[12px] text-[var(--kissa-muted)] text-center">
        Every room closes with a printable receipt.
      </p>
    </div>
  );
};
