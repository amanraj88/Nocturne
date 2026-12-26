import React, { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape, TapeMood } from '@/data/starterTapes';
import { formatRoomTitle, getAppOrigin } from '@/lib/utils';
import { extractRoomCode } from '@/lib/roomCode';
import { playClick } from '@/lib/tactileAudio';
import { Search, RefreshCw, AlertCircle, Link as LinkIcon, Check, Trash2, X } from 'lucide-react';
import { LandingFooter } from '@/components/home/LandingFooter';
import { RoomIndexRow } from '@/components/rooms/RoomIndexRow';
import { SlidingNumber } from '@/components/ui/tactile/SlidingNumber';
import { ElasticLine } from '@/components/ui/tactile/ElasticLine';
import { VinylSleeveCard } from '@/components/ui/tactile/VinylSleeveCard';

const MOOD_FILTERS: Array<'All' | TapeMood> = [
  'All',
  'Romantic',
  'Sad',
  'Party',
  'Study',
  'English',
];

interface RoomTrackSnapshot {
  title?: string;
  artist?: string;
  thumbnailUrl?: string;
  albumArt?: string;
  youtubeId?: string;
}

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

  const roomWithTrack = room as Room & { currentTrack?: RoomTrackSnapshot; queue?: RoomTrackSnapshot[] };
  const current = roomWithTrack.currentTrack;
  if (current?.thumbnailUrl) return current.thumbnailUrl;
  if (current?.albumArt) return current.albumArt;
  if (current?.youtubeId) return `https://i.ytimg.com/vi/${current.youtubeId}/hqdefault.jpg`;

  const firstQueue = roomWithTrack.queue?.[0];
  if (firstQueue?.thumbnailUrl) return firstQueue.thumbnailUrl;
  if (firstQueue?.albumArt) return firstQueue.albumArt;
  if (firstQueue?.youtubeId) return `https://i.ytimg.com/vi/${firstQueue.youtubeId}/hqdefault.jpg`;

  return null;
};

const getLiveRoomTrackLine = (room: Room): { text: string; isEmpty: boolean } => {
  const roomWithTrack = room as Room & { currentTrack?: RoomTrackSnapshot };
  const current = roomWithTrack.currentTrack;
  if (current?.title) {
    return {
      text: current.artist ? `${current.title} — ${current.artist}` : current.title,
      isEmpty: false,
    };
  }
  return {
    text: 'Waiting for first track',
    isEmpty: true,
  };
};

const formatRelativeTime = (isoDate?: string): string => {
  if (!isoDate) return 'Saved';
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return 'Saved';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
};

export default function RoomsPage() {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const {
    rooms,
    isDirectoryLoading,
    refreshDirectoryRooms,
    setIsCreateRoomOpen,
    launchStarterTape,
    savedRooms,
    refreshSavedRooms,
    unsaveRoom,
    savedPlaylists,
    deleteSavedPlaylist,
    launchSavedPlaylistRoom,
    isCreatingRoom,
    currentRoom,
    currentTrack,
    isHost,
    authUid,
    clientId,
  } = useLounge();

  const hasMiniPlayer = Boolean(
    currentRoom?.id && currentRoom?.slug && currentTrack && router.pathname !== '/room/[id]'
  );

  const [error, setError] = useState<string | null>(null);
  const loading = isDirectoryLoading && rooms.length === 0;
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'discover' | 'my'>('discover');
  const [activeMood, setActiveMood] = useState<'All' | TapeMood>('All');
  const [launchingTapeId, setLaunchingTapeId] = useState<string | null>(null);
  const [launchingPlaylistId, setLaunchingPlaylistId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.tab === 'my' || router.query.tab === 'my-rooms') {
      setActiveTab('my');
    } else {
      setActiveTab('discover');
    }
  }, [router.isReady, router.query.tab]);

  const switchTab = (nextTab: 'discover' | 'my') => {
    playClick();
    setActiveTab(nextTab);
    const targetUrl = nextTab === 'my' ? '/rooms?tab=my' : '/rooms';
    void router.replace(targetUrl, undefined, { shallow: true });
  };

  const handleCopySavedRoomLink = async (slug: string) => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/room/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // clipboard fallback ignored
    }
    setCopiedSlug(slug);
    setTimeout(() => {
      setCopiedSlug((prev) => (prev === slug ? null : prev));
    }, 2000);
  };

  const handleLaunchSavedSetlist = async (playlistId: string) => {
    if (launchingPlaylistId || launchingTapeId || isCreatingRoom) return;
    setLaunchError(null);
    setLaunchingPlaylistId(playlistId);
    try {
      const room = await launchSavedPlaylistRoom(playlistId);
      if (room?.slug) {
        void router.push(`/room/${room.slug}`);
      } else {
        setLaunchError('Could not launch this saved setlist.');
      }
    } catch (err: unknown) {
      setLaunchError(err instanceof Error ? err.message : 'Could not launch this saved setlist.');
    } finally {
      setLaunchingPlaylistId(null);
    }
  };

  const fetchRooms = async () => {
    setError(null);
    try {
      await refreshDirectoryRooms();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error connecting to room directory.');
    }
  };

  const activeUserRooms = rooms.filter((r) => !r.isFeatured && r.id && !r.isPrivate && r.isPublic !== false);
  const totalListeners = activeUserRooms.reduce(
    (sum, r) => sum + (Number.isFinite(r.listenerCount) ? r.listenerCount : 0),
    0
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredSavedRooms = savedRooms.filter((entry) => {
    if (activeMood !== 'All') {
      const cat = activeMood.toLowerCase();
      const matchesMood =
        (entry.mood || '').toLowerCase() === cat ||
        (entry.vibeTag || '').toLowerCase().includes(cat) ||
        entry.title.toLowerCase().includes(cat);
      if (!matchesMood) return false;
    }
    if (!normalizedSearch) return true;
    return (
      entry.title.toLowerCase().includes(normalizedSearch) ||
      (entry.mood || '').toLowerCase().includes(normalizedSearch) ||
      (entry.vibeTag || '').toLowerCase().includes(normalizedSearch) ||
      entry.slug.toLowerCase().includes(normalizedSearch)
    );
  });

  const filteredRooms = activeUserRooms.filter((room) => {
    if (activeTab === 'my') return false;
    if (activeMood !== 'All') {
      const cat = activeMood.toLowerCase();
      const matchesCategory =
        room.vibeTag?.toLowerCase().includes(cat) ||
        room.title?.toLowerCase().includes(cat) ||
        room.description?.toLowerCase().includes(cat);
      if (!matchesCategory) return false;
    }
    if (!normalizedSearch) return true;
    return (
      room.title?.toLowerCase().includes(normalizedSearch) ||
      room.vibeTag?.toLowerCase().includes(normalizedSearch) ||
      room.description?.toLowerCase().includes(normalizedSearch) ||
      room.host?.name?.toLowerCase().includes(normalizedSearch) ||
      room.slug?.toLowerCase().includes(normalizedSearch)
    );
  });

  const filteredTapes = STARTER_TAPES.filter((tape) => {
    if (activeTab === 'my') return false;
    const isAlreadyLive = activeUserRooms.some(
      (r) => r.title?.trim().toLowerCase() === tape.title.trim().toLowerCase()
    );
    if (isAlreadyLive) return false;

    if (activeMood !== 'All' && tape.mood !== activeMood) {
      return false;
    }
    if (!normalizedSearch) return true;
    return (
      tape.title.toLowerCase().includes(normalizedSearch) ||
      tape.subtitle.toLowerCase().includes(normalizedSearch) ||
      tape.mood.toLowerCase().includes(normalizedSearch) ||
      tape.tracks.some(
        (t) =>
          t.title.toLowerCase().includes(normalizedSearch) ||
          t.artist.toLowerCase().includes(normalizedSearch)
      )
    );
  });

  const visibleSavedSetlists = (savedPlaylists || []).filter((pl) => {
    if (!pl.tracks || pl.tracks.length === 0) return false;
    if (!normalizedSearch) return true;
    return pl.name.toLowerCase().includes(normalizedSearch);
  });

  const directJoinSlug = searchQuery.trim() ? extractRoomCode(searchQuery.trim()) : '';
  const showDirectCodeJoin = Boolean(
    directJoinSlug &&
      (/\s/.test(searchQuery.trim()) === false) &&
      (searchQuery.includes('/room/') ||
        /^[a-z0-9]+-[a-z0-9-]+$/i.test(searchQuery.trim()) ||
        (filteredRooms.length === 0 && filteredTapes.length === 0 && filteredSavedRooms.length === 0))
  );

  const handleLaunchTape = async (tape: StarterTape) => {
    if (launchingTapeId || launchingPlaylistId || isCreatingRoom) return;
    setLaunchingTapeId(tape.id);
    setLaunchError(null);
    try {
      const room = await launchStarterTape(tape);
      if (room?.slug) {
        void router.push(`/room/${room.slug}?mood=${encodeURIComponent(tape.mood)}`);
      }
    } catch (err: unknown) {
      console.error('Failed to launch starter tape:', err);
      setLaunchError(err instanceof Error ? err.message : 'Could not launch this room. Please try again.');
    } finally {
      setLaunchingTapeId(null);
    }
  };

  const resetFilters = () => {
    playClick();
    setSearchQuery('');
    setActiveMood('All');
  };

  const fallbackCurrentRoom =
    currentRoom?.id &&
    currentRoom?.slug &&
    !filteredSavedRooms.some((e) => e.id === currentRoom.id || e.slug === currentRoom.slug) &&
    (!normalizedSearch ||
      (currentRoom.title || '').toLowerCase().includes(normalizedSearch) ||
      currentRoom.slug.toLowerCase().includes(normalizedSearch))
      ? {
          id: currentRoom.id,
          slug: currentRoom.slug,
          title: currentRoom.title || currentRoom.slug,
          isPublic: currentRoom.isPublic !== false && !currentRoom.isPrivate,
          trackCount: currentRoom.trackCount || 1,
          coverUrl: getLiveRoomCover(currentRoom),
          listenerCount: currentRoom.listenerCount || 1,
          mood: currentRoom.mood || currentRoom.vibeTag,
        }
      : null;

  const renderSavedSetlistsSection = () => {
    if (visibleSavedSetlists.length === 0) return null;
    return (
      <section aria-labelledby="saved-setlists-heading" className="mt-12">
        <div className="flex items-baseline justify-between gap-4 pb-2.5 border-b border-[var(--kissa-hairline)]">
          <h2
            id="saved-setlists-heading"
            className="font-sans text-[13px] font-medium text-[var(--kissa-muted)]"
          >
            My saved setlists
          </h2>
          <span className="font-mono text-[12px] tabular-nums text-[var(--kissa-muted)]">
            {visibleSavedSetlists.length} {visibleSavedSetlists.length === 1 ? 'setlist' : 'setlists'}
          </span>
        </div>

        <div className="group/list divide-y divide-[var(--kissa-hairline)] border-b border-[var(--kissa-hairline)]">
          {visibleSavedSetlists.map((pl) => {
            const isLaunchingThis = launchingPlaylistId === pl.id;
            return (
              <RoomIndexRow
                key={pl.id}
                title={pl.name}
                subtitle={`${pl.sourceProvider} setlist`}
                trackLine={`${pl.trackCount} ${pl.trackCount === 1 ? 'track' : 'tracks'}`}
                coverUrl={pl.coverArt || null}
                rightMeta={`${pl.trackCount} tracks`}
                ctaLabel="Launch"
                isLoading={isLaunchingThis}
                disabled={Boolean(launchingPlaylistId) || Boolean(launchingTapeId) || isCreatingRoom}
                onSelect={() => {
                  playClick();
                  void handleLaunchSavedSetlist(pl.id);
                }}
                secondaryActions={
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playClick();
                      deleteSavedPlaylist(pl.id);
                    }}
                    className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[#DF4A38] hover:bg-[var(--kissa-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
                    title="Delete setlist"
                    aria-label={`Delete ${pl.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                }
              />
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <>
      <Head>
        <title>Listening rooms | nocturne</title>
        <meta
          name="description"
          content="Explore open listening rooms, return to your saved rooms, or start a curated session."
        />
        <meta property="og:title" content="Listening rooms | nocturne" />
        <meta
          property="og:description"
          content="Explore open listening rooms, return to your saved rooms, or start a curated session."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${getAppOrigin()}/rooms`} />
        <meta name="twitter:card" content="summary" />
      </Head>

      <div
        className={`nocturne-kissa-stage relative w-full min-h-[100dvh] flex flex-col justify-between overflow-x-clip ${
          hasMiniPlayer
            ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        } md:pb-0`}
      >
        <div aria-hidden="true" className="nocturne-grain" />

        <div className="flex-1 w-full max-w-[1160px] mx-auto px-5 sm:px-8 pt-8 sm:pt-12 pb-16">
          {/* 1. Editorial Page Header + Recessed Search/Join Console */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6">
            <div className="min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-serif font-normal text-3xl sm:text-4xl tracking-[-0.02em] text-[var(--kissa-ink)] leading-tight">
                  {activeTab === 'my' ? 'My rooms' : 'Listening rooms'}
                </h1>
                <span className="inline-flex items-center gap-2 text-[12.5px] font-mono tabular-nums text-[var(--kissa-muted)] shrink-0">
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeUserRooms.length > 0 ? 'bg-[#DF4A38]' : 'bg-[#6E675E]/50 dark:bg-[#9E978E]/50'
                    }`}
                  />
                  <span className="inline-flex items-center gap-1">
                    <SlidingNumber value={activeUserRooms.length} />
                    <span>open ·</span>
                    <SlidingNumber value={totalListeners} />
                    <span>listening</span>
                  </span>
                </span>
              </div>
              <h2 className="sr-only">Rooms directory</h2>
              <p className="mt-2 text-[14.5px] sm:text-[15px] text-[var(--kissa-muted)] max-w-xl leading-relaxed">
                {activeTab === 'my'
                  ? 'Reopen rooms you saved or return to a live session.'
                  : 'Drop into an open session or put a curated record on the platter.'}
              </p>
            </div>

            {/* Machined Recessed Search / Join Console + Refresh Button */}
            <div className="flex items-center gap-2 w-full lg:w-auto">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const codeSlug = extractRoomCode(searchQuery);
                  if (codeSlug && (searchQuery.includes('/room/') || (filteredRooms.length === 0 && filteredTapes.length === 0))) {
                    playClick();
                    void router.push(`/room/${encodeURIComponent(codeSlug)}`);
                  }
                }}
                className="nocturne-hw-well relative flex-1 lg:w-80 rounded-[6px] flex items-center"
              >
                <Search
                  className="w-3.5 h-3.5 text-[var(--kissa-muted)] ml-3 shrink-0 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search rooms or paste a code..."
                  aria-label="Search rooms or paste a code"
                  className="nocturne-kissa-input w-full h-10 md:h-9 px-2.5 bg-transparent border-0 text-[16px] md:text-[13.5px] text-[var(--kissa-ink)] placeholder:text-[var(--kissa-muted)] focus:outline-none focus:ring-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="min-h-[32px] min-w-[32px] w-8 h-8 mr-0.5 inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] rounded-[3px]"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </form>

              {showDirectCodeJoin && (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    void router.push(`/room/${encodeURIComponent(directJoinSlug)}`);
                  }}
                  className="nocturne-hw-key-vermilion h-10 md:h-9 px-3.5 rounded-[4px] text-[13px] font-medium whitespace-nowrap shrink-0"
                >
                  Join →
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  playClick();
                  void fetchRooms();
                  void refreshSavedRooms();
                }}
                disabled={loading}
                aria-label="Refresh directory"
                title="Refresh directory"
                className="nocturne-hw-btn min-h-[40px] min-w-[40px] h-10 w-10 md:min-h-0 md:min-w-0 md:h-9 md:w-9 rounded-[4px] inline-flex items-center justify-center shrink-0 disabled:opacity-45"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 2. Control Strip: Borderless Tabs (Left) + Hardware Mood Keys (Right) */}
          <div className="border-b border-[var(--kissa-hairline)] pb-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div role="tablist" aria-label="Directory views" className="flex items-center gap-6 shrink-0">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'discover'}
                onClick={() => switchTab('discover')}
                className={`relative pb-3.5 -mb-[15px] text-[14px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px] ${
                  activeTab === 'discover'
                    ? 'text-[var(--kissa-ink)]'
                    : 'text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)]'
                }`}
              >
                <span>Spinning now</span>
                {activeTab === 'discover' && (
                  <motion.span
                    layoutId="rooms-tab-underline"
                    transition={shouldReduceMotion ? { duration: 0.01 } : { duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#181512] dark:bg-[#EFECE4]"
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'my'}
                onClick={() => switchTab('my')}
                className={`relative pb-3.5 -mb-[15px] text-[14px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px] ${
                  activeTab === 'my'
                    ? 'text-[var(--kissa-ink)]'
                    : 'text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)]'
                }`}
              >
                <span>My rooms</span>
                {activeTab === 'my' && (
                  <motion.span
                    layoutId="rooms-tab-underline"
                    transition={shouldReduceMotion ? { duration: 0.01 } : { duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-[#181512] dark:bg-[#EFECE4]"
                  />
                )}
              </button>
            </div>

            {/* Hardware Mood Selector Keys (gliding Vermilion layoutId keycap) */}
            <div
              aria-label="Filter by mood"
              className="nocturne-scroll-fade flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 -mx-1"
            >
              {MOOD_FILTERS.map((mood) => {
                const isActive = activeMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => {
                      playClick();
                      setActiveMood(mood);
                    }}
                    className={`relative min-h-[34px] h-8 px-3 rounded-[4px] text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] ${
                      isActive ? 'text-[#FAF8F4]' : 'nocturne-hw-key'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="mood-key-active"
                        transition={
                          shouldReduceMotion
                            ? { duration: 0.01 }
                            : { type: 'spring', stiffness: 380, damping: 30 }
                        }
                        aria-hidden="true"
                        className="nocturne-hw-key-vermilion absolute inset-0 rounded-[4px]"
                      />
                    )}
                    <span className="relative z-10">{mood}</span>
                  </button>
                );
              })}
            </div>
          </div>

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

          {/* 3. Directory Content */}
          <div className="mt-4">
            {loading && (
              <div aria-busy="true" aria-label="Loading rooms" className="divide-y divide-[var(--kissa-hairline)] border-b border-[var(--kissa-hairline)]">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="py-4 flex items-center justify-between gap-4 animate-pulse">
                    <div className="flex items-center gap-3.5 flex-1">
                      <div className="w-10 h-10 rounded-[2px] bg-[var(--kissa-surface)] shrink-0" />
                      <div className="space-y-2 flex-1 max-w-[220px]">
                        <div className="h-3.5 rounded-[2px] bg-[var(--kissa-surface)] w-3/4" />
                        <div className="h-2.5 rounded-[2px] bg-[var(--kissa-surface)] w-1/2" />
                      </div>
                    </div>
                    <div className="h-3 rounded-[2px] bg-[var(--kissa-surface)] w-20" />
                  </div>
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="py-10 border-b border-[var(--kissa-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <AlertCircle className="w-4 h-4 text-[#DF4A38] shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-serif text-[17px] text-[var(--kissa-ink)]">Directory unavailable</p>
                    <p className="text-[13px] text-[var(--kissa-muted)] mt-0.5">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchRooms()}
                  className="nocturne-hw-btn h-9 px-4 rounded-[4px] text-[13px] font-medium self-start sm:self-auto"
                >
                  Try again
                </button>
              </div>
            )}

            {!loading && !error && (
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === 'my' ? (
                  <motion.div
                    key="my-rooms-panel"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                  >
                    {filteredSavedRooms.length === 0 && !fallbackCurrentRoom ? (
                      <div className="py-10 border-b border-[var(--kissa-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h3 className="font-serif text-[18px] text-[var(--kissa-ink)]">
                            {searchQuery.trim() || activeMood !== 'All'
                              ? 'No matching saved rooms'
                              : 'No saved rooms yet'}
                          </h3>
                          <p className="mt-1 text-[13.5px] text-[var(--kissa-muted)] max-w-lg">
                            {searchQuery.trim() || activeMood !== 'All'
                              ? 'No saved rooms match your current search or mood filter.'
                              : 'Save any room to keep its playlist, mood, and link ready to reopen anytime.'}
                          </p>
                        </div>
                        {searchQuery.trim() || activeMood !== 'All' ? (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="nocturne-hw-btn h-9 px-4 rounded-[4px] text-[13px] font-medium shrink-0 self-start sm:self-auto"
                          >
                            Clear filters
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              setIsCreateRoomOpen(true);
                            }}
                            className="nocturne-hw-key-vermilion h-9 px-4 rounded-[4px] text-[13px] font-medium shrink-0 self-start sm:self-auto"
                          >
                            Open a room
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="group/list divide-y divide-[var(--kissa-hairline)] border-b border-[var(--kissa-hairline)]">
                        {fallbackCurrentRoom && (
                          <RoomIndexRow
                            title={formatRoomTitle(
                              fallbackCurrentRoom.title,
                              fallbackCurrentRoom.slug,
                              fallbackCurrentRoom.id
                            )}
                            subtitle={fallbackCurrentRoom.isPublic ? 'Active session · Public' : 'Active session'}
                            trackLine={`${fallbackCurrentRoom.listenerCount} listening`}
                            coverUrl={fallbackCurrentRoom.coverUrl}
                            isPrivate={!fallbackCurrentRoom.isPublic}
                            isLive
                            listenerCount={fallbackCurrentRoom.listenerCount}
                            showSlidingListenerCount
                            activeSessionRole={isHost ? 'host' : 'listener'}
                            onSelect={() => void router.push(`/room/${fallbackCurrentRoom.slug}`)}
                            secondaryActions={
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  playClick();
                                  void handleCopySavedRoomLink(fallbackCurrentRoom.slug);
                                }}
                                className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[var(--kissa-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
                                title="Copy invite link"
                                aria-label={`Copy link for ${fallbackCurrentRoom.title}`}
                              >
                                {copiedSlug === fallbackCurrentRoom.slug ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                                ) : (
                                  <LinkIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            }
                          />
                        )}

                        {filteredSavedRooms.map((entry) => {
                          const liveMatch = rooms.find((r) => r.slug === entry.slug || r.id === entry.id);
                          const isMinimizedHere = Boolean(
                            currentRoom?.id && (currentRoom.id === entry.id || currentRoom.slug === entry.slug)
                          );
                          const isCuratedMix = Boolean(
                            entry.isCurated ||
                              STARTER_TAPES.some(
                                (t) =>
                                  t.id === entry.slug ||
                                  t.title.trim().toLowerCase() === entry.title.trim().toLowerCase()
                              )
                          );
                          const activeIdentity = authUid || clientId;
                          const isCreatedByMe =
                            !isCuratedMix &&
                            Boolean(
                              entry.createdByMe ||
                                (entry.hostId && activeIdentity && entry.hostId === activeIdentity)
                            );
                          const attributionLabel = isCuratedMix
                            ? 'Nocturne Curated'
                            : isCreatedByMe
                            ? 'Created by You'
                            : entry.hostName
                            ? `Hosted by ${entry.hostName}`
                            : 'Saved Room';
                          const isLiveNow = Boolean(liveMatch) || isMinimizedHere;
                          const count = liveMatch?.listenerCount || (isMinimizedHere ? 1 : 0);
                          const isCopiedThis = copiedSlug === entry.slug;

                          return (
                            <RoomIndexRow
                              key={entry.slug}
                              title={formatRoomTitle(entry.title, entry.slug, entry.id)}
                              subtitle={`${attributionLabel}${entry.mood ? ` · ${entry.mood}` : ''}`}
                              trackLine={`${entry.trackCount} ${entry.trackCount === 1 ? 'track' : 'tracks'} · ${formatRelativeTime(entry.updatedAt)}`}
                              coverUrl={entry.coverUrl || (liveMatch ? getLiveRoomCover(liveMatch) : null)}
                              isPrivate={!entry.isPublic}
                              isLive={isLiveNow}
                              listenerCount={count}
                              showSlidingListenerCount={isLiveNow}
                              rightMeta={formatRelativeTime(entry.updatedAt)}
                              ctaLabel={isLiveNow ? 'Join' : 'Reopen'}
                              activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                              onSelect={() => {
                                playClick();
                                void router.push(
                                  `/room/${entry.slug}${entry.mood ? `?mood=${encodeURIComponent(entry.mood)}` : ''}`
                                );
                              }}
                              secondaryActions={
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      playClick();
                                      void handleCopySavedRoomLink(entry.slug);
                                    }}
                                    className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[var(--kissa-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
                                    title="Copy invite link"
                                    aria-label={`Copy link for ${entry.title}`}
                                  >
                                    {isCopiedThis ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                                    ) : (
                                      <LinkIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      playClick();
                                      unsaveRoom(entry.id || entry.slug);
                                    }}
                                    className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-[4px] inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[#DF4A38] hover:bg-[var(--kissa-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
                                    title="Remove from My rooms"
                                    aria-label={`Remove ${entry.title}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </>
                              }
                            />
                          );
                        })}
                      </div>
                    )}

                    {renderSavedSetlistsSection()}
                  </motion.div>
                ) : (
                  <motion.div
                    key="discover-rooms-panel"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                  >
                    {filteredRooms.length === 0 && filteredTapes.length === 0 && visibleSavedSetlists.length === 0 ? (
                      <div className="py-10 border-b border-[var(--kissa-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h3 className="font-serif text-[18px] text-[var(--kissa-ink)]">
                            No matching rooms
                          </h3>
                          <p className="mt-1 text-[13.5px] text-[var(--kissa-muted)]">
                            Try clearing your search or switching back to all moods.
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="nocturne-hw-btn h-9 px-4 rounded-[4px] text-[13px] font-medium"
                          >
                            Clear filters
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              setIsCreateRoomOpen(true);
                            }}
                            className="nocturne-hw-key-vermilion h-9 px-4 rounded-[4px] text-[13px] font-medium"
                          >
                            Open a room
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Live Public Rooms Strip */}
                        {filteredRooms.length > 0 && (
                          <div className="mb-10">
                            <div className="group/list divide-y divide-[var(--kissa-hairline)] border-b border-[var(--kissa-hairline)]">
                              {filteredRooms.map((room) => {
                                const isMinimizedHere = Boolean(
                                  currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug)
                                );
                                const trackInfo = getLiveRoomTrackLine(room);
                                return (
                                  <RoomIndexRow
                                    key={room.id}
                                    title={formatRoomTitle(room.title, room.slug, room.id)}
                                    subtitle={`Hosted by ${room.host?.name || 'Curator'}${room.vibeTag ? ` · ${room.vibeTag}` : ''}`}
                                    trackLine={trackInfo.text}
                                    isTrackEmpty={trackInfo.isEmpty}
                                    coverUrl={getLiveRoomCover(room)}
                                    isLive
                                    listenerCount={room.listenerCount}
                                    showSlidingListenerCount
                                    ctaLabel="Join"
                                    activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                                    onSelect={() => {
                                      playClick();
                                      void router.push(`/room/${room.slug}`);
                                    }}
                                  />
                                );
                              })}
                            </div>
                            {filteredTapes.length > 0 && (
                              <div className="mt-8">
                                <ElasticLine />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Curated Mixes Vinyl Crate (3x2 Physical Record Shelf) */}
                        {filteredTapes.length > 0 && (
                          <section aria-labelledby="curated-mixes-heading" className="pt-4">
                            <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[var(--kissa-hairline)]">
                              <h2
                                id="curated-mixes-heading"
                                className="font-serif text-[21px] font-normal tracking-[-0.015em] text-[var(--kissa-ink)]"
                              >
                                Curated mixes
                              </h2>
                              <span className="font-mono text-[12px] tabular-nums text-[var(--kissa-muted)]">
                                {filteredTapes.length} {filteredTapes.length === 1 ? 'record' : 'records'}
                              </span>
                            </div>

                            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-12">
                              {filteredTapes.map((tape) => {
                                const isMinimizedHere = Boolean(
                                  currentRoom?.id &&
                                    (currentRoom.slug === tape.id ||
                                      currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
                                );
                                return (
                                  <VinylSleeveCard
                                    key={tape.id}
                                    tape={tape}
                                    isActive={isMinimizedHere}
                                    isLoading={launchingTapeId === tape.id}
                                    disabled={Boolean(launchingTapeId) || Boolean(launchingPlaylistId) || isCreatingRoom}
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
                          </section>
                        )}

                        {renderSavedSetlistsSection()}
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>
        </div>

        <LandingFooter />
      </div>
    </>
  );
}
