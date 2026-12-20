import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Loader2, ArrowRight } from 'lucide-react';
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
  const current = (room as any).currentTrack;
  if (current?.thumbnailUrl) return current.thumbnailUrl;
  if (current?.albumArt) return current.albumArt;
  if (current?.youtubeId) return `https://i.ytimg.com/vi/${current.youtubeId}/hqdefault.jpg`;

  const firstQueue = (room as any).queue?.[0];
  if (firstQueue?.thumbnailUrl) return firstQueue.thumbnailUrl;
  if (firstQueue?.albumArt) return firstQueue.albumArt;
  if (firstQueue?.youtubeId) return `https://i.ytimg.com/vi/${firstQueue.youtubeId}/hqdefault.jpg`;

  const matchingTape = STARTER_TAPES.find(
    (t) =>
      t.title.trim().toLowerCase() === room.title?.trim().toLowerCase() ||
      t.id === room.slug ||
      t.id === room.id
  );
  if (matchingTape?.tracks?.[0]?.thumbnailUrl) {
    return matchingTape.tracks[0].thumbnailUrl;
  }
  if (matchingTape?.tracks?.[0]?.youtubeId) {
    return `https://i.ytimg.com/vi/${matchingTape.tracks[0].youtubeId}/hqdefault.jpg`;
  }

  const slug = (room.slug || room.id || '').toLowerCase();
  if (slug.includes('tokyo-afterhours') || slug.includes('shibuya')) {
    return 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg';
  }
  if (slug.includes('reykjavik-ambient') || slug.includes('reykjavik')) {
    return 'https://i.ytimg.com/vi/4y33h81phKU/hqdefault.jpg';
  }
  if (slug.includes('berlin-dub') || slug.includes('kreuzberg')) {
    return 'https://i.ytimg.com/vi/V-_O7nl0Ii0/hqdefault.jpg';
  }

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

  // Keep a clean 3-card row on Home for starter mixes when viewing All Rooms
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
    <section id="explore" className="w-full max-w-[1280px] max-w-full min-w-0 mx-auto px-4 sm:px-6 pt-3 pb-4 md:py-6">
      {/* Header & Filter Chips Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 md:gap-4 pb-3 border-b border-[var(--border-subtle)] w-full max-w-full min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-syne font-bold text-lg md:text-xl text-[var(--text-primary)]">
            Rooms
          </h2>
          <Link
            href="/rooms"
            className="md:hidden text-xs font-medium text-[#F43F5E] inline-flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
          >
            <span>See all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* De-boxed Category Filter Pills */}
        <div className="flex flex-nowrap items-center gap-1.5 -mx-4 px-4 md:mx-0 md:px-0 w-[calc(100%+2rem)] md:w-auto max-w-none md:max-w-full min-w-0 overflow-x-auto overscroll-x-contain pb-1 pr-6 no-scrollbar touch-pan-x">
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]/30 dark:focus-visible:ring-[#F43F5E]/60 ${
                  isActive
                    ? 'bg-[#141416] text-white border-[#141416] font-semibold dark:bg-white/[0.14] dark:border-white/[0.18] dark:text-white'
                    : 'bg-transparent border-transparent text-[#52525B] hover:text-[#141416] hover:bg-black/[0.05] dark:border-[var(--border-subtle)] dark:text-[var(--text-muted)] dark:hover:text-[var(--text-primary)] dark:hover:bg-white/[0.06]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {launchError && (
        <div
          role="alert"
          className="mt-4 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2"
        >
          <span>{launchError}</span>
          <button
            type="button"
            onClick={() => setLaunchError(null)}
            className="text-rose-300 hover:text-white text-[11px] font-medium shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile Horizontal Carousels (< md) */}
      <div className="md:hidden mt-4 space-y-5">
        {filteredLiveRooms.length > 0 && (
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
              Live Now
            </p>
            <div className="flex overflow-x-auto overscroll-x-contain gap-2.5 -mx-4 px-4 pb-1 no-scrollbar touch-pan-x">
              {filteredLiveRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => void router.push(`/room/${room.slug}`)}
                  className="shrink-0 rounded-full bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 px-3.5 py-2 inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] active:scale-95 transition-transform shadow-xs"
                >
                  <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse shrink-0" />
                  <span className="max-w-[140px] truncate font-semibold">
                    {formatRoomTitle(room.title, room.slug, room.id)}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                    {room.listenerCount}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex overflow-x-auto overscroll-x-contain snap-x snap-proximity gap-3.5 -mx-4 px-4 pb-2 no-scrollbar touch-pan-x">
          {visibleTapes.map((tape, tapeIdx) => {
            const isCurrentTapeActive = Boolean(
              currentRoom?.id &&
                (currentRoom.slug === tape.id ||
                  currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
            );
            const isLoadingThis = launchingTapeId === tape.id;
            const cover =
              tape.tracks[0]?.thumbnailUrl || 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg';

            return (
              <button
                key={tape.id}
                type="button"
                disabled={Boolean(launchingTapeId) || isCreatingRoom}
                onClick={() => {
                  if (isCurrentTapeActive && currentRoom?.slug) {
                    void router.push(`/room/${currentRoom.slug}`);
                  } else {
                    void handleLaunchTape(tape);
                  }
                }}
                style={{ '--stagger-i': tapeIdx } as React.CSSProperties}
                className="nocturne-stagger-item group w-[176px] shrink-0 snap-start text-left rounded-2xl bg-[var(--bg-panel)] border border-black/[0.08] hover:border-black/[0.16] dark:border-white/10 dark:hover:border-white/20 overflow-hidden hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-200 disabled:opacity-60 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_6px_16px_-8px_rgba(0,0,0,0.06)]"
              >
                <div className="relative px-3 pt-3 pb-2 bg-black/[0.03] dark:bg-white/[0.025] border-b border-black/[0.05] dark:border-white/[0.06] flex flex-col items-start gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 border border-black/[0.08] dark:border-white/10">
                    {tape.mood}
                  </span>
                  <div className="w-full flex items-center justify-center py-0.5 pr-1">
                    <VinylSlipcover
                      coverUrl={cover}
                      title={tape.title}
                      mood={tape.mood}
                      sizeClass="w-24 h-24"
                      isLoading={isLoadingThis}
                    />
                  </div>
                </div>
                <div className="p-2.5">
                  <h3 className="font-syne font-bold text-sm text-[var(--text-primary)] truncate">
                    {tape.title}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate mt-0.5">
                    {tape.subtitle}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-1">
                    12 tracks, {tape.totalDurationLabel?.match(/\d+m/)?.[0] || '52m'}
                  </p>
                </div>
              </button>
            );
          })}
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
              ctaLabel="Tune In →"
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
              coverUrl={tape.tracks[0]?.thumbnailUrl || 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg'}
              footerMeta={`12 tracks, ${tape.totalDurationLabel?.match(/\d+m/)?.[0] || '52m'}`}
              ctaLabel="Launch Room →"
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
