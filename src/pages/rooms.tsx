import React, { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { AnimatePresence, motion } from 'framer-motion';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape, TapeMood } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { formatRoomTitle, getAppOrigin } from '@/lib/utils';
import { extractRoomCode } from '@/lib/roomCode';
import { Search, RefreshCw, AlertCircle, Bookmark, Plus, Link as LinkIcon, Check, Trash2, Loader2, Disc, X } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { RoomDirectoryCard } from '@/components/rooms/RoomDirectoryCard';
import { NocturneCoverFallback } from '@/components/rooms/NocturneCoverFallback';

const MOOD_FILTERS: Array<'All' | TapeMood> = [
  'All',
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
    isHost,
    authUid,
    clientId,
  } = useLounge();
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
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isMobileSearchOpen) {
      const timer = setTimeout(() => {
        mobileSearchInputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [isMobileSearchOpen]);

  const handleCopySavedRoomLink = async (slug: string) => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/room/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // fallback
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
    } catch (err: any) {
      setLaunchError(err?.message || 'Could not launch this saved setlist.');
    } finally {
      setLaunchingPlaylistId(null);
    }
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleSavedSetlists = (savedPlaylists || []).filter((pl) => {
    if (!pl.tracks || pl.tracks.length === 0) return false;
    if (!normalizedSearch) return true;
    return pl.name.toLowerCase().includes(normalizedSearch);
  });

  const renderSavedSetlistsSection = () => {
    if (visibleSavedSetlists.length === 0) return null;
    return (
      <section className="mb-8">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="font-syne font-bold text-sm sm:text-base text-[var(--text-primary)] flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#F43F5E]" />
            <span>My Saved Setlists</span>
          </h2>
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            {visibleSavedSetlists.length} {visibleSavedSetlists.length === 1 ? 'setlist' : 'setlists'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleSavedSetlists.map((pl, plIdx) => {
            const isLaunchingThis = launchingPlaylistId === pl.id;
            return (
              <div
                key={pl.id}
                style={{ '--stagger-i': plIdx } as React.CSSProperties}
                className="nocturne-stagger-item rounded-2xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 p-4 flex items-center justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <TrackArtwork
                    src={pl.coverArt || null}
                    alt={pl.name}
                    size={48}
                    className="w-12 h-12 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-syne font-bold text-sm text-[var(--text-primary)] truncate">
                      {pl.name}
                    </h3>
                    <p className="text-[11px] font-mono text-[var(--text-muted)] truncate mt-0.5">
                      {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}, {pl.sourceProvider}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleLaunchSavedSetlist(pl.id)}
                    disabled={Boolean(launchingPlaylistId) || Boolean(launchingTapeId) || isCreatingRoom}
                    className="btn-nocturne-primary min-h-[42px] h-[42px] sm:min-h-0 sm:h-8 px-3.5 sm:px-3 rounded-xl text-xs sm:text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-55 shrink-0"
                  >
                    {isLaunchingThis ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Launching...</span>
                      </>
                    ) : (
                      <span>Launch Room</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSavedPlaylist(pl.id)}
                    className="btn-nocturne-ghost min-h-[42px] min-w-[42px] h-[42px] w-[42px] sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 rounded-[10px] inline-flex items-center justify-center text-[#A8281D] dark:text-[#F26D5E] shrink-0"
                    title="Delete setlist"
                    aria-label={`Delete ${pl.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.tab === 'my' || router.query.tab === 'my-rooms') {
      setActiveTab('my');
    } else {
      setActiveTab('discover');
    }
  }, [router.isReady, router.query.tab]);

  const fetchRooms = async () => {
    setError(null);
    try {
      await refreshDirectoryRooms();
    } catch (err: any) {
      setError(err?.message || 'Error connecting to room directory.');
    }
  };

  const activeUserRooms = rooms.filter((r) => !r.isFeatured && r.id && !r.isPrivate && r.isPublic !== false);

  const filteredSavedRooms = savedRooms.filter((entry) => {
    if (activeMood !== 'All') {
      const cat = activeMood.toLowerCase();
      const matchesMood =
        (entry.mood || '').toLowerCase() === cat ||
        (entry.vibeTag || '').toLowerCase().includes(cat) ||
        entry.title.toLowerCase().includes(cat);
      if (!matchesMood) return false;
    }
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      entry.title.toLowerCase().includes(q) ||
      (entry.mood || '').toLowerCase().includes(q) ||
      (entry.vibeTag || '').toLowerCase().includes(q)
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

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      room.title?.toLowerCase().includes(q) ||
      room.vibeTag?.toLowerCase().includes(q) ||
      room.description?.toLowerCase().includes(q) ||
      room.host?.name?.toLowerCase().includes(q)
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

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      tape.title.toLowerCase().includes(q) ||
      tape.subtitle.toLowerCase().includes(q) ||
      tape.mood.toLowerCase().includes(q) ||
      tape.tracks.some((t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q))
    );
  });

  const handleLaunchTape = async (tape: StarterTape) => {
    if (launchingTapeId || launchingPlaylistId || isCreatingRoom) return;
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
    <>
      <Head>
        <title>Rooms | NOCTURNE</title>
        <meta
          name="description"
          content="Explore collaborative listening rooms, join active music sessions, and discover curated mixes."
        />
        <meta property="og:title" content="Rooms | NOCTURNE" />
        <meta
          property="og:description"
          content="Explore collaborative listening rooms, join active music sessions, and discover curated mixes."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${getAppOrigin()}/rooms`} />
        <meta name="twitter:card" content="summary" />
      </Head>

      <div className="w-full min-h-[100dvh] pb-[calc(8.5rem+env(safe-area-inset-bottom))] md:pb-0 flex flex-col justify-between">
        <div className="flex-1">
          {/* De-crowded Directory Header & Filter Bar */}
          <section className="border-b border-black/[0.11] dark:border-[#242426] bg-[#F5F2EB] dark:bg-[#000000] pt-4 pb-4 md:py-9 transition-colors">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
              {/* Mobile Top Page Bar (< md) */}
              {activeTab === 'my' ? (
                <div className="md:hidden space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <h1 className="font-sans text-[26px] font-semibold tracking-[-0.025em] text-[#141312] dark:text-[#F5F5F4] leading-tight">
                      My Rooms
                    </h1>
                    <button
                      type="button"
                      onClick={() => setIsCreateRoomOpen(true)}
                      className="rounded-full min-h-[38px] px-4 bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] text-[13px] font-semibold inline-flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                    >
                      New Room
                    </button>
                  </div>

                  {/* Curved-Pill Personal Sub-Switcher [ Hosted & Recent | Saved Tapes ] */}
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
                <div className="md:hidden space-y-3.5">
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

                  {/* Unified Recessed Search Pill */}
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
                      className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-[16px] md:text-sm text-[#181512] dark:text-[#F5F2EB] placeholder:text-[#625C54] dark:placeholder:text-[#7A7A82] p-0"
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

                  {/* Single-Row Mood Filter Chips */}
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

              {/* Desktop Header & Filters (md+) */}
              <div className="hidden md:flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="font-syne font-bold text-3xl sm:text-4xl text-[#181512] dark:text-[#F5F2EB] tracking-[-0.03em] leading-tight">
                    {activeTab === 'my' ? 'My Rooms' : 'Discover'}
                  </h1>
                  <h2 className="sr-only">Rooms directory</h2>
                  <p className="mt-2 text-sm text-[#5C564E] dark:text-[#ABA49A] max-w-xl leading-relaxed">
                    Join a live listening session or press play on a curated mix.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void fetchRooms();
                      void refreshSavedRooms();
                    }}
                    disabled={loading}
                    className="btn-nocturne-glass min-h-[40px] h-10 sm:min-h-[36px] sm:h-9 px-3 rounded-[10px] inline-flex items-center gap-1.5 text-[13px] font-medium disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000]"
                    title="Refresh directory"
                    aria-label="Refresh directory"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreateRoomOpen(true)}
                    className="btn-nocturne-primary min-h-[40px] h-10 sm:min-h-[36px] sm:h-9 px-3.5 rounded-[10px] text-[13px] font-medium inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000]"
                  >
                    <span>Start a Room</span>
                  </button>
                </div>
              </div>

              {/* Desktop Search Bar */}
              <div className="mt-5 hidden md:flex items-center justify-end w-full max-w-full min-w-0">
                <div className="relative w-80 shrink-0">
                  <Search className="w-4 h-4 text-[#625C54] dark:text-[#968F86] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search rooms, artists, or moods"
                    aria-label="Search rooms, artists, or moods"
                    className="w-full h-9 pl-9 pr-12 bg-[#FCFBF8] dark:bg-[#1D1B18] border border-black/[0.11] dark:border-white/[0.10] rounded-[10px] text-[13px] text-[#181512] dark:text-[#F5F2EB] placeholder:text-[#625C54] dark:placeholder:text-[#968F86] focus:outline-none focus:border-black/[0.25] dark:focus:border-white/[0.25] focus:ring-2 focus:ring-[#181512]/15 dark:focus:ring-[#F5F2EB]/20 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#625C54] dark:text-[#968F86] hover:text-[#181512] dark:hover:text-[#F5F2EB] rounded"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Desktop Row 2: Unified Mood Filter Chips */}
              <div className="hidden md:flex mt-3.5 flex-nowrap items-center gap-1.5 w-full max-w-full min-w-0 overflow-x-auto pb-1 no-scrollbar">
                {MOOD_FILTERS.map((mood) => {
                  const isActive = activeMood === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => setActiveMood(mood)}
                      className={`min-h-[36px] h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000] ${
                        isActive
                          ? 'bg-[#181512] text-[#F5F2EB] border-[#181512] dark:bg-[#F5F2EB] dark:text-[#141210] dark:border-[#F5F2EB] font-semibold'
                          : 'bg-transparent border-black/[0.11] text-[#5C564E] hover:text-[#181512] hover:bg-black/[0.04] dark:border-white/[0.10] dark:text-[#ABA49A] dark:hover:text-[#F5F2EB] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {mood}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Directory Content Section */}
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-4 pb-4 md:py-7">
            <div className="hidden md:flex items-center justify-between pb-3 border-b border-black/[0.11] dark:border-white/[0.10] mb-6">
              <div className="text-xs text-[#625C54] dark:text-[#968F86] flex items-center gap-2 font-mono tabular-nums">
                {activeTab === 'my' ? (
                  <>
                    <span className="font-semibold text-[#181512] dark:text-[#F5F2EB]">
                      {filteredSavedRooms.length}
                    </span>
                    <span>saved {filteredSavedRooms.length === 1 ? 'room' : 'rooms'}</span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          filteredRooms.length > 0 ? 'bg-[#B53024] dark:bg-[#E55343]' : 'bg-[#625C54]/50 dark:bg-[#968F86]/50'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-[#181512] dark:text-[#F5F2EB]">{filteredRooms.length}</span>
                      <span>{filteredRooms.length === 1 ? 'live room' : 'live rooms'}</span>
                    </span>
                    <span className="ml-2">
                      <strong className="font-semibold text-[#181512] dark:text-[#F5F2EB]">{filteredTapes.length}</strong>{' '}
                      {filteredTapes.length === 1 ? 'curated mix' : 'curated mixes'}
                    </span>
                  </>
                )}
              </div>
            </div>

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
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true" aria-label="Loading rooms">
                {[1, 2, 3, 4, 5, 6].map((i) => (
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
                <h3 className="font-syne font-bold text-[var(--text-primary)] text-base">Directory Unavailable</h3>
                <p className="text-xs text-zinc-600 dark:text-[#9B96A9] max-w-md">{error}</p>
                <button
                  type="button"
                  onClick={fetchRooms}
                  className="btn-nocturne-glass mt-2 px-4 py-2 rounded-full text-xs font-medium transition-all"
                >
                  Try Again
                </button>
              </div>
            )}

            {!loading && !error && (
              <AnimatePresence mode="wait" initial={false}>
                {activeTab === 'my' ? (
                  <motion.div
                    key="my-rooms-panel"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  >
                    {/* Mobile Personal Archive (< md): Hosted & Recent | Saved Tapes */}
                    <div className="md:hidden space-y-5">
                      {myRoomsSubTab === 'tapes' ? (
                        visibleSavedSetlists.length === 0 ? (
                          <div className="p-8 rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] text-center flex flex-col items-center gap-2.5">
                            <Bookmark className="w-7 h-7 text-[#5C564E] dark:text-[#8E8E93]" aria-hidden="true" />
                            <h3 className="font-sans font-semibold text-[15px] text-[var(--text-primary)]">
                              No saved tapes yet
                            </h3>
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
                      ) : (() => {
                        const activeSavedEntries = filteredSavedRooms.filter((entry) => {
                          const liveMatch = rooms.find((r) => r.slug === entry.slug || r.id === entry.id);
                          const isCurrent = Boolean(
                            currentRoom?.id && (currentRoom.id === entry.id || currentRoom.slug === entry.slug)
                          );
                          return Boolean(liveMatch || isCurrent);
                        });
                        const dormantSavedEntries = filteredSavedRooms.filter((entry) => {
                          const liveMatch = rooms.find((r) => r.slug === entry.slug || r.id === entry.id);
                          const isCurrent = Boolean(
                            currentRoom?.id && (currentRoom.id === entry.id || currentRoom.slug === entry.slug)
                          );
                          return !liveMatch && !isCurrent;
                        });
                        const fallbackCurrentRoom =
                          currentRoom?.id &&
                          currentRoom?.slug &&
                          !activeSavedEntries.some(
                            (e) => e.id === currentRoom.id || e.slug === currentRoom.slug
                          )
                            ? {
                                id: currentRoom.id,
                                slug: currentRoom.slug,
                                title: currentRoom.title || currentRoom.slug,
                                isPublic: currentRoom.isPublic !== false && !currentRoom.isPrivate,
                                trackCount: 1,
                                coverUrl: getLiveRoomCover(currentRoom),
                                listenerCount: currentRoom.listenerCount || 1,
                              }
                            : null;

                        if (filteredSavedRooms.length === 0 && !fallbackCurrentRoom) {
                          return (
                            <div className="p-8 rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] text-center flex flex-col items-center gap-3">
                              <Disc className="w-7 h-7 text-[#5C564E] dark:text-[#8E8E93]" aria-hidden="true" />
                              <h3 className="font-sans font-semibold text-[15px] text-[var(--text-primary)]">
                                No saved rooms yet
                              </h3>
                              <p className="text-xs text-[#5C564E] dark:text-[#8E8E93] max-w-xs leading-relaxed">
                                Start or save any room to keep its queue ready to reopen anytime.
                              </p>
                              <button
                                type="button"
                                onClick={() => setIsCreateRoomOpen(true)}
                                className="rounded-full min-h-[40px] px-5 bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] text-xs font-semibold"
                              >
                                Create Room
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-5">
                            {(activeSavedEntries.length > 0 || fallbackCurrentRoom) && (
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

                                {activeSavedEntries.map((entry) => {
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

                            {dormantSavedEntries.length > 0 && (
                              <div>
                                <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#5C564E] dark:text-[#8E8E93] mb-2">
                                  Dormant &amp; Saved
                                </p>
                                <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.08] dark:divide-[#222225]">
                                  {dormantSavedEntries.map((entry) => (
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
                        );
                      })()}
                    </div>

                    {/* Desktop My Rooms (md+) */}
                    <div className="hidden md:block">
                    {renderSavedSetlistsSection()}
                    {filteredSavedRooms.length === 0 ? (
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
                        <h3 className="font-syne font-bold text-[var(--text-primary)] text-base">
                          {searchQuery.trim() || activeMood !== 'All' ? 'No Matching Saved Rooms' : 'No Saved Rooms Yet'}
                        </h3>
                        <p className="text-xs text-[#5C564E] dark:text-[#A1A1AA] max-w-md leading-relaxed">
                          {searchQuery.trim() || activeMood !== 'All'
                            ? 'No saved rooms match your current search or mood filter.'
                            : 'Save any room to keep its playlist, mood, and link ready to relaunch in one tap from any device with your Listener Pass.'}
                        </p>
                        {searchQuery.trim() || activeMood !== 'All' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery('');
                              setActiveMood('All');
                            }}
                            className="btn-nocturne-glass nocturne-pressable mt-1 h-9 px-4 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5"
                          >
                            Reset filters
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsCreateRoomOpen(true)}
                            className="btn-nocturne-primary nocturne-pressable mt-1 h-9 pl-3.5 pr-4 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB]"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Start a Room</span>
                          </button>
                        )}
                      </div>
                    ) : (
                <>
                  {/* Desktop My Rooms Grid (md+) */}
                  <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 gap-5 w-full max-w-full min-w-0">
                    {filteredSavedRooms.map((entry, entryIdx) => {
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
                      : 'Saved Room Playlist';
                    const isCopiedThis = copiedSlug === entry.slug;

                    return (
                      <RoomDirectoryCard
                        key={entry.slug}
                        staggerIndex={entryIdx}
                        title={formatRoomTitle(entry.title, entry.slug, entry.id)}
                        subtitle={attributionLabel}
                        eyebrowText={
                          entry.isPublic
                            ? 'Public, listed when live'
                            : 'Private, invite-only'
                        }
                        isLive={Boolean(liveMatch) || isMinimizedHere}
                        listenerCount={liveMatch?.listenerCount || 0}
                        categoryLabel={entry.mood || (entry.isPublic ? 'Public' : 'Private')}
                        coverUrl={entry.coverUrl || (liveMatch ? getLiveRoomCover(liveMatch) : null)}
                        footerMeta={`${entry.trackCount} ${entry.trackCount === 1 ? 'track' : 'tracks'}`}
                        ctaLabel={liveMatch ? 'Tune In' : 'Launch Room'}
                        activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                        secondaryActions={
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopySavedRoomLink(entry.slug);
                              }}
                              className="btn-nocturne-glass h-7 w-7 rounded-xl inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
                              title="Copy Room Link"
                              aria-label={`Copy Link for ${entry.title}`}
                            >
                              {isCopiedThis ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              ) : (
                                <LinkIcon className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unsaveRoom(entry.id || entry.slug);
                              }}
                              className="btn-nocturne-glass h-7 px-2.5 rounded-[10px] text-[12px] font-medium text-[#A8281D] dark:text-[#F26D5E] inline-flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB]"
                              title="Remove from My Rooms"
                              aria-label={`Remove ${entry.title}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </>
                        }
                        onSelect={() =>
                          void router.push(
                            `/room/${entry.slug}${entry.mood ? `?mood=${encodeURIComponent(entry.mood)}` : ''}`
                          )
                        }
                        ctaClassName={liveMatch ? 'btn-nocturne-primary' : 'btn-nocturne-glass'}
                      />
                    );
                  })}
                  </div>
                </>
              )}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="discover-rooms-panel"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  >
                    {filteredRooms.length === 0 && filteredTapes.length === 0 ? (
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
                        <h3 className="font-syne font-bold text-[var(--text-primary)] text-base">
                          No matching rooms
                        </h3>
                        <p className="text-xs text-[#5C564E] dark:text-[#A1A1AA] max-w-md leading-relaxed">
                          Try clearing your search or switching back to all moods.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setActiveMood('All');
                          }}
                          className="btn-nocturne-glass nocturne-pressable mt-1 h-9 px-4 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          Reset filters
                        </button>
                      </div>
                    ) : (
                      <>
                {/* Mobile Inset Grouped Public Rooms List + Curated Tapes (< md) */}
                <div className="md:hidden space-y-6">
                  {filteredRooms.length > 0 && (
                    <div>
                      <p className="text-[12px] font-mono uppercase tracking-[0.08em] text-[#5C564E] dark:text-[#8E8E93] mb-2">
                        Public Rooms
                      </p>
                      <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#0B0B0C] border border-black/[0.11] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.08] dark:divide-[#222225]">
                        {filteredRooms.map((room) => {
                          const cover = getLiveRoomCover(room);
                          const current = (room as any).currentTrack;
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

                {/* Desktop 3-Column Directory Grid (md+) */}
                <div className="hidden md:grid grid-cols-2 lg:grid-cols-3 gap-5 w-full max-w-full min-w-0">
                {filteredRooms.map((room, roomIdx) => {
                  const isMinimizedHere = Boolean(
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
                      activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                      onSelect={() => void router.push(`/room/${room.slug}`)}
                      ctaClassName="btn-nocturne-primary"
                    />
                  );
                })}

                {filteredTapes.map((tape, tapeIdx) => {
                  const isMinimizedHere = Boolean(
                    currentRoom?.id &&
                      (currentRoom.slug === tape.id ||
                        currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
                  );
                  return (
                    <RoomDirectoryCard
                      key={tape.id}
                      staggerIndex={filteredRooms.length + tapeIdx}
                      title={tape.title}
                      subtitle={tape.subtitle}
                      eyebrowText={`${tape.tracks[0]?.title} / ${tape.tracks[1]?.title}`}
                      isLive={isMinimizedHere}
                      categoryLabel={tape.mood}
                      catalogNumber={tape.catalogNumber}
                      coverUrl={tape.coverImage}
                      coverAspect={tape.coverAspect}
                      footerMeta={`12 tracks, ${tape.totalDurationLabel?.match(/\d+m/)?.[0] || '52m'}`}
                      ctaLabel="Launch Room"
                      activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                      isLoading={launchingTapeId === tape.id}
                      disabled={Boolean(launchingTapeId) || Boolean(launchingPlaylistId) || isCreatingRoom}
                      onSelect={() => {
                        if (isMinimizedHere && currentRoom?.slug) {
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
                <div className="mt-8">{renderSavedSetlistsSection()}</div>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            )}
          </div>
        </div>

        <Footer />
      </div>
    </>
  );
}
