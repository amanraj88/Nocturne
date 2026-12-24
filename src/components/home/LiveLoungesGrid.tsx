import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape, TapeMood } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { formatRoomTitle } from '@/lib/utils';
import { RoomDirectoryCard } from '@/components/rooms/RoomDirectoryCard';

const CATEGORIES: Array<'All Rooms' | TapeMood> = [
  'All Rooms',
  'Romantic',
  'Sad',
  'Party',
  'Study',
  'English',
];

const getLiveRoomCover = (room: Room): string | null => {
  const matchingTape = STARTER_TAPES.find(
    (t) =>
      t.title.trim().toLowerCase() === room.title?.trim().toLowerCase() ||
      t.id === room.slug ||
      t.id === room.id
  );
  if (matchingTape?.coverImage) {
    return matchingTape.coverImage;
  }

  const current = (room as any).currentTrack;
  if (current?.thumbnailUrl) return current.thumbnailUrl;
  if (current?.albumArt) return current.albumArt;
  if (current?.youtubeId) return `https://i.ytimg.com/vi/${current.youtubeId}/hqdefault.jpg`;

  const firstQueue = (room as any).queue?.[0];
  if (firstQueue?.thumbnailUrl) return firstQueue.thumbnailUrl;
  if (firstQueue?.albumArt) return firstQueue.albumArt;
  if (firstQueue?.youtubeId) return `https://i.ytimg.com/vi/${firstQueue.youtubeId}/hqdefault.jpg`;

  return null;
};

export const LiveLoungesGrid: React.FC = () => {
  const router = useRouter();
  const { rooms, currentRoom, isHost, launchStarterTape, isCreatingRoom } = useLounge();
  const [activeCategory, setActiveCategory] = useState<'All Rooms' | TapeMood>('All Rooms');
  const [launchingTapeId, setLaunchingTapeId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  // Filter only genuine, active public user rooms
  const activeRooms = rooms.filter((r) => !r.isFeatured && r.id && !r.isPrivate && r.isPublic !== false);
  const spotlightRoomId = activeRooms.length > 0 ? activeRooms[0].id : null;

  const filteredLiveRooms = activeRooms
    .filter((room) => !spotlightRoomId || room.id !== spotlightRoomId)
    .filter((room) => {
      if (activeCategory === 'All Rooms') return true;
      const cat = activeCategory.toLowerCase();
      return (
        room.vibeTag.toLowerCase().includes(cat) ||
        room.title.toLowerCase().includes(cat) ||
        room.description.toLowerCase().includes(cat)
      );
    });

  // Filter out any Starter Tape whose title matches an active Live Room or the Hero spotlight
  const filteredTapesAll = STARTER_TAPES.filter((tape) => {
    const isAlreadyLive = activeRooms.some(
      (r) => r.title.trim().toLowerCase() === tape.title.trim().toLowerCase()
    );
    if (isAlreadyLive) return false;

    if (activeRooms.length === 0 && tape.id === 'ishq-and-late-nights') {
      return false;
    }

    if (activeCategory === 'All Rooms') return true;
    return tape.mood === activeCategory;
  });

  // Keep a clean 3-card row on Home for curated mixes when viewing All Rooms
  const visibleTapes = activeCategory === 'All Rooms' ? filteredTapesAll.slice(0, 3) : filteredTapesAll;

  const handleLaunchTape = async (tape: StarterTape) => {
    if (launchingTapeId || isCreatingRoom) return;
    setLaunchingTapeId(tape.id);
    setLaunchError(null);
    try {
      const room = await launchStarterTape(tape);
      if (room?.slug) {
        void router.push(`/room/${room.slug}?mood=${encodeURIComponent(tape.mood)}`);
      }
    } catch (err: any) {
      console.error('Failed to launch starter tape:', err);
      setLaunchError(err?.message || 'Could not launch this room. Please try again.');
    } finally {
      setLaunchingTapeId(null);
    }
  };

  return (
    <section id="explore" className="w-full max-w-[1280px] min-w-0 mx-auto px-4 sm:px-6 pt-3 pb-4 md:py-6 overflow-x-clip">
      {/* Header & Filter Chips Row (Desktop >= md; Mobile shows clean Curated Tapes rail below) */}
      <div className="hidden md:flex flex-col md:flex-row md:items-end justify-between gap-3 md:gap-4 pb-3 border-b border-[var(--border-subtle)] w-full max-w-full min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-syne font-bold text-lg md:text-xl text-[var(--text-primary)]">
            Rooms
          </h2>
          <Link
            href="/rooms"
            className="md:hidden text-xs font-medium text-[#181512] dark:text-[#F5F2EB] inline-flex items-center shrink-0 min-h-[40px] px-1 active:scale-95 transition-transform"
          >
            <span>See all</span>
          </Link>
        </div>

        {/* Unified Mood Filter Pills (identical active & inactive styling across / and /rooms) */}
        <div className="relative w-full max-w-full md:w-auto min-w-0">
          <div className="min-h-[44px] sm:min-h-[40px] flex flex-nowrap items-center gap-1.5 w-full max-w-full md:w-auto min-w-0 overflow-x-auto overscroll-x-contain pb-1 pr-7 md:pr-0 no-scrollbar touch-pan-x">
            {CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`nocturne-pressable relative min-h-[40px] h-10 sm:min-h-[36px] sm:h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000] ${
                    isActive
                      ? 'border-transparent text-[#F5F2EB] dark:text-[#141210] font-semibold'
                      : 'bg-transparent border-black/[0.11] text-[#5C564E] hover:text-[#181512] hover:bg-black/[0.04] dark:border-white/[0.10] dark:text-[#ABA49A] dark:hover:text-[#F5F2EB] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="home-mood-pill"
                      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full bg-[#181512] dark:bg-[#F5F2EB]"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none md:hidden absolute right-0 top-0 bottom-0 w-7"
            style={{ background: 'linear-gradient(to right, transparent, var(--bg-canvas))' }}
          />
        </div>
      </div>

      {launchError && (
        <div
          role="alert"
          className="mt-4 px-3.5 py-2.5 rounded-[10px] bg-rose-500/10 border border-rose-700/25 dark:border-rose-300/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
        >
          <span>{launchError}</span>
          <button
            type="button"
            onClick={() => setLaunchError(null)}
            className="text-rose-700 dark:text-rose-300 hover:underline text-[12px] font-medium shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile Horizontal Vinyl-Sleeve Carousel (< md) */}
      <div className="md:hidden mt-2 space-y-4">
        {filteredLiveRooms.length > 0 && (
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#5C564E] dark:text-[#8E8E93] mb-2">
              Live Now
            </p>
            <div
              data-base-ui-swipe-ignore="x"
              className="flex overflow-x-auto overscroll-x-contain gap-2.5 w-full max-w-full min-w-0 pb-1 no-scrollbar touch-pan-x"
            >
              {filteredLiveRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => void router.push(`/room/${room.slug}`)}
                  className="shrink-0 rounded-full bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.10] dark:border-[#27272A] px-3.5 py-2 inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] active:scale-95 transition-transform"
                >
                  <span className="w-2 h-2 rounded-full bg-[#B53024] dark:bg-[#E55343] animate-pulse shrink-0" />
                  <span className="max-w-[140px] truncate font-semibold">
                    {formatRoomTitle(room.title, room.slug, room.id)}
                  </span>
                  <span className="text-[11px] font-mono nocturne-tabular text-[#5C564E] dark:text-[#8E8E93]">
                    {room.listenerCount}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="font-syne font-semibold text-[18px] tracking-[-0.02em] text-[var(--text-primary)]">
              Curated Tapes
            </h2>
            <Link
              href="/rooms"
              className="text-xs font-medium text-[#5C564E] dark:text-[#A1A1AA] hover:text-[var(--text-primary)] inline-flex items-center shrink-0 min-h-[36px] px-1 active:scale-95 transition-transform"
            >
              <span>See all</span>
            </Link>
          </div>

          <div
            data-base-ui-swipe-ignore="x"
            className="flex overflow-x-auto overscroll-x-contain snap-x snap-mandatory gap-3.5 -mx-4 px-4 pb-2 no-scrollbar touch-pan-x"
          >
            {STARTER_TAPES.map((tape, tapeIdx) => {
              const matchedLiveRoom = activeRooms.find(
                (r) =>
                  r.slug === tape.id ||
                  r.title?.trim().toLowerCase() === tape.title.trim().toLowerCase()
              );
              const isCurrentTapeActive = Boolean(
                currentRoom?.id &&
                  (currentRoom.slug === tape.id ||
                    currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
              );
              const isLoadingThis = launchingTapeId === tape.id;
              const cover = tape.coverImage;
              const subText = matchedLiveRoom
                ? `${matchedLiveRoom.listenerCount} listening`
                : `${tape.mood} · 12 tracks`;

              return (
                <button
                  key={tape.id}
                  type="button"
                  disabled={Boolean(launchingTapeId) || isCreatingRoom}
                  onClick={() => {
                    if (isCurrentTapeActive && currentRoom?.slug) {
                      void router.push(`/room/${currentRoom.slug}`);
                    } else if (matchedLiveRoom?.slug) {
                      void router.push(`/room/${matchedLiveRoom.slug}`);
                    } else {
                      void handleLaunchTape(tape);
                    }
                  }}
                  style={{ '--stagger-i': tapeIdx } as React.CSSProperties}
                  className="nocturne-stagger-item nocturne-card-pressable nocturne-card-hover group w-[43vw] max-w-[168px] shrink-0 snap-start text-left disabled:opacity-60"
                >
                  <div className="w-full pr-2">
                    <VinylSlipcover
                      coverUrl={cover}
                      title={tape.title}
                      mood={tape.mood}
                      sizeClass="w-full aspect-square nocturne-art-outline nocturne-card-artwork"
                      knownAspect={tape.coverAspect}
                      isLoading={isLoadingThis}
                    />
                  </div>
                  <div className="mt-2.5 pr-1">
                    <h3 className="font-syne font-semibold text-[14px] text-[var(--text-primary)] truncate leading-tight">
                      {tape.title}
                    </h3>
                    <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5 nocturne-tabular">
                      {subText}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Desktop 3-Column Responsive Card Grid (md+) */}
      <div className="hidden md:grid mt-5 grid-cols-2 lg:grid-cols-3 gap-5 w-full max-w-full min-w-0">
        {filteredLiveRooms.map((room, roomIdx) => {
          const isCurrentActive = Boolean(
            currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug)
          );
          return (
            <RoomDirectoryCard
              key={room.id}
              staggerIndex={roomIdx}
              title={formatRoomTitle(room.title, room.slug, room.id)}
              subtitle={`Hosted by ${room.host?.name || 'Curator'}`}
              eyebrowText={room.description || 'Real-time synchronized room'}
              isLive
              listenerCount={room.listenerCount}
              categoryLabel={room.vibeTag || 'Community'}
              coverUrl={getLiveRoomCover(room)}
              footerMeta={room.listenerCount > 0 ? `${room.listenerCount} listening` : 'Ready to play'}
              ctaLabel="Tune In"
              activeSessionRole={isCurrentActive ? (isHost ? 'host' : 'listener') : null}
              onSelect={() => void router.push(`/room/${room.slug}`)}
              ctaClassName="btn-nocturne-primary"
            />
          );
        })}

        {visibleTapes.map((tape, tapeIdx) => {
          const isCurrentTapeActive = Boolean(
            currentRoom?.id &&
              (currentRoom.slug === tape.id ||
                currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
          );
          return (
            <RoomDirectoryCard
              key={tape.id}
              staggerIndex={filteredLiveRooms.length + tapeIdx}
              title={tape.title}
              subtitle={tape.subtitle}
              eyebrowText={`${tape.tracks[0]?.title} / ${tape.tracks[1]?.title}`}
              isLive={isCurrentTapeActive}
              categoryLabel={tape.mood}
              catalogNumber={tape.catalogNumber}
              coverUrl={tape.coverImage}
              coverAspect={tape.coverAspect}
              footerMeta={`12 tracks, ${tape.totalDurationLabel?.match(/\d+m/)?.[0] || '52m'}`}
              ctaLabel="Launch Room"
              activeSessionRole={isCurrentTapeActive ? (isHost ? 'host' : 'listener') : null}
              isLoading={launchingTapeId === tape.id}
              disabled={Boolean(launchingTapeId) || isCreatingRoom}
              onSelect={() => {
                if (isCurrentTapeActive && currentRoom?.slug) {
                  void router.push(`/room/${currentRoom.slug}`);
                } else {
                  void handleLaunchTape(tape);
                }
              }}
              ctaClassName="btn-nocturne-glass"
            />
          );
        })}
      </div>
    </section>
  );
};
