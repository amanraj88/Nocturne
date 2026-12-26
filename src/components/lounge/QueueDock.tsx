import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLounge } from '@/context/LoungeContext';
import { formatTime, parseYouTubeVideoId } from '@/lib/utils';
import { detectPlaylistUrl, type ExternalMediaKind } from '@/lib/playlistParser';
import { sampleFreshRoomQueue } from '@/data/starterTapes';
import { resolveMoodAtmosphere } from '@/lib/moodAtmospheres';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { BarVisualizer } from '@/components/lounge/BarVisualizer';
import NumberFlow from '@number-flow/react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { toast } from 'sonner';
import {
  Youtube,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
  AlertCircle,
  Plus,
  Shuffle,
  Search,
  Check,
  Trash2,
  ListStart,
  MoreHorizontal,
  ListMusic,
  Play,
  SlidersHorizontal,
  GripVertical,
} from 'lucide-react';

interface YouTubeSearchItem {
  videoId: string;
  title: string;
  channel: string;
  durationSeconds: number;
  thumbnailUrl: string;
}

interface PlaylistPreviewData {
  url: string;
  provider: 'spotify' | 'youtube';
  kind: ExternalMediaKind;
  displayProvider: 'Spotify' | 'YouTube' | 'YT Music';
  playlistTitle: string;
  totalFound: number;
  resolvedTracks: Array<{
    videoId: string;
    title: string;
    artist: string;
    duration: number;
    thumbnail: string;
  }>;
  unresolvedTracks: Array<{
    title: string;
    artist: string;
  }>;
  truncatedByEmbedLimit: boolean;
}

interface PlaylistImportProgress {
  active: boolean;
  playlistTitle: string;
  provider: string;
  imported: number;
  total: number;
}

export const QueueDock: React.FC<{ embeddedMobileTab?: boolean }> = ({ embeddedMobileTab = false }) => {
  const {
    currentRoom,
    queue,
    currentTrack,
    isPlaying,
    playbackStatus,
    isPlaybackAdvancing,
    removeTrack,
    addTrackToQueue,
    addTracksBatch,
    setPlaylistImporting,
    emitPlaylistImportNotice,
    shuffleUpcomingQueue,
    playTrackNext,
    selectTrack,
    moveQueueTrack,
    reorderUpcomingTrack,
    clearUpcomingQueue,
    savedPlaylists,
    linkedPlaylist,
    queuePlaylistStatus,
    lastImportedPlaylistName,
    saveCurrentQueueAsPlaylist,
    deleteSavedPlaylist,
    loadSavedPlaylistIntoQueue,
    clientId,
    authUid,
    clientName,
    isHost: contextIsHost,
    canControlPlayback: contextCanControlPlayback,
  } = useLounge();

  const [youtubeInputUrl, setYoutubeInputUrl] = useState('');
  const [isAddingUrl, setIsAddingUrl] = useState(false);
  const [isShufflingMix, setIsShufflingMix] = useState(false);
  const [isQueueActionBusy, setIsQueueActionBusy] = useState(false);
  const [isHoldingClear, setIsHoldingClear] = useState(false);
  const clearHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [openTrackMenuId, setOpenTrackMenuId] = useState<string | null>(null);
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false);
  const mobileRowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [dragReorder, setDragReorder] = useState<{
    trackId: string;
    originIdx: number;
    targetIdx: number;
    deltaY: number;
    rowHeight: number;
  } | null>(null);
  const dragReorderRef = useRef<{
    trackId: string;
    originIdx: number;
    targetIdx: number;
    startY: number;
    deltaY: number;
    rowHeight: number;
  } | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [isQueueExpanded, setIsQueueExpanded] = useState(true);

  // Reusable Saved Playlists popover state
  const [isSavedPlaylistsOpen, setIsSavedPlaylistsOpen] = useState(false);
  const [loadingSavedPlaylistId, setLoadingSavedPlaylistId] = useState<string | null>(null);
  const [playlistNameDraft, setPlaylistNameDraft] = useState('');
  const [playlistSavedNotice, setPlaylistSavedNotice] = useState<string | null>(null);
  const [saveMorphPhase, setSaveMorphPhase] = useState<'idle' | 'saving' | 'saved'>('idle');
  const saveMorphTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const [swipeRow, setSwipeRow] = useState<{ trackId: string; offsetX: number; isDragging: boolean } | null>(null);
  const swipeGestureRef = useRef<{
    trackId: string;
    startX: number;
    startY: number;
    active: boolean;
    verticalLocked: boolean;
  } | null>(null);

  // In-room YouTube search dropdown state
  const [searchResults, setSearchResults] = useState<YouTubeSearchItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [lastSearchQuery, setLastSearchQuery] = useState('');
  const [addingVideoId, setAddingVideoId] = useState<string | null>(null);
  const [addedVideoIds, setAddedVideoIds] = useState<Record<string, boolean>>({});
  const [recentlyAddedTrackIds, setRecentlyAddedTrackIds] = useState<Record<string, boolean>>({});
  const [queueListRef] = useAutoAnimate<HTMLDivElement>({ duration: 200 });
  const prevQueueIdsRef = useRef<Set<string> | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchContainerRef = useRef<HTMLDivElement | null>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Progressive playlist import state
  const [playlistPreview, setPlaylistPreview] = useState<PlaylistPreviewData | null>(null);
  const [isFetchingPlaylist, setIsFetchingPlaylist] = useState(false);
  const [importProgress, setImportProgress] = useState<PlaylistImportProgress | null>(null);
  const playlistFetchAbortRef = useRef<AbortController | null>(null);
  const inFlightPlaylistFetchRef = useRef<{ url: string; promise: Promise<PlaylistPreviewData | null> } | null>(null);
  const importAbortRef = useRef<AbortController | null>(null);
  const importCancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      playlistFetchAbortRef.current?.abort();
      importAbortRef.current?.abort();
      if (clearHoldTimerRef.current) clearTimeout(clearHoldTimerRef.current);
      saveMorphTimersRef.current.forEach((t) => clearTimeout(t));
      saveMorphTimersRef.current = [];
    };
  }, []);

  const focusQueueSearchInput = useCallback(() => {
    const target = embeddedMobileTab ? mobileSearchInputRef.current : desktopSearchInputRef.current;
    if (!target) return;
    target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    target.focus({ preventScroll: true });
  }, [embeddedMobileTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFocusEvent = () => {
      const isMobileViewport = window.innerWidth < 1024;
      if (embeddedMobileTab !== isMobileViewport) return;
      if (!embeddedMobileTab) {
        setIsQueueExpanded(true);
      }
      requestAnimationFrame(() => {
        focusQueueSearchInput();
      });
    };
    window.addEventListener('nocturne:focus-queue-search', handleFocusEvent);
    return () => window.removeEventListener('nocturne:focus-queue-search', handleFocusEvent);
  }, [embeddedMobileTab, focusQueueSearchInput]);

  // Role check: Host / Admin vs Member
  const isHost = Boolean(
    contextIsHost ||
    (currentRoom?.host?.id && currentRoom.host.id === clientId)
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

  useEffect(() => {
    const currentIds = new Set(queue.map((t) => t.id));
    if (prevQueueIdsRef.current === null) {
      prevQueueIdsRef.current = currentIds;
      return;
    }
    const newlyAdded: string[] = [];
    currentIds.forEach((id) => {
      if (!prevQueueIdsRef.current?.has(id)) {
        newlyAdded.push(id);
      }
    });
    prevQueueIdsRef.current = currentIds;
    if (newlyAdded.length === 0 || newlyAdded.length > 3) return;

    setRecentlyAddedTrackIds((prev) => {
      const next = { ...prev };
      for (const id of newlyAdded) next[id] = true;
      return next;
    });
    const timer = setTimeout(() => {
      setRecentlyAddedTrackIds((prev) => {
        const next = { ...prev };
        for (const id of newlyAdded) delete next[id];
        return next;
      });
    }, 750);
    return () => clearTimeout(timer);
  }, [queue]);

  const handleRemoveTrackWithUndo = useCallback(
    (track: (typeof queue)[number], originalUpcomingIdx: number) => {
      const removedTrack = { ...track };
      removeTrack(track.id);
      let undone = false;
      toast(`Removed "${removedTrack.title}"`, {
        id: `undo-remove-${removedTrack.id}`,
        duration: 5000,
        action: {
          label: 'Undo',
          onClick: () => {
            if (undone) return;
            undone = true;
            void (async () => {
              try {
                const didRestore = await addTrackToQueue({
                  id: removedTrack.id,
                  title: removedTrack.title,
                  artist: removedTrack.artist,
                  youtubeId: removedTrack.youtubeId,
                  durationSeconds: removedTrack.durationSeconds,
                  albumArt: removedTrack.albumArt,
                  artworkId: removedTrack.artworkId,
                  sourceType: removedTrack.sourceType,
                  storagePath: removedTrack.storagePath,
                  fileName: removedTrack.fileName,
                  audioUrl: removedTrack.audioUrl,
                  isLocalFile: removedTrack.isLocalFile,
                });
                if (didRestore) {
                  if (canControlQueue && originalUpcomingIdx >= 0) {
                    await reorderUpcomingTrack(removedTrack.id, originalUpcomingIdx);
                  }
                  toast.success('Track restored', {
                    id: `undo-status-${removedTrack.id}`,
                    duration: 2000,
                  });
                } else {
                  toast.error('Could not restore track', {
                    id: `undo-status-${removedTrack.id}`,
                  });
                }
              } catch {
                toast.error('Could not restore track', {
                  id: `undo-status-${removedTrack.id}`,
                });
              }
            })();
          },
        },
      });
    },
    [removeTrack, addTrackToQueue, reorderUpcomingTrack, canControlQueue]
  );

  // Strict FIFO queue: all tracks after the active track (match by id or youtubeId fallback)
  const currentIdx = currentTrack
    ? queue.findIndex(
        (t) =>
          t.id === currentTrack.id ||
          (Boolean(currentTrack.youtubeId) && t.youtubeId === currentTrack.youtubeId)
      )
    : -1;
  const upcomingQueue = currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue;
  const nextTrack = upcomingQueue.length > 0 ? upcomingQueue[0] : null;
  const [queueBadgePop, setQueueBadgePop] = useState(false);
  const prevUpcomingCountRef = useRef<number>(upcomingQueue.length);

  useEffect(() => {
    if (upcomingQueue.length > prevUpcomingCountRef.current) {
      setQueueBadgePop(false);
      const raf = requestAnimationFrame(() => setQueueBadgePop(true));
      const t = setTimeout(() => setQueueBadgePop(false), 240);
      prevUpcomingCountRef.current = upcomingQueue.length;
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(t);
      };
    }
    prevUpcomingCountRef.current = upcomingQueue.length;
  }, [upcomingQueue.length]);

  const startClearHold = useCallback(() => {
    if (isQueueActionBusy || clearHoldTimerRef.current) return;
    setIsHoldingClear(true);
    clearHoldTimerRef.current = setTimeout(() => {
      clearHoldTimerRef.current = null;
      setIsHoldingClear(false);
      void handleQueueToolbarAction(clearUpcomingQueue);
    }, 850);
  }, [isQueueActionBusy, clearUpcomingQueue]);

  const cancelClearHold = useCallback(() => {
    if (clearHoldTimerRef.current) {
      clearTimeout(clearHoldTimerRef.current);
      clearHoldTimerRef.current = null;
    }
    setIsHoldingClear(false);
  }, []);

  useEffect(() => {
    if (!openTrackMenuId) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const menuContainer = target?.closest('[data-queue-row-menu]');
      if (!menuContainer || menuContainer.getAttribute('data-queue-row-id') !== openTrackMenuId) {
        setOpenTrackMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenTrackMenuId(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openTrackMenuId]);

  const handleQueueToolbarAction = async (fn: () => Promise<void>) => {
    if (isQueueActionBusy) return;
    setIsQueueActionBusy(true);
    try {
      await fn();
    } finally {
      setIsQueueActionBusy(false);
    }
  };

  const toggleSavedPlaylistsPopover = () => {
    setIsDropdownOpen(false);
    setIsSavedPlaylistsOpen((prev) => {
      const next = !prev;
      if (next) {
        setPlaylistNameDraft(
          linkedPlaylist?.name || lastImportedPlaylistName || currentRoom?.title || 'Nocturne Mix'
        );
      }
      return next;
    });
  };

  const runSaveMorph = (targetName?: string) => {
    if (saveMorphPhase !== 'idle') return;
    saveMorphTimersRef.current.forEach((t) => clearTimeout(t));
    saveMorphTimersRef.current = [];
    setSaveMorphPhase('saving');
    const t1 = setTimeout(() => {
      const saved = saveCurrentQueueAsPlaylist(targetName);
      if (saved) {
        setSaveMorphPhase('saved');
        setPlaylistSavedNotice(`${targetName === linkedPlaylist?.name ? 'Updated' : 'Saved'} "${saved.name}"`);
        const t2 = setTimeout(() => {
          setSaveMorphPhase('idle');
        }, 900);
        const t3 = setTimeout(() => {
          setPlaylistSavedNotice(null);
        }, 2600);
        saveMorphTimersRef.current.push(t2, t3);
      } else {
        setSaveMorphPhase('idle');
      }
    }, 180);
    saveMorphTimersRef.current.push(t1);
  };

  const handleConfirmSavePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    runSaveMorph(playlistNameDraft);
  };

  const handleUpdateLinkedPlaylist = () => {
    runSaveMorph(linkedPlaylist?.name);
  };

  const handleLoadSavedPlaylist = async (playlistId: string) => {
    if (loadingSavedPlaylistId) return;
    setLoadingSavedPlaylistId(playlistId);
    try {
      await loadSavedPlaylistIntoQueue(playlistId);
      setIsSavedPlaylistsOpen(false);
    } finally {
      setLoadingSavedPlaylistId(null);
    }
  };

  const renderSavedPlaylistsPopover = (mobileMode: boolean) => {
    if (!isSavedPlaylistsOpen) return null;
    return (
      <div
        role="dialog"
        aria-label="Saved Playlists"
        className={`nocturne-popover-tr ${
          mobileMode
            ? 'mt-2'
            : 'absolute left-3 right-3 top-[46px] z-[90]'
        } rounded-xl dark:bg-[#13131A]/95 bg-white/95 backdrop-blur-xl border border-black/10 dark:border-white/15 shadow-2xl overflow-hidden`}
      >
        <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-recessed)] flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
            <ListMusic className="w-3.5 h-3.5 text-[#FB7185]" />
            <span>Saved Playlists ({savedPlaylists.length})</span>
          </span>
          <button
            type="button"
            onClick={() => setIsSavedPlaylistsOpen(false)}
            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            aria-label="Close saved playlists"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Context-aware queue save / update action inside Saved Playlists popover */}
        {queuePlaylistStatus !== 'empty' && (
          <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)] space-y-1.5">
            {queuePlaylistStatus === 'synced' && linkedPlaylist && saveMorphPhase === 'idle' && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-500 dark:text-emerald-400 truncate">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Saved (&ldquo;{linkedPlaylist.name}&rdquo;)</span>
                </span>
              </div>
            )}

            {queuePlaylistStatus === 'modified' && linkedPlaylist && (
              <button
                type="button"
                onClick={handleUpdateLinkedPlaylist}
                disabled={saveMorphPhase !== 'idle'}
                title="Save Setlist"
                aria-label="Save Setlist"
                className="btn-nocturne-primary w-full min-w-[140px] h-8 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all duration-200 disabled:opacity-80"
              >
                {saveMorphPhase === 'saving' ? (
                  <span key="mod-saving" className="nocturne-icon-swap gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Saving...</span>
                  </span>
                ) : saveMorphPhase === 'saved' ? (
                  <span key="mod-saved" className="nocturne-icon-swap gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>Saved ✓</span>
                  </span>
                ) : (
                  <span className="truncate">
                    Update &ldquo;{linkedPlaylist.name}&rdquo; ({queue.length} {queue.length === 1 ? 'track' : 'tracks'})
                  </span>
                )}
              </button>
            )}

            {(queuePlaylistStatus === 'unsaved' || (queuePlaylistStatus === 'synced' && saveMorphPhase !== 'idle')) && (
              <form onSubmit={handleConfirmSavePlaylist} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={playlistNameDraft}
                  onChange={(e) => setPlaylistNameDraft(e.target.value)}
                  maxLength={80}
                  placeholder="Playlist name..."
                  className="flex-1 min-h-[40px] h-10 md:min-h-0 md:h-8 px-2.5 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-subtle)] focus:border-black/[0.25] dark:focus:border-white/[0.25] focus:outline-none text-[16px] md:text-xs text-[var(--text-primary)] min-w-0"
                />
                <button
                  type="submit"
                  disabled={!playlistNameDraft.trim() || queue.length === 0 || saveMorphPhase !== 'idle'}
                  title="Save Setlist"
                  aria-label="Save Setlist"
                  className="btn-nocturne-primary min-w-[106px] min-h-[42px] sm:min-h-0 h-10 sm:h-8 px-3 rounded-lg text-xs font-semibold shrink-0 inline-flex items-center justify-center gap-1.5 transition-all duration-200 disabled:opacity-50"
                >
                  {saveMorphPhase === 'saving' ? (
                    <span key="save-saving" className="nocturne-icon-swap gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                      <span>Saving...</span>
                    </span>
                  ) : saveMorphPhase === 'saved' ? (
                    <span key="save-saved" className="nocturne-icon-swap gap-1.5">
                      <Check className="w-3 h-3 shrink-0" />
                      <span>Saved ✓</span>
                    </span>
                  ) : (
                    <span>Save Queue</span>
                  )}
                </button>
              </form>
            )}

            {playlistSavedNotice && (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                {playlistSavedNotice}
              </p>
            )}
          </div>
        )}

        <div className="max-h-[240px] overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          {savedPlaylists.length === 0 ? (
            <div className="px-3 py-5 text-center text-xs text-[var(--text-muted)] leading-relaxed">
              No saved playlists yet. Add songs to the queue and click <strong className="text-[var(--text-primary)]">Save Queue</strong> above.
            </div>
          ) : (
            savedPlaylists.map((pl) => {
              const isLoadingThis = loadingSavedPlaylistId === pl.id;
              return (
                <div
                  key={pl.id}
                  className="nocturne-queue-row px-3 py-2 flex items-center gap-2.5 hover:bg-black/[0.04] active:bg-black/[0.08] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.10] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB]"
                >
                  <TrackArtwork
                    src={pl.coverArt || null}
                    alt={pl.name}
                    size={36}
                    className="w-9 h-9 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {pl.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] font-mono truncate mt-0.5">
                      {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(loadingSavedPlaylistId)}
                    onClick={() => void handleLoadSavedPlaylist(pl.id)}
                    className="btn-nocturne-glass h-7 px-2.5 rounded-full text-[11px] font-medium shrink-0 inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    {isLoadingThis ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Loading</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Load to Queue</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSavedPlaylist(pl.id)}
                    className="btn-nocturne-ghost p-1.5 rounded-md text-[#A8281D] dark:text-[#F26D5E] hover:bg-[#B53024]/10 shrink-0"
                    title="Delete saved playlist"
                    aria-label={`Delete ${pl.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  const renderQueueControlBar = (isMobileLayout: boolean) => {
    const showMoodShuffle = Boolean(isHost && roomMood);
    const showManageControls = Boolean(canControlQueue && upcomingQueue.length > 0);
    if (!showMoodShuffle && !showManageControls) return null;

    return (
      <div
        className={`${
          isMobileLayout
            ? 'pt-2.5 border-t border-[var(--border-subtle)]'
            : 'px-3 py-2 bg-[var(--bg-recessed)]'
        } flex flex-wrap items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {showMoodShuffle ? (
            <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
              {roomMood?.label} 12-track shuffle
            </span>
          ) : (
            <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
              {upcomingQueue.length} {upcomingQueue.length === 1 ? 'track' : 'tracks'} queued
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {showManageControls && (
            <>
              <button
                type="button"
                onClick={() => void handleQueueToolbarAction(shuffleUpcomingQueue)}
                disabled={isQueueActionBusy || upcomingQueue.length < 2}
                className="btn-nocturne-glass h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                title="Shuffle upcoming queue"
                aria-label="Shuffle upcoming queue"
              >
                <Shuffle className="w-3 h-3" />
                <span>Shuffle</span>
              </button>

              <button
                type="button"
                onPointerDown={startClearHold}
                onPointerUp={cancelClearHold}
                onPointerLeave={cancelClearHold}
                onPointerCancel={cancelClearHold}
                onKeyDown={(e) => {
                  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                    e.preventDefault();
                    startClearHold();
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    cancelClearHold();
                  }
                }}
                onBlur={cancelClearHold}
                disabled={isQueueActionBusy}
                className={`btn-nocturne-glass relative overflow-hidden select-none touch-none h-7 min-w-[72px] px-2.5 rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 shrink-0 transition-colors ${
                  isHoldingClear
                    ? 'border-[#B53024]/70 text-white'
                    : 'text-[#A8281D] dark:text-[#F26D5E]'
                }`}
                title="Hold 850ms to clear upcoming queue"
                aria-label="Clear upcoming queue"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 origin-left bg-gradient-to-r from-rose-600/85 to-red-600/95 ${
                    isHoldingClear
                      ? 'scale-x-100 transition-transform duration-[850ms] ease-linear'
                      : 'scale-x-0 transition-transform duration-150 ease-out'
                  }`}
                />
                <span className="relative z-10 inline-flex items-center gap-1">
                  <Trash2 className="w-3 h-3" />
                  <span>{isHoldingClear ? 'Hold...' : 'Clear'}</span>
                </span>
              </button>
            </>
          )}

          {showMoodShuffle && (
            <button
              type="button"
              onClick={() => void handleShuffleFreshMix()}
              disabled={isShufflingMix}
              className="btn-nocturne-glass min-h-[40px] h-10 sm:min-h-0 sm:h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              {isShufflingMix ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Shuffle className="w-3 h-3" />
              )}
              <span>Shuffle Fresh Mix</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderUpcomingRow = (track: (typeof queue)[number], idx: number, mobileMode: boolean) => {
    const selfIds = new Set([clientId, authUid].filter(Boolean));
    const canRemove = Boolean(
      canControlQueue ||
      (track.addedBy?.id && selfIds.has(track.addedBy.id)) ||
      ((track as any).addedByUid && selfIds.has((track as any).addedByUid))
    );
    const hasRowActions = Boolean(canControlQueue || canRemove);
    const isFirstUpcoming = idx === 0;
    const isLastUpcoming = idx === upcomingQueue.length - 1;
    const isMenuOpen = openTrackMenuId === track.id;
    const isDraggedRow = Boolean(mobileMode && dragReorder?.trackId === track.id);
    const isSiblingDimmed = Boolean(mobileMode && openTrackMenuId !== null && !isMenuOpen && !dragReorder);
    const canDragReorder = Boolean(mobileMode && canControlQueue && upcomingQueue.length > 1);
    const canSwipeRemove = Boolean(mobileMode && canControlQueue && canRemove && !isMenuOpen && !dragReorder);
    const swipeOffset = !dragReorder && swipeRow?.trackId === track.id ? swipeRow.offsetX : 0;
    const isDraggingSwipe = Boolean(!dragReorder && swipeRow?.trackId === track.id && swipeRow.isDragging);
    const isSwipeThresholdMet = swipeOffset <= -76;

    let dragTranslateY = 0;
    if (mobileMode && dragReorder) {
      if (isDraggedRow) {
        dragTranslateY = dragReorder.deltaY;
      } else if (
        dragReorder.originIdx < dragReorder.targetIdx &&
        idx > dragReorder.originIdx &&
        idx <= dragReorder.targetIdx
      ) {
        dragTranslateY = -dragReorder.rowHeight;
      } else if (
        dragReorder.originIdx > dragReorder.targetIdx &&
        idx >= dragReorder.targetIdx &&
        idx < dragReorder.originIdx
      ) {
        dragTranslateY = dragReorder.rowHeight;
      }
    }

    const rowTransform = isDraggedRow
      ? `translate3d(0, ${dragTranslateY}px, 0) scale(1.02) rotate(0.75deg)`
      : dragTranslateY !== 0
      ? `translate3d(0, ${dragTranslateY}px, 0)`
      : swipeOffset !== 0
      ? `translate3d(${swipeOffset}px, 0, 0)`
      : undefined;

    return (
      <div
        key={track.id}
        style={{ '--stagger-i': idx } as React.CSSProperties}
        data-queue-row-menu={isMenuOpen ? 'true' : undefined}
        data-queue-row-id={isMenuOpen ? track.id : undefined}
        className={`nocturne-stagger-item relative w-full min-w-0 transition-opacity duration-200 ${
          isDraggedRow ? 'z-20' : ''
        } ${isSiblingDimmed ? 'opacity-55' : 'opacity-100'} ${
          recentlyAddedTrackIds[track.id] ? 'nocturne-row-pulse' : ''
        } ${
          swipeOffset < 0 ? 'overflow-x-clip rounded-lg' : ''
        }`}
      >
        {mobileMode && swipeOffset < -4 && (
          <div
            aria-hidden="true"
            className={`md:hidden absolute inset-y-0.5 right-0.5 px-3.5 rounded-lg bg-gradient-to-r from-rose-600 to-red-600 text-white text-[11px] font-semibold flex items-center gap-1 shadow-inner transition-opacity ${
              isSwipeThresholdMet ? 'opacity-100' : 'opacity-80'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Remove</span>
          </div>
        )}

        <div
          ref={(el) => {
            if (!mobileMode) return;
            if (el) {
              mobileRowRefs.current.set(track.id, el);
            } else {
              mobileRowRefs.current.delete(track.id);
            }
          }}
          style={{
            transform: rowTransform,
            transition:
              isDraggedRow || isDraggingSwipe
                ? 'none'
                : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className={`relative w-full min-w-0 transition-colors ${
            isDraggedRow
              ? mobileMode
                ? 'scale-[1.02] shadow-xl rotate-[0.75deg] z-20 rounded-xl bg-[var(--bg-elevated)] ring-1 ring-[#F43F5E]/45'
                : 'scale-[1.01] shadow-lg z-20 bg-[var(--kissa-surface)] ring-1 ring-[#DF4A38]/45'
              : mobileMode && isMenuOpen
              ? 'rounded-xl bg-white border border-black/[0.14] shadow-sm dark:border-transparent dark:bg-[#1D1B18] dark:ring-1 dark:ring-[var(--border-subtle)] dark:shadow-none'
              : mobileMode
              ? 'rounded-lg bg-[var(--bg-panel)]'
              : ''
          }`}
        >
        <div
          onTouchStart={(e) => {
            if (!canSwipeRemove) return;
            const touch = e.touches[0];
            if (!touch) return;
            swipeGestureRef.current = {
              trackId: track.id,
              startX: touch.clientX,
              startY: touch.clientY,
              active: false,
              verticalLocked: false,
            };
          }}
          onTouchMove={(e) => {
            const st = swipeGestureRef.current;
            if (!st || st.trackId !== track.id || st.verticalLocked) return;
            const touch = e.touches[0];
            if (!touch) return;
            const dx = touch.clientX - st.startX;
            const dy = touch.clientY - st.startY;
            if (!st.active) {
              if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
                st.verticalLocked = true;
                return;
              }
              if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4 && dx < 0) {
                st.active = true;
              } else {
                return;
              }
            }
            const clamped = Math.max(-112, Math.min(0, dx));
            setSwipeRow({ trackId: track.id, offsetX: clamped, isDragging: true });
          }}
          onTouchEnd={() => {
            const st = swipeGestureRef.current;
            swipeGestureRef.current = null;
            if (!st || st.trackId !== track.id || !st.active) {
              setSwipeRow((prev) => (prev?.trackId === track.id ? null : prev));
              return;
            }
            if (swipeOffset <= -76) {
              setSwipeRow(null);
              handleRemoveTrackWithUndo(track, idx);
            } else {
              setSwipeRow({ trackId: track.id, offsetX: 0, isDragging: false });
              setTimeout(() => {
                setSwipeRow((prev) => (prev?.trackId === track.id && prev.offsetX === 0 ? null : prev));
              }, 210);
            }
          }}
          onTouchCancel={() => {
            swipeGestureRef.current = null;
            setSwipeRow((prev) => (prev?.trackId === track.id ? null : prev));
          }}
          className={`nocturne-queue-row relative ${
            mobileMode
              ? 'px-3 py-2.5 touch-pan-y hover:bg-black/[0.04] active:bg-black/[0.08] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.10] focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB]'
              : 'px-3.5 py-2.5 hover:bg-[#181512]/[0.04] active:bg-[#181512]/[0.07] dark:hover:bg-[#EFECE4]/[0.045] dark:active:bg-[#EFECE4]/[0.08] focus-visible:ring-[#181512] dark:focus-visible:ring-[#EFECE4]'
          } flex items-center justify-between gap-2.5 transition-colors group min-w-0 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset`}
        >
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          {canDragReorder && (
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) => {
                e.stopPropagation();
                const touch = e.touches[0];
                if (!touch) return;
                setOpenTrackMenuId(null);
                setSwipeRow(null);
                swipeGestureRef.current = null;
                const rowRect = mobileRowRefs.current.get(track.id)?.getBoundingClientRect();
                const rowHeight = Math.max(48, Math.round(rowRect?.height || 58));
                dragReorderRef.current = {
                  trackId: track.id,
                  originIdx: idx,
                  targetIdx: idx,
                  startY: touch.clientY,
                  deltaY: 0,
                  rowHeight,
                };
                setDragReorder({
                  trackId: track.id,
                  originIdx: idx,
                  targetIdx: idx,
                  deltaY: 0,
                  rowHeight,
                });
              }}
              onTouchMove={(e) => {
                const st = dragReorderRef.current;
                if (!st || st.trackId !== track.id) return;
                e.stopPropagation();
                const touch = e.touches[0];
                if (!touch) return;
                const rawDeltaY = touch.clientY - st.startY;
                const minDelta = -st.originIdx * st.rowHeight;
                const maxDelta = (upcomingQueue.length - 1 - st.originIdx) * st.rowHeight;
                const deltaY = Math.max(minDelta - 10, Math.min(maxDelta + 10, rawDeltaY));
                const slotShift = Math.round(deltaY / st.rowHeight);
                const targetIdx = Math.max(0, Math.min(upcomingQueue.length - 1, st.originIdx + slotShift));
                st.deltaY = deltaY;
                st.targetIdx = targetIdx;
                setDragReorder({
                  trackId: st.trackId,
                  originIdx: st.originIdx,
                  targetIdx,
                  deltaY,
                  rowHeight: st.rowHeight,
                });
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                const st = dragReorderRef.current;
                dragReorderRef.current = null;
                setDragReorder(null);
                if (st && st.trackId === track.id && st.targetIdx !== st.originIdx) {
                  void handleQueueToolbarAction(() => reorderUpcomingTrack(st.trackId, st.targetIdx));
                }
              }}
              onTouchCancel={() => {
                dragReorderRef.current = null;
                setDragReorder(null);
              }}
              className="touch-none select-none -ml-1.5 min-w-[28px] h-9 flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] active:text-[#F43F5E] cursor-grab active:cursor-grabbing shrink-0"
              aria-label={`Drag to reorder ${track.title}`}
              title="Drag to reorder"
            >
              <GripVertical className="w-4 h-4" />
            </button>
          )}
          {!mobileMode && (
            <span
              className={isFirstUpcoming ? 'w-1.5 h-1.5 rounded-full bg-[#DF4A38] shrink-0' : 'w-1.5 h-1.5 shrink-0'}
              aria-hidden="true"
            />
          )}
          <span
            className={`font-mono tabular-nums ${
              mobileMode ? 'text-xs text-[var(--text-muted)] w-5' : 'text-[11px] text-[var(--kissa-muted)] w-4'
            } shrink-0 text-center`}
          >
            {String(idx + 1).padStart(2, '0')}
          </span>
          <TrackArtwork
            src={track.albumArt || null}
            videoId={track.youtubeId}
            alt={track.title}
            size={mobileMode ? 36 : 34}
            className={mobileMode ? 'w-9 h-9 shrink-0' : 'w-[34px] h-[34px] !rounded-[2px] shrink-0'}
          />
          <div className="min-w-0 flex-1 overflow-hidden">
            <h3
              className={`${
                mobileMode ? 'text-xs text-[var(--text-primary)]' : 'text-[13px] text-[var(--kissa-ink)]'
              } font-medium truncate min-w-0 flex-1`}
            >
              {track.title}
            </h3>
            <p
              className={`${
                mobileMode
                  ? 'text-[11px] sm:text-[10px] text-[var(--text-muted)]'
                  : 'text-[11.5px] sm:text-[11px] text-[var(--kissa-muted)]'
              } truncate mt-0.5 min-w-0`}
            >
              {mobileMode
                ? (track.artist || 'YouTube track')
                : `${track.artist ? `${track.artist} · ` : ''}Added by ${track.addedBy?.name || 'Curator'}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`font-mono tabular-nums ${
              mobileMode ? 'text-xs' : 'text-[11px]'
            } text-[var(--text-muted)] mr-0.5`}
          >
            {track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '--:--'}
          </span>

          {!mobileMode && (
            <div className="hidden md:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              {canControlQueue && !isFirstUpcoming && (
                <button
                  type="button"
                  onClick={() => void handleQueueToolbarAction(() => playTrackNext(track.id))}
                  className="p-1 text-[var(--text-muted)] hover:text-[#F43F5E] hover:bg-rose-500/10 rounded transition-colors"
                  title="Play Next"
                  aria-label="Play track next"
                >
                  <ListStart className="w-3.5 h-3.5" />
                </button>
              )}
              {canControlQueue && (
                <>
                  <button
                    type="button"
                    disabled={isFirstUpcoming || isQueueActionBusy}
                    onClick={() => void handleQueueToolbarAction(() => moveQueueTrack(track.id, 'up'))}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 rounded transition-colors"
                    title="Move Up"
                    aria-label="Move track up"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isLastUpcoming || isQueueActionBusy}
                    onClick={() => void handleQueueToolbarAction(() => moveQueueTrack(track.id, 'down'))}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 rounded transition-colors"
                    title="Move Down"
                    aria-label="Move track down"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              {canRemove && (
                <button
                  type="button"
                  onClick={() => handleRemoveTrackWithUndo(track, idx)}
                  className="p-1 text-[#A8281D] dark:text-[#F26D5E] hover:bg-[#B53024]/10 rounded transition-colors"
                  title="Remove from queue"
                  aria-label="Remove track"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {mobileMode && hasRowActions && (
            <div className="relative" data-queue-row-menu data-queue-row-id={track.id}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenTrackMenuId((prev) => (prev === track.id ? null : track.id));
                }}
                className={`min-h-[42px] min-w-[42px] w-[42px] h-[42px] rounded-lg flex items-center justify-center transition-colors ${
                  isMenuOpen
                    ? 'text-[#F43F5E] bg-rose-500/10'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]'
                }`}
                aria-label={`Track actions for ${track.title}`}
                aria-expanded={isMenuOpen}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        </div>

        {mobileMode && hasRowActions && (
          <div
            data-queue-row-menu
            data-queue-row-id={track.id}
            aria-hidden={!isMenuOpen}
            className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isMenuOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-3 pt-1.5 pb-1 border-t border-[var(--border-subtle)]">
                <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  Added by {track.addedBy?.name || 'Curator'}
                </p>
              </div>
              <div className="px-3 pb-2.5 pt-1 flex items-center gap-1.5">
                {canControlQueue && (
                  <button
                    type="button"
                    tabIndex={isMenuOpen ? 0 : -1}
                    onClick={() => {
                      setOpenTrackMenuId(null);
                      selectTrack(track.id, true);
                    }}
                    className="btn-nocturne-primary flex-1 min-h-[40px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3 h-3 fill-current shrink-0" />
                    <span>Play Now</span>
                  </button>
                )}
                {canControlQueue && !isFirstUpcoming && (
                  <button
                    type="button"
                    tabIndex={isMenuOpen ? 0 : -1}
                    onClick={() => {
                      setOpenTrackMenuId(null);
                      void handleQueueToolbarAction(() => playTrackNext(track.id));
                    }}
                    className="btn-nocturne-glass flex-1 min-h-[40px] px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <ListStart className="w-3 h-3 text-[#F43F5E] shrink-0" />
                    <span>Move to Top</span>
                  </button>
                )}
                {canRemove && (
                  <button
                    type="button"
                    tabIndex={isMenuOpen ? 0 : -1}
                    onClick={() => {
                      setOpenTrackMenuId(null);
                      handleRemoveTrackWithUndo(track, idx);
                    }}
                    className="btn-nocturne-glass min-h-[40px] px-3 rounded-lg text-[11px] font-medium text-[#A8281D] dark:text-[#F26D5E] border-[#B53024]/25 dark:border-[#E55343]/25 hover:bg-[#B53024]/10 inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-3 h-3 shrink-0" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
    );
  };

  const trimmedComposerInput = youtubeInputUrl.trim();
  const detectedPlaylist = trimmedComposerInput ? detectPlaylistUrl(trimmedComposerInput) : null;
  const isPlaylistInput = Boolean(detectedPlaylist);
  const parsedDirectVideoId = trimmedComposerInput ? parseYouTubeVideoId(trimmedComposerInput) : null;
  const isDirectYouTubeInput = Boolean(parsedDirectVideoId || isPlaylistInput);

  const runYouTubeSearch = useCallback(async (query: string) => {
    const clean = query.trim();
    if (clean.length < 2 || detectPlaylistUrl(clean) || parseYouTubeVideoId(clean)) {
      setSearchResults([]);
      setIsDropdownOpen(false);
      setIsSearching(false);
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
    if (!isDropdownOpen && !isSavedPlaylistsOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        searchContainerRef.current?.contains(target) ||
        mobileSearchContainerRef.current?.contains(target)
      ) {
        return;
      }
      setIsDropdownOpen(false);
      setIsSavedPlaylistsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
        setIsSavedPlaylistsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDropdownOpen, isSavedPlaylistsOpen]);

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
        }, 1200);
      } else {
        setInputError('Failed to add track to queue. Please try again.');
      }
    } catch {
      setInputError('Could not add this track. Please try again.');
    } finally {
      setAddingVideoId(null);
    }
  };

  useEffect(() => {
    if (!detectedPlaylist) {
      playlistFetchAbortRef.current?.abort();
      setIsFetchingPlaylist(false);
      setPlaylistPreview(null);
      return;
    }

    if (playlistPreview?.url === trimmedComposerInput) {
      return;
    }

    const timer = setTimeout(() => {
      void fetchPlaylistMetadata(
        trimmedComposerInput,
        detectedPlaylist.displayProvider,
        detectedPlaylist.kind
      );
    }, 180);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmedComposerInput, Boolean(detectedPlaylist)]);

  const handleComposerChange = (nextValue: string) => {
    setYoutubeInputUrl(nextValue);
    if (inputError) setInputError(null);
    const trimmed = nextValue.trim();
    if (detectPlaylistUrl(trimmed) || parseYouTubeVideoId(trimmed)) {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      setSearchResults([]);
      setIsDropdownOpen(false);
      setIsSearching(false);
    }
  };

  const fetchPlaylistMetadata = async (
    targetUrl: string,
    displayProvider: 'Spotify' | 'YouTube' | 'YT Music',
    fallbackKind: ExternalMediaKind = 'playlist'
  ): Promise<PlaylistPreviewData | null> => {
    if (inFlightPlaylistFetchRef.current?.url === targetUrl) {
      return inFlightPlaylistFetchRef.current.promise;
    }

    playlistFetchAbortRef.current?.abort();
    const controller = new AbortController();
    playlistFetchAbortRef.current = controller;
    setIsFetchingPlaylist(true);
    setInputError(null);

    const requestPromise = (async (): Promise<PlaylistPreviewData | null> => {
      try {
        const res = await fetch('/api/playlists/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: targetUrl }),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (controller.signal.aborted) return null;

        if (!res.ok) {
          setPlaylistPreview(null);
          setInputError(data?.error || 'Playlist is private or unavailable. Set it to Public and try again.');
          return null;
        }

        const resolvedKind: ExternalMediaKind =
          data.kind === 'album' || data.kind === 'track' ? data.kind : fallbackKind;
        const preview: PlaylistPreviewData = {
          url: targetUrl,
          provider: data.provider === 'spotify' ? 'spotify' : 'youtube',
          kind: resolvedKind,
          displayProvider,
          playlistTitle:
            data.playlistTitle ||
            (data.provider === 'spotify'
              ? resolvedKind === 'album'
                ? 'Spotify Album'
                : resolvedKind === 'track'
                ? 'Spotify Track'
                : 'Spotify Playlist'
              : 'YouTube Playlist'),
          totalFound: Number(data.totalFound) || 0,
          resolvedTracks: Array.isArray(data.resolvedTracks) ? data.resolvedTracks : [],
          unresolvedTracks: Array.isArray(data.unresolvedTracks) ? data.unresolvedTracks : [],
          truncatedByEmbedLimit: Boolean(data.truncatedByEmbedLimit),
        };
        setPlaylistPreview(preview);
        return preview;
      } catch (err: any) {
        if (err?.name === 'AbortError') return null;
        setPlaylistPreview(null);
        setInputError('Could not load playlist. Make sure it is Public and try again.');
        return null;
      } finally {
        if (inFlightPlaylistFetchRef.current?.url === targetUrl) {
          inFlightPlaylistFetchRef.current = null;
        }
        if (!controller.signal.aborted) {
          setIsFetchingPlaylist(false);
        }
      }
    })();

    inFlightPlaylistFetchRef.current = { url: targetUrl, promise: requestPromise };
    return requestPromise;
  };

  const handleStopPlaylistImport = () => {
    importCancelledRef.current = true;
    importAbortRef.current?.abort();
  };

  const handleStartPlaylistImport = async (overridePreview?: PlaylistPreviewData) => {
    const activePreview = overridePreview || playlistPreview;
    if (!activePreview || importProgress?.active) return;

    const total =
      activePreview.provider === 'youtube'
        ? activePreview.resolvedTracks.length
        : activePreview.unresolvedTracks.length;
    if (total === 0) {
      setInputError('No playable tracks found in this playlist.');
      return;
    }

    importCancelledRef.current = false;
    importAbortRef.current?.abort();
    const controller = new AbortController();
    importAbortRef.current = controller;

    setInputError(null);
    setImportProgress({
      active: true,
      playlistTitle: activePreview.playlistTitle,
      provider: activePreview.displayProvider,
      imported: 0,
      total,
    });

    let importedTotal = 0;
    setPlaylistImporting(true);

    try {
      if (activePreview.provider === 'youtube') {
        const CHUNK_SIZE = 50;
        for (let i = 0; i < activePreview.resolvedTracks.length; i += CHUNK_SIZE) {
          if (importCancelledRef.current) break;
          const chunk = activePreview.resolvedTracks.slice(i, i + CHUNK_SIZE);
          const added = await addTracksBatch(
            chunk.map((t) => ({
              title: t.title,
              artist: t.artist || activePreview.playlistTitle,
              youtubeId: t.videoId,
              durationSeconds: t.duration || 180,
              artworkId: currentRoom?.artworkId || 'noc-01',
              albumArt: t.thumbnail || `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
              sourceType: 'youtube',
            })),
            { silent: true }
          );
          importedTotal += added;
          setImportProgress((prev) => (prev ? { ...prev, imported: importedTotal } : null));
        }
      } else {
        // Spotify: progressive resolution in chunks of 15 via /api/playlists/resolve-batch
        const CHUNK_SIZE = 15;
        for (let i = 0; i < activePreview.unresolvedTracks.length; i += CHUNK_SIZE) {
          if (importCancelledRef.current || controller.signal.aborted) break;
          const chunk = activePreview.unresolvedTracks.slice(i, i + CHUNK_SIZE);

          const res = await fetch('/api/playlists/resolve-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tracks: chunk }),
            signal: controller.signal,
          });
          if (!res.ok) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson?.error || 'Could not resolve playlist batch.');
          }
          const data = await res.json();
          if (importCancelledRef.current || controller.signal.aborted) break;

          const matched = Array.isArray(data?.matchedTracks) ? data.matchedTracks : [];
          if (matched.length > 0) {
            const added = await addTracksBatch(
              matched.map((t: any) => ({
                title: t.title,
                artist: t.artist,
                youtubeId: t.videoId,
                durationSeconds: t.duration || 180,
                artworkId: currentRoom?.artworkId || 'noc-01',
                albumArt: t.thumbnail || `https://i.ytimg.com/vi/${t.videoId}/hqdefault.jpg`,
                sourceType: 'youtube',
              })),
              { silent: true }
            );
            importedTotal += added;
          }

          setImportProgress((prev) =>
            prev
              ? {
                  ...prev,
                  imported: Math.min(total, importedTotal),
                }
              : null
          );
        }
      }

      if (importedTotal > 0) {
        await emitPlaylistImportNotice(importedTotal, activePreview.playlistTitle);
      }
      if (!importCancelledRef.current) {
        setYoutubeInputUrl('');
        setPlaylistPreview(null);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setInputError(err?.message || 'Playlist import interrupted.');
      }
      if (importedTotal > 0) {
        await emitPlaylistImportNotice(importedTotal, activePreview.playlistTitle);
      }
    } finally {
      setImportProgress(null);
      setPlaylistImporting(false);
    }
  };

  const handleInlineAddYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = youtubeInputUrl.trim();
    if (!url || isAddingUrl) return;

    // Handle Spotify (playlist / album / track) & YouTube / YT Music playlists via 2-step progressive importer
    const detected = detectPlaylistUrl(url);
    if (detected) {
      if (searchTimerRef.current) {
        clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
      if (searchAbortRef.current) {
        searchAbortRef.current.abort();
      }
      setSearchResults([]);
      setIsDropdownOpen(false);
      setIsSearching(false);

      if (playlistPreview && playlistPreview.url === url) {
        await handleStartPlaylistImport(playlistPreview);
      } else {
        const fetched = await fetchPlaylistMetadata(url, detected.displayProvider, detected.kind);
        if (fetched) {
          await handleStartPlaylistImport(fetched);
        }
      }
      return;
    }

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

      if (isPlaylistUrl && (!info || !info.isPlaylist)) {
        setInputError(info?.error || 'Could not load playlist tracks. Paste a valid YouTube playlist or video URL.');
        setIsAddingUrl(false);
        return;
      }

      if (!res.ok || !info || info.valid === false) {
        setInputError(info?.error || 'Could not resolve YouTube video info. Check the URL or search by name.');
        setIsAddingUrl(false);
        return;
      }

      const resolvedVideoId = (info.videoId || videoId || '').trim();
      if (!resolvedVideoId) {
        setInputError('Could not find a valid YouTube video ID.');
        setIsAddingUrl(false);
        return;
      }

      const didAdd = await addTrackToQueue({
        title: info.title || 'YouTube Track',
        artist: info.artist || 'YouTube Broadcast',
        youtubeId: resolvedVideoId,
        durationSeconds: info.durationSeconds || 0,
        artworkId: currentRoom?.artworkId || 'noc-01',
        albumArt: info.thumbnail || `https://i.ytimg.com/vi/${resolvedVideoId}/hqdefault.jpg`,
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

  const renderPlaylistImporterCard = () => {
    if (importProgress?.active) {
      const pct =
        importProgress.total > 0
          ? Math.min(100, Math.max(4, Math.round((importProgress.imported / importProgress.total) * 100)))
          : 10;
      return (
        <div className="mt-2 p-2.5 rounded-xl dark:bg-[#13131A]/90 bg-white/85 backdrop-blur-xl border border-white/15 shadow-lg">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FB7185] shrink-0" />
              <span className="font-medium text-[var(--text-primary)] truncate">
                Importing {importProgress.imported} / {importProgress.total}...
              </span>
            </div>
            <button
              type="button"
              onClick={handleStopPlaylistImport}
              className="btn-nocturne-danger h-6 px-2.5 rounded-full text-[11px] font-semibold shrink-0"
            >
              Stop
            </button>
          </div>
          <div className="mt-2 w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#EC4899] to-[#F43F5E] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      );
    }

    if (isFetchingPlaylist) {
      return (
        <div className="mt-2 p-2.5 rounded-xl bg-[#FCFBF8]/95 dark:bg-[#141311]/95 backdrop-blur-xl border border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#625C54] dark:text-[#ABA49A] shrink-0" />
          <span>Reading {detectedPlaylist?.displayProvider || 'playlist'} tracks…</span>
        </div>
      );
    }

    if (!playlistPreview) return null;

    const badgeClasses =
      playlistPreview.provider === 'spotify'
        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
        : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30';

    const kindLabel =
      playlistPreview.kind === 'album'
        ? 'Album'
        : playlistPreview.kind === 'track'
        ? 'Track'
        : 'Playlist';

    return (
      <div className="mt-2 p-2.5 rounded-xl bg-[#FCFBF8]/95 dark:bg-[#141311]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-lg space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${badgeClasses}`}>
                {playlistPreview.displayProvider} {kindLabel}
              </span>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                {playlistPreview.totalFound} {playlistPreview.totalFound === 1 ? 'track' : 'tracks'}
              </span>
            </div>
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate mt-1">
              {playlistPreview.playlistTitle}
            </p>
            {playlistPreview.truncatedByEmbedLimit && (
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                First 100 tracks available
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setPlaylistPreview(null);
              setYoutubeInputUrl('');
            }}
            className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
            aria-label="Dismiss playlist preview"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleStartPlaylistImport()}
          className="btn-nocturne-primary w-full h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>
            {playlistPreview.kind === 'track'
              ? 'Import Track (1)'
              : `Import All (${playlistPreview.totalFound})`}
          </span>
        </button>
      </div>
    );
  };

  if (embeddedMobileTab) {
    const showMobileQueueToolsToggle = Boolean(
      (isHost && roomMood) || (canControlQueue && upcomingQueue.length > 0)
    );
    return (
      <div className="h-full flex-1 min-h-0 flex flex-col w-full bg-[var(--bg-panel)] overflow-hidden">
        {/* Pinned Search / URL Composer + Saved Playlists + Queue Tools Trigger */}
        <div ref={mobileSearchContainerRef} className="relative p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)] shrink-0">
          <div className="flex items-center gap-1.5 w-full">
          <form onSubmit={handleInlineAddYouTube} className="flex-1 min-w-0">
            <div className="w-full min-h-[48px] h-12 sm:min-h-0 sm:h-9 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-subtle)] focus-within:border-[#F43F5E]/55 p-1 pl-2.5 flex items-center gap-1.5 transition-all shadow-inner">
              <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <input
                ref={mobileSearchInputRef}
                type="text"
                value={youtubeInputUrl}
                onFocus={() => {
                  if (searchResults.length > 0 && !isDirectYouTubeInput && trimmedComposerInput.length >= 2) {
                    setIsDropdownOpen(true);
                  }
                }}
                onChange={(e) => handleComposerChange(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData('text') || '';
                  if (detectPlaylistUrl(pasted)) {
                    setIsDropdownOpen(false);
                    setSearchResults([]);
                  }
                }}
                placeholder="Song or link..."
                className="flex-1 bg-transparent border-0 shadow-none ring-0 p-0 text-[16px] md:text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:ring-0 focus:outline-none focus:border-0 min-w-0"
                aria-label="Add YouTube URL"
              />
              {isPlaylistInput ? (
                <span
                  title="Playlist"
                  className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#C4B5FD] border border-[#8B5CF6]/30 whitespace-nowrap"
                >
                  Playlist detected
                </span>
              ) : parsedDirectVideoId ? (
                <span
                  title="Video link"
                  className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-rose-500/12 text-rose-700 dark:text-rose-400 border border-rose-500/25 whitespace-nowrap"
                >
                  YouTube link detected
                </span>
              ) : null}
              {youtubeInputUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setYoutubeInputUrl('');
                    setSearchResults([]);
                    setIsDropdownOpen(false);
                    setPlaylistPreview(null);
                    setInputError(null);
                  }}
                  className="nocturne-clear-btn nocturne-pressable min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-[32px] inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={isAddingUrl || isSearching || isFetchingPlaylist || Boolean(importProgress?.active) || !youtubeInputUrl.trim()}
                className="btn-nocturne-primary min-h-[40px] h-10 sm:min-h-0 sm:h-7 px-3 rounded-md disabled:opacity-40 text-xs font-medium shrink-0 flex items-center gap-1"
                title="Add YouTube URL"
              >
                {isAddingUrl ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Adding…</span>
                  </>
                ) : isFetchingPlaylist ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Loading…</span>
                  </>
                ) : isSearching ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Searching…</span>
                  </>
                ) : isPlaylistInput ? (
                  <span>Import</span>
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
          <button
            type="button"
            onClick={() => {
              setIsMobileToolsOpen(false);
              toggleSavedPlaylistsPopover();
            }}
            className="btn-nocturne-glass min-h-[48px] min-w-[40px] w-10 h-12 sm:min-h-0 sm:min-w-0 sm:w-auto sm:h-9 px-2.5 rounded-lg text-xs font-medium shrink-0 inline-flex items-center justify-center gap-1.5 relative"
            title="Save Setlist"
            aria-label="Save Setlist"
            aria-expanded={isSavedPlaylistsOpen}
          >
            <ListMusic className="w-3.5 h-3.5 text-[#FB7185]" />
            {savedPlaylists.length > 0 && (
              <span className="font-mono text-[10px]">{savedPlaylists.length}</span>
            )}
            {queuePlaylistStatus === 'modified' && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Queue modified since last save" />
            )}
          </button>
          {showMobileQueueToolsToggle && (
            <button
              type="button"
              onClick={() => {
                setIsSavedPlaylistsOpen(false);
                setIsDropdownOpen(false);
                setIsMobileToolsOpen((prev) => !prev);
              }}
              className={`btn-nocturne-glass min-h-[48px] min-w-[40px] h-12 w-10 sm:min-h-0 sm:min-w-0 sm:h-9 sm:w-9 px-0 rounded-lg text-xs font-medium shrink-0 inline-flex items-center justify-center transition-colors ${
                isMobileToolsOpen ? 'border-[#F43F5E]/55 text-[#F43F5E]' : ''
              }`}
              title="Queue tools"
              aria-label="Toggle queue tools"
              aria-expanded={isMobileToolsOpen}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          )}
          </div>

          {showMobileQueueToolsToggle && (
            <div
              aria-hidden={!isMobileToolsOpen}
              className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isMobileToolsOpen ? 'grid-rows-[1fr] opacity-100 mt-2.5' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden">
                {renderQueueControlBar(true)}
              </div>
            </div>
          )}

          {renderSavedPlaylistsPopover(true)}

          {isDropdownOpen && !isDirectYouTubeInput && trimmedComposerInput.length >= 2 && (
            <div
              role="listbox"
              aria-label="YouTube search results"
              className="nocturne-popover-tl mt-2 rounded-xl bg-[#FCFBF8]/95 dark:bg-[#141311]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
            >
              <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-recessed)] flex items-center justify-between gap-2">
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
              <div className="max-h-[220px] overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {isSearching ? (
                  <div className="p-2.5 space-y-2" aria-busy="true" aria-label="Searching YouTube">
                    {[1, 2, 3].map((n) => (
                      <div key={n} className="flex items-center gap-2.5 px-1">
                        <div className="w-12 h-7 rounded nocturne-shimmer shrink-0" />
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="h-3 w-3/4 rounded nocturne-shimmer" />
                          <div className="h-2.5 w-1/2 rounded nocturne-shimmer" />
                        </div>
                        <div className="w-14 h-7 rounded-md nocturne-shimmer shrink-0" />
                      </div>
                    ))}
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
                        className="nocturne-queue-row px-3 py-2 flex items-center gap-2.5 hover:bg-black/[0.04] active:bg-black/[0.08] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.10] transition-colors"
                      >
                        <TrackArtwork
                          src={result.thumbnailUrl}
                          videoId={result.videoId}
                          alt={result.title}
                          aspect="video"
                          width={48}
                          height={27}
                          className="w-12 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {result.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                            {result.channel}
                            {result.durationSeconds > 0 ? `, ${formatTime(result.durationSeconds)}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-disabled={isAddingThis || Boolean(addingVideoId && addingVideoId !== result.videoId)}
                          onClick={() => {
                            if (isAddingThis || (addingVideoId && addingVideoId !== result.videoId)) return;
                            void handleAddSearchResult(result);
                          }}
                          className="btn-nocturne-glass nocturne-pressable min-w-[84px] h-7 px-2.5 rounded-md text-[11px] font-medium shrink-0 inline-flex items-center justify-center gap-1 aria-disabled:opacity-50"
                        >
                          {isAddingThis ? (
                            <span key="adding" className="nocturne-icon-blur-swap gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Adding</span>
                            </span>
                          ) : isAdded ? (
                            <span key="added" className="nocturne-icon-blur-swap gap-1">
                              <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                              <span>Added</span>
                              <span aria-hidden="true">✓</span>
                            </span>
                          ) : (
                            <span key="add" className="nocturne-icon-blur-swap gap-1">
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </span>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {renderPlaylistImporterCard()}

          {inputError && (
            <div className="mt-2 p-2 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs rounded-md flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertCircle className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400 shrink-0" />
                <span className="truncate">{inputError}</span>
              </div>
              <button
                type="button"
                onClick={() => setInputError(null)}
                className="text-rose-700 dark:text-rose-400 hover:text-[#181512] dark:hover:text-white p-0.5 shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Full Embedded Queue List */}
        <div
          data-base-ui-swipe-ignore="y"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {upcomingQueue.length === 0 ? (
            <div className="nocturne-empty-rise p-6 text-center flex flex-col items-center gap-2.5">
              <svg
                aria-hidden="true"
                viewBox="0 0 40 40"
                className="w-9 h-9 text-[var(--text-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              >
                <rect x="4" y="6" width="24" height="28" rx="2.5" />
                <circle cx="26" cy="20" r="10" />
                <circle cx="26" cy="20" r="2.5" />
              </svg>
              <p className="text-xs font-medium text-[var(--text-primary)]">Up next is empty</p>
              <p className="text-[11px] font-mono text-[var(--text-muted)] max-w-[240px] leading-relaxed">
                Paste any YouTube link or search above.
              </p>
              <button
                type="button"
                onClick={focusQueueSearchInput}
                className="btn-nocturne-glass nocturne-pressable min-h-[40px] h-10 sm:min-h-0 sm:h-8 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Paste a YouTube link</span>
              </button>
            </div>
          ) : (
            <div ref={queueListRef} className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {upcomingQueue.map((track, idx) => renderUpcomingRow(track, idx, true))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Desktop Locked Right Dock Architecture (hidden on mobile < lg) */}
      <div className="hidden lg:flex flex-col w-full bg-[var(--kissa-canvas)] border-b border-[var(--kissa-hairline)] shrink-0 relative z-20">
      {/* ================================================================== */}
      {/* ROW 1 (44px): Unified Composer Capsule                              */}
      {/* Invariant: Add YouTube URL                                         */}
      {/* Invariant: Add Music                                               */}
      {/* Invariant: bg-mineral                                              */}
      {/* ================================================================== */}
      <div ref={searchContainerRef} className="relative shrink-0">
      <div className="h-[46px] px-3.5 flex items-center gap-1.5 border-b border-[var(--kissa-hairline)] bg-[var(--kissa-canvas)] shrink-0">
        <form onSubmit={handleInlineAddYouTube} className="flex-1 min-w-0">
          <div className="w-full h-8 rounded-[4px] bg-transparent border border-[var(--kissa-hairline)] focus-within:bg-[#181512]/[0.03] dark:focus-within:bg-[#EFECE4]/[0.04] focus-within:border-[#181512]/40 dark:focus-within:border-[#EFECE4]/35 px-2.5 flex items-center gap-2 transition-colors">
            <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <input
              ref={desktopSearchInputRef}
              type="text"
              value={youtubeInputUrl}
              onFocus={() => {
                if (searchResults.length > 0 && !isDirectYouTubeInput && trimmedComposerInput.length >= 2) {
                  setIsDropdownOpen(true);
                }
              }}
              onChange={(e) => handleComposerChange(e.target.value)}
              onPaste={(e) => {
                const pasted = e.clipboardData?.getData('text') || '';
                if (detectPlaylistUrl(pasted)) {
                  setIsDropdownOpen(false);
                  setSearchResults([]);
                }
              }}
              placeholder="Search a song on YouTube or paste URL..."
              className="flex-1 bg-transparent border-none p-0 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:ring-0 focus:outline-none min-w-0"
              aria-label="Add YouTube URL"
            />
            {isPlaylistInput ? (
              <span
                title="Playlist"
                className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-[#8B5CF6]/15 text-[#6D28D9] dark:text-[#C4B5FD] border border-[#8B5CF6]/30 whitespace-nowrap"
              >
                Playlist detected
              </span>
            ) : parsedDirectVideoId ? (
              <span
                title="Video link"
                className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-rose-500/12 text-rose-700 dark:text-rose-400 border border-rose-500/25 whitespace-nowrap"
              >
                YouTube link detected
              </span>
            ) : null}
            {youtubeInputUrl && (
              <button
                type="button"
                onClick={() => {
                  setYoutubeInputUrl('');
                  setSearchResults([]);
                  setIsDropdownOpen(false);
                  setPlaylistPreview(null);
                  setInputError(null);
                }}
                className="nocturne-clear-btn nocturne-pressable relative min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-colors before:content-[''] before:absolute before:-inset-1.5"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={isAddingUrl || isSearching || Boolean(importProgress?.active) || !youtubeInputUrl.trim()}
              className="btn-nocturne-primary h-6 px-2.5 rounded-md disabled:opacity-40 text-[11px] font-medium shrink-0 flex items-center gap-1"
              title="Add YouTube URL"
            >
              {isAddingUrl ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Adding…</span>
                </>
              ) : isFetchingPlaylist ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Loading…</span>
                </>
              ) : isSearching ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Searching…</span>
                </>
              ) : isPlaylistInput ? (
                <span>Import</span>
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
        <button
          type="button"
          onClick={toggleSavedPlaylistsPopover}
          className="btn-nocturne-glass h-8 px-2 rounded-lg text-[11px] font-medium shrink-0 inline-flex items-center gap-1 relative"
          title="Save Setlist"
          aria-label="Save Setlist"
          aria-expanded={isSavedPlaylistsOpen}
        >
          <ListMusic className="w-3.5 h-3.5 text-[#FB7185]" />
          {savedPlaylists.length > 0 && (
            <span className="font-mono text-[10px]">{savedPlaylists.length}</span>
          )}
          {queuePlaylistStatus === 'modified' && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Queue modified since last save" />
          )}
        </button>
      </div>

      {renderSavedPlaylistsPopover(false)}

      {/* Desktop Search Results Smoked-Glass Dropdown */}
      {isDropdownOpen && !isDirectYouTubeInput && trimmedComposerInput.length >= 2 && (
        <div
          role="listbox"
          aria-label="YouTube search results"
          className="nocturne-popover-tl absolute left-3 right-3 top-[46px] z-[90] rounded-xl bg-[#FCFBF8]/95 dark:bg-[#141311]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
        >
          <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-recessed)] flex items-center justify-between gap-2">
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

          <div className="max-h-[296px] overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {isSearching ? (
              <div className="p-2.5 space-y-2" aria-busy="true" aria-label="Searching YouTube">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="flex items-center gap-2.5 px-1">
                    <div className="w-12 h-7 rounded nocturne-shimmer shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="h-3 w-3/4 rounded nocturne-shimmer" />
                      <div className="h-2.5 w-1/2 rounded nocturne-shimmer" />
                    </div>
                    <div className="w-14 h-7 rounded-md nocturne-shimmer shrink-0" />
                  </div>
                ))}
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
                    className="px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-recessed)] transition-colors"
                  >
                    <TrackArtwork
                      src={result.thumbnailUrl}
                      videoId={result.videoId}
                      alt={result.title}
                      aspect="video"
                      width={48}
                      height={27}
                      className="w-12 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {result.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                        {result.channel}
                        {result.durationSeconds > 0 ? `, ${formatTime(result.durationSeconds)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-disabled={isAddingThis || Boolean(addingVideoId && addingVideoId !== result.videoId)}
                      onClick={() => {
                        if (isAddingThis || (addingVideoId && addingVideoId !== result.videoId)) return;
                        void handleAddSearchResult(result);
                      }}
                      className="btn-nocturne-glass nocturne-pressable min-w-[84px] h-7 px-2.5 rounded-md text-[11px] font-medium shrink-0 inline-flex items-center justify-center gap-1 aria-disabled:opacity-50"
                    >
                      {isAddingThis ? (
                        <span key="adding" className="nocturne-icon-blur-swap gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Adding</span>
                        </span>
                      ) : isAdded ? (
                        <span key="added" className="nocturne-icon-blur-swap gap-1">
                          <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                          <span>Added</span>
                          <span aria-hidden="true">✓</span>
                        </span>
                      ) : (
                        <span key="add" className="nocturne-icon-blur-swap gap-1">
                          <Plus className="w-3 h-3" />
                          <span>Add</span>
                        </span>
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

      {/* Progressive Playlist Importer Card (Desktop) */}
      {(playlistPreview || isFetchingPlaylist || importProgress?.active) && (
        <div className="px-3 pb-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] shrink-0">
          {renderPlaylistImporterCard()}
        </div>
      )}

      {/* Persistent Inline Error Banner */}
      {inputError && (
        <div className="px-3 py-1.5 bg-rose-500/10 border-b border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-2 shrink-0 animate-in fade-in duration-150">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400 shrink-0" />
            <span className="truncate">{inputError}</span>
          </div>
          <button
            type="button"
            onClick={() => setInputError(null)}
            className="text-rose-700 dark:text-rose-400 hover:text-[#181512] dark:hover:text-white p-0.5 shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================================================================== */}
      {/* ROW 2 (44px): Expandable Up Next Drawer Trigger                     */}
      {/* ================================================================== */}
      <button
        type="button"
        onClick={() => setIsQueueExpanded(!isQueueExpanded)}
        aria-expanded={isQueueExpanded}
        className="nocturne-queue-row w-full h-[44px] px-3.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#181512]/[0.04] active:bg-[#181512]/[0.07] dark:hover:bg-[#EFECE4]/[0.045] dark:active:bg-[#EFECE4]/[0.08] transition-colors select-none shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#181512] dark:focus-visible:ring-[#EFECE4]"
        title={isQueueExpanded ? 'Collapse queue' : 'Expand upcoming queue'}
      >
        <span className="flex items-center gap-2 text-[var(--kissa-ink)] shrink-0">
          {upcomingQueue.length > 0 && currentTrack ? (
            <BarVisualizer
              playbackStatus={playbackStatus}
              isPlaybackAdvancing={isPlaybackAdvancing}
            />
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-[#6E675E]/60 dark:bg-[#9E978E]/60" aria-hidden="true" />
          )}
          <span className={queueBadgePop ? 'nocturne-badge-pop inline-flex items-baseline gap-2' : 'inline-flex items-baseline gap-2'}>
            <span className="font-serif text-[17px] leading-none font-normal">Up next</span>
            <span className="font-mono text-[12px] text-[var(--kissa-muted)] tabular-nums">
              (<NumberFlow value={upcomingQueue.length} className="nocturne-tabular" /> {upcomingQueue.length === 1 ? 'track' : 'tracks'})
            </span>
          </span>
        </span>

        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs text-[var(--kissa-muted)] truncate max-w-[140px]">
            {nextTrack ? `Next: ${nextTrack.title}` : 'Empty'}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[var(--kissa-muted)] transition-transform duration-200 shrink-0 ${
              isQueueExpanded ? 'rotate-180 text-[var(--kissa-ink)]' : ''
            }`}
          />
        </div>
      </button>

      {/* ================================================================== */}
      {/* EXPANDABLE FIFO QUEUE SHEET (Opens directly below Row 2)           */}
      {/* ================================================================== */}
      {isQueueExpanded && (
        <div className="max-h-[260px] overflow-y-auto bg-[var(--kissa-canvas)] border-t border-[var(--kissa-hairline)] z-30 transition-all">
          {renderQueueControlBar(false)}
          {upcomingQueue.length === 0 ? (
            <div className="nocturne-empty-rise p-5 text-center flex flex-col items-center gap-2">
              <svg
                aria-hidden="true"
                viewBox="0 0 40 40"
                className="w-8 h-8 text-[var(--kissa-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
              >
                <rect x="4" y="6" width="24" height="28" rx="2.5" />
                <circle cx="26" cy="20" r="10" />
                <circle cx="26" cy="20" r="2.5" />
              </svg>
              <p className="text-xs font-medium text-[var(--kissa-ink)]">Up next is empty</p>
              <p className="text-[11px] font-mono text-[var(--kissa-muted)] leading-relaxed">
                Paste any YouTube link or search above.
              </p>
              <button
                type="button"
                onClick={focusQueueSearchInput}
                className="nocturne-pressable h-7 px-3 rounded-[4px] border border-[var(--kissa-hairline)] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.045] text-[11px] font-medium text-[var(--kissa-ink)] inline-flex items-center gap-1.5"
              >
                <Plus className="w-3 h-3" />
                <span>Paste a YouTube link</span>
              </button>
            </div>
          ) : (
            <div ref={queueListRef} className="divide-y divide-[var(--kissa-hairline)]">
              {upcomingQueue.map((track, idx) => renderUpcomingRow(track, idx, false))}
            </div>
          )}
        </div>
      )}
      </div>
    </>
  );
};
