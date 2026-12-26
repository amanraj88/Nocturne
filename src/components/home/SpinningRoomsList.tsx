import React from 'react';
import Link from 'next/link';
import { Room } from '@/types';
import { STARTER_TAPES } from '@/data/starterTapes';
import { useLounge } from '@/context/LoungeContext';
import { formatRoomTitle } from '@/lib/utils';

interface SpinningRoomsListProps {
  onFocusHeroInput: () => void;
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

export const SpinningRoomsList: React.FC<SpinningRoomsListProps> = ({ onFocusHeroInput }) => {
  const { rooms } = useLounge();

  const livePublicRooms = rooms.filter(
    (r) => !r.isFeatured && r.id && !r.isPrivate && r.isPublic !== false
  );
  const visibleRooms = livePublicRooms.slice(0, 5);

  return (
    <section
      aria-labelledby="spinning-heading"
      className="w-full max-w-[1160px] mx-auto px-5 sm:px-8 pb-16 sm:pb-20"
    >
      {/* Section Header */}
      <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[var(--kissa-hairline)]">
        <h2
          id="spinning-heading"
          className="font-serif text-[22px] font-normal tracking-[-0.015em] text-[var(--kissa-ink)]"
        >
          Spinning right now
        </h2>
        <span className="inline-flex items-center gap-2 text-[12.5px] font-mono tabular-nums text-[var(--kissa-muted)] shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38]" aria-hidden="true" />
          <span>
            {livePublicRooms.length} {livePublicRooms.length === 1 ? 'room' : 'rooms'} open
          </span>
        </span>
      </div>

      {/* Flush Hairline Rows */}
      {livePublicRooms.length === 0 ? (
        <div className="border-b border-[var(--kissa-hairline)]">
          <button
            type="button"
            onClick={onFocusHeroInput}
            className="w-full text-left py-5 px-2 -mx-2 rounded-[2px] text-[14.5px] text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[var(--kissa-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
          >
            No public rooms spinning right now — open the first one above.
          </button>
        </div>
      ) : (
        <div className="group/list divide-y divide-[var(--kissa-hairline)] border-b border-[var(--kissa-hairline)]">
          {visibleRooms.map((room) => {
            const roomTitle = formatRoomTitle(room.title, room.slug, room.id);
            const thumb = resolveRoomThumbnail(room);
            const track = resolveRoomTrackSummary(room);
            const count = Number.isFinite(room.listenerCount) ? room.listenerCount : 0;

            return (
              <Link
                key={room.id}
                href={`/room/${encodeURIComponent(room.slug)}`}
                className="group/row flex items-center justify-between gap-4 py-3.5 px-2 -mx-2 rounded-[2px] hover:bg-[var(--kissa-hover)] md:group-hover/list:opacity-55 md:hover:!opacity-100 transition-[background-color,opacity] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
              >
                {/* Left: 36x36 thumbnail / monogram + room name */}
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
                          {track.artist ? ` — ${track.artist}` : ''}
                        </span>
                      ) : (
                        <span className="italic">Waiting for first track</span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Middle: Current track */}
                <div className="hidden sm:block flex-1 min-w-0">
                  {track ? (
                    <p className="text-[13.5px] text-[var(--kissa-muted)] truncate">
                      <span className="text-[var(--kissa-ink)]">{track.title}</span>
                      {track.artist ? <span> — {track.artist}</span> : null}
                    </p>
                  ) : (
                    <p className="text-[13.5px] italic text-[var(--kissa-muted)] truncate">
                      Waiting for first track
                    </p>
                  )}
                </div>

                {/* Right: Listener count + arrow swap */}
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-[12.5px] tabular-nums text-[var(--kissa-muted)]">
                    {count} listening
                  </span>
                  <span className="w-[48px] text-right text-[13px] text-[var(--kissa-muted)] group-hover/row:text-[var(--kissa-ink)] transition-colors">
                    <span className="group-hover/row:hidden">→</span>
                    <span className="hidden group-hover/row:inline font-medium">Join →</span>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {livePublicRooms.length > 0 && (
        <div className="mt-4 flex justify-end">
          <Link
            href="/rooms"
            className="text-[13px] text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
          >
            Browse all rooms →
          </Link>
        </div>
      )}
    </section>
  );
};
