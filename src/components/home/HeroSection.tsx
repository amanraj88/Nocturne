import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { formatRoomTitle } from '@/lib/utils';
import { Disc, Loader2, ArrowRight } from 'lucide-react';
import { NocturneCoverFallback } from '@/components/rooms/NocturneCoverFallback';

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

export const HeroSection: React.FC = () => {
  const router = useRouter();
  const { currentRoom, isHost, rooms, setIsCreateRoomOpen, launchStarterTape, isCreatingRoom } = useLounge();
  const [isMounted, setIsMounted] = useState(false);
  const [joinInput, setJoinInput] = useState('');
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [startRoomPull, setStartRoomPull] = useState({ x: 0, y: 0 });
  const [tuneInPull, setTuneInPull] = useState({ x: 0, y: 0 });

  const supportsFinePointerHover = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const computeMagneticPull = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !supportsFinePointerHover()) {
      return { x: 0, y: 0 };
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    const clamp = (val: number) => Math.max(-3.5, Math.min(3.5, Number(val.toFixed(2))));
    return { x: clamp(relX * 7), y: clamp(relY * 7) };
  };

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Filter active public user-created rooms
  const activeLounges = rooms.filter((r) => !r.isFeatured && r.id && !r.isPrivate && r.isPublic !== false);
  const spotlightRoom = activeLounges.length > 0 ? activeLounges[0] : null;
  const defaultTape = STARTER_TAPES[0];

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinInput.trim()) return;
    let slug = joinInput.trim();
    if (slug.includes('/room/')) {
      slug = slug.split('/room/').pop()?.split('?')[0].split('#')[0] || '';
    } else if (slug.includes('/')) {
      slug = slug.split('/').filter(Boolean).pop()?.split('?')[0].split('#')[0] || '';
    }
    if (slug) {
      void router.push(`/room/${encodeURIComponent(slug)}`);
    }
  };

  const handleLaunchTape = async () => {
    if (isLaunching || isCreatingRoom) return;
    setIsLaunching(true);
    setLaunchError(null);
    try {
      const room = await launchStarterTape(defaultTape);
      if (room?.slug) {
        void router.push(`/room/${room.slug}?mood=${encodeURIComponent(defaultTape.mood)}`);
      }
    } catch (err: any) {
      console.error('Failed to launch starter tape:', err);
      setLaunchError(err?.message || 'Could not launch this room. Please try again.');
    } finally {
      setIsLaunching(false);
    }
  };

  const trimmedJoin = joinInput.trim();
  const hasRoomLinkMatch = /\/room\/[a-z0-9_-]{3,}/i.test(trimmedJoin);
  const isValidRoomCodeMatch = /^[a-z0-9][a-z0-9_-]{3,}$/i.test(trimmedJoin);
  const joinRecognitionBadge = hasRoomLinkMatch
    ? 'Invite link detected'
    : isValidRoomCodeMatch
    ? 'Code entered'
    : null;

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-4 pb-6 md:pt-8 md:pb-12">
      <div className="flex flex-col lg:flex-row items-stretch gap-6 lg:gap-10">
        {/* ============================================================== */}
        {/* Left Zone (lg:w-[58%] flex flex-col justify-center)            */}
        {/* ============================================================== */}
        <div className="lg:w-[58%] flex flex-col justify-center">
          <h1 className="font-syne font-bold text-[26px] sm:text-[42px] lg:text-[44px] tracking-[-0.035em] text-[var(--text-primary)] leading-[1.05]">
            Listen to YouTube together, in real time.
          </h1>
          <p className="mt-2.5 md:mt-3 text-[13px] sm:text-base text-[#5C564E] dark:text-[#ABA49A] max-w-xl leading-relaxed">
            Start a room, paste any YouTube link or playlist into the queue, and everyone hears the exact same second.
          </p>

          {/* Action Row: Stack full-width on mobile (< sm), inline on desktop */}
          <div className="mt-4 md:mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
            {/* Primary Keycap Button (Desktop-only fine-pointer magnetism, zero glow, zero red dot) */}
            <button
              type="button"
              disabled={isCreatingRoom}
              onClick={() => setIsCreateRoomOpen(true)}
              onPointerMove={(e) => setStartRoomPull(computeMagneticPull(e))}
              onPointerLeave={() => setStartRoomPull({ x: 0, y: 0 })}
              onPointerCancel={() => setStartRoomPull({ x: 0, y: 0 })}
              onPointerDown={() => setStartRoomPull({ x: 0, y: 0 })}
              style={
                startRoomPull.x !== 0 || startRoomPull.y !== 0
                  ? { transform: `translate3d(${startRoomPull.x}px, ${startRoomPull.y}px, 0)` }
                  : undefined
              }
              className="btn-nocturne-primary min-h-[44px] md:min-h-0 md:h-10 px-5 w-full sm:w-auto rounded-[10px] font-medium text-sm inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#0B0A09] disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>Start a Room</span>
            </button>

            {/* Recessed Inline Join Capsule */}
            <form
              onSubmit={handleJoinSubmit}
              className="min-h-[48px] h-[48px] md:min-h-0 md:h-10 w-full sm:flex-1 sm:max-w-md rounded-[10px] bg-[#FCFBF8] dark:bg-[#1D1B18] border border-black/[0.11] dark:border-white/[0.10] transition-colors duration-150 focus-within:border-black/[0.25] dark:focus-within:border-white/[0.25] focus-within:ring-2 focus-within:ring-[#181512]/15 dark:focus-within:ring-[#F5F2EB]/20 p-1 pl-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                placeholder="Room code or link"
                aria-label="Room code or invite link"
                className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-[16px] md:text-sm text-[#181512] dark:text-[#F5F2EB] placeholder:text-[#625C54] dark:placeholder:text-[#968F86] p-0"
              />
              {joinRecognitionBadge && (
                <span className="nocturne-icon-swap hidden min-[400px]:inline-flex shrink-0 px-2 py-0.5 rounded-full text-[12px] font-mono font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-700/20 dark:border-emerald-400/25 whitespace-nowrap">
                  {joinRecognitionBadge}
                </span>
              )}
              <button
                type="submit"
                className="btn-nocturne-glass min-h-[40px] h-10 sm:min-h-0 sm:h-8 px-3.5 rounded-[8px] text-[13px] font-medium shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB]"
              >
                Join
              </button>
            </form>
          </div>

          {/* Active room resume link if user previously joined a room */}
          {isMounted && currentRoom?.slug && (
            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">Currently participating in:</span>
              <Link
                href={`/room/${currentRoom.slug}`}
                className="text-xs font-medium text-[#181512] dark:text-[#F5F2EB] underline underline-offset-2 decoration-black/30 dark:decoration-white/30 hover:opacity-80 inline-flex items-center gap-1"
              >
                <span>{formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug}</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          )}

          {/* Compact Mobile Spotlight Banner (< lg) */}
          <div className="lg:hidden mt-5">
            {isMounted && spotlightRoom ? (() => {
              const room = spotlightRoom;
              const coverUrl = getLiveRoomCover(room);
              const isCurrentActive = Boolean(
                currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug)
              );
              const trimmedJoin = joinInput.trim();
  const hasRoomLinkMatch = /\/room\/[a-z0-9_-]{3,}/i.test(trimmedJoin);
  const isValidRoomCodeMatch = /^[a-z0-9][a-z0-9_-]{3,}$/i.test(trimmedJoin);
  const joinRecognitionBadge = hasRoomLinkMatch
    ? 'Invite link detected'
    : isValidRoomCodeMatch
    ? 'Code entered'
    : null;

  return (
                <div
                  onClick={() => void router.push(`/room/${room.slug}`)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void router.push(`/room/${room.slug}`);
                    }
                  }}
                  className="rounded-2xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 shadow-sm p-3 flex items-center gap-3 active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <TrackArtwork
                    src={coverUrl}
                    alt={formatRoomTitle(room.title, room.slug, room.id)}
                    size={56}
                    priority
                    className="w-14 h-14 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-800 dark:text-emerald-400">
                      {room.listenerCount > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 dark:bg-emerald-400 animate-pulse shrink-0" />
                      )}
                      <span>{room.listenerCount > 0 ? `${room.listenerCount} listening` : 'Live room'}</span>
                    </div>
                    <h3 className="font-syne font-bold text-sm text-[var(--text-primary)] truncate mt-0.5">
                      {formatRoomTitle(room.title, room.slug, room.id)}
                    </h3>
                    <p className="text-[11px] font-mono text-zinc-600 dark:text-zinc-300/85 truncate">
                      {room.vibeTag || 'Open session'}
                    </p>
                  </div>
                  <span className="btn-nocturne-glass h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center justify-center shrink-0">
                    {isCurrentActive ? 'Return' : 'Tune In'}
                  </span>
                </div>
              );
            })() : (
              <div
                onClick={handleLaunchTape}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleLaunchTape();
                  }
                }}
                className="rounded-2xl bg-[#FCFBF8] dark:bg-[#141311] border border-black/[0.11] dark:border-white/[0.10] shadow-sm overflow-hidden flex flex-col active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div className="w-full aspect-[16/9] overflow-hidden bg-[#EAE5DC] dark:bg-[#1D1B18]">
                  <TrackArtwork
                    src={defaultTape.coverImage}
                    alt={defaultTape.title}
                    aspect="video"
                    priority
                    knownAspect={defaultTape.coverAspect}
                    className="w-full h-full !rounded-none !ring-0 !shadow-none"
                  />
                </div>
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-[12px] font-mono tabular-nums text-[#625C54] dark:text-[#968F86]">
                      <span>{defaultTape.catalogNumber}</span>
                      <span className="font-sans font-medium text-[#181512] dark:text-[#F5F2EB]">{defaultTape.mood}</span>
                    </div>
                    <h3 className="font-syne font-bold text-base text-[var(--text-primary)] truncate mt-0.5">
                      {defaultTape.title}
                    </h3>
                    <p className="text-[11px] font-mono tabular-nums text-[#52525B] dark:text-zinc-300/85 truncate">
                      12 tracks, {defaultTape.totalDurationLabel?.match(/\d+m/)?.[0] || '55m'}
                    </p>
                  </div>
                  <span className="btn-nocturne-primary min-h-[40px] h-10 px-4 rounded-[10px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 shrink-0">
                    {isLaunching || isCreatingRoom ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Launching...</span>
                      </>
                    ) : (
                      'Tune In'
                    )}
                  </span>
                </div>
              </div>
            )}
            {launchError && (
              <p role="alert" className="mt-2 text-xs text-rose-400 text-center">
                {launchError}
              </p>
            )}
          </div>
        </div>

        {/* ============================================================== */}
        {/* Right Zone (lg:w-[42%]) — Featured Session Spotlight Card     */}
        {/* ============================================================== */}
        <div className="hidden lg:flex lg:w-[42%] items-center">
          <div
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return;
              const rect = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--mouse-x', `${Math.round(e.clientX - rect.left)}px`);
              e.currentTarget.style.setProperty('--mouse-y', `${Math.round(e.clientY - rect.top)}px`);
            }}
            className="nocturne-spotlight-card nocturne-card-enter group w-full rounded-[14px] bg-[#FCFBF8] dark:bg-[#141311] border border-black/[0.11] hover:border-black/[0.22] dark:border-white/[0.10] dark:hover:border-white/[0.20] shadow-[0_1px_2px_rgba(24,21,18,0.05)] dark:shadow-none p-5 transition-colors"
          >
            {isMounted && spotlightRoom ? (() => {
              const room = spotlightRoom;
              const coverUrl = getLiveRoomCover(room);

              const trimmedJoin = joinInput.trim();
  const hasRoomLinkMatch = /\/room\/[a-z0-9_-]{3,}/i.test(trimmedJoin);
  const isValidRoomCodeMatch = /^[a-z0-9][a-z0-9_-]{3,}$/i.test(trimmedJoin);
  const joinRecognitionBadge = hasRoomLinkMatch
    ? 'Invite link detected'
    : isValidRoomCodeMatch
    ? 'Code entered'
    : null;

  return (
                /* Live Room Spotlight */
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    {room.listenerCount > 0 ? (
                      <span className="text-[12px] font-medium text-[#B53024] dark:text-[#E55343] flex items-center gap-1.5 font-mono tabular-nums">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] animate-pulse" aria-hidden="true" />
                        {room.listenerCount} listening
                      </span>
                    ) : (
                      <span className="text-[12px] font-medium text-[#B53024] dark:text-[#E55343] flex items-center gap-1.5 font-mono">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343]" aria-hidden="true" />
                        Live
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EAE5DC] dark:bg-[#1D1B18] text-[#181512] dark:text-[#F5F2EB] border border-black/[0.08] dark:border-white/[0.10]">
                      {room.vibeTag || 'Live Room'}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    {/* Prominent 96px Vinyl Sleeve Preview */}
                    <div className="relative w-24 h-24 shrink-0 mr-1">
                      <div className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-20 h-20 rounded-full vinyl-grooves border border-black/20 dark:border-white/20 flex items-center justify-center shadow-[0_12px_28px_rgba(0,0,0,0.55)] group-hover:translate-x-2.5 group-hover:rotate-12 transition-transform duration-300">
                        <div className="w-7 h-7 rounded-full ring-1 ring-black/15 dark:ring-white/20 bg-[#181624] flex items-center justify-center">
                          <div className="w-1.5 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-900 ring-1 ring-black/25 dark:ring-white/30" />
                        </div>
                      </div>
                      <TrackArtwork
                        src={coverUrl}
                        alt={formatRoomTitle(room.title, room.slug, room.id)}
                        size={96}
                        priority
                        className="relative w-24 h-24"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="font-syne font-bold text-lg text-[var(--text-primary)] truncate leading-snug">
                        {formatRoomTitle(room.title, room.slug, room.id)}
                      </h3>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 truncate">
                        Hosted by {room.host?.name || 'Curator'}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-[#52525B] dark:text-zinc-300/85 mt-1.5">
                        {room.listenerCount > 0 ? `${room.listenerCount} active listeners` : 'Open session'}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/room/${room.slug}`}
                    onPointerMove={(e) => setTuneInPull(computeMagneticPull(e))}
                    onPointerLeave={() => setTuneInPull({ x: 0, y: 0 })}
                    onPointerCancel={() => setTuneInPull({ x: 0, y: 0 })}
                    onPointerDown={() => setTuneInPull({ x: 0, y: 0 })}
                    style={
                      tuneInPull.x !== 0 || tuneInPull.y !== 0
                        ? { transform: `translate3d(${tuneInPull.x}px, ${tuneInPull.y}px, 0)` }
                        : undefined
                    }
                    className={`${
                      currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug)
                        ? 'btn-nocturne-glass border-emerald-500/40'
                        : 'btn-nocturne-primary'
                    } w-full h-10 rounded-xl transition-all font-medium text-xs sm:text-sm flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60`}
                  >
                    {currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug) ? (
                      <>
                        <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                          <span className="w-[2px] h-2 bg-emerald-400 rounded-full animate-pulse" />
                          <span className="w-[2px] h-3 bg-emerald-400 rounded-full animate-pulse [animation-delay:150ms]" />
                          <span className="w-[2px] h-1.5 bg-emerald-400 rounded-full animate-pulse [animation-delay:300ms]" />
                        </span>
                        <span>{isHost ? 'Hosting (Return)' : 'In room (Return)'}</span>
                      </>
                    ) : (
                      <span>{room.listenerCount > 0 ? 'Join Session →' : 'Tune In →'}</span>
                    )}
                  </Link>
                </div>
              );
            })() : (
              /* Featured Mix Hero Slot (wide 16:9 archival artwork when 0 active live rooms) */
              <div className="group flex flex-col gap-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-medium text-[#625C54] dark:text-[#968F86] font-mono tabular-nums">
                    {defaultTape.catalogNumber}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EAE5DC] dark:bg-[#1D1B18] text-[#181512] dark:text-[#F5F2EB] border border-black/[0.08] dark:border-white/[0.10]">
                    {defaultTape.mood}
                  </span>
                </div>

                <div className="w-full aspect-[16/9] rounded-[10px] overflow-hidden bg-[#EAE5DC] dark:bg-[#1D1B18] ring-1 ring-inset ring-black/[0.08] dark:ring-white/[0.08]">
                  <TrackArtwork
                    src={defaultTape.coverImage}
                    alt={defaultTape.title}
                    aspect="video"
                    priority
                    knownAspect={defaultTape.coverAspect}
                    className="w-full h-full !rounded-none !ring-0 !shadow-none transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>

                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-syne font-bold text-xl text-[#181512] dark:text-[#F5F2EB] tracking-[-0.02em] truncate leading-snug">
                      {defaultTape.title}
                    </h3>
                    <p className="text-xs font-mono tabular-nums text-[#625C54] dark:text-[#968F86] mt-0.5">
                      12 tracks, {defaultTape.totalDurationLabel?.match(/\d+m/)?.[0] || '55m'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleLaunchTape}
                  disabled={isLaunching || isCreatingRoom}
                  onPointerMove={(e) => setTuneInPull(computeMagneticPull(e))}
                  onPointerLeave={() => setTuneInPull({ x: 0, y: 0 })}
                  onPointerCancel={() => setTuneInPull({ x: 0, y: 0 })}
                  onPointerDown={() => setTuneInPull({ x: 0, y: 0 })}
                  style={
                    tuneInPull.x !== 0 || tuneInPull.y !== 0
                      ? { transform: `translate3d(${tuneInPull.x}px, ${tuneInPull.y}px, 0)` }
                      : undefined
                  }
                  className="btn-nocturne-primary w-full h-10 rounded-[10px] font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCFBF8] dark:focus-visible:ring-offset-[#141311]"
                >
                  {isLaunching || isCreatingRoom ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                      <span>Launching...</span>
                    </>
                  ) : (
                    <span>Tune In</span>
                  )}
                </button>
                {launchError && (
                  <p role="alert" className="text-xs text-rose-700 dark:text-rose-300 text-center">
                    {launchError}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
