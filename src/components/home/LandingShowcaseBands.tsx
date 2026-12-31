import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { LayoutGroup, motion, AnimatePresence, useInView, useReducedMotion } from 'framer-motion';
import { Disc3, Link2, Receipt, Ticket, Tv, Play } from 'lucide-react';
import { STARTER_TAPES } from '@/data/starterTapes';
import { formatTime } from '@/lib/utils';
import {
  NOCTURNE_EASE,
  NOCTURNE_EASE_RECEIPT_FEED,
  NOCTURNE_SPRING_TAB,
  NOCTURNE_SPRING_TACTILE,
  NOCTURNE_VIEWPORT,
} from '@/lib/motion';

export interface LandingShowcaseBandsProps {
  onOpenRoom: () => void;
}

const FEATURED_TAPE = STARTER_TAPES[0];
const RECEIPT_TAPE = STARTER_TAPES[1];
const DEMO_TRACK = FEATURED_TAPE.tracks[1] || FEATURED_TAPE.tracks[0];
const IMPORT_PREVIEW_TRACKS = FEATURED_TAPE.tracks.slice(0, 4);
const RECEIPT_TRACKS = RECEIPT_TAPE.tracks.slice(0, 4);
const RECEIPT_TOTAL_SEC = RECEIPT_TRACKS.reduce(
  (sum, track) => sum + (track.durationSeconds || 0),
  0
);

export const LandingShowcaseBands: React.FC<LandingShowcaseBandsProps> = ({
  onOpenRoom,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [demoMode, setDemoMode] = useState<'artwork' | 'video'>('artwork');
  const receiptColumnRef = useRef<HTMLDivElement | null>(null);
  const isReceiptInView = useInView(receiptColumnRef, { once: true, amount: 0.12 });
  const receiptRevealed = Boolean(shouldReduceMotion) || isReceiptInView;

  return (
    <div className="w-full">
      {/* Band 1: Synced Listening Room (Static/Lightweight Interactive Demo, Zero Iframe) */}
      <section className="w-full border-b border-[var(--kissa-hairline)]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={NOCTURNE_VIEWPORT}
          transition={{ duration: 0.42, ease: NOCTURNE_EASE }}
          className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 pt-10 pb-14 lg:pt-12 lg:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
        >
          <div className="lg:col-span-5 min-w-0">
            <h2 className="font-serif font-normal text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] tracking-[-0.02em] text-[var(--kissa-ink)] max-w-[18ch]">
              One room, heard at the same second
            </h2>
            <p className="mt-4 text-[15px] leading-[1.6] text-[var(--kissa-muted)] max-w-[46ch]">
              Switch smoothly between pressed vinyl artwork and full YouTube video without interrupting the beat for anyone inside
            </p>
            <div className="mt-6 flex items-center gap-3">
              <span className="inline-flex items-center gap-2 font-mono text-[12px] text-[var(--kissa-muted)] tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38]" aria-hidden="true" />
                <span>In sync</span>
              </span>
              <span className="font-mono text-[12px] text-[var(--kissa-muted)] tabular-nums">
                1x
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 min-w-0">
            <div className="nocturne-plane-card rounded-[12px] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--kissa-hairline)]">
                <div className="min-w-0">
                  <p className="font-serif text-[18px] text-[var(--kissa-ink)] truncate">
                    {DEMO_TRACK.title}
                  </p>
                  <p className="text-[12.5px] text-[var(--kissa-muted)] truncate">
                    {DEMO_TRACK.artist}
                  </p>
                </div>

                <LayoutGroup id="landing-demo-mode">
                  <div
                    role="tablist"
                    aria-label="Preview stage mode"
                    className="nocturne-plane-tray inline-flex items-center p-1 rounded-[7px] border gap-1 shrink-0"
                  >
                    {(['artwork', 'video'] as const).map((mode) => {
                      const active = demoMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setDemoMode(mode)}
                          className={`relative px-3 py-1 rounded-[5px] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] ${
                            active
                              ? 'text-[var(--kissa-ink)]'
                              : 'text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="landing-demo-mode"
                              transition={NOCTURNE_SPRING_TAB}
                              aria-hidden="true"
                              className="nocturne-plane-key absolute inset-0 rounded-[5px]"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            {mode === 'artwork' ? (
                              <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Tv className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{mode === 'artwork' ? 'Artwork' : 'Video'}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
              </div>

              <div className="mt-4 relative overflow-hidden rounded-[8px] bg-[#12100E] border border-[#EFECE4]/[0.10] aspect-[16/7] min-h-[190px] flex items-center justify-center">
                <AnimatePresence mode="wait" initial={false}>
                  {demoMode === 'artwork' ? (
                    <motion.div
                      key="demo-artwork"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.24, ease: NOCTURNE_EASE }}
                      className="flex items-center justify-center p-4"
                    >
                      <div className="relative flex items-center">
                        <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-[4px] overflow-hidden relative z-10 shadow-[0_14px_30px_rgba(0,0,0,0.6)] ring-1 ring-inset ring-white/10 shrink-0">
                          <img
                            src={DEMO_TRACK.thumbnailUrl}
                            alt=""
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div
                          aria-hidden="true"
                          className="nocturne-vinyl-disc w-28 h-28 sm:w-36 sm:h-36 -ml-14 sm:-ml-16 flex items-center justify-center shrink-0"
                        >
                          <div className="w-[34%] h-[34%] rounded-full bg-gradient-to-br from-[#DFCFC0] to-[#C3A88A] border border-[#141210]/30 flex items-center justify-center">
                            <span className="w-2 h-2 rounded-full bg-[#12100E]" />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="demo-video"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.24, ease: NOCTURNE_EASE }}
                      className="relative w-full h-full flex items-center justify-center bg-[#090807]"
                    >
                      <img
                        src={FEATURED_TAPE.coverImage}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover opacity-85"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#12100E]/80 border border-[#EFECE4]/25 text-[#EFECE4]"
                      >
                        <Play className="w-5 h-5 fill-current translate-x-0.5" />
                      </span>
                      <span className="absolute bottom-2.5 right-3 font-mono text-[10.5px] uppercase tracking-[0.08em] px-2 py-0.5 rounded-[4px] bg-[#12100E]/80 text-[#EFECE4] border border-[#EFECE4]/15">
                        16:9 clean frame
                      </span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Synced progress hairline preview */}
              <div className="mt-4 flex items-center gap-3">
                <span className="font-mono text-[11px] tabular-nums text-[var(--kissa-muted)] w-10">
                  01:28
                </span>
                <div className="relative flex-1 h-[2px] rounded-full bg-[#181512]/[0.16] dark:bg-[#EFECE4]/[0.16]">
                  <div className="h-full w-[36%] rounded-full bg-[#DF4A38]" />
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 left-[36%] -translate-x-1/2 -translate-y-1/2 w-[2px] h-3 rounded-full bg-[#DF4A38]"
                  />
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[var(--kissa-muted)] w-10 text-right">
                  {formatTime(DEMO_TRACK.durationSeconds)}
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Band 2: Paste & Spin (YouTube + Spotify Queue Import) */}
      <section className="w-full border-b border-[var(--kissa-hairline)]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={NOCTURNE_VIEWPORT}
          transition={{ duration: 0.42, ease: NOCTURNE_EASE }}
          className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 pt-10 pb-14 lg:pt-12 lg:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
        >
          <div className="lg:col-span-7 order-2 lg:order-1 min-w-0">
            <div className="nocturne-plane-tray rounded-[12px] border p-4 sm:p-5 space-y-3">
              <div className="h-10 rounded-[6px] bg-[#FAF7F1] dark:bg-[#110F0D] border border-[#181512]/[0.16] dark:border-[#EFECE4]/[0.14] px-3 flex items-center gap-2.5">
                <Link2 className="w-3.5 h-3.5 text-[var(--kissa-muted)] shrink-0" aria-hidden="true" />
                <span className="text-[13px] text-[var(--kissa-muted)] truncate flex-1">
                  Paste a YouTube or Spotify link
                </span>
                <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] px-2 py-0.5 rounded-[4px] bg-[#181512]/[0.07] dark:bg-[#EFECE4]/[0.08] text-[var(--kissa-ink)] shrink-0">
                  Import
                </span>
              </div>

              <div className="divide-y divide-[var(--kissa-hairline)]">
                {IMPORT_PREVIEW_TRACKS.map((track, idx) => {
                  const isFirst = idx === 0;
                  return (
                    <motion.div
                      key={track.youtubeId}
                      whileHover={{ y: -2 }}
                      transition={NOCTURNE_SPRING_TACTILE}
                      className={`py-2.5 px-2.5 -mx-1 rounded-[6px] flex items-center gap-3 transition-colors duration-150 ${
                        isFirst
                          ? 'bg-[#FAF7F1]/90 dark:bg-[#1E1A16]/90 border border-[#181512]/[0.12] dark:border-[#EFECE4]/[0.12]'
                          : 'hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.04]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={
                          isFirst
                            ? 'w-1.5 h-1.5 rounded-full bg-[#DF4A38] shrink-0'
                            : 'w-1.5 h-1.5 shrink-0'
                        }
                      />
                      <span className="font-mono text-[11px] tabular-nums text-[var(--kissa-muted)] w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <img
                        src={track.thumbnailUrl}
                        alt=""
                        width={36}
                        height={36}
                        loading="lazy"
                        className="w-9 h-9 rounded-[3px] object-cover shrink-0 bg-[#181512]/10"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-medium text-[var(--kissa-ink)] truncate">
                          {track.title}
                        </p>
                        <p className="text-[12px] text-[var(--kissa-muted)] truncate">
                          {track.artist}
                        </p>
                      </div>
                      <span className="font-mono text-[11.5px] tabular-nums text-[var(--kissa-muted)] shrink-0">
                        {formatTime(track.durationSeconds)}
                      </span>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 order-1 lg:order-2 min-w-0">
            <h2 className="font-serif font-normal text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] tracking-[-0.02em] text-[var(--kissa-ink)] max-w-[18ch]">
              Paste once and queue the whole night
            </h2>
            <p className="mt-4 text-[15px] leading-[1.6] text-[var(--kissa-muted)] max-w-[46ch]">
              Drop a single YouTube video or bring over a full YouTube or Spotify playlist right from the queue bar or mobile Add menu
            </p>
          </div>
        </motion.div>
      </section>

      {/* Band 3: Keep the Night (Listener Pass & Tear-Off Receipt) */}
      <section className="w-full">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={NOCTURNE_VIEWPORT}
          transition={{ duration: 0.42, ease: NOCTURNE_EASE }}
          className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 pt-10 pb-14 lg:pt-12 lg:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
        >
          <div className="lg:col-span-5 min-w-0">
            <h2 className="font-serif font-normal text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] tracking-[-0.02em] text-[var(--kissa-ink)] max-w-[18ch]">
              Share a room pass, keep the receipt
            </h2>
            <p className="mt-4 text-[15px] leading-[1.6] text-[var(--kissa-muted)] max-w-[46ch]">
              Send one short Listener Pass link to pull friends straight into the room, then save a thermal receipt of every track played when the session wraps
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenRoom}
                className="nocturne-hw-btn-primary h-10 px-5 rounded-[5px] text-[13.5px] font-medium inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kissa-canvas)]"
              >
                Open a room
              </button>
              <Link
                href="/rooms"
                className="nocturne-plane-key h-10 px-5 rounded-[5px] text-[13.5px] font-medium inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
              >
                Browse rooms
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 min-w-0 overflow-x-clip py-2">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4 lg:gap-0">
              {/* Listener Pass Artifact */}
              <motion.div
                whileHover={{ rotate: 0, y: -4 }}
                transition={NOCTURNE_SPRING_TACTILE}
                className="nocturne-plane-card rounded-[14px] p-5 w-full sm:w-[48%] lg:rotate-[-1.5deg] relative z-10"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--kissa-hairline)]">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--kissa-ink)]">
                    <Ticket className="w-3.5 h-3.5 text-[#DF4A38]" aria-hidden="true" />
                    <span>Listener Pass</span>
                  </span>
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--kissa-muted)]">
                    {RECEIPT_TAPE.mood}
                  </span>
                </div>
                <p className="mt-4 font-serif text-[20px] leading-snug text-[var(--kissa-ink)]">
                  {RECEIPT_TAPE.title}
                </p>
                <p className="mt-1 text-[12.5px] text-[var(--kissa-muted)]">
                  Invite friends with one device-synced pass
                </p>
                <div className="mt-5 px-3 py-2 rounded-[6px] bg-[#EFE9DC] dark:bg-[#12100E] border border-[#181512]/[0.14] dark:border-[#EFECE4]/[0.12] flex items-center justify-between gap-2">
                  <code className="font-mono text-[12.5px] tracking-[0.14em] text-[var(--kissa-ink)]">
                    NCT-XXXX-XXXX
                  </code>
                  <span className="text-[11px] font-medium text-[var(--kissa-muted)]">
                    Copy
                  </span>
                </div>
              </motion.div>

              {/* Session Receipt Artifact: Thermal Printer Slot + Negative-Bleed Clip Feed + Separate Hover Lift */}
              <div
                ref={receiptColumnRef}
                className="relative w-full sm:w-[50%] lg:-ml-4 lg:rotate-[1.5deg] z-20 pt-1"
              >
                {/* Machined printer slot lip strictly across the receipt column width */}
                <div
                  aria-hidden="true"
                  className="nocturne-receipt-slot-lip pointer-events-none relative z-30 mx-auto w-[102%] -ml-[1%]"
                />

                {/* Outer scroll-reveal feed wrapper (preserves full box-shadow and bottom serrated teeth) */}
                <motion.div
                  initial={{
                    clipPath: 'inset(0px -36px 100% -36px)',
                    y: -14,
                  }}
                  animate={
                    receiptRevealed
                      ? {
                          clipPath: 'inset(0px -36px -36px -36px)',
                          y: 0,
                        }
                      : {
                          clipPath: 'inset(0px -36px 100% -36px)',
                          y: -14,
                        }
                  }
                  transition={{
                    duration: shouldReduceMotion ? 0 : 0.85,
                    ease: NOCTURNE_EASE_RECEIPT_FEED,
                  }}
                  className="relative -mt-[2px] will-change-[clip-path,transform]"
                >
                  {/* Inner hover-lift wrapper decoupled from clipPath */}
                  <motion.div
                    whileHover={shouldReduceMotion ? undefined : { y: -4 }}
                    transition={NOCTURNE_SPRING_TACTILE}
                    className="relative rounded-b-[2px] bg-[#FAF7F1] text-[#181512] border border-t-0 border-b-0 border-[#181512]/[0.18] shadow-[0_14px_30px_-14px_rgba(24,21,18,0.32)] dark:shadow-[0_18px_38px_-14px_rgba(0,0,0,0.75)]"
                  >
                    {/* Subtle paper curl sheen directly below printer slot lip */}
                    <div
                      aria-hidden="true"
                      className="nocturne-receipt-curl-sheen pointer-events-none absolute inset-0 z-10"
                    />

                    <div className="relative z-20 p-4 sm:p-5">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-dashed border-[#181512]/25">
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-mono uppercase tracking-[0.06em] text-[#181512]">
                          <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Session receipt</span>
                        </span>
                        <span className="font-mono text-[10.5px] tabular-nums text-[#5C554D]">
                          {RECEIPT_TAPE.catalogNumber}
                        </span>
                      </div>

                      <div className="mt-3 space-y-2">
                        {RECEIPT_TRACKS.map((track, idx) => (
                          <motion.div
                            key={track.youtubeId}
                            initial={{ opacity: 0.35 }}
                            animate={{ opacity: receiptRevealed ? 1 : 0.35 }}
                            transition={{
                              duration: shouldReduceMotion ? 0 : 0.32,
                              delay: shouldReduceMotion ? 0 : 0.18 + idx * 0.06,
                              ease: NOCTURNE_EASE,
                            }}
                            className="flex items-baseline justify-between gap-3 text-[12px]"
                          >
                            <span className="truncate text-[#181512]">
                              <span className="font-mono text-[10.5px] text-[#5C554D] mr-1.5">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              {track.title}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-[#5C554D] shrink-0">
                              {formatTime(track.durationSeconds)}
                            </span>
                          </motion.div>
                        ))}
                      </div>

                      <motion.div
                        initial={{ opacity: 0.35 }}
                        animate={{ opacity: receiptRevealed ? 1 : 0.35 }}
                        transition={{
                          duration: shouldReduceMotion ? 0 : 0.32,
                          delay: shouldReduceMotion ? 0 : 0.48,
                          ease: NOCTURNE_EASE,
                        }}
                        className="mt-3 pt-2.5 border-t border-dashed border-[#181512]/25 flex items-baseline justify-between text-[11.5px] font-mono"
                      >
                        <span className="text-[#5C554D] uppercase tracking-[0.06em]">
                          Total
                        </span>
                        <span className="tabular-nums font-semibold text-[#181512]">
                          {formatTime(RECEIPT_TOTAL_SEC)}
                        </span>
                      </motion.div>
                    </div>
                    <div aria-hidden="true" className="nocturne-receipt-serrated" />
                  </motion.div>
                </motion.div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>
    </div>
  );
};
