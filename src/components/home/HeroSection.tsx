import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AnimatePresence, motion } from 'framer-motion';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { PlayingEqualizer } from '@/components/shared/PlayingEqualizer';
import { formatRoomTitle } from '@/lib/utils';
import { extractRoomCode } from '@/lib/roomCode';
import { Disc, Loader2, X } from 'lucide-react';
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
  const [joinError, setJoinError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [startRoomPull, setStartRoomPull] = useState({ x: 0, y: 0 });
  const [tuneInPull, setTuneInPull] = useState({ x: 0, y: 0 });

  const triggerShake = () => {
    setIsShaking(false);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    requestAnimationFrame(() => {
      setIsShaking(true);
      shakeTimerRef.current = setTimeout(() => setIsShaking(false), 300);
    });
  };

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    };
  }, []);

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
    const slug = extractRoomCode(joinInput);
    if (!slug) {
      setJoinError('Enter a valid NOCTURNE room code or invite link.');
      triggerShake();
      return;
    }
    setJoinError(null);
    void router.push(`/room/${encodeURIComponent(slug)}`);
  };

  const handleJoinPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted || !pasted.trim()) return;
    const extracted = extractRoomCode(pasted);
    e.preventDefault();
    if (extracted) {
      setJoinInput(extracted);
      setJoinError(null);
    } else {
      setJoinError('Invalid room link or code.');
      triggerShake();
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
  const extractedPreviewSlug = extractRoomCode(trimmedJoin);
  const hasRoomLinkMatch = Boolean(extractedPreviewSlug) && /\/room\//i.test(trimmedJoin);
  const isValidRoomCodeMatch = Boolean(extractedPreviewSlug) && extractedPreviewSlug.length >= 4 && !hasRoomLinkMatch;
  const joinRecognitionBadge = hasRoomLinkMatch
    ? 'Invite link detected'
    : isValidRoomCodeMatch
    ? 'Code entered'
    : null;

  const spotlightCover = spotlightRoom ? getLiveRoomCover(spotlightRoom) : defaultTape.coverImage;
  const spotlightCurrent = (spotlightRoom as any)?.currentTrack;
  const spotlightTrackLine = spotlightRoom
    ? spotlightCurrent?.title
      ? `${spotlightCurrent.title}${spotlightCurrent.artist ? ` · ${spotlightCurrent.artist}` : ''}`
      : `Hosted by ${spotlightRoom.host?.name || 'Curator'}`
    : `${defaultTape.tracks[0]?.title || defaultTape.subtitle} · ${defaultTape.tracks[0]?.artist || defaultTape.mood}`;

  return (
    <section className="w-full max-w-[1280px] min-w-0 mx-auto px-4 sm:px-6 pt-3 pb-4 md:pt-8 md:pb-12 overflow-x-clip">
      {/* Mobile (< md): Music-First ON AIR NOW Spotlight Card (Zero bulky hero / duplicate CTA) */}
      <div className="md:hidden w-full min-w-0">
        <h1 className="sr-only">NOCTURNE Live Listening Rooms</h1>
        <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#5C564E] dark:text-[#8E8E93] mb-2.5">
          ON AIR NOW
        </p>

        <div className="rounded-[22px] overflow-hidden bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#27272A] shadow-sm dark:shadow-[inset_0_1px_0_#3F3F46]">
          <div className="relative w-full aspect-[16/10] bg-[#EAE5DC] dark:bg-[#060607] overflow-hidden">
            {spotlightCover ? (
              <TrackArtwork
                src={spotlightCover}
                alt={spotlightRoom ? formatRoomTitle(spotlightRoom.title, spotlightRoom.slug, spotlightRoom.id) : defaultTape.title}
                aspect="video"
                priority
                knownAspect={!spotlightRoom ? defaultTape.coverAspect : undefined}
                className="w-full h-full !rounded-none !ring-0 !shadow-none"
              />
            ) : (
              <NocturneCoverFallback
                mood={spotlightRoom?.vibeTag || defaultTape.mood}
              />
            )}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#FCFBF8] via-[#FCFBF8]/30 to-transparent dark:from-[#0B0B0C] dark:via-[#0B0B0C]/35 dark:to-transparent"
            />

            <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 dark:bg-black/65 backdrop-blur-md border border-black/10 dark:border-white/15 text-[11px] font-mono font-medium nocturne-tabular text-[#141312] dark:text-[#F5F5F4]">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  spotlightRoom
                    ? 'bg-[#B53024] dark:bg-[#E55343] nocturne-live-pulse'
                    : 'bg-[#5C564E] dark:bg-[#A1A1AA]'
                }`}
              />
              <span>
                {spotlightRoom ? `LIVE · ${spotlightRoom.listenerCount}` : 'CURATED · READY'}
              </span>
            </div>
          </div>

          <div className="px-4 pb-4 pt-1.5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-syne font-bold text-[18px] tracking-[-0.02em] text-[#141312] dark:text-[#F5F5F4] truncate leading-tight">
                {spotlightRoom
                  ? formatRoomTitle(spotlightRoom.title, spotlightRoom.slug, spotlightRoom.id)
                  : defaultTape.title}
              </h2>
              <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#5C564E] dark:text-[#A1A1AA] min-w-0">
                <PlayingEqualizer isPlaying={Boolean(spotlightRoom)} />
                <span className="truncate">{spotlightTrackLine}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={!spotlightRoom && (isLaunching || isCreatingRoom)}
              onClick={() => {
                if (spotlightRoom) {
                  void router.push(`/room/${spotlightRoom.slug}`);
                } else {
                  void handleLaunchTape();
                }
              }}
              className="rounded-full min-h-[38px] px-4 bg-[#EAE5DC] dark:bg-[#1C1C1F] border border-black/[0.10] dark:border-[#3F3F46] text-[13px] font-semibold text-[#141312] dark:text-[#F5F5F4] inline-flex items-center justify-center gap-1.5 shrink-0 active:scale-95 transition-transform disabled:opacity-50"
            >
              {!spotlightRoom && (isLaunching || isCreatingRoom) ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Opening</span>
                </>
              ) : (
                <span>Tune In</span>
              )}
            </button>
          </div>
        </div>
        {launchError && (
          <p role="alert" className="mt-2 text-xs text-[#B53024] dark:text-[#E55343] text-center">
            {launchError}
          </p>
        )}
      </div>

      {/* Desktop (>= md): Full Editorial Hero Preserved */}
      <div className="hidden md:flex flex-col lg:flex-row items-stretch gap-6 lg:gap-10 w-full min-w-0 max-w-full">
        {/* ============================================================== */}
        {/* Left Zone (lg:w-[58%] flex flex-col justify-center)            */}
        {/* ============================================================== */}
        <div className="w-full lg:w-[58%] flex flex-col justify-center min-w-0 max-w-full">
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
              className="btn-nocturne-primary nocturne-pressable min-h-[44px] md:min-h-0 md:h-10 px-5 w-full sm:w-auto rounded-[10px] font-medium text-sm inline-flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] active:shadow-[inset_0_2px_4px_rgba(0,0,0,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000] disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>Start a Room</span>
            </button>

            {/* Recessed Inline Join Capsule */}
            <div className="w-full sm:flex-1 sm:max-w-md">
              <form
                onSubmit={handleJoinSubmit}
                className={`min-h-[48px] h-[48px] md:min-h-0 md:h-10 w-full rounded-[10px] bg-[#FCFBF8] dark:bg-[#0A0A0B] border transition-colors duration-150 focus-within:ring-2 p-1 pl-3 flex items-center gap-1.5 ${
                  isShaking ? 'nocturne-error-shake' : ''
                } ${
                  joinError
                    ? 'border-[#B53024] dark:border-[#E55343] focus-within:border-[#B53024] dark:focus-within:border-[#E55343] focus-within:ring-[#B53024]/20 dark:focus-within:ring-[#E55343]/25'
                    : 'border-black/[0.11] dark:border-white/[0.10] focus-within:border-black/[0.25] dark:focus-within:border-white/[0.25] focus-within:ring-[#181512]/15 dark:focus-within:ring-[#F5F2EB]/20'
                }`}
              >
                <input
                  type="text"
                  value={joinInput}
                  onChange={(e) => {
                    setJoinInput(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  onPaste={handleJoinPaste}
                  placeholder="Room code or link"
                  aria-label="Room code or invite link"
                  aria-invalid={Boolean(joinError) || undefined}
                  className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-[16px] md:text-sm text-[#181512] dark:text-[#F5F2EB] placeholder:text-[#625C54] dark:placeholder:text-[#968F86] p-0"
                />
                <AnimatePresence initial={false}>
                  {joinInput.length > 0 && (
                    <motion.button
                      key="clear-room-code"
                      type="button"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
                      onClick={() => {
                        setJoinInput('');
                        setJoinError(null);
                      }}
                      aria-label="Clear room code"
                      className="nocturne-pressable min-w-[40px] min-h-[40px] md:min-w-[32px] md:min-h-[32px] w-10 h-10 md:w-8 md:h-8 rounded-lg inline-flex items-center justify-center text-[#625C54] dark:text-[#968F86] hover:text-[#181512] dark:hover:text-[#F5F2EB] shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </motion.button>
                  )}
                </AnimatePresence>
                {joinRecognitionBadge && (
                  <span className="nocturne-icon-swap hidden min-[400px]:inline-flex shrink-0 px-2 py-0.5 rounded-full text-[12px] font-mono font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-700/20 dark:border-emerald-400/25 whitespace-nowrap">
                    {joinRecognitionBadge}
                  </span>
                )}
                <button
                  type="submit"
                  className="nocturne-pressable btn-nocturne-glass min-h-[40px] h-10 sm:min-h-0 sm:h-8 px-3.5 rounded-[8px] text-[13px] font-medium shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB]"
                >
                  Join
                </button>
              </form>
              {joinError && (
                <p role="alert" className="mt-1.5 text-xs text-[#B53024] dark:text-[#E55343]">
                  {joinError}
                </p>
              )}
            </div>
          </div>

          {/* Active room resume link if user previously joined a room */}
          {isMounted && currentRoom?.slug && (
            <div className="mt-4 flex items-center gap-2">
              <span className="text-xs text-[var(--text-muted)]">Currently participating in:</span>
              <Link
                href={`/room/${currentRoom.slug}`}
                className="text-xs font-medium text-[#181512] dark:text-[#F5F2EB] underline underline-offset-2 decoration-black/30 dark:decoration-white/30 hover:opacity-80 inline-flex items-center"
              >
                <span>{formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug}</span>
              </Link>
            </div>
          )}

          {/* Compact Mobile Featured Mix Card (< lg) — locked 16:9 height prevents CLS */}
          <div className="lg:hidden mt-5 w-full min-w-0 max-w-full">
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
              className="nocturne-card-pressable nocturne-card-hover rounded-[20px] p-2 bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] dark:border-white/[0.10] shadow-sm overflow-hidden flex flex-col cursor-pointer"
            >
              <div className="w-full aspect-[16/9] rounded-[12px] overflow-hidden bg-[#EAE5DC] dark:bg-[#0A0A0B]">
                <TrackArtwork
                  src={defaultTape.coverImage}
                  alt={defaultTape.title}
                  aspect="video"
                  priority
                  knownAspect={defaultTape.coverAspect}
                  className="nocturne-card-artwork w-full h-full !rounded-none !ring-0 !shadow-none"
                />
              </div>
              <div className="p-2.5 pt-3 flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-[12px] font-mono tabular-nums text-[#625C54] dark:text-[#968F86]">
                    <span>{defaultTape.catalogNumber}</span>
                    <span className="font-sans font-medium text-[#181512] dark:text-[#F5F2EB]">{defaultTape.mood}</span>
                  </div>
                  <h2 className="font-syne font-bold text-base text-[var(--text-primary)] truncate mt-0.5">
                    {defaultTape.title}
                  </h2>
                  <p className="cursor-default text-[11px] font-mono tabular-nums text-[#52525B] dark:text-zinc-300/85 truncate">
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
            {launchError && (
              <p role="alert" className="mt-2 text-xs text-rose-400 text-center">
                {launchError}
              </p>
            )}
          </div>
        </div>

        {/* ============================================================== */}
        {/* Right Zone (lg:w-[42%]) — Featured Mix Hero Slot (locked 16:9) */}
        {/* ============================================================== */}
        <div className="hidden lg:flex lg:w-[42%] items-center min-w-0">
          <div
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return;
              const rect = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--mouse-x', `${Math.round(e.clientX - rect.left)}px`);
              e.currentTarget.style.setProperty('--mouse-y', `${Math.round(e.clientY - rect.top)}px`);
            }}
            className="nocturne-spotlight-card nocturne-card-pressable nocturne-card-hover group w-full rounded-[24px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] hover:border-black/[0.22] dark:border-white/[0.10] dark:hover:border-white/[0.20] shadow-[0_1px_2px_rgba(24,21,18,0.05)] dark:shadow-none p-4 transition-colors duration-150"
          >
            {/* Featured Mix Hero Slot (wide 16:9 archival artwork) */}
            <div className="group flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[#625C54] dark:text-[#968F86] font-mono tabular-nums">
                  {defaultTape.catalogNumber}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EAE5DC] dark:bg-[#0A0A0B] text-[#181512] dark:text-[#F5F2EB] border border-black/[0.08] dark:border-white/[0.10]">
                  {defaultTape.mood}
                </span>
              </div>

              <div className="w-full aspect-[16/9] rounded-[8px] overflow-hidden bg-[#EAE5DC] dark:bg-[#0A0A0B] ring-1 ring-inset ring-black/[0.08] dark:ring-white/[0.08]">
                <TrackArtwork
                  src={defaultTape.coverImage}
                  alt={defaultTape.title}
                  aspect="video"
                  priority
                  knownAspect={defaultTape.coverAspect}
                  className="nocturne-card-artwork w-full h-full !rounded-none !ring-0 !shadow-none"
                />
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="font-syne font-bold text-xl text-[#181512] dark:text-[#F5F2EB] tracking-[-0.02em] truncate leading-snug">
                    {defaultTape.title}
                  </h2>
                  <p className="cursor-default text-xs font-mono tabular-nums text-[#625C54] dark:text-[#968F86] mt-0.5">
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
          </div>
        </div>
      </div>
    </section>
  );
};
