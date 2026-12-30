import React, { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { NOCTURNE_EASE, NOCTURNE_DURATION, NOCTURNE_SPRING_TAB, NOCTURNE_VIEWPORT } from '@/lib/motion';
import { useLounge } from '@/context/LoungeContext';
import { usePreviewAudio } from '@/context/PreviewAudioContext';
import { useActiveRoomGuard } from '@/context/ActiveRoomGuardContext';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape, TapeMood } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { formatRoomTitle, getAppOrigin } from '@/lib/utils';
import { extractRoomCode } from '@/lib/roomCode';
import {
  formatTrackDisplayLine,
  resolveDirectoryRoomTrack,
  resolveDirectoryTrackThumbnail,
} from '@/lib/roomTrackDisplay';
import { playClick } from '@/lib/tactileAudio';
import { Search, RefreshCw, AlertCircle, Bookmark, Link as LinkIcon, Check, Trash2, Disc, X } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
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

const getLiveRoomTrackLine = (
  room: Room,
  activeRoom?: { id?: string; slug?: string } | null,
  activeTrack?: import('@/types').Track | null
): { text: string; isEmpty: boolean } => {
  const resolved = resolveDirectoryRoomTrack(room, activeRoom, activeTrack);
  return formatTrackDisplayLine(resolved);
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
  const { guardRoomAction } = useActiveRoomGuard();
  const { isPreviewActive, currentTrack: previewTrack } = usePreviewAudio();

  const hasMiniPlayer = Boolean(
    currentRoom?.id && currentRoom?.slug && currentTrack && router.pathname !== '/room/[id]'
  );
  const hasDesktopMiniPlayer = Boolean(
    (currentRoom?.id && currentRoom?.slug && currentTrack && router.pathname !== '/room/[id]') ||
      (!currentRoom?.id && isPreviewActive && previewTrack)
  );

  const [error, setError] = useState<string | null>(null);
  const loading = isDirectoryLoading && rooms.length === 0;
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'discover' | 'my'>('discover');
  const [myRoomsSubTab, setMyRoomsSubTab] = useState<'hosted' | 'tapes'>('hosted');
  const [activeMood, setActiveMood] = useState<'All' | TapeMood>('All');
  const [launchingTapeId, setLaunchingTapeId] = useState<string | null>(null);
  const [launchingPlaylistId, setLaunchingPlaylistId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.tab === 'my' || router.query.tab === 'my-rooms') {
      setActiveTab('my');
    } else {
      setActiveTab('discover');
    }
  }, [router.isReady, router.query.tab]);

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
    guardRoomAction({
      onProceed: async () => {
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
      },
    });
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
          console.error('Failed to launch starter tape:', err);
          setLaunchError(err instanceof Error ? err.message : 'Could not launch this room. Please try again.');
        } finally {
          setLaunchingTapeId(null);
        }
      },
    });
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

  const mobileActiveSavedEntries = filteredSavedRooms.filter((entry) => {
    const liveMatch = rooms.find((r) => r.slug === entry.slug || r.id === entry.id);
    const isCurrent = Boolean(
      currentRoom?.id && (currentRoom.id === entry.id || currentRoom.slug === entry.slug)
    );
    return Boolean(liveMatch || isCurrent);
  });

  const mobileDormantSavedEntries = filteredSavedRooms.filter((entry) => {
    const liveMatch = rooms.find((r) => r.slug === entry.slug || r.id === entry.id);
    const isCurrent = Boolean(
      currentRoom?.id && (currentRoom.id === entry.id || currentRoom.slug === entry.slug)
    );
    return !liveMatch && !isCurrent;
  });

  const renderSavedSetlistsSection = () => {
    if (visibleSavedSetlists.length === 0) return null;
    return (
      <section aria-labelledby="saved-setlists-heading" className="mt-8">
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
        <title>Listening rooms | NOCTURNE</title>
        <meta
          name="description"
          content="Explore open synced listening rooms, return to saved sessions, or drop a curated record on the platter"
        />
        <meta property="og:site_name" content="NOCTURNE" />
        <meta property="og:title" content="Listening rooms | NOCTURNE" />
        <meta
          property="og:description"
          content="Explore open synced listening rooms, return to saved sessions, or drop a curated record on the platter"
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${getAppOrigin()}/rooms`} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Listening rooms | NOCTURNE" />
        <meta
          name="twitter:description"
          content="Explore open synced listening rooms, return to saved sessions, or drop a curated record on the platter"
        />
      </Head>

      {/* ==================================================================== */}
      {/* MOBILE (< 768px): Exact PRE_7A Directory                             */}
      {/* ==================================================================== */}
      <div
        className={`md:hidden w-full min-h-[100dvh] bg-[#F5F2EB] dark:bg-[#000000] text-[#181512] dark:text-[#F5F2EB] ${
          hasMiniPlayer
            ? 'pb-[calc(9rem+env(safe-area-inset-bottom))]'
            : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        } flex flex-col justify-between`}
      >
        <div className="flex-1">
          <section className="border-b border-black/[0.11] dark:border-[#242426] bg-[#F5F2EB] dark:bg-[#000000] pt-4 pb-4 transition-colors">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
              {activeTab === 'my' ? (
                <div className="space-y-3.5">
                  <h1 className="font-sans text-[26px] font-semibold tracking-[-0.025em] text-[#141312] dark:text-[#F5F5F4] leading-tight">
                    My Rooms
                  </h1>

                  <div
                    role="tablist"
                    aria-label="Personal archive views"
                    className="grid grid-cols-2 h-[44px] p-1 rounded-full bg-[#EAE5DC] dark:bg-[#080809] border border-black/[0.11] dark:border-[#222225]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={myRoomsSubTab === 'hosted'}
                      onClick={() => setMyRoomsSubTab('hosted')}
                      className={`relative rounded-full text-[13px] font-medium flex items-center justify-center transition-colors ${
                        myRoomsSubTab === 'hosted'
                          ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
                          : 'text-[#5C564E] dark:text-[#8E8E93]'
                      }`}
                    >
                      {myRoomsSubTab === 'hosted' && (
                        <motion.span
                          layoutId="my-rooms-subtab-pill"
                          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full bg-[#FCFBF8] dark:bg-[#27272A] shadow-sm"
                        />
                      )}
                      <span className="relative z-10">Hosted &amp; Recent</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={myRoomsSubTab === 'tapes'}
                      onClick={() => setMyRoomsSubTab('tapes')}
                      className={`relative rounded-full text-[13px] font-medium flex items-center justify-center transition-colors ${
                        myRoomsSubTab === 'tapes'
                          ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
                          : 'text-[#5C564E] dark:text-[#8E8E93]'
                      }`}
                    >
                      {myRoomsSubTab === 'tapes' && (
                        <motion.span
                          layoutId="my-rooms-subtab-pill"
                          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full bg-[#FCFBF8] dark:bg-[#27272A] shadow-sm"
                        />
                      )}
                      <span className="relative z-10">Saved Tapes</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <h1 className="font-sans text-[26px] font-semibold tracking-[-0.025em] text-[#141312] dark:text-[#F5F5F4] leading-tight">
                      Discover
                    </h1>
                    <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 bg-white/80 dark:bg-[#111113] border border-black/[0.10] dark:border-[#27272A] text-xs font-mono nocturne-tabular text-[#141312] dark:text-[#F5F5F4] shrink-0">
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full ${
                          activeUserRooms.length > 0 ? 'bg-[#B53024] dark:bg-[#E55343] nocturne-live-pulse' : 'bg-[#5C564E]/60 dark:bg-[#8E8E93]'
                        }`}
                      />
                      <span>{activeUserRooms.length} live</span>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const codeSlug = extractRoomCode(searchQuery);
                      if (codeSlug && filteredRooms.length === 0 && filteredTapes.length === 0) {
                        void router.push(`/room/${encodeURIComponent(codeSlug)}`);
                      }
                    }}
                    className="w-full rounded-full min-h-[46px] px-4 flex items-center gap-2.5 bg-[#FCFBF8] dark:bg-[#080809] border border-black/[0.12] dark:border-[#222225] focus-within:border-black/[0.35] dark:focus-within:border-[#52525B] transition-colors"
                  >
                    <Search className="w-4 h-4 text-[#625C54] dark:text-[#8E8E93] shrink-0 pointer-events-none" aria-hidden="true" />
                    <input
                      ref={mobileSearchInputRef}
                      type="search"
                      inputMode="search"
                      enterKeyHint="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search rooms, tracks, or code..."
                      aria-label="Search rooms mobile"
                      className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-[16px] text-[#181512] dark:text-[#F5F2EB] placeholder:text-[#625C54] dark:placeholder:text-[#7A7A82] p-0"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-full inline-flex items-center justify-center text-[#625C54] dark:text-[#8E8E93] shrink-0"
                        aria-label="Clear search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </form>

                  <div className="nocturne-scroll-fade-r flex flex-nowrap items-center gap-2 min-w-0 overflow-x-auto overscroll-x-contain pb-0.5 pr-6 no-scrollbar touch-pan-x">
                    {MOOD_FILTERS.map((mood) => {
                      const isActive = activeMood === mood;
                      return (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => setActiveMood(mood)}
                          className={`min-h-[36px] h-9 px-4 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 border transition-colors duration-150 active:scale-95 ${
                            isActive
                              ? 'bg-[#141312] text-[#F5F2EB] border-[#141312] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] dark:border-[#E8E8E6] font-semibold'
                              : 'bg-black/[0.04] border-black/[0.11] text-[#5C564E] dark:bg-[#111113] dark:border-[#27272A] dark:text-[#A1A1AA]'
                          }`}
                        >
                          {mood}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>

          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-4 pb-4">
            {launchError && (
              <div
                role="alert"
                className="mb-5 px-3.5 py-2.5 rounded-[10px] bg-rose-500/10 border border-rose-700/25 dark:border-rose-300/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2"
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

            {loading && (
              <div className="grid grid-cols-1 gap-5" aria-busy="true" aria-label="Loading rooms">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-[#FCFBF8] dark:bg-[#141311] border border-black/[0.08] dark:border-white/[0.08] p-5 flex flex-col gap-4"
                  >
                    <div className="h-4 nocturne-shimmer rounded w-1/3" />
                    <div className="h-24 nocturne-shimmer rounded-xl" />
                    <div className="h-6 nocturne-shimmer rounded-full w-1/2 ml-auto" />
                  </div>
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="p-8 rounded-xl bg-white dark:bg-[#13131A] border border-[#F43F5E]/40 text-center flex flex-col items-center gap-3">
                <AlertCircle className="w-8 h-8 text-[#F43F5E]" />
                <h2 className="font-syne font-bold text-[var(--text-primary)] text-base">Directory Unavailable</h2>
                <p className="text-xs text-zinc-600 dark:text-[#9B96A9] max-w-md">{error}</p>
                <button
                  type="button"
                  onClick={() => void fetchRooms()}
                  className="btn-nocturne-glass mt-2 px-4 py-2 rounded-full text-xs font-medium transition-[background-color,border-color,color,transform] duration-150"
                >
                  Try Again
                </button>
              </div>
            )}

            {!loading && !error && (
              activeTab === 'my' ? (
                <div className="space-y-5">
                  {myRoomsSubTab === 'tapes' ? (
                    visibleSavedSetlists.length === 0 ? (
                      <div className="p-8 rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] text-center flex flex-col items-center gap-2.5">
                        <Bookmark className="w-7 h-7 text-[#5C564E] dark:text-[#8E8E93]" aria-hidden="true" />
                        <h2 className="font-sans font-semibold text-[15px] text-[var(--text-primary)]">
                          No saved tapes yet
                        </h2>
                        <p className="text-xs text-[#5C564E] dark:text-[#8E8E93] max-w-xs leading-relaxed">
                          Save a session receipt or setlist inside any room and it will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.08] dark:divide-[#222225]">
                        {visibleSavedSetlists.map((pl) => {
                          const isLaunchingThis = launchingPlaylistId === pl.id;
                          return (
                            <div key={pl.id} className="px-3.5 py-3 flex items-center gap-3">
                              <TrackArtwork
                                src={pl.coverArt || null}
                                alt={pl.name}
                                size={48}
                                className="w-12 h-12 rounded-[10px] shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <h3 className="font-sans font-semibold text-[15px] text-[#141312] dark:text-[#F5F5F4] truncate">
                                  {pl.name}
                                </h3>
                                <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5 nocturne-tabular">
                                  {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'} · {pl.sourceProvider}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleLaunchSavedSetlist(pl.id)}
                                disabled={Boolean(launchingPlaylistId) || Boolean(launchingTapeId) || isCreatingRoom}
                                className="rounded-full min-h-[36px] px-3.5 bg-black/[0.05] dark:bg-[#1C1C1F] border border-black/[0.10] dark:border-[#323236] text-xs font-medium text-[#141312] dark:text-[#F5F5F4] shrink-0 disabled:opacity-50"
                              >
                                {isLaunchingThis ? 'Opening…' : 'Reopen'}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSavedPlaylist(pl.id)}
                                className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-full inline-flex items-center justify-center text-[#A8281D] dark:text-[#F26D5E] shrink-0"
                                aria-label={`Delete ${pl.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : filteredSavedRooms.length === 0 && !fallbackCurrentRoom ? (
                    <div className="p-8 rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] text-center flex flex-col items-center gap-3">
                      <Disc className="w-7 h-7 text-[#5C564E] dark:text-[#8E8E93]" aria-hidden="true" />
                      <h2 className="font-sans font-semibold text-[15px] text-[var(--text-primary)]">
                        No saved rooms yet
                      </h2>
                      <p className="text-xs text-[#5C564E] dark:text-[#8E8E93] max-w-xs leading-relaxed">
                        Start or save any room to keep its queue ready to reopen anytime.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsCreateRoomOpen(true)}
                        className="rounded-full min-h-[40px] px-5 bg-[#EAE5DC] border border-black/[0.11] text-[#141312] dark:bg-white/[0.08] dark:border-white/[0.12] dark:text-[#F5F5F4] text-xs font-semibold active:scale-95 transition-transform"
                      >
                        Create Room
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {(mobileActiveSavedEntries.length > 0 || fallbackCurrentRoom) && (
                        <div className="space-y-2.5">
                          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#5C564E] dark:text-[#8E8E93]">
                            Active Now
                          </p>
                          {fallbackCurrentRoom && (
                            <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#0F0F11] border border-black/[0.11] dark:border-[#27272A] shadow-sm dark:shadow-[inset_0_1px_0_#3F3F46] p-4 space-y-3.5">
                              <div className="flex items-center gap-3.5">
                                <TrackArtwork
                                  src={fallbackCurrentRoom.coverUrl}
                                  alt={fallbackCurrentRoom.title}
                                  size={56}
                                  className="w-14 h-14 rounded-[12px] shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.04em] text-[#5C564E] dark:text-[#A1A1AA]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] nocturne-live-pulse shrink-0" aria-hidden="true" />
                                    <span>LIVE · {fallbackCurrentRoom.isPublic ? 'Public' : 'Private'}</span>
                                  </div>
                                  <h3 className="mt-0.5 font-sans font-semibold text-[16px] text-[#141312] dark:text-[#F5F5F4] truncate">
                                    {formatRoomTitle(fallbackCurrentRoom.title, fallbackCurrentRoom.slug, fallbackCurrentRoom.id)}
                                  </h3>
                                  <p className="text-xs text-[#5C564E] dark:text-[#8E8E93] mt-0.5 nocturne-tabular">
                                    {fallbackCurrentRoom.listenerCount} listening
                                  </p>
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => void router.push(`/room/${fallbackCurrentRoom.slug}`)}
                                  className="rounded-full min-h-[42px] bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] text-xs font-semibold active:scale-95 transition-transform"
                                >
                                  Rejoin
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopySavedRoomLink(fallbackCurrentRoom.slug)}
                                  className="rounded-full min-h-[42px] bg-black/[0.05] dark:bg-[#1C1C1F] border border-black/[0.10] dark:border-[#323236] text-xs font-medium text-[#141312] dark:text-[#F5F5F4] active:scale-95 transition-transform"
                                >
                                  {copiedSlug === fallbackCurrentRoom.slug ? 'Copied ✓' : 'Share Pass'}
                                </button>
                              </div>
                            </div>
                          )}

                          {mobileActiveSavedEntries.map((entry) => {
                            const liveMatch = rooms.find((r) => r.slug === entry.slug || r.id === entry.id);
                            const cover = entry.coverUrl || (liveMatch ? getLiveRoomCover(liveMatch) : null);
                            const listenerCount = liveMatch?.listenerCount ?? 1;
                            return (
                              <div
                                key={entry.slug}
                                className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#0F0F11] border border-black/[0.11] dark:border-[#27272A] shadow-sm dark:shadow-[inset_0_1px_0_#3F3F46] p-4 space-y-3.5"
                              >
                                <div className="flex items-center gap-3.5">
                                  <TrackArtwork
                                    src={cover}
                                    alt={entry.title}
                                    size={56}
                                    className="w-14 h-14 rounded-[12px] shrink-0"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.04em] text-[#5C564E] dark:text-[#A1A1AA]">
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] nocturne-live-pulse shrink-0" aria-hidden="true" />
                                      <span>LIVE · {entry.isPublic ? 'Public' : 'Private'}</span>
                                    </div>
                                    <h3 className="mt-0.5 font-sans font-semibold text-[16px] text-[#141312] dark:text-[#F5F5F4] truncate">
                                      {formatRoomTitle(entry.title, entry.slug, entry.id)}
                                    </h3>
                                    <p className="text-xs text-[#5C564E] dark:text-[#8E8E93] mt-0.5 nocturne-tabular">
                                      {entry.trackCount} {entry.trackCount === 1 ? 'track' : 'tracks'} · {listenerCount} listening
                                    </p>
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void router.push(
                                        `/room/${entry.slug}${entry.mood ? `?mood=${encodeURIComponent(entry.mood)}` : ''}`
                                      )
                                    }
                                    className="rounded-full min-h-[42px] bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] text-xs font-semibold active:scale-95 transition-transform"
                                  >
                                    Rejoin
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopySavedRoomLink(entry.slug)}
                                    className="rounded-full min-h-[42px] bg-black/[0.05] dark:bg-[#1C1C1F] border border-black/[0.10] dark:border-[#323236] text-xs font-medium text-[#141312] dark:text-[#F5F5F4] active:scale-95 transition-transform"
                                  >
                                    {copiedSlug === entry.slug ? 'Copied ✓' : 'Share Pass'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {mobileDormantSavedEntries.length > 0 && (
                        <div>
                          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#5C564E] dark:text-[#8E8E93] mb-2">
                            Dormant &amp; Saved
                          </p>
                          <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.08] dark:divide-[#222225]">
                            {mobileDormantSavedEntries.map((entry) => (
                              <div key={entry.slug} className="px-3.5 py-3 flex items-center gap-3">
                                <TrackArtwork
                                  src={entry.coverUrl || null}
                                  alt={entry.title}
                                  size={48}
                                  className="w-12 h-12 rounded-[10px] shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <h3 className="font-sans font-semibold text-[15px] text-[#141312] dark:text-[#F5F5F4] truncate">
                                    {formatRoomTitle(entry.title, entry.slug, entry.id)}
                                  </h3>
                                  <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5 nocturne-tabular">
                                    {entry.isPublic ? 'Public' : 'Private'} · {entry.trackCount} {entry.trackCount === 1 ? 'track' : 'tracks'} · {formatRelativeTime(entry.updatedAt)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void router.push(
                                      `/room/${entry.slug}${entry.mood ? `?mood=${encodeURIComponent(entry.mood)}` : ''}`
                                    )
                                  }
                                  className="rounded-full min-h-[36px] px-3.5 bg-black/[0.05] dark:bg-[#1C1C1F] border border-black/[0.10] dark:border-[#323236] text-xs font-medium text-[#141312] dark:text-[#F5F5F4] shrink-0 active:scale-95 transition-transform"
                                >
                                  Reopen
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : filteredRooms.length === 0 && filteredTapes.length === 0 ? (
                <div className="p-10 rounded-[20px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] dark:border-[#242426] text-center flex flex-col items-center gap-3">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 48 48"
                    fill="none"
                    className="w-11 h-11 text-[#5C564E] dark:text-[#A1A1AA]"
                  >
                    <rect x="6" y="8" width="26" height="32" rx="3" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="32" cy="24" r="10" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="32" cy="24" r="2.5" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                  <h2 className="font-syne font-bold text-[var(--text-primary)] text-base">
                    No matching rooms
                  </h2>
                  <p className="text-xs text-[#5C564E] dark:text-[#A1A1AA] max-w-md leading-relaxed">
                    Try clearing your search or switching back to all moods.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="btn-nocturne-glass nocturne-pressable mt-1 h-9 px-4 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  {filteredRooms.length > 0 && (
                    <div>
                      <p className="text-[12px] font-mono uppercase tracking-[0.08em] text-[#5C564E] dark:text-[#8E8E93] mb-2">
                        Public Rooms
                      </p>
                      <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.08] dark:divide-[#222225]">
                        {filteredRooms.map((room) => {
                          const cover = getLiveRoomCover(room);
                          const current = (room as Room & { currentTrack?: RoomTrackSnapshot }).currentTrack;
                          const trackSubtitle = current?.title
                            ? `${current.title}${current.artist ? ` · ${current.artist}` : ''}`
                            : room.description || `Hosted by ${room.host?.name || 'Curator'}`;
                          return (
                            <button
                              key={room.id}
                              type="button"
                              onClick={() => void router.push(`/room/${room.slug}`)}
                              className="w-full min-h-[72px] px-3.5 py-3 flex items-center gap-3 text-left active:bg-black/[0.04] dark:active:bg-white/[0.04] transition-colors"
                            >
                              <TrackArtwork
                                src={cover}
                                alt={room.title}
                                size={50}
                                className="w-[50px] h-[50px] rounded-[12px] shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <h3 className="font-sans font-semibold text-[15px] text-[#141312] dark:text-[#F5F5F4] truncate leading-tight">
                                  {formatRoomTitle(room.title, room.slug, room.id)}
                                </h3>
                                <p className="text-[13px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5">
                                  {trackSubtitle}
                                </p>
                                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/[0.05] dark:bg-[#18181B] text-[#5C564E] dark:text-[#A1A1AA] border border-black/[0.08] dark:border-[#27272A]">
                                  {room.vibeTag || 'Live'}
                                </span>
                              </div>
                              <div className="shrink-0 inline-flex items-center gap-1.5 text-xs font-mono nocturne-tabular text-[#5C564E] dark:text-[#A1A1AA]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] nocturne-live-pulse shrink-0" aria-hidden="true" />
                                <span>{room.listenerCount}</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {filteredTapes.length > 0 && (
                    <div>
                      <p className="text-[12px] font-mono uppercase tracking-[0.08em] text-[#5C564E] dark:text-[#8E8E93] mb-2">
                        Curated Tapes
                      </p>
                      <div className="grid grid-cols-2 gap-3.5">
                        {filteredTapes.map((tape) => {
                          const isMinimizedHere = Boolean(
                            currentRoom?.id &&
                              (currentRoom.slug === tape.id ||
                                currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
                          );
                          const isLoadingThis = launchingTapeId === tape.id;

                          return (
                            <button
                              key={tape.id}
                              type="button"
                              disabled={Boolean(launchingTapeId) || Boolean(launchingPlaylistId) || isCreatingRoom}
                              onClick={() => {
                                if (isMinimizedHere && currentRoom?.slug) {
                                  void router.push(`/room/${currentRoom.slug}`);
                                } else {
                                  void handleLaunchTape(tape);
                                }
                              }}
                              className="nocturne-card-pressable nocturne-card-hover group text-left rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] overflow-hidden disabled:opacity-60 p-3"
                            >
                              <div className="w-full pr-2">
                                <VinylSlipcover
                                  coverUrl={tape.coverImage}
                                  title={tape.title}
                                  mood={tape.mood}
                                  sizeClass="w-full aspect-square nocturne-art-outline nocturne-card-artwork"
                                  knownAspect={tape.coverAspect}
                                  isLoading={isLoadingThis}
                                />
                              </div>
                              <div className="mt-2.5">
                                <h3 className="font-sans font-semibold text-[14px] text-[#141312] dark:text-[#F5F5F4] truncate">
                                  {tape.title}
                                </h3>
                                <p className="text-[12px] text-[#5C564E] dark:text-[#8E8E93] truncate mt-0.5 nocturne-tabular">
                                  {tape.mood} · 12 tracks
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </div>

        <Footer />
      </div>

      {/* ==================================================================== */}
      {/* DESKTOP (>= 768px): Pass 7D Warm Listening Bar + Vinyl Crate         */}
      {/* ==================================================================== */}
      <div className="hidden md:flex nocturne-kissa-stage nocturne-rooms-ambient relative w-full min-h-[100dvh] flex-col justify-between overflow-x-clip">
        <div aria-hidden="true" className="nocturne-grain" />

        <div
          className={`flex-1 w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 pt-5 ${
            hasDesktopMiniPlayer ? 'pb-20' : 'pb-6'
          }`}
        >
          {/* 1. Compact Editorial Heading Band */}
          <div className="flex flex-col gap-1 pb-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                <h1 className="font-serif font-normal text-[28px] sm:text-[32px] tracking-[-0.02em] text-[var(--kissa-ink)] leading-[1.1]">
                  {activeTab === 'my' ? 'My rooms' : 'Listening rooms'}
                </h1>
                <h2 className="sr-only">Rooms directory</h2>
                <p className="text-[14px] text-[var(--kissa-muted)] leading-snug max-w-[60ch]">
                  {activeTab === 'my'
                    ? 'Reopen rooms you saved or return to a live session'
                    : 'Drop into an open session or put a curated record on the platter'}
                </p>
              </div>
              <span className="inline-flex items-center gap-3 text-[12px] font-mono tabular-nums text-[var(--kissa-muted)] shrink-0">
                <span className="inline-flex items-center gap-1">
                  <SlidingNumber value={activeUserRooms.length} />
                  <span>open</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <SlidingNumber value={totalListeners} />
                  <span>listening</span>
                </span>
              </span>
            </div>
          </div>

          {/* 2. Unified Single-Row Toolbar: Search + Refresh + Mood Filter Keys */}
          <div className="border-b border-[var(--kissa-hairline)] pb-3 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 w-full sm:w-auto min-w-0 flex-1 max-w-[440px]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const codeSlug = extractRoomCode(searchQuery);
                  if (codeSlug && (searchQuery.includes('/room/') || (filteredRooms.length === 0 && filteredTapes.length === 0))) {
                    playClick();
                    guardRoomAction({
                      targetSlugOrId: codeSlug,
                      onProceed: () => {
                        void router.push(`/room/${encodeURIComponent(codeSlug)}`);
                      },
                    });
                  }
                }}
                className="nocturne-hw-well relative flex-1 min-w-0 rounded-[6px] flex items-center"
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
                  placeholder="Search rooms or paste a code"
                  aria-label="Search rooms or paste a code"
                  className="nocturne-kissa-input w-full h-10 px-2.5 bg-transparent border-0 text-[16px] md:text-[13.5px] text-[var(--kissa-ink)] placeholder:text-[var(--kissa-muted)] focus:outline-none focus:ring-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="min-h-[30px] min-w-[30px] w-7 h-7 mr-0.5 inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] rounded-[3px]"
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
                    guardRoomAction({
                      targetSlugOrId: directJoinSlug,
                      onProceed: () => {
                        void router.push(`/room/${encodeURIComponent(directJoinSlug)}`);
                      },
                    });
                  }}
                  className="nocturne-hw-key-vermilion h-10 px-3.5 rounded-[4px] text-[13px] font-medium whitespace-nowrap shrink-0"
                >
                  Join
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
                className="nocturne-hw-btn min-h-[40px] min-w-[40px] h-10 w-10 rounded-[4px] inline-flex items-center justify-center shrink-0 disabled:opacity-45"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
            </div>

            <LayoutGroup id="rooms-mood-filter">
            <div
              aria-label="Filter by mood"
              className="nocturne-scroll-fade flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 -mx-1 shrink-0"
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
                    className={`relative min-h-[32px] h-8 px-3 rounded-[4px] text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] ${
                      isActive ? 'text-[#FAF8F4]' : 'nocturne-hw-key'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="rooms-mood-active-pill"
                        transition={
                          shouldReduceMotion
                            ? { duration: 0.01 }
                            : NOCTURNE_SPRING_TAB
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
            </LayoutGroup>
          </div>

          {activeTab === 'my' && (
            <div className="pt-3 pb-1 flex items-center justify-between gap-4 border-b border-[var(--kissa-hairline)]">
              <p className="text-[13px] font-medium text-[var(--kissa-ink)]">
                Saved rooms &amp; setlists
              </p>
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

          {/* 3. Desktop Directory Content */}
          <div className="mt-3">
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
                              ? 'No saved rooms match your current search or mood filter'
                              : 'Save any room to keep its playlist, mood, and link ready to reopen anytime'}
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
                              guardRoomAction({
                                onProceed: () => setIsCreateRoomOpen(true),
                              });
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
                            subtitle={fallbackCurrentRoom.isPublic ? 'Active session, Public' : 'Active session'}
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
                              subtitle={`${attributionLabel}${entry.mood ? `, ${entry.mood}` : ''}`}
                              trackLine={`${entry.trackCount} ${entry.trackCount === 1 ? 'track' : 'tracks'}, ${formatRelativeTime(entry.updatedAt)}`}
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
                                guardRoomAction({
                                  targetSlugOrId: entry.slug || entry.id,
                                  onProceed: () => {
                                    void router.push(
                                      `/room/${entry.slug}${entry.mood ? `?mood=${encodeURIComponent(entry.mood)}` : ''}`
                                    );
                                  },
                                });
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
                            Try clearing your search or switching back to all moods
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
                              guardRoomAction({
                                onProceed: () => setIsCreateRoomOpen(true),
                              });
                            }}
                            className="nocturne-hw-key-vermilion h-9 px-4 rounded-[4px] text-[13px] font-medium"
                          >
                            Open a room
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {filteredRooms.length > 0 ? (
                          <div className="mb-6">
                            <div className="flex items-baseline justify-between gap-4 pb-2 border-b border-[var(--kissa-hairline)]">
                              <h2 className="text-[13px] font-medium text-[var(--kissa-ink)]">
                                Spinning now
                              </h2>
                              <span className="font-mono text-[12px] tabular-nums text-[var(--kissa-muted)]">
                                {filteredRooms.length} live
                              </span>
                            </div>
                            <div className="group/list divide-y divide-[var(--kissa-hairline)] border-b border-[var(--kissa-hairline)]">
                              {filteredRooms.map((room) => {
                                const isMinimizedHere = Boolean(
                                  currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug)
                                );
                                const trackInfo = getLiveRoomTrackLine(room, currentRoom, currentTrack);
                                const resolvedThumb =
                                  resolveDirectoryTrackThumbnail(
                                    resolveDirectoryRoomTrack(room, currentRoom, currentTrack)
                                  ) || getLiveRoomCover(room);
                                return (
                                  <RoomIndexRow
                                    key={room.id}
                                    title={formatRoomTitle(room.title, room.slug, room.id)}
                                    subtitle={`Hosted by ${room.host?.name || 'Curator'}${room.vibeTag ? `, ${room.vibeTag}` : ''}`}
                                    trackLine={trackInfo.text}
                                    isTrackEmpty={trackInfo.isEmpty}
                                    coverUrl={resolvedThumb}
                                    isLive
                                    listenerCount={room.listenerCount}
                                    showSlidingListenerCount
                                    ctaLabel="Join"
                                    activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                                    onSelect={() => {
                                      playClick();
                                      guardRoomAction({
                                        targetSlugOrId: room.slug || room.id,
                                        onProceed: () => {
                                          void router.push(`/room/${room.slug}`);
                                        },
                                      });
                                    }}
                                  />
                                );
                              })}
                            </div>
                            {filteredTapes.length > 0 && (
                              <div className="mt-5">
                                <ElasticLine />
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="nocturne-plane-tray mb-4 h-10 px-3.5 rounded-[6px] border flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                aria-hidden="true"
                                className="w-1.5 h-1.5 rounded-full bg-[var(--kissa-muted)]/60 shrink-0"
                              />
                              <span className="text-[12.5px] font-medium text-[var(--kissa-ink)] shrink-0">
                                Spinning now
                              </span>
                              <span className="text-[12.5px] text-[var(--kissa-muted)] truncate">
                                No live rooms right now, launch a curated mix below or start your own
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                guardRoomAction({
                                  onProceed: () => setIsCreateRoomOpen(true),
                                });
                              }}
                              className="text-[12.5px] font-medium text-[var(--kissa-ink)] hover:text-[#DF4A38] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] rounded-[2px]"
                            >
                              Open a room
                            </button>
                          </div>
                        )}

                        {filteredTapes.length > 0 && (
                          <section aria-labelledby="curated-mixes-heading" className="pt-1">
                            <div className="flex items-baseline justify-between gap-4 pb-2 border-b border-[var(--kissa-hairline)]">
                              <h2
                                id="curated-mixes-heading"
                                className="font-serif text-[21px] font-normal tracking-[-0.015em] text-[var(--kissa-ink)]"
                              >
                                Curated mixes
                              </h2>
                              <span className="font-mono text-[12px] tabular-nums text-[var(--kissa-muted)]">
                                {filteredTapes.length} {filteredTapes.length === 1 ? 'mix' : 'mixes'}
                              </span>
                            </div>

                            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 xl:gap-x-7 gap-y-5 xl:gap-y-6 items-stretch">
                              {filteredTapes.map((tape, idx) => {
                                const isMinimizedHere = Boolean(
                                  currentRoom?.id &&
                                    (currentRoom.slug === tape.id ||
                                      currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
                                );
                                return (
                                  <motion.div
                                    key={tape.id}
                                    initial={{ opacity: 0, y: 12 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={NOCTURNE_VIEWPORT}
                                    transition={{
                                      duration: NOCTURNE_DURATION.base,
                                      delay: Math.min(idx * 0.035, 0.175),
                                      ease: NOCTURNE_EASE,
                                    }}
                                    className="w-full min-w-0 flex"
                                  >
                                    <VinylSleeveCard
                                      tape={tape}
                                      variant="directory"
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
                                  </motion.div>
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
