import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { formatRoomTitle } from '@/lib/utils';
import { Disc, Loader2, ArrowRight } from 'lucide-react';
import { NocturneCoverFallback } from '@/components/rooms/NocturneCoverFallback';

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
  if (slug.includes('ishq') || slug.includes('bollywood') || slug.includes('tokyo-afterhours')) {
    return 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg';
  }
  if (slug.includes('toote') || slug.includes('rain') || slug.includes('reykjavik')) {
    return 'https://i.ytimg.com/vi/4y33h81phKU/hqdefault.jpg';
  }
  if (slug.includes('desi') || slug.includes('party') || slug.includes('berlin-dub')) {
    return 'https://i.ytimg.com/vi/V-_O7nl0Ii0/hqdefault.jpg';
  }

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
    ? '✓ Room link detected'
    : isValidRoomCodeMatch
    ? '✓ Ready to join'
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
          <p className="mt-2.5 md:mt-3 text-[13px] sm:text-base text-zinc-600 dark:text-zinc-300 max-w-xl leading-relaxed">
            Start a room, paste any YouTube link or playlist into the queue, and everyone hears the exact same second.
          </p>

          {/* Action Row: Stack full-width on mobile (< sm), inline on desktop */}
          <div className="mt-4 md:mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
            {/* Primary Rose-Glass Button (Desktop-only fine-pointer magnetism) */}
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
              className="btn-nocturne-primary min-h-[48px] md:min-h-0 md:h-11 px-6 w-full sm:w-auto rounded-xl font-semibold text-sm inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
            >
              <span aria-hidden="true" className="btn-nocturne-sheen" />
              <span className="relative z-10">Start a Room</span>
            </button>

            {/* Recessed Inline Join Capsule */}
            <form
              onSubmit={handleJoinSubmit}
              className="h-12 md:h-11 w-full sm:flex-1 sm:max-w-md rounded-xl bg-white dark:bg-white/[0.04] border border-black/[0.14] dark:border-white/10 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 focus-within:border-[#141416] focus-within:ring-2 focus-within:ring-black/[0.06] dark:focus-within:border-[#F43F5E]/55 dark:focus-within:ring-[#F43F5E]/20 p-1.5 pl-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value)}
                placeholder="Paste room link or code (e.g. a8f92c)"
                className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] p-0"
              />
              {joinRecognitionBadge && (
                <span className="nocturne-icon-swap hidden min-[400px]:inline-flex shrink-0 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 whitespace-nowrap">
                  {joinRecognitionBadge}
                </span>
              )}
              <button
                type="submit"
                className={`btn-nocturne-glass min-h-[40px] sm:min-h-0 sm:h-8 px-4 rounded-xl text-xs font-medium shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
                  joinInput.trim() ? '!border-[#F43F5E]/50' : ''
                }`}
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
                className="text-xs font-medium text-[#8B5CF6] hover:underline inline-flex items-center gap-1"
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
    ? '✓ Room link detected'
    : isValidRoomCodeMatch
    ? '✓ Ready to join'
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
                  <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-[#181624] ring-1 ring-inset ring-black/10 dark:border dark:border-white/10 shadow-sm shrink-0">
                    {coverUrl ? (
                      <img src={coverUrl} alt={formatRoomTitle(room.title, room.slug, room.id)} className="w-full h-full object-cover scale-[1.25]" />
                    ) : (
                      <NocturneCoverFallback mood={room.vibeTag} iconClassName="w-6 h-6 text-rose-200/85" />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#10B981]">
                      {room.listenerCount > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse shrink-0" />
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
                className="rounded-2xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 shadow-sm p-3 flex items-center gap-3 active:scale-[0.99] transition-transform cursor-pointer"
              >
                <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-[#181624] ring-1 ring-inset ring-black/10 dark:border dark:border-white/10 shadow-sm shrink-0">
                  <img
                    src={defaultTape.tracks[0]?.thumbnailUrl || 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg'}
                    alt={defaultTape.title}
                    className="w-full h-full object-cover scale-[1.25]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#8B5CF6]">
                    <Disc className="w-3 h-3 shrink-0" />
                    <span>Starter mix, {defaultTape.mood}</span>
                  </div>
                  <h3 className="font-syne font-bold text-sm text-[var(--text-primary)] truncate mt-0.5">
                    {defaultTape.title}
                  </h3>
                  <p className="text-[11px] font-mono tabular-nums text-[#52525B] dark:text-zinc-300/85 truncate">
                    12 tracks, {defaultTape.totalDurationLabel?.match(/\d+m/)?.[0] || '55m'}
                  </p>
                </div>
                <span className="bg-black/[0.06] hover:bg-black/[0.1] border border-black/10 text-[#111115] dark:bg-white/10 dark:hover:bg-white/15 dark:border-white/15 dark:text-white h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors">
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
            className="nocturne-spotlight-card nocturne-card-enter group w-full rounded-xl bg-[var(--bg-panel)] border border-black/[0.08] hover:border-black/[0.16] dark:border-white/10 dark:hover:border-white/20 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_6px_16px_-8px_rgba(0,0,0,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_12px_32px_rgba(0,0,0,0.4)] p-5 transition-all"
          >
            {isMounted && spotlightRoom ? (() => {
              const room = spotlightRoom;
              const coverUrl = getLiveRoomCover(room);

              const trimmedJoin = joinInput.trim();
  const hasRoomLinkMatch = /\/room\/[a-z0-9_-]{3,}/i.test(trimmedJoin);
  const isValidRoomCodeMatch = /^[a-z0-9][a-z0-9_-]{3,}$/i.test(trimmedJoin);
  const joinRecognitionBadge = hasRoomLinkMatch
    ? '✓ Room link detected'
    : isValidRoomCodeMatch
    ? '✓ Ready to join'
    : null;

  return (
                /* Live Room Spotlight */
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    {room.listenerCount > 0 ? (
                      <span className="text-[11px] font-medium text-[#10B981] flex items-center gap-1.5 font-mono">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
                        {room.listenerCount} listening
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-rose-500 dark:text-rose-400 flex items-center gap-1.5 font-mono">
                        Live room
                      </span>
                    )}
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-black/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-[#9B96A9]">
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
                      <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-[#181624] border border-black/10 dark:border-white/10 shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
                        {coverUrl ? (
                          <img
                            src={coverUrl}
                            alt={formatRoomTitle(room.title, room.slug, room.id)}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                              if (e.currentTarget.nextElementSibling) {
                                (e.currentTarget.nextElementSibling as HTMLElement).style.display = 'block';
                              }
                            }}
                            className="w-full h-full object-cover scale-[1.35]"
                          />
                        ) : null}
                        <div
                          style={{ display: coverUrl ? 'none' : 'flex' }}
                          className="w-full h-full items-center justify-center"
                        >
                          <NocturneCoverFallback mood={room.vibeTag} iconClassName="w-8 h-8 text-rose-200/85" />
                        </div>
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
                      </div>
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
              /* Starter Tape #1 Spotlight (when 0 active live rooms) */
              <div className="group flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#8B5CF6] flex items-center gap-1.5 font-mono">
                    <Disc className="w-3.5 h-3.5 shrink-0" />
                    Starter mix
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-black/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-[#9B96A9]">
                    {defaultTape.mood}
                  </span>
                </div>

                <div className="flex items-center gap-3 pr-1">
                  <VinylSlipcover
                    coverUrl={defaultTape.tracks[0]?.thumbnailUrl || 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg'}
                    title={defaultTape.title}
                    mood={defaultTape.mood}
                    sizeClass="w-24 h-24"
                  />

                  <div className="flex-1 min-w-0">
                    <h3 className="font-syne font-bold text-lg text-[var(--text-primary)] truncate leading-snug">
                      {defaultTape.title}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 line-clamp-2">
                      {defaultTape.subtitle}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#52525B] dark:text-zinc-300/85 mt-1.5">
                      12 tracks, {defaultTape.totalDurationLabel?.match(/\d+m/)?.[0] || '55m'}
                    </p>
                  </div>
                </div>

                {/* Quiet editorial track preview */}
                <p className="text-xs text-zinc-600 dark:text-zinc-300/90 line-clamp-1 leading-relaxed">
                  {defaultTape.tracks.slice(0, 3).map((t) => `${t.title} (${t.artist})`).join('  /  ')}
                </p>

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
                  className="btn-nocturne-primary w-full h-10 rounded-xl font-medium text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
                >
                  <span aria-hidden="true" className="btn-nocturne-sheen" />
                  {isLaunching || isCreatingRoom ? (
                    <>
                      <Loader2 className="relative z-10 w-3.5 h-3.5 animate-spin text-current" />
                      <span className="relative z-10">Launching...</span>
                    </>
                  ) : (
                    <span className="relative z-10">Tune In →</span>
                  )}
                </button>
                {launchError && (
                  <p role="alert" className="text-xs text-rose-400 text-center">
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
