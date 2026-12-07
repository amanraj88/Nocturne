import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLounge } from '@/context/LoungeContext';
import { formatTime, parseYouTubeVideoId } from '@/lib/utils';
import { sampleFreshRoomQueue } from '@/data/starterTapes';
import { resolveMoodAtmosphere } from '@/lib/moodAtmospheres';
import {
  Youtube,
  ChevronDown,
  X,
  Loader2,
  AlertCircle,
  Plus,
  Shuffle,
  Search,
  Check,
} from 'lucide-react';

interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channel: string;
  durationSeconds: number;
  thumbnailUrl: string;
}

export const QueueDock: React.FC<{ embeddedMobileTab?: boolean }> = ({ embeddedMobileTab = false }) => {
  const {
    currentRoom,
    queue,
    currentTrack,
    removeTrack,
    addTrackToQueue,
    clientId,
    clientName,
    isHost: contextIsHost,
    canControlPlayback: contextCanControlPlayback,
  } = useLounge();

  const [youtubeInputUrl, setYoutubeInputUrl] = useState('');
  const [isAddingUrl, setIsAddingUrl] = useState(false);
  const [isShufflingMix, setIsShufflingMix] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [isQueueExpanded, setIsQueueExpanded] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // In-room YouTube search dropdown state
  const [searchResults, setSearchResults] = useState<YouTubeSearchItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [lastSearchQuery, setLastSearchQuery] = useState('');
  const [addingVideoId, setAddingVideoId] = useState<string | null>(null);
  const [addedVideoIds, setAddedVideoIds] = useState<Record<string, boolean>>({});
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Role check: Host / Admin vs Member
  const isHost = Boolean(
    contextIsHost ||
    (currentRoom?.host?.id && (currentRoom.host.id === clientId || currentRoom.host.name === clientName))
  );
  const canControlQueue = Boolean(isHost || contextCanControlPlayback);

  const roomMood = resolveMoodAtmosphere(currentRoom?.vibeTag || currentRoom?.slug || currentRoom?.title);

  const handleShuffleFreshMix = async () => {
    if (!isHost || !roomMood || isShufflingMix) return;
    setIsShufflingMix(true);
    setInputError(null);
    try {
      const freshMix = sampleFreshRoomQueue(currentRoom?.slug || roomMood.id, 12);
      // Clear upcoming tracks before seeding a fresh 12-track rotation
      for (const oldTrack of upcomingQueue) {
        removeTrack(oldTrack.id);
      }
      for (const track of freshMix) {
        await addTrackToQueue({
          title: track.title,
          artist: track.artist,
          youtubeId: track.youtubeId,
          durationSeconds: track.durationSeconds,
          albumArt: track.thumbnailUrl,
          artworkId: currentRoom?.artworkId || 'noc-01',
          sourceType: 'youtube',
        });
      }
    } catch {
      setInputError('Could not shuffle a fresh mix. Please try again.');
    } finally {
      setIsShufflingMix(false);
    }
  };

  // Strict FIFO queue: all tracks after the active track
  const currentIdx = queue.findIndex((t) => t.id === currentTrack?.id);
  const upcomingQueue = currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue;
  const nextTrack = upcomingQueue.length > 0 ? upcomingQueue[0] : null;

  const trimmedComposerInput = youtubeInputUrl.trim();
  const isPlaylistInput =
    /[?&]list=([a-zA-Z0-9_-]+)/.test(trimmedComposerInput) &&
    (!trimmedComposerInput.includes('v=') || trimmedComposerInput.includes('/playlist'));
  const parsedDirectVideoId = trimmedComposerInput ? parseYouTubeVideoId(trimmedComposerInput) : null;
  const isDirectYouTubeInput = Boolean(parsedDirectVideoId || isPlaylistInput);

  const runYouTubeSearch = useCallback(async (query: string) => {
    const clean = query.trim();
    if (clean.length < 2) {
      setSearchResults([]);
      setIsDropdownOpen(false);
      return;
    }

    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);
    setIsDropdownOpen(true);
    setLastSearchQuery(clean);
    setInputError(null);

    try {
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(clean)}`, {
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (controller.signal.aborted) return;

      if (!res.ok) {
        setSearchResults([]);
        setInputError(data?.error || 'Could not search YouTube right now.');
        return;
      }

      setSearchResults(Array.isArray(data?.results) ? data.results : []);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setSearchResults([]);
      setInputError('YouTube search failed. You can also paste a YouTube link directly.');
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }

    if (!trimmedComposerInput || isDirectYouTubeInput || trimmedComposerInput.length < 2) {
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      setIsSearching(false);
      if (!trimmedComposerInput || isDirectYouTubeInput) {
        setSearchResults([]);
        setIsDropdownOpen(false);
      }
      return;
    }

    searchTimerRef.current = setTimeout(() => {
      void runYouTubeSearch(trimmedComposerInput);
    }, 400);

    return () => {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
    };
  }, [trimmedComposerInput, isDirectYouTubeInput, runYouTubeSearch]);

  useEffect(() => {
    if (!isDropdownOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        searchContainerRef.current?.contains(target) ||
        mobileSearchContainerRef.current?.contains(target)
      ) {
        return;
      }
      setIsDropdownOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen]);

  const handleAddSearchResult = async (result: YouTubeSearchItem) => {
    if (addingVideoId) return;
    setAddingVideoId(result.videoId);
    setInputError(null);
    try {
      const didAdd = await addTrackToQueue({
        title: result.title || 'YouTube Track',
        artist: result.channel || 'YouTube',
        youtubeId: result.videoId,
        durationSeconds: result.durationSeconds || 180,
        artworkId: currentRoom?.artworkId || 'noc-01',
        albumArt: result.thumbnailUrl || `https://i.ytimg.com/vi/${result.videoId}/hqdefault.jpg`,
        sourceType: 'youtube',
      });
      if (didAdd) {
        setAddedVideoIds((prev) => ({ ...prev, [result.videoId]: true }));
        setTimeout(() => {
          setAddedVideoIds((prev) => {
            if (!prev[result.videoId]) return prev;
            const next = { ...prev };
            delete next[result.videoId];
            return next;
          });
        }, 1600);
      } else {
        setInputError('Failed to add track to queue. Please try again.');
      }
    } catch {
      setInputError('Could not add this track. Please try again.');
    } finally {
      setAddingVideoId(null);
    }
  };

  // Handle adding a YouTube URL directly or immediately searching by text on submit
  const handleInlineAddYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = youtubeInputUrl.trim();
    if (!url || isAddingUrl) return;

    const isPlaylistUrl = /[?&]list=([a-zA-Z0-9_-]+)/.test(url) && (!url.includes('v=') || url.includes('/playlist'));
    const videoId = parseYouTubeVideoId(url);
    if (!videoId && !isPlaylistUrl) {
      if (url.length >= 2) {
        if (searchTimerRef.current) {
          clearTimeout(searchTimerRef.current);
          searchTimerRef.current = null;
        }
        await runYouTubeSearch(url);
        return;
      }
      setInputError('Type at least 2 characters to search YouTube or paste a valid URL.');
      return;
    }

    setIsAddingUrl(true);
    setInputError(null);

    try {
      const endpoint = isPlaylistUrl
        ? `/api/youtube/info?url=${encodeURIComponent(url)}`
        : `/api/youtube/info?id=${encodeURIComponent(videoId!)}`;

      const res = await fetch(endpoint);
      let info: any = null;
      try {
        info = await res.json();
      } catch {}

      // Handle Playlist batch insertion
      if (info && info.isPlaylist && Array.isArray(info.tracks)) {
        if (info.tracks.length === 0) {
          setInputError('Playlist is empty or contains no accessible tracks.');
          setIsAddingUrl(false);
          return;
        }

        for (const track of info.tracks) {
          await addTrackToQueue({
            title: track.title || 'YouTube Track',
            artist: info.playlistTitle || 'YouTube Playlist',
            youtubeId: track.youtubeId,
            durationSeconds: track.durationSeconds || 0,
            artworkId: currentRoom?.artworkId || 'noc-01',
            albumArt: track.thumbnailUrl || `https://i.ytimg.com/vi/${track.youtubeId}/hqdefault.jpg`,
            sourceType: 'youtube',
          });
        }

        setYoutubeInputUrl('');
        setInputError(null);
        return;
      }

      let title = 'YouTube Track';
      let artist = 'YouTube Broadcast';
      let thumbnail = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '';
      let durationSeconds = 0;

      if (res.ok && info && info.valid !== false) {
        title = info.title || title;
        artist = info.artist || artist;
        thumbnail = info.thumbnail || thumbnail;
        durationSeconds = info.durationSeconds || 0;
      } else if (res.status === 400 || (info && info.valid === false && res.status !== 503)) {
        setInputError(info?.error || 'Could not resolve YouTube video info.');
        setIsAddingUrl(false);
        return;
      }

      if (!info) {
        info = { durationSeconds: 0 };
      }

      const didAdd = await addTrackToQueue({
        title: title || 'YouTube Track',
        artist: artist || 'YouTube Broadcast',
        youtubeId: (info && info.videoId) || videoId || '',
        durationSeconds: info.durationSeconds || 0,
        artworkId: currentRoom?.artworkId || 'noc-01',
        albumArt: thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        sourceType: 'youtube',
      });

      if (didAdd) {
        setYoutubeInputUrl('');
        setInputError(null);
      } else {
        setInputError('Failed to add track to queue. Please try again.');
      }
    } catch (err: any) {
      setInputError(err?.message || 'Error processing YouTube URL.');
    } finally {
      setIsAddingUrl(false);
    }
  };

  if (embeddedMobileTab) {
    return (
      <div className="flex-1 min-h-0 flex flex-col w-full bg-[var(--bg-panel)] overflow-hidden">
        {/* Pinned Search / URL Composer */}
        <div ref={mobileSearchContainerRef} className="relative p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)]/50 shrink-0">
          <form onSubmit={handleInlineAddYouTube} className="w-full">
            <div className="w-full h-9 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-subtle)] focus-within:border-[#F43F5E]/55 px-2.5 flex items-center gap-2 transition-all shadow-inner">
              <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <input
                type="text"
                value={youtubeInputUrl}
                onFocus={() => {
                  if (searchResults.length > 0 && !isDirectYouTubeInput && trimmedComposerInput.length >= 2) {
                    setIsDropdownOpen(true);
                  }
                }}
                onChange={(e) => {
                  setYoutubeInputUrl(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Search YouTube or paste URL..."
                className="flex-1 bg-transparent border-0 p-0 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:ring-0 focus:outline-none min-w-0"
                aria-label="Add YouTube URL"
              />
              {youtubeInputUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setYoutubeInputUrl('');
                    setSearchResults([]);
                    setIsDropdownOpen(false);
                    setInputError(null);
                  }}
                  className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={isAddingUrl || isSearching || !youtubeInputUrl.trim()}
                className="h-7 px-3 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-40 text-white text-xs font-medium shrink-0 flex items-center gap-1 transition-colors"
                title="Add YouTube URL"
              >
                {isAddingUrl ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Adding…</span>
                  </>
                ) : isSearching ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Searching…</span>
                  </>
                ) : isDirectYouTubeInput || !trimmedComposerInput ? (
                  <span>+ Add</span>
                ) : (
                  <>
                    <Search className="w-3 h-3" />
                    <span>Search</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {isDropdownOpen && !isDirectYouTubeInput && trimmedComposerInput.length >= 2 && (
            <div
              role="listbox"
              aria-label="YouTube search results"
              className="mt-2 rounded-xl bg-[var(--bg-panel)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
            >
              <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-recessed)]/60">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] truncate">
                  {isSearching ? 'Searching YouTube…' : `Results for "${lastSearchQuery || trimmedComposerInput}"`}
                </span>
                <button
                  type="button"
                  onClick={() => setIsDropdownOpen(false)}
                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                  aria-label="Close search results"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-[220px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
                {isSearching ? (
                  <div className="px-3 py-4 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
                    <span>Finding playable YouTube tracks…</span>
                  </div>
                ) : searchResults.length === 0 ? (
                  <div className="px-3 py-3 text-center text-xs text-[var(--text-muted)]">
                    No playable YouTube tracks found.
                  </div>
                ) : (
                  searchResults.map((result) => {
                    const isAdded = Boolean(addedVideoIds[result.videoId]);
                    const isAddingThis = addingVideoId === result.videoId;
                    return (
                      <div
                        key={result.videoId}
                        className="px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-recessed)]/70 transition-colors"
                      >
                        <img
                          src={result.thumbnailUrl}
                          alt={result.title}
                          className="w-12 h-9 rounded-md object-cover shrink-0 border border-white/10 bg-black"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {result.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                            {result.channel}
                            {result.durationSeconds > 0 ? ` · ${formatTime(result.durationSeconds)}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isAddingThis || Boolean(addingVideoId && addingVideoId !== result.videoId)}
                          onClick={() => void handleAddSearchResult(result)}
                          className="btn-nocturne-glass h-7 px-2.5 rounded-md text-[11px] font-medium shrink-0 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          {isAddingThis ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Adding</span>
                            </>
                          ) : isAdded ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>Added</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {inputError && (
            <div className="mt-2 p-2 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="truncate">{inputError}</span>
              </div>
              <button
                type="button"
                onClick={() => setInputError(null)}
                className="text-rose-400 hover:text-white p-0.5 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Full Embedded Queue List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]/50 p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          {isHost && roomMood && (
            <div className="px-2 py-2 mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                {roomMood.label} Vault · 12-track shuffle
              </span>
              <button
                type="button"
                onClick={() => void handleShuffleFreshMix()}
                disabled={isShufflingMix}
                className="btn-nocturne-glass h-7 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {isShufflingMix ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Shuffle className="w-3 h-3" />
                )}
                <span>Shuffle Fresh Mix</span>
              </button>
            </div>
          )}
          {upcomingQueue.length === 0 ? (
            <div className="p-8 text-xs font-mono text-[var(--text-muted)] text-center leading-relaxed">
              Queue is empty — search a song above or paste a YouTube link.
            </div>
          ) : (
            upcomingQueue.map((track, idx) => {
              const canRemove = Boolean(
                canControlQueue ||
                (track.addedBy?.id && track.addedBy.id === clientId) ||
                ((track as any).addedByUid && (track as any).addedByUid === clientId)
              );

              return (
                <div
                  key={track.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-2.5 hover:bg-[var(--bg-recessed)]/60 rounded-lg transition-colors group min-w-0 w-full overflow-hidden"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                    <span className="font-mono text-xs text-[var(--text-muted)] w-5 shrink-0 text-center">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="w-9 h-9 rounded-md overflow-hidden bg-black shrink-0 border border-white/10 relative">
                      {track.albumArt ? (
                        <img
                          src={track.albumArt}
                          alt={track.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#181324] flex items-center justify-center text-[9px] font-mono text-zinc-400">
                          YT
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <h4 className="text-xs font-medium text-[var(--text-primary)] truncate min-w-0 flex-1">
                        {track.title}
                      </h4>
                      <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5 min-w-0">
                        {track.artist ? `${track.artist} · ` : ''}Added by {track.addedBy?.name || 'Curator'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '—:—'}
                    </span>
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => removeTrack(track.id)}
                        className="p-1.5 text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-all"
                        title="Remove from queue"
                        aria-label="Remove track"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Desktop Locked 88px Right Dock Architecture (hidden on mobile < lg) */}
      <div className="hidden lg:flex flex-col w-full bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] shrink-0 relative z-20">
      {/* ================================================================== */}
      {/* ROW 1 (44px): Unified Composer Capsule                              */}
      {/* Invariant: Add YouTube URL                                         */}
      {/* Invariant: Add Music                                               */}
      {/* Invariant: bg-mineral                                              */}
      {/* ================================================================== */}
      <div ref={searchContainerRef} className="relative shrink-0">
      <div className="h-[44px] px-3 flex items-center border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] shrink-0">
        <form onSubmit={handleInlineAddYouTube} className="w-full">
          <div className="w-full h-8 rounded-lg bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus-within:border-[#8B5CF6]/50 px-2.5 flex items-center gap-2 transition-colors shadow-inner">
            <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <input
              type="text"
              value={youtubeInputUrl}
              onFocus={() => {
                if (searchResults.length > 0 && !isDirectYouTubeInput && trimmedComposerInput.length >= 2) {
                  setIsDropdownOpen(true);
                }
              }}
              onChange={(e) => {
                setYoutubeInputUrl(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="Search a song on YouTube or paste URL..."
              className="flex-1 bg-transparent border-none p-0 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:ring-0 focus:outline-none min-w-0"
              aria-label="Add YouTube URL"
            />
            {youtubeInputUrl && (
              <button
                type="button"
                onClick={() => {
                  setYoutubeInputUrl('');
                  setSearchResults([]);
                  setIsDropdownOpen(false);
                  setInputError(null);
                }}
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={isAddingUrl || isSearching || !youtubeInputUrl.trim()}
              className="h-6 px-2.5 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-40 text-white text-[11px] font-medium shrink-0 flex items-center gap-1 transition-colors"
              title="Add YouTube URL"
            >
              {isAddingUrl ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Adding…</span>
                </>
              ) : isSearching ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Searching…</span>
                </>
              ) : isDirectYouTubeInput || !trimmedComposerInput ? (
                <span>+ Add</span>
              ) : (
                <>
                  <Search className="w-3 h-3" />
                  <span>Search</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Desktop Search Results Smoked-Glass Dropdown */}
      {isDropdownOpen && !isDirectYouTubeInput && trimmedComposerInput.length >= 2 && (
        <div
          role="listbox"
          aria-label="YouTube search results"
          className="absolute left-3 right-3 top-[46px] z-50 rounded-xl bg-[var(--bg-panel)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-recessed)]/60">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] truncate">
              {isSearching ? 'Searching YouTube…' : `Results for "${lastSearchQuery || trimmedComposerInput}"`}
            </span>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(false)}
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              aria-label="Close search results"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="max-h-[296px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
            {isSearching ? (
              <div className="px-3 py-5 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
                <span>Finding playable YouTube tracks…</span>
              </div>
            ) : searchResults.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                No playable YouTube tracks found. Try another query or paste a link directly.
              </div>
            ) : (
              searchResults.map((result) => {
                const isAdded = Boolean(addedVideoIds[result.videoId]);
                const isAddingThis = addingVideoId === result.videoId;
                return (
                  <div
                    key={result.videoId}
                    className="px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-recessed)]/70 transition-colors"
                  >
                    <img
                      src={result.thumbnailUrl}
                      alt={result.title}
                      className="w-12 h-9 rounded-md object-cover shrink-0 border border-white/10 bg-black"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {result.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                        {result.channel}
                        {result.durationSeconds > 0 ? ` · ${formatTime(result.durationSeconds)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isAddingThis || Boolean(addingVideoId && addingVideoId !== result.videoId)}
                      onClick={() => void handleAddSearchResult(result)}
                      className="btn-nocturne-glass h-7 px-2.5 rounded-md text-[11px] font-medium shrink-0 inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      {isAddingThis ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Adding</span>
                        </>
                      ) : isAdded ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Added</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
      </div>

      {/* Persistent Inline Error Banner */}
      {inputError && (
        <div className="px-3 py-1.5 bg-rose-500/10 border-b border-rose-500/20 text-rose-300 text-xs flex items-center justify-between gap-2 shrink-0 animate-in fade-in duration-150">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span className="truncate">{inputError}</span>
          </div>
          <button
            type="button"
            onClick={() => setInputError(null)}
            className="text-rose-400 hover:text-white p-0.5 shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================================================================== */}
      {/* ROW 2 (44px): Expandable Up Next Drawer Trigger                     */}
      {/* ================================================================== */}
      <div
        onClick={() => setIsQueueExpanded(!isQueueExpanded)}
        className="h-[44px] px-3.5 flex items-center justify-between cursor-pointer hover:bg-[var(--bg-elevated)]/60 transition-colors select-none shrink-0"
        title={isQueueExpanded ? 'Collapse queue' : 'Expand upcoming queue'}
      >
        <span className="flex items-center gap-1.5 font-mono text-xs text-[var(--text-primary)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6]" />
          <span>
            Up Next · {upcomingQueue.length} {upcomingQueue.length === 1 ? 'track' : 'tracks'}
          </span>
        </span>

        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs text-[var(--text-muted)] truncate max-w-[165px]">
            {nextTrack ? `Next: ${nextTrack.title}` : 'Queue empty'}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform duration-200 shrink-0 ${
              isQueueExpanded ? 'rotate-180 text-[var(--text-primary)]' : ''
            }`}
          />
        </div>
      </div>

      {/* ================================================================== */}
      {/* EXPANDABLE FIFO QUEUE SHEET (Opens directly below Row 2)           */}
      {/* ================================================================== */}
      {isQueueExpanded && (
        <div className="max-h-[260px] overflow-y-auto bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] shadow-2xl z-30 transition-all divide-y divide-[var(--border-subtle)]/50">
          {isHost && roomMood && (
            <div className="px-3 py-2 bg-[var(--bg-recessed)]/50 flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                {roomMood.label} Vault · 12-track shuffle
              </span>
              <button
                type="button"
                onClick={() => void handleShuffleFreshMix()}
                disabled={isShufflingMix}
                className="btn-nocturne-glass h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                {isShufflingMix ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Shuffle className="w-3 h-3" />
                )}
                <span>Shuffle Fresh Mix</span>
              </button>
            </div>
          )}
          {upcomingQueue.length === 0 ? (
            <div className="p-4 text-xs font-mono text-[var(--text-muted)] text-center leading-relaxed">
              Queue is empty — paste a YouTube link above to line up the next track.
            </div>
          ) : (
            upcomingQueue.map((track, idx) => {
              // Role-gated removal: Host & Admins can remove any; Member only tracks they added
              const canRemove = Boolean(
                canControlQueue ||
                (track.addedBy?.id && track.addedBy.id === clientId) ||
                ((track as any).addedByUid && (track as any).addedByUid === clientId)
              );

              return (
                <div
                  key={track.id}
                  className="px-3 py-2 flex items-center justify-between gap-2.5 hover:bg-[var(--bg-recessed)]/60 transition-colors group min-w-0 w-full overflow-hidden"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                    {/* Monospace index */}
                    <span className="font-mono text-[11px] text-[var(--text-muted)] w-5 shrink-0 text-center">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    {/* 32x32 Thumbnail */}
                    <div className="w-8 h-8 rounded-md overflow-hidden bg-black shrink-0 border border-white/10 relative">
                      {track.albumArt ? (
                        <img
                          src={track.albumArt}
                          alt={track.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#181324] flex items-center justify-center text-[9px] font-mono text-zinc-400">
                          YT
                        </div>
                      )}
                    </div>

                    {/* Title & Curator */}
                    <div className="min-w-0 flex-1 overflow-hidden">
                      <h4 className="text-xs font-medium text-[var(--text-primary)] truncate min-w-0 flex-1">
                        {track.title}
                      </h4>
                      <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5 min-w-0">
                        {track.artist ? `${track.artist} · ` : ''}Added by {track.addedBy?.name || 'Curator'}
                      </p>
                    </div>
                  </div>

                  {/* Right: Duration & Remove action */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '—:—'}
                    </span>

                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => removeTrack(track.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-rose-400 transition-all"
                        title="Remove from queue"
                        aria-label="Remove track"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
      </div>

      {/* ================================================================== */}
      {/* 2. MOBILE PERSISTENT 40px UP NEXT BAR (< lg)                         */}
      {/* ================================================================== */}
      <div
        onClick={() => setIsMobileDrawerOpen(true)}
        className="lg:hidden h-10 px-3.5 flex items-center justify-between cursor-pointer bg-[var(--bg-panel)] border-b border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]/60 transition-colors select-none shrink-0 w-full max-w-full min-w-0 overflow-hidden"
        title="Open Queue & Add Music"
      >
        <span className="flex items-center gap-1.5 font-mono text-xs text-[var(--text-primary)] min-w-0 overflow-hidden">
          <span className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] shrink-0" />
          <span className="truncate min-w-0">
            {nextTrack
              ? `Next: ${nextTrack.title}${nextTrack.artist ? ` · ${nextTrack.artist}` : ''}`
              : 'Queue empty'}
          </span>
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsMobileDrawerOpen(true);
          }}
          className="text-xs font-mono font-medium text-[#8B5CF6] hover:text-[#7C3AED] flex items-center gap-1 transition-colors shrink-0 ml-2"
        >
          <span>{upcomingQueue.length === 0 ? '+ Add a song' : `Up Next (${upcomingQueue.length})`}</span>
        </button>
      </div>

      {/* ================================================================== */}
      {/* 3. MOBILE 75dvh SLIDE-UP BOTTOM SHEET DRAWER                         */}
      {/* ================================================================== */}
      {isMobileDrawerOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 z-40 lg:hidden animate-in fade-in duration-200"
            onClick={() => setIsMobileDrawerOpen(false)}
          />

          {/* 75dvh Sheet */}
          <div className="fixed inset-x-0 bottom-0 h-[75dvh] z-50 rounded-t-2xl bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] shadow-2xl flex flex-col lg:hidden animate-in slide-in-from-bottom duration-200">
            {/* Top Drag Handle + Header */}
            <div className="pt-2.5 pb-2 px-4 border-b border-[var(--border-subtle)] flex flex-col gap-1.5 shrink-0">
              <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] self-center mb-1" />
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#8B5CF6]" />
                  <span>Up Next · {upcomingQueue.length} {upcomingQueue.length === 1 ? 'track' : 'tracks'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-recessed)] transition-colors"
                  aria-label="Close queue sheet"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Pinned YouTube Search / URL Composer Capsule */}
            <div ref={mobileSearchContainerRef} className="relative p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)]/50 shrink-0">
              <form onSubmit={handleInlineAddYouTube} className="w-full">
                <div className="w-full h-9 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-subtle)] focus-within:border-[#8B5CF6]/50 px-2.5 flex items-center gap-2 transition-colors shadow-inner">
                  <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <input
                    type="text"
                    value={youtubeInputUrl}
                    onFocus={() => {
                      if (searchResults.length > 0 && !isDirectYouTubeInput && trimmedComposerInput.length >= 2) {
                        setIsDropdownOpen(true);
                      }
                    }}
                    onChange={(e) => {
                      setYoutubeInputUrl(e.target.value);
                      if (inputError) setInputError(null);
                    }}
                    placeholder="Search a song on YouTube or paste URL..."
                    className="flex-1 bg-transparent border-none p-0 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:ring-0 focus:outline-none min-w-0"
                    aria-label="Add YouTube URL"
                  />
                  {youtubeInputUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setYoutubeInputUrl('');
                        setSearchResults([]);
                        setIsDropdownOpen(false);
                        setInputError(null);
                      }}
                      className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isAddingUrl || isSearching || !youtubeInputUrl.trim()}
                    className="h-7 px-3 rounded-md bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-40 text-white text-xs font-medium shrink-0 flex items-center gap-1 transition-colors"
                    title="Add YouTube URL"
                  >
                    {isAddingUrl ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Adding…</span>
                      </>
                    ) : isSearching ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Searching…</span>
                      </>
                    ) : isDirectYouTubeInput || !trimmedComposerInput ? (
                      <span>+ Add</span>
                    ) : (
                      <>
                        <Search className="w-3 h-3" />
                        <span>Search</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {isDropdownOpen && !isDirectYouTubeInput && trimmedComposerInput.length >= 2 && (
                <div
                  role="listbox"
                  aria-label="YouTube search results"
                  className="mt-2 rounded-xl bg-[var(--bg-panel)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
                >
                  <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-recessed)]/60">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] truncate">
                      {isSearching ? 'Searching YouTube…' : `Results for "${lastSearchQuery || trimmedComposerInput}"`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsDropdownOpen(false)}
                      className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                      aria-label="Close search results"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="max-h-[240px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
                    {isSearching ? (
                      <div className="px-3 py-4 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
                        <span>Finding playable YouTube tracks…</span>
                      </div>
                    ) : searchResults.length === 0 ? (
                      <div className="px-3 py-3 text-center text-xs text-[var(--text-muted)]">
                        No playable YouTube tracks found.
                      </div>
                    ) : (
                      searchResults.map((result) => {
                        const isAdded = Boolean(addedVideoIds[result.videoId]);
                        const isAddingThis = addingVideoId === result.videoId;
                        return (
                          <div
                            key={result.videoId}
                            className="px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-recessed)]/70 transition-colors"
                          >
                            <img
                              src={result.thumbnailUrl}
                              alt={result.title}
                              className="w-12 h-9 rounded-md object-cover shrink-0 border border-white/10 bg-black"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                                {result.title}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                                {result.channel}
                                {result.durationSeconds > 0 ? ` · ${formatTime(result.durationSeconds)}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={isAddingThis || Boolean(addingVideoId && addingVideoId !== result.videoId)}
                              onClick={() => void handleAddSearchResult(result)}
                              className="btn-nocturne-glass h-7 px-2.5 rounded-md text-[11px] font-medium shrink-0 inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              {isAddingThis ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>Adding</span>
                                </>
                              ) : isAdded ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span>Added</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Add</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {inputError && (
                <div className="mt-2 p-2 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-md flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="truncate">{inputError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInputError(null)}
                    className="text-rose-400 hover:text-white p-0.5 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable Queue List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)]/50 p-2">
              {isHost && roomMood && (
                <div className="px-2 py-2 mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                    {roomMood.label} Vault · 12-track shuffle
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleShuffleFreshMix()}
                    disabled={isShufflingMix}
                    className="btn-nocturne-glass h-7 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    {isShufflingMix ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Shuffle className="w-3 h-3" />
                    )}
                    <span>Shuffle Fresh Mix</span>
                  </button>
                </div>
              )}
              {upcomingQueue.length === 0 ? (
                <div className="p-8 text-xs font-mono text-[var(--text-muted)] text-center leading-relaxed">
                  Queue is empty — paste a YouTube link above to line up the next track.
                </div>
              ) : (
                upcomingQueue.map((track, idx) => {
                  const canRemove = Boolean(
                    canControlQueue ||
                    (track.addedBy?.id && track.addedBy.id === clientId) ||
                    ((track as any).addedByUid && (track as any).addedByUid === clientId)
                  );

                  return (
                    <div
                      key={track.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2.5 hover:bg-[var(--bg-recessed)]/60 rounded-lg transition-colors group min-w-0 w-full overflow-hidden"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                        <span className="font-mono text-xs text-[var(--text-muted)] w-5 shrink-0 text-center">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="w-9 h-9 rounded-md overflow-hidden bg-black shrink-0 border border-white/10 relative">
                          {track.albumArt ? (
                            <img
                              src={track.albumArt}
                              alt={track.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-[#181324] flex items-center justify-center text-[9px] font-mono text-zinc-400">
                              YT
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <h4 className="text-xs font-medium text-[var(--text-primary)] truncate min-w-0 flex-1">
                            {track.title}
                          </h4>
                          <p className="text-[10px] text-[var(--text-muted)] truncate mt-0.5 min-w-0">
                            {track.artist ? `${track.artist} · ` : ''}Added by {track.addedBy?.name || 'Curator'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="font-mono text-xs text-[var(--text-muted)]">
                          {track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '—:—'}
                        </span>
                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => removeTrack(track.id)}
                            className="p-1.5 text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-all"
                            title="Remove from queue"
                            aria-label="Remove track"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
};
