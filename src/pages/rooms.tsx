import React, { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { AnimatePresence, motion } from 'framer-motion';
import { useLounge } from '@/context/LoungeContext';
import { useSlidingPill } from '@/components/shared/useSlidingPill';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape, TapeMood } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { formatRoomTitle, getAppOrigin } from '@/lib/utils';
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
  const [activeMood, setActiveMood] = useState<'All' | TapeMood>('All');
  const [launchingTapeId, setLaunchingTapeId] = useState<string | null>(null);
  const [launchingPlaylistId, setLaunchingPlaylistId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const directoryTabsRef = useRef<HTMLDivElement | null>(null);
  const directoryPillStyle = useSlidingPill(directoryTabsRef, activeTab);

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
                      <span>Launch Room →</span>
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

      <div className="w-full min-h-[100dvh] pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0 flex flex-col justify-between">
        <div className="flex-1">
          {/* De-crowded Directory Header & Filter Bar */}
          <section className="border-b border-black/[0.11] dark:border-[#242426] bg-[#F5F2EB] dark:bg-[#000000] py-6 sm:py-9 transition-colors">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="font-syne font-bold text-3xl sm:text-4xl text-[#181512] dark:text-[#F5F2EB] tracking-[-0.03em] leading-tight">
                    Rooms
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

              {/* Row 1: Discover | My Rooms Tabs (visible on ALL viewports including 360px mobile) + Desktop Search */}
              <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-3 w-full max-w-full min-w-0">
                <div
                  ref={directoryTabsRef}
                  role="tablist"
                  aria-label="Room directory views"
                  className="relative inline-flex items-center p-1 rounded-full bg-[#EAE5DC] dark:bg-[#1D1B18] border border-black/[0.11] dark:border-white/[0.10] self-start shrink-0"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'discover'}
                    onClick={() => setActiveTab('discover')}
                    className={`nocturne-pressable relative z-10 min-h-[40px] h-10 md:min-h-0 md:h-8 px-4 rounded-full text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] ${
                      activeTab === 'discover'
                        ? 'nocturne-segment-tab-active'
                        : 'text-[#5C564E] dark:text-[#ABA49A] hover:text-[#181512] dark:hover:text-[#F5F2EB]'
                    }`}
                  >
                    {activeTab === 'discover' && (
                      <motion.span
                        layoutId="rooms-tab-pill"
                        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                        aria-hidden="true"
                        className="nocturne-segment-pill pointer-events-none absolute inset-0 z-0 rounded-full"
                      />
                    )}
                    <span className="relative z-10">Discover</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'my'}
                    onClick={() => setActiveTab('my')}
                    className={`nocturne-pressable relative z-10 min-h-[40px] h-10 md:min-h-0 md:h-8 px-4 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] ${
                      activeTab === 'my'
                        ? 'nocturne-segment-tab-active'
                        : 'text-[#5C564E] dark:text-[#ABA49A] hover:text-[#181512] dark:hover:text-[#F5F2EB]'
                    }`}
                  >
                    {activeTab === 'my' && (
                      <motion.span
                        layoutId="rooms-tab-pill"
                        transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                        aria-hidden="true"
                        className="nocturne-segment-pill pointer-events-none absolute inset-0 z-0 rounded-full"
                      />
                    )}
                    <span className="relative z-10">My Rooms</span>
                    <span className="relative z-10 px-1.5 py-0.5 rounded-full text-[12px] leading-none font-mono tabular-nums bg-black/[0.06] dark:bg-white/[0.10] text-[#181512] dark:text-[#F5F2EB]">
                      {savedRooms.length}
                    </span>
                  </button>
                </div>

                <div className="relative hidden md:block w-80 shrink-0">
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

              {/* Mobile-Only (< md): Expanding Search Pill + Horizontal Mood Chips */}
              <div className="md:hidden mt-3 flex items-center gap-2 w-full min-w-0">
                <div
                  className={`transition-all duration-[220ms] ease-out shrink-0 ${
                    isMobileSearchOpen || searchQuery ? 'w-full flex-1' : 'w-10'
                  }`}
                >
                  {isMobileSearchOpen || searchQuery ? (
                    <div className="w-full min-h-[42px] h-[42px] flex items-center gap-2 pl-3.5 pr-1.5 bg-[#FCFBF8] dark:bg-[#1D1B18] border border-black/[0.11] dark:border-white/[0.10] rounded-full focus-within:border-black/[0.25] dark:focus-within:border-white/[0.25] focus-within:ring-2 focus-within:ring-[#181512]/15 dark:focus-within:ring-[#F5F2EB]/20 transition-all duration-[220ms] ease-out">
                      <Search className="w-4 h-4 text-[#625C54] dark:text-[#968F86] shrink-0 pointer-events-none" />
                      <input
                        ref={mobileSearchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search rooms or moods"
                        aria-label="Search rooms mobile"
                        className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-[16px] md:text-sm text-[#181512] dark:text-[#F5F2EB] placeholder:text-[#625C54] dark:placeholder:text-[#968F86] p-0"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setIsMobileSearchOpen(false);
                        }}
                        className="min-h-[40px] min-w-[40px] w-10 h-10 rounded-full inline-flex items-center justify-center text-[#625C54] dark:text-[#968F86] hover:text-[#181512] dark:hover:text-[#F5F2EB] shrink-0"
                        aria-label="Collapse search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsMobileSearchOpen(true)}
                      className="btn-nocturne-glass min-h-[40px] min-w-[40px] h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0"
                      aria-label="Open room search"
                      title="Search rooms"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {!(isMobileSearchOpen || searchQuery) && (
                  <div className="nocturne-scroll-fade-r flex-1 flex flex-nowrap items-center gap-1.5 min-w-0 overflow-x-auto overscroll-x-contain pb-0.5 pr-8 no-scrollbar touch-pan-x">
                    {MOOD_FILTERS.map((mood) => {
                      const isActive = activeMood === mood;
                      return (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => setActiveMood(mood)}
                          className={`min-h-[40px] h-10 sm:min-h-[36px] sm:h-9 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap shrink-0 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000] ${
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
                )}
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
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-5 pb-4 md:py-7">
            <div className="flex items-center justify-between pb-3 border-b border-black/[0.11] dark:border-white/[0.10] mb-6">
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
                  {/* Mobile Compact Saved Room Rows (< md) */}
                  <div className="md:hidden space-y-2.5">
                    {filteredSavedRooms.map((entry, entryIdx) => {
                      const liveMatch = rooms.find((r) => r.slug === entry.slug || r.id === entry.id);
                      const isMinimizedHere = Boolean(
                        currentRoom?.id && (currentRoom.id === entry.id || currentRoom.slug === entry.slug)
                      );
                      const cover = entry.coverUrl || (liveMatch ? getLiveRoomCover(liveMatch) : null);
                      const isCopiedThis = copiedSlug === entry.slug;
                      return (
                        <div
                          key={entry.slug}
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            void router.push(
                              `/room/${entry.slug}${entry.mood ? `?mood=${encodeURIComponent(entry.mood)}` : ''}`
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              void router.push(
                                `/room/${entry.slug}${entry.mood ? `?mood=${encodeURIComponent(entry.mood)}` : ''}`
                              );
                            }
                          }}
                          style={{ '--stagger-i': entryIdx } as React.CSSProperties}
                          className="nocturne-stagger-item rounded-2xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 p-3 flex items-center gap-3 active:scale-[0.99] transition-transform cursor-pointer"
                        >
                          <TrackArtwork
                            src={cover}
                            alt={entry.title}
                            size={56}
                            className="w-14 h-14 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
                              {(liveMatch || isMinimizedHere) && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] shrink-0" />
                              )}
                              <span>{entry.isPublic ? 'Public' : 'Private'}</span>
                              <span>{entry.trackCount} {entry.trackCount === 1 ? 'track' : 'tracks'}</span>
                            </div>
                            <h3 className="font-syne font-bold text-sm text-[var(--text-primary)] truncate mt-0.5">
                              {formatRoomTitle(entry.title, entry.slug, entry.id)}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleCopySavedRoomLink(entry.slug);
                              }}
                              className="btn-nocturne-glass min-h-[42px] min-w-[42px] h-[42px] w-[42px] rounded-xl inline-flex items-center justify-center text-[var(--text-muted)]"
                              aria-label={`Copy Link for ${entry.title}`}
                            >
                              {isCopiedThis ? <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> : <LinkIcon className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unsaveRoom(entry.id || entry.slug);
                              }}
                              className="btn-nocturne-glass min-h-[42px] min-w-[42px] h-[42px] w-[42px] rounded-[10px] inline-flex items-center justify-center text-[#A8281D] dark:text-[#F26D5E]"
                              aria-label={`Remove ${entry.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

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
                        ctaLabel={liveMatch ? 'Tune In →' : 'Launch Room →'}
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
                {/* Mobile High-Density Live Rows + 2-Column Square Starter Grid (< md) */}
                <div className="md:hidden space-y-5">
                  {filteredRooms.length > 0 && (
                    <div className="space-y-2.5">
                      {filteredRooms.map((room, roomIdx) => {
                        const isMinimizedHere = Boolean(
                          currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug)
                        );
                        const cover = getLiveRoomCover(room);
                        return (
                          <div
                            key={room.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => void router.push(`/room/${room.slug}`)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                void router.push(`/room/${room.slug}`);
                              }
                            }}
                            style={{ '--stagger-i': roomIdx } as React.CSSProperties}
                            className="nocturne-stagger-item rounded-2xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 p-3 flex items-center gap-3 active:scale-[0.99] transition-transform cursor-pointer"
                          >
                            <TrackArtwork
                              src={cover}
                              alt={room.title}
                              size={56}
                              className="w-14 h-14 shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#B53024] dark:text-[#E55343]">
                                {room.listenerCount > 0 && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] animate-pulse shrink-0" />
                                )}
                                <span>{room.listenerCount > 0 ? `${room.listenerCount} listening` : 'Live room'}</span>
                              </div>
                              <h3 className="font-syne font-bold text-sm text-[var(--text-primary)] truncate mt-0.5">
                                {formatRoomTitle(room.title, room.slug, room.id)}
                              </h3>
                              <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                                Hosted by {room.host?.name || 'Curator'}
                              </p>
                            </div>
                            <span className={`${isMinimizedHere ? 'btn-nocturne-glass border-emerald-500/40' : 'btn-nocturne-primary'} h-8 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center shrink-0`}>
                              {isMinimizedHere ? 'Return' : 'Tune In'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {filteredTapes.length > 0 && (
                    <div className="grid grid-cols-2 gap-3">
                      {filteredTapes.map((tape, tapeIdx) => {
                        const isMinimizedHere = Boolean(
                          currentRoom?.id &&
                            (currentRoom.slug === tape.id ||
                              currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
                        );
                        const isLoadingThis = launchingTapeId === tape.id;
                        const cover = tape.coverImage;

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
                            style={{ '--stagger-i': tapeIdx } as React.CSSProperties}
                            className="nocturne-card-pressable nocturne-card-hover group text-left rounded-[20px] bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 hover:border-[#D5CFDF] dark:hover:border-white/20 overflow-hidden disabled:opacity-60 shadow-sm"
                          >
                            <div className="relative px-3 pt-2.5 pb-2 bg-black/[0.03] dark:bg-white/[0.025] border-b border-black/[0.05] dark:border-white/[0.06] flex flex-col items-start gap-2">
                              <div className="w-full flex items-center justify-between gap-1.5">
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 border border-black/[0.08] dark:border-white/10">
                                  {tape.mood}
                                </span>
                                <span className="text-[12px] font-mono tabular-nums text-[#625C54] dark:text-[#968F86]">
                                  {tape.catalogNumber}
                                </span>
                              </div>
                              <div className="w-full flex items-center justify-center py-0.5 pr-1">
                                <VinylSlipcover
                                  coverUrl={cover}
                                  title={tape.title}
                                  mood={tape.mood}
                                  sizeClass="w-20 h-20 nocturne-art-outline nocturne-card-artwork overflow-hidden"
                                  knownAspect={tape.coverAspect}
                                  isLoading={isLoadingThis}
                                />
                              </div>
                            </div>
                            <div className="p-2.5">
                              <h3 className="font-syne font-bold text-sm text-[var(--text-primary)] line-clamp-1">
                                {tape.title}
                              </h3>
                              <p className="text-xs text-zinc-600 dark:text-zinc-300 line-clamp-1 mt-0.5">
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
                      ctaLabel="Tune In →"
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
                      ctaLabel="Launch Room →"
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
