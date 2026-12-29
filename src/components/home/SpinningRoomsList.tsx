import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape } from '@/data/starterTapes';
import { useLounge } from '@/context/LoungeContext';
import { useActiveRoomGuard } from '@/context/ActiveRoomGuardContext';
import { formatRoomTitle } from '@/lib/utils';
import { SlidingNumber } from '@/components/ui/tactile/SlidingNumber';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';
import { VinylSleeveCard } from '@/components/ui/tactile/VinylSleeveCard';

interface SpinningRoomsListProps {
  onFocusHeroInput: () => void;
  onPreviewTape?: (tape: StarterTape) => void;
}

interface RoomTrackSnapshot {
  title?: string;
  artist?: string;
  thumbnailUrl?: string;
  albumArt?: string;
  youtubeId?: string;
}

function resolveRoomThumbnail(room: Room): string | null {
  const roomWithTrack = room as Room & { currentTrack?: RoomTrackSnapshot; queue?: RoomTrackSnapshot[] };
  const current = roomWithTrack.currentTrack;
  if (current?.thumbnailUrl) return current.thumbnailUrl;
  if (current?.albumArt) return current.albumArt;
  if (current?.youtubeId) return `https://i.ytimg.com/vi/${current.youtubeId}/hqdefault.jpg`;

  const firstQueue = roomWithTrack.queue?.[0];
  if (firstQueue?.thumbnailUrl) return firstQueue.thumbnailUrl;
  if (firstQueue?.albumArt) return firstQueue.albumArt;
  if (firstQueue?.youtubeId) return `https://i.ytimg.com/vi/${firstQueue.youtubeId}/hqdefault.jpg`;

  const matchingTape = STARTER_TAPES.find(
    (t) =>
      t.title.trim().toLowerCase() === room.title?.trim().toLowerCase() ||
      t.id === room.slug ||
      t.id === room.id
  );
  if (matchingTape?.coverImage) return matchingTape.coverImage;

  return null;
}

function resolveRoomTrackSummary(room: Room): { title: string; artist?: string } | null {
  const roomWithTrack = room as Room & { currentTrack?: RoomTrackSnapshot };
  const current = roomWithTrack.currentTrack;
  if (current?.title) {
    return { title: current.title, artist: current.artist };
  }
  return null;
}

function getMonogram(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'N';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

export const SpinningRoomsList: React.FC<SpinningRoomsListProps> = ({
  onPreviewTape,
}) => {
  const router = useRouter();
  const { rooms, currentRoom, launchStarterTape, isCreatingRoom } = useLounge();
  const { guardRoomAction } = useActiveRoomGuard();
  const [launchingTapeId, setLaunchingTapeId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const livePublicRooms = rooms.filter(
    (r) => !r.isFeatured && r.id && !r.isPrivate && r.isPublic !== false
  );
  const visibleRooms = livePublicRooms.slice(0, 5);
  const featuredCrate = STARTER_TAPES.slice(0, 4);

  const handleLaunchTape = async (tape: StarterTape) => {
    if (launchingTapeId || isCreatingRoom) return;
    guardRoomAction({
      targetSlugOrId: tape.id,
      onProceed: async () => {
        setLaunchingTapeId(tape.id);
        setLaunchError(null);
        try {
          const room = await launchStarterTape(tape);
          if (room?.slug) {
            void router.push(`/room/${room.slug}?mood=${encodeURIComponent(tape.mood)}`);
          }
        } catch (err: unknown) {
          setLaunchError(
            err instanceof Error ? err.message : 'Could not launch this room right now. Please try again.'
          );
        } finally {
          setLaunchingTapeId(null);
        }
      },
    });
  };

  return (
    <section
      aria-labelledby="spinning-heading"
      className="w-full max-w-[1160px] mx-auto px-5 sm:px-8 pt-6 pb-12 sm:pb-16"
    >
      {/* Section Header */}
      <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[var(--kissa-hairline)]">
        <h2
          id="spinning-heading"
          className="font-serif text-[22px] sm:text-[24px] font-normal tracking-[-0.015em] text-[var(--kissa-ink)]"
        >
          Drop the needle
        </h2>
        <span className="inline-flex items-center gap-2 text-[12.5px] font-mono tabular-nums text-[var(--kissa-muted)] shrink-0">
          {livePublicRooms.length > 0 ? (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38]" aria-hidden="true" />
              <span className="inline-flex items-center gap-1">
                <SlidingNumber value={livePublicRooms.length} />
                <span>open</span>
              </span>
            </>
          ) : (
            <span>Instant curated sessions</span>
          )}
        </span>
      </div>

      {/* Live Public Rooms Strip (only when real active public rooms exist) */}
      {livePublicRooms.length > 0 && (
        <div className="group/list divide-y divide-[var(--kissa-hairline)] border-b border-[var(--kissa-hairline)] mb-10">
          {visibleRooms.map((room) => {
            const roomTitle = formatRoomTitle(room.title, room.slug, room.id);
            const thumb = resolveRoomThumbnail(room);
            const track = resolveRoomTrackSummary(room);
            const count = Number.isFinite(room.listenerCount) ? room.listenerCount : 0;

            return (
              <Link
                key={room.id}
                href={`/room/${encodeURIComponent(room.slug)}`}
                onClick={(e) => {
                  e.preventDefault();
                  guardRoomAction({
                    targetSlugOrId: room.slug || room.id,
                    onProceed: () => {
                      void router.push(`/room/${encodeURIComponent(room.slug)}`);
                    },
                  });
                }}
                className="group/row flex items-center justify-between gap-4 py-3.5 px-2 -mx-2 rounded-[2px] hover:bg-[var(--kissa-hover)] md:group-hover/list:opacity-55 md:hover:!opacity-100 transition-[background-color,opacity] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1 sm:flex-none sm:w-[42%]">
                  <div className="w-9 h-9 rounded-[2px] shrink-0 overflow-hidden bg-[var(--kissa-surface)] border border-[var(--kissa-hairline)] flex items-center justify-center">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        width={36}
                        height={36}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-serif text-[13px] text-[var(--kissa-muted)] select-none">
                        {getMonogram(roomTitle)}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-[16px] leading-snug text-[var(--kissa-ink)] truncate">
                      {roomTitle}
                    </p>
                    <p className="sm:hidden text-[12.5px] text-[var(--kissa-muted)] truncate mt-0.5">
                      {track ? (
                        <span>
                          {track.title}
                          {track.artist ? `, ${track.artist}` : ''}
                        </span>
                      ) : (
                        <span className="italic">Waiting for first track</span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="hidden sm:block flex-1 min-w-0">
                  {track ? (
                    <p className="text-[13.5px] text-[var(--kissa-muted)] truncate">
                      <span className="text-[var(--kissa-ink)]">{track.title}</span>
                      {track.artist ? <span>, {track.artist}</span> : null}
                    </p>
                  ) : (
                    <p className="text-[13.5px] italic text-[var(--kissa-muted)] truncate">
                      Waiting for first track
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <span className="inline-flex items-center gap-1 font-mono text-[12.5px] tabular-nums text-[var(--kissa-muted)]">
                    <SlidingNumber value={count} />
                    <span>listening</span>
                  </span>
                  <span className="w-[56px] text-right text-[13px] font-medium text-[var(--kissa-muted)] group-hover/row:text-[var(--kissa-ink)] transition-colors">
                    <TactileLetterSwap label="Join" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {launchError && (
        <div
          role="alert"
          className="mt-4 py-2.5 px-3 rounded-[4px] border border-[#DF4A38]/40 bg-[#DF4A38]/10 text-[13px] text-[#DF4A38] flex items-center justify-between gap-3"
        >
          <span>{launchError}</span>
          <button
            type="button"
            onClick={() => setLaunchError(null)}
            className="text-[12px] font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Featured Vinyl Crate (4 Compact Physical Unboxed Sleeves) */}
      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-7 justify-items-start">
        {featuredCrate.map((tape) => {
          const isMinimizedHere = Boolean(
            currentRoom?.id &&
              (currentRoom.slug === tape.id ||
                currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
          );

          return (
            <VinylSleeveCard
              key={tape.id}
              tape={tape}
              variant="compact"
              isActive={isMinimizedHere}
              isLoading={launchingTapeId === tape.id}
              disabled={Boolean(launchingTapeId) || isCreatingRoom}
              onPreview={onPreviewTape}
              onLaunch={() => {
                if (isMinimizedHere && currentRoom?.slug) {
                  void router.push(`/room/${currentRoom.slug}`);
                } else {
                  void handleLaunchTape(tape);
                }
              }}
            />
          );
        })}
      </div>

      <div className="mt-8 pt-4 border-t border-[var(--kissa-hairline)] flex items-center justify-between gap-4">
        <p className="text-[12.5px] text-[var(--kissa-muted)]">
          Hover any sleeve to preview on the deck, or click to open a synced room
        </p>
        <Link
          href="/rooms"
          className="group text-[13px] font-medium text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
        >
          <TactileLetterSwap label={`Browse all ${STARTER_TAPES.length} mixes`} />
        </Link>
      </div>
    </section>
  );
};
