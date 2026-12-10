import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Room } from '@/types';
import { STARTER_TAPES, StarterTape, TapeMood } from '@/data/starterTapes';
import { formatRoomTitle } from '@/lib/utils';
import { Search, RefreshCw, AlertCircle, Bookmark, Plus, Link as LinkIcon, Check, Trash2 } from 'lucide-react';
import { Footer } from '@/components/layout/Footer';
import { RoomDirectoryCard } from '@/components/rooms/RoomDirectoryCard';

const CATEGORIES: Array<'All Rooms' | 'My Rooms' | TapeMood> = [
  'All Rooms',
  'My Rooms',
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
    currentRoom,
    isHost,
    authUid,
    clientId,
  } = useLounge();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'All Rooms' | 'My Rooms' | TapeMood>('All Rooms');
  const [launchingTapeId, setLaunchingTapeId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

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

  useEffect(() => {
    if (router.query.tab === 'my') {
      setActiveCategory('My Rooms');
    }
  }, [router.query.tab]);

  const fetchRooms = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) {
        throw new Error('Failed to load active listening lounges.');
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
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      entry.title.toLowerCase().includes(q) ||
      (entry.mood || '').toLowerCase().includes(q) ||
      (entry.vibeTag || '').toLowerCase().includes(q)
    );
  });

  const filteredRooms = activeUserRooms.filter((room) => {
    if (activeCategory === 'My Rooms') return false;
    if (activeCategory !== 'All Rooms') {
      const cat = activeCategory.toLowerCase();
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
    if (activeCategory === 'My Rooms') return false;
    const isAlreadyLive = activeUserRooms.some(
      (r) => r.title?.trim().toLowerCase() === tape.title.trim().toLowerCase()
    );
    if (isAlreadyLive) return false;

    if (activeCategory !== 'All Rooms' && tape.mood !== activeCategory) {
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
    if (launchingTapeId) return;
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
        <title>Rooms · Listening Lounges — NOCTURNE</title>
        <meta
          name="description"
          content="Explore collaborative listening rooms, join active music sessions, and discover soundscapes."
        />
      </Head>

      <div className="w-full min-h-screen flex flex-col justify-between">
        <main className="flex-1">
          {/* Directory Header Stage */}
          <section className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-7 sm:py-9 transition-colors">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="font-syne font-bold text-2xl sm:text-4xl text-[var(--text-primary)] tracking-[-0.025em]">
                    Rooms
                    <span className="sr-only">Listening Lounges</span>
                  </h1>
                  <p className="mt-1.5 text-xs sm:text-sm text-[var(--text-muted)] max-w-xl">
                    Join live communal music sessions or launch one of six curated starter rooms.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateRoomOpen(true)}
                  className="btn-nocturne-primary h-10 px-5 rounded-lg font-medium text-xs sm:text-sm inline-flex items-center justify-center shrink-0 transition-all self-start sm:self-auto"
                >
                  Start a Room
                </button>
              </div>

              {/* Search & De-Boxed Filter Row */}
              <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full max-w-full min-w-0">
                <div className="relative w-full sm:w-72 shrink-0">
                  <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search rooms, artists, or vibes..."
                    className="w-full h-9 pl-9 pr-12 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-lg text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#8B5CF6]/50 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Unified De-Boxed Category Pills */}
                <div className="flex flex-nowrap items-center gap-1.5 w-full sm:w-auto max-w-full min-w-0 overflow-x-auto pb-1 pr-4 no-scrollbar [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] touch-pan-x">
                  {CATEGORIES.map((cat) => {
                    const isActive = activeCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCategory(cat)}
                        className={`h-8 px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          isActive
                            ? 'bg-black/[0.08] dark:bg-white/[0.1] text-[var(--text-primary)] font-semibold'
                            : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Directory Content Section */}
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-7">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)] mb-6">
              <div className="text-xs text-zinc-600 dark:text-[#9B96A9] flex items-center gap-1.5 font-mono">
                <span className="font-semibold text-[var(--text-primary)]">
                  {activeCategory === 'My Rooms'
                    ? filteredSavedRooms.length
                    : filteredRooms.length + filteredTapes.length}
                </span>
                <span>{activeCategory === 'My Rooms' ? 'saved rooms' : 'sessions available'}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  void fetchRooms();
                  void refreshSavedRooms();
                }}
                disabled={loading}
                className="btn-nocturne-glass h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium transition-all"
                title="Refresh directory"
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

            {!loading && !error && activeCategory === 'My Rooms' && (
              filteredSavedRooms.length === 0 ? (
                <div className="p-10 rounded-xl bg-white dark:bg-[#13131A] border border-black/[0.08] dark:border-white/[0.08] text-center flex flex-col items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#8B5CF6]/15 flex items-center justify-center text-[#8B5CF6]">
                    <Bookmark className="w-5 h-5" />
                  </div>
                  <h3 className="font-syne font-bold text-[var(--text-primary)] text-base">
                    No Saved Rooms Yet
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-[#9B96A9] max-w-md leading-relaxed">
                    Create a Public or Private room, or click <strong className="text-[var(--text-primary)]">Save Room</strong> inside any lounge to keep your playlists ready to relaunch anytime.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsCreateRoomOpen(true)}
                    className="btn-nocturne-glass mt-1 h-9 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Start a Room</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 w-full max-w-full min-w-0">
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
                      : 'Saved Room Playlist';
                    const isCopiedThis = copiedSlug === entry.slug;

                    return (
                      <RoomDirectoryCard
                        key={entry.slug}
                        title={formatRoomTitle(entry.title, entry.slug, entry.id)}
                        subtitle={attributionLabel}
                        eyebrowText={
                          entry.isPublic
                            ? 'Public · Listed in Lobby when live'
                            : 'Private · Link-only access'
                        }
                        isLive={Boolean(liveMatch) || isMinimizedHere}
                        listenerCount={liveMatch?.listenerCount || 0}
                        categoryLabel={`${entry.isPublic ? 'PUBLIC' : 'PRIVATE'}${entry.mood ? ` · ${entry.mood}` : ''}`}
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
                              className="btn-nocturne-glass h-7 w-7 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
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
                              className="btn-nocturne-glass h-7 px-2.5 rounded-full text-[11px] font-medium text-[var(--text-muted)] hover:text-rose-300 inline-flex items-center gap-1 shrink-0"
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
                        ctaClassName="btn-nocturne-glass"
                      />
                    );
                  })}
                </div>
              )
            )}

            {!loading && !error && activeCategory !== 'My Rooms' && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 w-full max-w-full min-w-0">
                {filteredRooms.map((room) => {
                  const isMinimizedHere = Boolean(
                    currentRoom?.id && (currentRoom.id === room.id || currentRoom.slug === room.slug)
                  );
                  return (
                    <RoomDirectoryCard
                      key={room.id}
                      title={formatRoomTitle(room.title, room.slug, room.id)}
                      subtitle={`Hosted by ${room.host?.name || 'Curator'}`}
                      eyebrowText={room.description || 'Real-time synchronized lounge'}
                      isLive
                      listenerCount={room.listenerCount}
                      categoryLabel={`COMMUNITY · ${room.vibeTag || 'Live Room'}`}
                      coverUrl={getLiveRoomCover(room)}
                      footerMeta={room.listenerCount > 0 ? `${room.listenerCount} listening` : 'Ready to play'}
                      ctaLabel="Tune In →"
                      activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                      onSelect={() => void router.push(`/room/${room.slug}`)}
                      ctaClassName="btn-nocturne-glass"
                    />
                  );
                })}

                {filteredTapes.map((tape) => {
                  const isMinimizedHere = Boolean(
                    currentRoom?.id &&
                      (currentRoom.slug === tape.id ||
                        currentRoom.title?.trim().toLowerCase() === tape.title.trim().toLowerCase())
                  );
                  return (
                    <RoomDirectoryCard
                      key={tape.id}
                      title={tape.title}
                      subtitle={tape.subtitle}
                      eyebrowText={`${tape.tracks[0]?.title} / ${tape.tracks[1]?.title}`}
                      isLive={isMinimizedHere}
                      categoryLabel={tape.mood}
                      coverUrl={tape.tracks[0]?.thumbnailUrl || 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg'}
                      footerMeta={`12 tracks · ${tape.totalDurationLabel?.match(/\d+m/)?.[0] || '52m'}`}
                      ctaLabel="Launch Room →"
                      activeSessionRole={isMinimizedHere ? (isHost ? 'host' : 'listener') : null}
                      isLoading={launchingTapeId === tape.id}
                      disabled={Boolean(launchingTapeId)}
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
            )}
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}
