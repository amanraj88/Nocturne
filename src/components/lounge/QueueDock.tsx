import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLounge } from '@/context/LoungeContext';
import { formatTime, parseYouTubeVideoId } from '@/lib/utils';
import { detectPlaylistUrl, type ExternalMediaKind } from '@/lib/playlistParser';
import { sampleFreshRoomQueue } from '@/data/starterTapes';
import { resolveMoodAtmosphere } from '@/lib/moodAtmospheres';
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
    removeTrack,
    addTrackToQueue,
    addTracksBatch,
    setPlaylistImporting,
    emitPlaylistImportNotice,
    shuffleUpcomingQueue,
    playTrackNext,
    selectTrack,
    moveQueueTrack,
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
  const [mobileTrackSheetState, setMobileTrackSheetState] = useState<{
    track: (typeof queue)[number];
    isFirstUpcoming: boolean;
    isLastUpcoming: boolean;
    canControlQueue: boolean;
    canRemove: boolean;
  } | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [isQueueExpanded, setIsQueueExpanded] = useState(false);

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
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchContainerRef = useRef<HTMLDivElement | null>(null);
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
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && !target.closest('[data-queue-row-menu]')) {
        setOpenTrackMenuId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [openTrackMenuId]);

  useEffect(() => {
    if (!mobileTrackSheetState) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileTrackSheetState(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileTrackSheetState]);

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
        <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-recessed)]/60">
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
          <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)]/40 space-y-1.5">
            {queuePlaylistStatus === 'synced' && linkedPlaylist && saveMorphPhase === 'idle' && (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-500 dark:text-emerald-400 truncate">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Saved · Up to date (&ldquo;{linkedPlaylist.name}&rdquo;)</span>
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
                  className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-subtle)] focus:border-[#F43F5E]/55 focus:outline-none text-xs text-[var(--text-primary)] min-w-0"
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
              <p className="text-[11px] text-emerald-500 dark:text-emerald-400 font-medium">
                {playlistSavedNotice}
              </p>
            )}
          </div>
        )}

        <div className="max-h-[240px] overflow-y-auto divide-y divide-[var(--border-subtle)]/50">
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
                  className="px-3 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-recessed)]/60 transition-colors"
                >
                  <img
                    src={pl.coverArt || '/artwork/noc-01.svg'}
                    alt={pl.name}
                    className="w-9 h-9 rounded-md object-cover shrink-0 border border-white/10 bg-[#181624]"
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
                    className="btn-nocturne-ghost p-1.5 rounded-md text-[var(--text-muted)] hover:text-rose-500 dark:hover:text-rose-400 shrink-0"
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
          isMobileLayout ? 'px-2 py-2 mb-1' : 'px-3 py-2 bg-[var(--bg-recessed)]/50'
        } flex flex-wrap items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {showMoodShuffle ? (
            <span className="text-[11px] font-mono text-[var(--text-muted)] truncate">
              {roomMood?.label} Vault · 12-track shuffle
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
                    ? 'border-rose-500/70 text-white'
                    : 'text-[var(--text-muted)] hover:text-rose-400'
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
              className="btn-nocturne-glass h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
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
    const canSwipeRemove = Boolean(mobileMode && canControlQueue && canRemove && !isMenuOpen);
    const swipeOffset = swipeRow?.trackId === track.id ? swipeRow.offsetX : 0;
    const isDraggingSwipe = Boolean(swipeRow?.trackId === track.id && swipeRow.isDragging);
    const isSwipeThresholdMet = swipeOffset <= -76;

    return (
      <div
        key={track.id}
        style={{ '--stagger-i': idx } as React.CSSProperties}
        className={`nocturne-stagger-item relative w-full min-w-0 ${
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
              removeTrack(track.id);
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
          style={{
            transform: swipeOffset !== 0 ? `translate3d(${swipeOffset}px, 0, 0)` : undefined,
            transition: isDraggingSwipe
              ? 'none'
              : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className={`relative px-3 ${
            mobileMode ? 'py-2.5 rounded-lg touch-pan-y bg-[var(--bg-panel)]' : 'py-2'
          } flex items-center justify-between gap-2.5 hover:bg-[var(--bg-recessed)]/60 transition-colors group min-w-0 w-full`}
        >
        <div className="flex items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
          <span
            className={`font-mono ${
              mobileMode ? 'text-xs' : 'text-[11px]'
            } text-[var(--text-muted)] w-5 shrink-0 text-center`}
          >
            {String(idx + 1).padStart(2, '0')}
          </span>
          <div
            className={`${
              mobileMode ? 'w-9 h-9' : 'w-8 h-8'
            } rounded-md overflow-hidden bg-black shrink-0 border border-white/10 relative`}
          >
            {track.albumArt ? (
              <img src={track.albumArt} alt={track.title} className="w-full h-full object-cover" />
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

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`font-mono ${
              mobileMode ? 'text-xs' : 'text-[11px]'
            } text-[var(--text-muted)] mr-0.5`}
          >
            {track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '—:—'}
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
                  onClick={() => removeTrack(track.id)}
                  className="p-1 text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 rounded transition-colors"
                  title="Remove from queue"
                  aria-label="Remove track"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {mobileMode && hasRowActions && (
            <div className="relative" data-queue-row-menu>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMobileTrackSheetState({
                    track,
                    isFirstUpcoming,
                    isLastUpcoming,
                    canControlQueue,
                    canRemove,
                  });
                }}
                className="min-h-[42px] min-w-[42px] w-[42px] h-[42px] rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-recessed)] transition-colors"
                aria-label={`Track actions for ${track.title}`}
                aria-expanded={mobileTrackSheetState?.track.id === track.id}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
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
        <div className="mt-2 p-2.5 rounded-xl dark:bg-[#13131A]/90 bg-white/85 backdrop-blur-xl border border-white/15 flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B5CF6] shrink-0" />
          <span>Reading {detectedPlaylist?.displayProvider || 'playlist'} tracks…</span>
        </div>
      );
    }

    if (!playlistPreview) return null;

    const badgeClasses =
      playlistPreview.provider === 'spotify'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/30';

    const kindLabel =
      playlistPreview.kind === 'album'
        ? 'Album'
        : playlistPreview.kind === 'track'
        ? 'Track'
        : 'Playlist';

    return (
      <div className="mt-2 p-2.5 rounded-xl dark:bg-[#13131A]/90 bg-white/85 backdrop-blur-xl border border-white/15 shadow-lg space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${badgeClasses}`}>
                {playlistPreview.displayProvider} · {kindLabel}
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
    return (
      <div className="h-full flex-1 min-h-0 flex flex-col w-full bg-[var(--bg-panel)] overflow-hidden">
        {/* Pinned Search / URL Composer + Saved Playlists Trigger */}
        <div ref={mobileSearchContainerRef} className="relative p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)]/50 shrink-0">
          <div className="flex items-center gap-1.5 w-full">
          <form onSubmit={handleInlineAddYouTube} className="flex-1 min-w-0">
            <div className="w-full min-h-[42px] h-10 sm:h-9 rounded-lg bg-[var(--bg-panel)] border border-[var(--border-subtle)] focus-within:border-[#F43F5E]/55 px-2.5 flex items-center gap-2 transition-all shadow-inner">
              <Youtube className="w-3.5 h-3.5 text-rose-500 shrink-0" />
              <input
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
                placeholder="Search YouTube or paste URL..."
                className="flex-1 bg-transparent border-0 shadow-none ring-0 p-0 text-base sm:text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:ring-0 focus:outline-none focus:border-0 min-w-0"
                aria-label="Add YouTube URL"
              />
              {isPlaylistInput ? (
                <span className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#C4B5FD] border border-[#8B5CF6]/30 whitespace-nowrap">
                  <span className="min-[420px]:hidden">Playlist URL</span>
                  <span className="hidden min-[420px]:inline">Playlist URL · Import</span>
                </span>
              ) : parsedDirectVideoId ? (
                <span className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-rose-500/12 text-rose-500 dark:text-rose-400 border border-rose-500/25 whitespace-nowrap">
                  <span className="min-[420px]:hidden">Video URL</span>
                  <span className="hidden min-[420px]:inline">Track URL · Queue</span>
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
                  className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={isAddingUrl || isSearching || isFetchingPlaylist || Boolean(importProgress?.active) || !youtubeInputUrl.trim()}
                className="btn-nocturne-primary h-7 px-3 rounded-md disabled:opacity-40 text-xs font-medium shrink-0 flex items-center gap-1"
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
            className="btn-nocturne-glass min-h-[42px] h-10 sm:h-9 px-2.5 rounded-lg text-xs font-medium shrink-0 inline-flex items-center gap-1.5 relative"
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

          {renderSavedPlaylistsPopover(true)}

          {isDropdownOpen && !isDirectYouTubeInput && trimmedComposerInput.length >= 2 && (
            <div
              role="listbox"
              aria-label="YouTube search results"
              className="nocturne-popover-tl mt-2 rounded-xl bg-[var(--bg-panel)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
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

          {renderPlaylistImporterCard()}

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
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[var(--border-subtle)]/50 p-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {currentTrack && (
            <div className="px-3 py-2 mb-1 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] border border-black/10 dark:border-white/10 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="inline-flex items-end gap-[2px] h-3.5 w-5 justify-center shrink-0" aria-hidden="true">
                  <span className={`nocturne-eq-bar bg-[#F43F5E] ${isPlaying ? 'is-playing' : ''}`} />
                  <span className={`nocturne-eq-bar bg-[#F43F5E] ${isPlaying ? 'is-playing' : ''}`} />
                  <span className={`nocturne-eq-bar bg-[#F43F5E] ${isPlaying ? 'is-playing' : ''}`} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#F43F5E] font-semibold">
                    {isPlaying ? 'Now Playing' : 'Paused'}
                  </p>
                  <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {currentTrack.title}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                {currentTrack.durationSeconds > 0 ? formatTime(currentTrack.durationSeconds) : 'Live'}
              </span>
            </div>
          )}
          {renderQueueControlBar(true)}
          {upcomingQueue.length === 0 ? (
            <div className="nocturne-empty-rise p-8 text-xs font-mono text-[var(--text-muted)] text-center leading-relaxed">
              Queue is empty — search a song above or paste a YouTube link.
            </div>
          ) : (
            upcomingQueue.map((track, idx) => renderUpcomingRow(track, idx, true))
          )}
        </div>
        {typeof document !== 'undefined' &&
          mobileTrackSheetState &&
          createPortal(
            <div className="fixed inset-0 z-[9999] md:hidden flex items-end justify-center">
              <div
                className="fixed inset-0 bg-black/70 nocturne-modal-backdrop"
                onClick={() => setMobileTrackSheetState(null)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Track options for ${mobileTrackSheetState.track.title}`}
                className="nocturne-popover-br relative z-10 w-full rounded-t-2xl bg-white/95 dark:bg-[#13131A]/95 backdrop-blur-2xl border-t border-black/10 dark:border-white/12 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2.5 shadow-2xl max-h-[85dvh] overflow-y-auto"
              >
                <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto" />
                <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-lg overflow-hidden bg-black shrink-0 border border-black/10 dark:border-white/10">
                      {mobileTrackSheetState.track.albumArt ? (
                        <img
                          src={mobileTrackSheetState.track.albumArt}
                          alt={mobileTrackSheetState.track.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#181324] flex items-center justify-center text-[10px] font-mono text-zinc-400">
                          YT
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {mobileTrackSheetState.track.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                        {mobileTrackSheetState.track.artist || 'YouTube'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileTrackSheetState(null)}
                    className="btn-nocturne-ghost min-h-[42px] min-w-[42px] rounded-xl inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                    aria-label="Close track menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2 pt-0.5">
                  {mobileTrackSheetState.canControlQueue && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = mobileTrackSheetState.track.id;
                        setMobileTrackSheetState(null);
                        selectTrack(targetId, true);
                      }}
                      className="btn-nocturne-primary w-full min-h-[48px] px-4 rounded-xl text-sm font-medium flex items-center justify-start gap-2.5"
                    >
                      <Play className="w-4 h-4 fill-current shrink-0" />
                      <span>Play Now</span>
                    </button>
                  )}

                  {mobileTrackSheetState.canControlQueue && !mobileTrackSheetState.isFirstUpcoming && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = mobileTrackSheetState.track.id;
                        setMobileTrackSheetState(null);
                        void handleQueueToolbarAction(() => playTrackNext(targetId));
                      }}
                      className="btn-nocturne-glass w-full min-h-[48px] px-4 rounded-xl text-sm font-medium flex items-center justify-start gap-2.5"
                    >
                      <ListStart className="w-4 h-4 text-[#F43F5E] shrink-0" />
                      <span>Move to Next</span>
                    </button>
                  )}

                  {mobileTrackSheetState.canControlQueue &&
                    (!mobileTrackSheetState.isFirstUpcoming || !mobileTrackSheetState.isLastUpcoming) && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={mobileTrackSheetState.isFirstUpcoming}
                          onClick={() => {
                            const targetId = mobileTrackSheetState.track.id;
                            setMobileTrackSheetState(null);
                            void handleQueueToolbarAction(() => moveQueueTrack(targetId, 'up'));
                          }}
                          className="btn-nocturne-glass min-h-[48px] px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
                        >
                          <ChevronUp className="w-4 h-4 shrink-0" />
                          <span>Move Up</span>
                        </button>
                        <button
                          type="button"
                          disabled={mobileTrackSheetState.isLastUpcoming}
                          onClick={() => {
                            const targetId = mobileTrackSheetState.track.id;
                            setMobileTrackSheetState(null);
                            void handleQueueToolbarAction(() => moveQueueTrack(targetId, 'down'));
                          }}
                          className="btn-nocturne-glass min-h-[48px] px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
                        >
                          <ChevronDown className="w-4 h-4 shrink-0" />
                          <span>Move Down</span>
                        </button>
                      </div>
                    )}

                  {mobileTrackSheetState.canRemove && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = mobileTrackSheetState.track.id;
                        setMobileTrackSheetState(null);
                        removeTrack(targetId);
                      }}
                      className="btn-nocturne-danger w-full min-h-[48px] px-4 rounded-xl text-sm font-medium flex items-center justify-start gap-2.5"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>Remove from Queue</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMobileTrackSheetState(null)}
                    className="btn-nocturne-glass w-full min-h-[48px] px-4 rounded-xl text-sm font-medium flex items-center justify-center"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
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
      <div className="h-[44px] px-3 flex items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] shrink-0">
        <form onSubmit={handleInlineAddYouTube} className="flex-1 min-w-0">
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
              <span className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-[#8B5CF6]/15 text-[#7C3AED] dark:text-[#C4B5FD] border border-[#8B5CF6]/30 whitespace-nowrap">
                Playlist URL · Import
              </span>
            ) : parsedDirectVideoId ? (
              <span className="nocturne-icon-swap shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-rose-500/12 text-rose-500 dark:text-rose-400 border border-rose-500/25 whitespace-nowrap">
                Video URL · Queue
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
                className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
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
          className="nocturne-popover-tl absolute left-3 right-3 top-[46px] z-[90] rounded-xl bg-[var(--bg-panel)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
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

      {/* Progressive Playlist Importer Card (Desktop) */}
      {(playlistPreview || isFetchingPlaylist || importProgress?.active) && (
        <div className="px-3 pb-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] shrink-0">
          {renderPlaylistImporterCard()}
        </div>
      )}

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
        className="h-[44px] px-3.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-elevated)]/60 transition-colors select-none shrink-0"
        title={isQueueExpanded ? 'Collapse queue' : 'Expand upcoming queue'}
      >
        <span className="flex items-center gap-2 font-mono text-xs text-[var(--text-primary)] shrink-0">
          {currentTrack ? (
            <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
              <span className={`nocturne-eq-bar bg-[#F43F5E] ${isPlaying ? 'is-playing' : ''}`} />
              <span className={`nocturne-eq-bar bg-[#F43F5E] ${isPlaying ? 'is-playing' : ''}`} />
              <span className={`nocturne-eq-bar bg-[#F43F5E] ${isPlaying ? 'is-playing' : ''}`} />
            </span>
          ) : (
            <span className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6]" />
          )}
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
          {renderQueueControlBar(false)}
          {upcomingQueue.length === 0 ? (
            <div className="nocturne-empty-rise p-4 text-xs font-mono text-[var(--text-muted)] text-center leading-relaxed">
              Queue is empty — paste a YouTube link above to line up the next track.
            </div>
          ) : (
            upcomingQueue.map((track, idx) => renderUpcomingRow(track, idx, false))
          )}
        </div>
      )}
      </div>
    </>
  );
};
