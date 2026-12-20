import React, { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape, TapeMood } from '@/data/starterTapes';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';
import { formatRoomTitle } from '@/lib/utils';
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

  return null;
};

export default function RoomsPage() {
  const router = useRouter();
  const {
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
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'discover' | 'my'>('discover');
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
                className="nocturne-stagger-item rounded-2xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 p-4 flex items-center justify-between gap-3 shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <img
                    src={pl.coverArt || '/artwork/noc-01.svg'}
                    alt={pl.name}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 border border-black/10 dark:border-white/10 bg-[#181624]"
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
                    className="btn-nocturne-ghost min-h-[42px] min-w-[42px] h-[42px] w-[42px] sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 rounded-xl inline-flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400 shrink-0"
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
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) {
        throw new Error('Failed to load active listening rooms.');
      }
      const data = await res.json();
      if (Array.isArray(data.rooms)) {
        setRooms(data.rooms);
      } else {
        setRooms([]);
      }
    } catch (err: any) {
      setError(err?.message || 'Error connecting to room directory.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchRooms();
  }, []);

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
          content="Explore collaborative listening rooms, join active music sessions, and discover soundscapes."
        />
      </Head>

      <div className="w-full min-h-[100dvh] pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0 flex flex-col justify-between">
        <main className="flex-1">
          {/* Directory Header Stage */}
          <section className="border-b border-[var(--border-subtle)] bg-[#F6F5F1] md:bg-[#F6F5F1]/95 dark:bg-[#09090D] dark:md:bg-[#09090D]/95 md:backdrop-blur-md py-4 sm:py-9 transition-colors">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h1 className="font-syne font-bold text-2xl sm:text-4xl text-[var(--text-primary)] tracking-[-0.025em]">
                    Rooms
                    <span className="sr-only">Listening Lounges</span>
                  </h1>
                  <p className="mt-1.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 max-w-xl">
                    Join live communal music sessions or launch one of six curated starter rooms.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateRoomOpen(true)}
                  className="md:hidden btn-nocturne-primary h-8 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
                  aria-label="Start a Room"
                >
                  <Plus className="w-3.5 h-3.5 text-white" />
                  <span>New</span>
                </button>
              </div>

              {/* Row 1: Ownership Tabs + Search Input (Desktop md+ unchanged) */}
              <div className="hidden md:flex mt-5 items-center justify-between gap-3 w-full max-w-full min-w-0">
                <div
                  role="tablist"
                  aria-label="Room directory views"
                  className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-recessed)] border border-[#E7E3ED] dark:border-white/10 self-start shrink-0"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'discover'}
                    onClick={() => setActiveTab('discover')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
                      activeTab === 'discover'
                        ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] font-semibold shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Discover
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'my'}
                    onClick={() => setActiveTab('my')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
                      activeTab === 'my'
                        ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] font-semibold shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>My Rooms</span>
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-black/[0.06] dark:bg-white/10 text-[var(--text-primary)]">
                      {savedRooms.length}
                    </span>
                  </button>
                </div>

                <div className="relative w-80 shrink-0">
                  <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search rooms, artists, or vibes..."
                    aria-label="Search rooms, artists, or vibes"
                    className="w-full h-9 pl-9 pr-12 bg-[#ECEAE4] dark:bg-white/[0.04] border border-black/[0.14] dark:border-white/10 rounded-xl text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:bg-white dark:focus:bg-white/[0.06] focus:border-[#141416] dark:focus:border-[#F43F5E]/55 focus:ring-2 focus:ring-black/[0.06] dark:focus:ring-[#F43F5E]/20 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 rounded"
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
                    <div className="w-full min-h-[42px] h-[42px] flex items-center gap-2 pl-3.5 pr-1.5 bg-[#ECEAE4] dark:bg-white/[0.04] border border-black/[0.14] dark:border-white/10 rounded-full focus-within:bg-white dark:focus-within:bg-white/[0.06] focus-within:border-[#141416] dark:focus-within:border-[#F43F5E]/55 focus-within:ring-2 focus-within:ring-black/[0.06] dark:focus-within:ring-[#F43F5E]/20 transition-all duration-[220ms] ease-out">
                      <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0 pointer-events-none" />
                      <input
                        ref={mobileSearchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search rooms, artists, or vibes..."
                        aria-label="Search rooms mobile"
                        className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-base sm:text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] p-0"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setIsMobileSearchOpen(false);
                        }}
                        className="min-h-[38px] min-w-[38px] w-9 h-9 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                        aria-label="Collapse search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsMobileSearchOpen(true)}
                      className="btn-nocturne-glass min-h-[42px] min-w-[42px] h-10 w-10 rounded-full inline-flex items-center justify-center shrink-0"
                      aria-label="Open room search"
                      title="Search rooms"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {!(isMobileSearchOpen || searchQuery) && (
                  <div className="flex-1 flex flex-nowrap items-center gap-2 min-w-0 overflow-x-auto overscroll-x-contain pb-0.5 pr-4 no-scrollbar touch-pan-x">
                    {MOOD_FILTERS.map((mood) => {
                      const isActive = activeMood === mood;
                      return (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => setActiveMood(mood)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]/30 dark:focus-visible:ring-[#F43F5E]/60 ${
                            isActive
                              ? 'bg-[#141416] text-white dark:bg-white dark:text-zinc-900 border border-transparent font-semibold'
                              : 'bg-transparent border border-transparent text-[#52525B] hover:text-[#141416] hover:bg-black/[0.05] dark:border-white/10 dark:text-zinc-300 dark:hover:text-[var(--text-primary)] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {mood}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Desktop Row 2: Mood/Vibe Filter Chips */}
              <div className="hidden md:flex mt-3 flex-nowrap items-center gap-2 w-full max-w-full min-w-0 overflow-x-auto pb-1 no-scrollbar">
                {MOOD_FILTERS.map((mood) => {
                  const isActive = activeMood === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => setActiveMood(mood)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141416]/30 dark:focus-visible:ring-[#F43F5E]/60 ${
                        isActive
                          ? 'bg-[#141416] text-white dark:bg-white dark:text-zinc-900 border border-transparent font-semibold'
                          : 'bg-transparent border border-transparent text-[#52525B] hover:text-[#141416] hover:bg-black/[0.05] dark:border-white/10 dark:text-zinc-300 dark:hover:text-[var(--text-primary)] dark:hover:bg-white/[0.06]'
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
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)] mb-6">
              <div className="text-xs text-[#52525B] dark:text-zinc-300 flex items-center gap-1.5 font-mono tabular-nums">
                {activeTab === 'my' ? (
                  <>
                    <span className="font-semibold text-[var(--text-primary)]">
                      {filteredSavedRooms.length}
                    </span>
                    <span>saved {filteredSavedRooms.length === 1 ? 'room' : 'rooms'}</span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          filteredRooms.length > 0 ? 'bg-[#10B981]' : 'bg-zinc-400 dark:bg-zinc-600'
                        }`}
                      />
                      <span className="font-semibold text-[var(--text-primary)]">{filteredRooms.length}</span>
                      <span>{filteredRooms.length === 1 ? 'live room' : 'live rooms'}</span>
                    </span>
                    <span className="ml-2">
                      <strong className="font-semibold text-[var(--text-primary)]">{filteredTapes.length}</strong>{' '}
                      {filteredTapes.length === 1 ? 'starter mix' : 'starter mixes'}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  void fetchRooms();
                  void refreshSavedRooms();
                }}
                disabled={loading}
                className="h-8 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border border-transparent hover:border-zinc-200 dark:hover:border-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
                title="Refresh directory"
                aria-label="Refresh directory"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {launchError && (
              <div
                role="alert"
                className="mb-5 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-2"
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

            {loading && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-white dark:bg-[#13131A] border border-black/[0.08] dark:border-white/[0.08] p-5 flex flex-col gap-4 animate-pulse"
                  >
                    <div className="h-4 bg-[var(--bg-recessed)] rounded w-1/3" />
                    <div className="h-24 bg-[var(--bg-recessed)] rounded-xl" />
                    <div className="h-6 bg-[var(--bg-recessed)] rounded-full w-1/2 ml-auto" />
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

            {!loading && !error && activeTab === 'my' && (
              <>
                {renderSavedSetlistsSection()}
                {filteredSavedRooms.length === 0 ? (
                <div className="p-10 rounded-xl bg-white dark:bg-[#13131A] border border-black/[0.08] dark:border-white/[0.08] text-center flex flex-col items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#8B5CF6]/15 flex items-center justify-center text-[#8B5CF6]">
                    <Bookmark className="w-5 h-5" />
                  </div>
                  <h3 className="font-syne font-bold text-[var(--text-primary)] text-base">
                    No Saved Rooms Yet
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-[#9B96A9] max-w-md leading-relaxed">
                    Create a room or click <strong className="text-[var(--text-primary)]">Save Room</strong> inside any session to keep playlists ready to relaunch.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsCreateRoomOpen(true)}
                    className="btn-nocturne-primary mt-1 h-9 px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Start a Room</span>
                  </button>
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
                          <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-[#181624] border border-black/10 dark:border-white/10 shrink-0">
                            {cover ? (
                              <img src={cover} alt={entry.title} className="w-full h-full object-cover scale-[1.25]" />
                            ) : (
                              <NocturneCoverFallback mood={entry.mood || entry.vibeTag} iconClassName="w-6 h-6 text-rose-200/85" />
                            )}
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
                              {(liveMatch || isMinimizedHere) && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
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
                              {isCopiedThis ? <Check className="w-4 h-4 text-emerald-400" /> : <LinkIcon className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                unsaveRoom(entry.id || entry.slug);
                              }}
                              className="btn-nocturne-glass min-h-[42px] min-w-[42px] h-[42px] w-[42px] rounded-xl inline-flex items-center justify-center text-[var(--text-muted)] hover:text-rose-400"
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
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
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
                              className="btn-nocturne-glass h-7 px-2.5 rounded-xl text-[11px] font-medium text-[var(--text-muted)] hover:text-rose-400 inline-flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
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
              </>
            )}

            {!loading && !error && activeTab !== 'my' && (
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
                            <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-[#181624] border border-black/10 dark:border-white/10 shrink-0">
                              {cover ? (
                                <img src={cover} alt={room.title} className="w-full h-full object-cover scale-[1.25]" />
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
                        const cover =
                          tape.tracks[0]?.thumbnailUrl || 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg';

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
                            className="nocturne-stagger-item group text-left rounded-2xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 hover:border-[#D5CFDF] dark:hover:border-white/20 overflow-hidden hover:-translate-y-0.5 active:scale-[0.97] transition-all duration-200 disabled:opacity-60 shadow-xs"
                          >
                            <div className="relative px-3 pt-2.5 pb-2 bg-black/[0.03] dark:bg-white/[0.025] border-b border-black/[0.05] dark:border-white/[0.06] flex flex-col items-start gap-2">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 border border-black/[0.08] dark:border-white/10">
                                {tape.mood}
                              </span>
                              <div className="w-full flex items-center justify-center py-0.5 pr-1">
                                <VinylSlipcover
                                  coverUrl={cover}
                                  title={tape.title}
                                  mood={tape.mood}
                                  sizeClass="w-20 h-20"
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
                      coverUrl={tape.tracks[0]?.thumbnailUrl || 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg'}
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
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}
