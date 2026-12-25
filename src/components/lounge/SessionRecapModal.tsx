import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import NumberFlow from '@number-flow/react';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import type { Track } from '@/types';
import type { SavedPlaylistEntry } from '@/lib/savedPlaylists';

export type ReceiptTearScope = 'all' | 'played';

interface SessionRecapModalProps {
  isOpen: boolean;
  onClose: () => void;
  finalFocus?: React.RefObject<HTMLElement | null>;
  roomTitle: string;
  roomSlug: string;
  hostName: string;
  listenerCount: number;
  sessionDurationLabel: string;
  tracks: Track[];
  fullQueueTracks?: Track[];
  currentTrackId?: string;
  canSave?: boolean;
  onSaveSetlist?: (tracksToSave: Track[], scope?: ReceiptTearScope) => SavedPlaylistEntry | null;
}

type UnifiedTrackStatus = 'played' | 'now-playing' | 'queued';

interface UnifiedReceiptTrack {
  track: Track;
  uniqueKey: string;
  status: UnifiedTrackStatus;
}

const MAX_PRINTED_TRACKS = 6;
const DEAD_ZONE_PX = 8;
const COMMIT_PROGRESS = 0.72;
const MAX_THRESHOLD_PX = 220;
const RECEIPT_WIDTH = 348;
const SAWTOOTH_TEETH = 29;

function buildSawtoothPaths(width = RECEIPT_WIDTH, teeth = SAWTOOTH_TEETH, height = 10) {
  const step = width / teeth;
  const half = step / 2;
  const topY = 2;
  const tipY = height - 1;

  let upperPath = `M 0 0 H ${width} V ${topY}`;
  for (let i = teeth - 1; i >= 0; i -= 1) {
    const xTip = (i * step + half).toFixed(2);
    const xLeft = (i * step).toFixed(2);
    upperPath += ` L ${xTip} ${tipY} L ${xLeft} ${topY}`;
  }
  upperPath += ' Z';

  let lowerPath = `M 0 ${topY}`;
  for (let i = 0; i < teeth; i += 1) {
    const xTip = (i * step + half).toFixed(2);
    const xRight = ((i + 1) * step).toFixed(2);
    lowerPath += ` L ${xTip} ${tipY} L ${xRight} ${topY}`;
  }
  lowerPath += ` V ${height} H 0 Z`;

  return { upperPath, lowerPath };
}

const { upperPath: UPPER_SAWTOOTH_PATH, lowerPath: LOWER_SAWTOOTH_PATH } = buildSawtoothPaths();

function getTrackIdentityKey(track: Track): string {
  return String(track.id || track.youtubeId || `${track.title}::${track.artist}`).trim();
}

function matchesTrackId(track: Track, targetId?: string): boolean {
  if (!targetId) return false;
  return track.id === targetId || track.youtubeId === targetId;
}

function formatTrackDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const SessionRecapModal: React.FC<SessionRecapModalProps> = ({
  isOpen,
  onClose,
  finalFocus,
  roomTitle,
  roomSlug,
  hostName,
  listenerCount,
  sessionDurationLabel,
  tracks,
  fullQueueTracks,
  currentTrackId,
  canSave = false,
  onSaveSetlist,
}) => {
  const [tornScope, setTornScope] = useState<ReceiptTearScope | null>(null);
  const [tornCount, setTornCount] = useState<number>(0);
  const [isStubSpringing, setIsStubSpringing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [stubAnnouncement, setStubAnnouncement] = useState('');

  const stubRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const stubLabelRef = useRef<HTMLSpanElement | null>(null);
  const seamLineRef = useRef<HTMLSpanElement | null>(null);
  const trackListRef = useRef<HTMLOListElement | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const stubWidthRef = useRef<number>(RECEIPT_WIDTH);
  const dragStateRef = useRef<{ dir: 1 | -1 | 0; progress: number }>({ dir: 0, progress: 0 });
  const rafRef = useRef<number | null>(null);

  const { unifiedTracks, playedTracks, allTracks } = useMemo(() => {
    const seen = new Set<string>();
    const items: UnifiedReceiptTrack[] = [];

    for (const track of tracks) {
      const key = getTrackIdentityKey(track);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const isNowPlaying = matchesTrackId(track, currentTrackId);
      items.push({
        track,
        uniqueKey: key,
        status: isNowPlaying ? 'now-playing' : 'played',
      });
    }

    if (Array.isArray(fullQueueTracks)) {
      for (const track of fullQueueTracks) {
        const key = getTrackIdentityKey(track);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const isNowPlaying = matchesTrackId(track, currentTrackId);
        items.push({
          track,
          uniqueKey: key,
          status: isNowPlaying ? 'now-playing' : 'queued',
        });
      }
    }

    return {
      unifiedTracks: items,
      playedTracks: tracks,
      allTracks: items.map((item) => item.track),
    };
  }, [tracks, fullQueueTracks, currentTrackId]);

  const displayedTracks = useMemo(
    () => unifiedTracks.slice(0, MAX_PRINTED_TRACKS),
    [unifiedTracks]
  );
  const remainingTracks = Math.max(0, unifiedTracks.length - displayedTracks.length);

  const restLabel = 'NOCTURNE LEDGER · RIP STUB TO SAVE';

  const resetVisualTear = useCallback(() => {
    const stub = stubRef.current;
    if (stub) {
      stub.style.transformOrigin = 'center top';
      stub.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
      stub.style.opacity = '1';
    }
    if (stubLabelRef.current) {
      stubLabelRef.current.textContent = restLabel;
    }
    if (seamLineRef.current) {
      seamLineRef.current.style.width = '0%';
      seamLineRef.current.style.opacity = '0';
    }
    if (trackListRef.current) {
      trackListRef.current.style.setProperty('--queued-opacity', '1');
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      activePointerIdRef.current = null;
      dragStateRef.current = { dir: 0, progress: 0 };
      setTornScope(null);
      setTornCount(0);
      setIsStubSpringing(false);
      setSaveError(null);
      setStubAnnouncement('');
      resetVisualTear();
      return;
    }
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isOpen, resetVisualTear]);

  const formattedDate = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    []
  );

  const compactDuration = useMemo(
    () => sessionDurationLabel.replace(/\s+listened$/i, '').trim() || '0m 00s',
    [sessionDurationLabel]
  );

  const snapStubBack = useCallback(
    (announcement?: string) => {
      setIsStubSpringing(true);
      dragStateRef.current = { dir: 0, progress: 0 };
      resetVisualTear();
      if (announcement) setStubAnnouncement(announcement);
    },
    [resetVisualTear]
  );

  const commitRipSave = useCallback(
    (scope: ReceiptTearScope) => {
      if (tornScope) return;
      const tracksToSave = scope === 'played' ? playedTracks : allTracks;
      if (scope === 'played' && playedTracks.length === 0) {
        snapStubBack('No played tracks yet');
        return;
      }
      if (tracksToSave.length === 0) {
        snapStubBack('No tracks to save');
        return;
      }
      if (!canSave || !onSaveSetlist) {
        const msg = 'Sign in to save setlists.';
        setSaveError(msg);
        snapStubBack(msg);
        toast.error(msg);
        return;
      }

      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(12);
        } catch {}
      }

      let savedEntry: SavedPlaylistEntry | null = null;
      try {
        savedEntry = onSaveSetlist([...tracksToSave], scope);
      } catch {
        savedEntry = null;
      }

      if (!savedEntry) {
        const msg = 'Could not save setlist right now.';
        setSaveError(msg);
        snapStubBack(msg);
        toast.error(msg);
        return;
      }

      const dir = scope === 'all' ? 1 : -1;
      const stub = stubRef.current;
      if (stub) {
        stub.style.transformOrigin = dir === 1 ? 'right top' : 'left top';
        stub.style.transform = `translate3d(${dir * 14}px, 52px, 0) rotate(${-dir * 11}deg)`;
        stub.style.opacity = '0';
      }
      if (seamLineRef.current) {
        seamLineRef.current.style.width = '0%';
        seamLineRef.current.style.opacity = '0';
      }
      if (trackListRef.current) {
        trackListRef.current.style.setProperty('--queued-opacity', scope === 'played' ? '0.45' : '1');
      }

      setSaveError(null);
      setIsStubSpringing(false);
      setTornScope(scope);
      setTornCount(tracksToSave.length);
      if (typeof document !== 'undefined' && document.activeElement === stubRef.current) {
        closeBtnRef.current?.focus({ preventScroll: true });
      }

      const label =
        scope === 'all'
          ? `Saved full queue (${tracksToSave.length})`
          : `Saved played tracks (${tracksToSave.length})`;
      setStubAnnouncement(label);
      toast.success(label);
    },
    [tornScope, playedTracks, allTracks, canSave, onSaveSetlist, snapStubBack]
  );

  const applyDragFrame = useCallback(
    (dx: number) => {
      const stub = stubRef.current;
      if (!stub) return;
      const absDx = Math.abs(dx);

      if (absDx < DEAD_ZONE_PX) {
        dragStateRef.current = { dir: 0, progress: 0 };
        resetVisualTear();
        return;
      }

      const dir: 1 | -1 = dx > 0 ? 1 : -1;
      const threshold = Math.min(MAX_THRESHOLD_PX, Math.max(120, stubWidthRef.current * 0.65));
      const rawProgress = Math.min(1, (absDx - DEAD_ZONE_PX) / threshold);
      const isBlockedEmptyPlayed = dir === -1 && playedTracks.length === 0;
      const p = isBlockedEmptyPlayed ? Math.min(0.22, rawProgress * 0.28) : rawProgress;

      dragStateRef.current = { dir, progress: p };

      stub.style.transformOrigin = dir === 1 ? 'right top' : 'left top';
      stub.style.transform = `translate3d(${(dir * p * 10).toFixed(1)}px, ${(p * 20).toFixed(1)}px, 0) rotate(${(-dir * p * 6.5).toFixed(2)}deg)`;

      if (seamLineRef.current) {
        seamLineRef.current.style.left = dir === 1 ? '0px' : 'auto';
        seamLineRef.current.style.right = dir === -1 ? '0px' : 'auto';
        seamLineRef.current.style.width = `${(p * 100).toFixed(1)}%`;
        seamLineRef.current.style.opacity = p > 0.02 ? '1' : '0';
      }

      if (trackListRef.current) {
        const queuedOp = dir === -1 && !isBlockedEmptyPlayed ? 1 - p * 0.68 : 1;
        trackListRef.current.style.setProperty('--queued-opacity', queuedOp.toFixed(3));
      }

      if (stubLabelRef.current) {
        if (isBlockedEmptyPlayed) {
          stubLabelRef.current.textContent = 'NO PLAYED TRACKS YET';
        } else if (dir === 1) {
          stubLabelRef.current.textContent =
            p >= COMMIT_PROGRESS
              ? `RELEASE · SAVE ALL (${allTracks.length}) →`
              : `SAVING ALL (${allTracks.length}) →`;
        } else {
          stubLabelRef.current.textContent =
            p >= COMMIT_PROGRESS
              ? `← RELEASE · PLAYED (${playedTracks.length})`
              : `← SAVING PLAYED (${playedTracks.length})`;
        }
      }
    },
    [allTracks.length, playedTracks.length, resetVisualTear]
  );

  const handleStubPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (tornScope || allTracks.length === 0) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerIdRef.current !== null) return;

    activePointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    stubWidthRef.current = e.currentTarget.getBoundingClientRect().width || RECEIPT_WIDTH;
    dragStateRef.current = { dir: 0, progress: 0 };
    setSaveError(null);
    setIsStubSpringing(false);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleStubPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId || tornScope) return;
    const dx = e.clientX - dragStartXRef.current;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      applyDragFrame(dx);
      rafRef.current = null;
    });
  };

  const finishStubPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const { dir, progress } = dragStateRef.current;
    if (dir === -1 && playedTracks.length === 0) {
      snapStubBack('No played tracks yet');
      return;
    }
    if (dir !== 0 && progress >= COMMIT_PROGRESS) {
      commitRipSave(dir === 1 ? 'all' : 'played');
    } else {
      snapStubBack();
    }
  };

  const handleStubKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (tornScope || allTracks.length === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitRipSave('all');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (playedTracks.length === 0) {
        setStubAnnouncement('No played tracks yet');
        return;
      }
      commitRipSave('played');
    }
  };

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm nocturne-dialog-backdrop" />

        <Dialog.Viewport className="fixed inset-0 z-[121] flex items-start justify-center px-4 py-8 sm:py-10 overflow-y-auto">
          <Dialog.Popup
            finalFocus={finalFocus}
            aria-label="Session Receipt"
            className="nocturne-dialog-popup relative w-full max-w-[388px] flex flex-col items-center outline-none"
          >
          {/* Slim Matte Hardware Bezel */}
          <div className="nocturne-printer-bezel relative z-10 w-full rounded-t-xl rounded-b-[4px] px-4 pt-2.5 pb-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[#E55343] shrink-0"
                />
                <span className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase truncate">
                  SESSION RECEIPT
                </span>
              </div>

              <Dialog.Close
                render={
                  <button
                    ref={closeBtnRef}
                    type="button"
                    aria-label="Close session receipt"
                    className="min-h-[36px] min-w-[36px] -mr-1.5 rounded-md text-[#A1A1AA] hover:text-[#F5F5F4] inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E55343] shrink-0"
                  />
                }
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </Dialog.Close>
            </div>

            {/* Recessed Dark Slit */}
            <div
              aria-hidden="true"
              className="nocturne-printer-slit mt-2 mx-auto w-[356px] max-w-[calc(100%-8px)] h-[8px] rounded-full"
            />
          </div>

          {/* Thermal Emergence Clip Wrapper (clips top at slit, allows bottom/side peel) */}
          <div
            className="-mt-[4px] w-full max-w-[348px] flex flex-col items-center"
            style={{ clipPath: 'inset(0px -48px -90px -48px)' }}
          >
            <div className="nocturne-receipt-emerge w-full flex flex-col items-center">
              {/* Archival Paper Slip (Sharp vertical sides, zero rounded outer box) */}
              <div className="nocturne-receipt-paper relative w-full rounded-none">
                {/* 16px inner top shadow fading from printer slit */}
                <div
                  aria-hidden="true"
                  className="nocturne-receipt-slit-shadow h-4 w-full pointer-events-none"
                />

                <div className="px-5 pb-4 -mt-1 flex flex-col gap-3">
                  {/* Brand + Room Header */}
                  <div className="text-center">
                    <p className="font-mono text-[11px] font-semibold tracking-[0.26em] text-[#141312]">
                      NOCTURNE
                    </p>
                    <p className="font-mono text-[9.5px] tracking-[0.18em] text-[#5C564E] mt-0.5">
                      LISTENING BAR · RECEIPT
                    </p>
                    <Dialog.Title
                      render={
                        <h2
                          className="font-sans font-semibold text-[22px] leading-tight tracking-[-0.02em] text-[#141312] text-center mt-3"
                          style={{ textWrap: 'balance' }}
                        />
                      }
                    >
                      {roomTitle}
                    </Dialog.Title>
                    <p className="font-mono text-[11px] text-[#5C564E] mt-1 truncate">
                      Hosted by {hostName} · {formattedDate}
                    </p>
                  </div>

                  {/* 3-Column Stats */}
                  <div className="border-t border-b border-dashed border-[rgba(20,19,18,0.22)] py-2.5 grid grid-cols-3 text-center gap-2">
                    <div>
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5C564E]">
                        TRACKS
                      </p>
                      <p className="font-mono text-[15px] font-semibold text-[#141312] nocturne-tabular mt-0.5">
                        <NumberFlow
                          value={allTracks.length}
                          respectMotionPreference
                          format={{ minimumIntegerDigits: 2 }}
                          className="nocturne-tabular"
                        />
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5C564E]">
                        LISTENED
                      </p>
                      <p className="font-mono text-[15px] font-semibold text-[#141312] nocturne-tabular mt-0.5">
                        {compactDuration}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5C564E]">
                        LISTENERS
                      </p>
                      <p className="font-mono text-[15px] font-semibold text-[#141312] nocturne-tabular mt-0.5">
                        <NumberFlow
                          value={listenerCount}
                          respectMotionPreference
                          format={{ minimumIntegerDigits: 2 }}
                          className="nocturne-tabular"
                        />
                      </p>
                    </div>
                  </div>

                  {/* Unified Color-Coded Tracklist */}
                  <div>
                    <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#5C564E] pb-1.5">
                      <span className="flex items-center gap-3">
                        <span>NO.</span>
                        <span>TRACK</span>
                      </span>
                      <span>TIME</span>
                    </div>

                    {unifiedTracks.length === 0 ? (
                      <p className="py-5 text-center font-mono text-[11px] text-[#5C564E]">
                        No tracks in this session yet
                      </p>
                    ) : (
                      <>
                        <ol
                          ref={trackListRef}
                          tabIndex={0}
                          aria-label="Session tracklist"
                          style={{ touchAction: 'pan-y' }}
                          className="max-h-[260px] overflow-y-auto pr-1 flex flex-col gap-2 nocturne-scrollbar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] focus-visible:rounded-sm"
                        >
                          {displayedTracks.map(({ track, uniqueKey, status }, idx) => {
                            const num = String(idx + 1).padStart(2, '0');
                            const dur = formatTrackDuration(track.durationSeconds);
                            const isPlayed = status === 'played';
                            const isNowPlaying = status === 'now-playing';
                            const isQueued = status === 'queued';

                            return (
                              <li
                                key={uniqueKey}
                                style={
                                  isQueued
                                    ? { opacity: 'var(--queued-opacity, 1)' }
                                    : undefined
                                }
                                className="flex items-baseline justify-between gap-2 text-xs transition-opacity duration-150"
                              >
                                <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                  <span className="inline-flex items-center gap-1.5 shrink-0">
                                    {isPlayed && (
                                      <span
                                        aria-hidden="true"
                                        className="w-1.5 h-1.5 rounded-full bg-[#B53024] self-center"
                                      />
                                    )}
                                    {isNowPlaying && (
                                      <span
                                        aria-hidden="true"
                                        className="nocturne-receipt-live-dot w-1.5 h-1.5 rounded-full bg-[#B53024] self-center"
                                      />
                                    )}
                                    {isQueued && (
                                      <span
                                        aria-hidden="true"
                                        className="w-1.5 h-1.5 rounded-full border border-[#5C564E] self-center"
                                      />
                                    )}
                                    <span
                                      className={`font-mono text-[11px] nocturne-tabular w-5 ${
                                        isNowPlaying
                                          ? 'text-[#B53024] font-semibold'
                                          : 'text-[#5C564E]'
                                      }`}
                                    >
                                      {num}
                                    </span>
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <span
                                      className={`block truncate text-[12.5px] leading-snug ${
                                        isNowPlaying
                                          ? 'text-[#B53024] font-semibold'
                                          : isPlayed
                                          ? 'text-[#141312] font-medium'
                                          : 'text-[#5C564E] font-normal'
                                      }`}
                                    >
                                      {track.title}
                                    </span>
                                    {track.artist && (
                                      <span className="block truncate text-[10.5px] text-[#5C564E]">
                                        {track.artist}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <span
                                  className={`font-mono text-[10.5px] nocturne-tabular shrink-0 ${
                                    isNowPlaying ? 'text-[#B53024] font-semibold' : 'text-[#5C564E]'
                                  }`}
                                >
                                  {dur}
                                </span>
                              </li>
                            );
                          })}
                        </ol>
                        {remainingTracks > 0 && (
                          <p className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#5C564E] opacity-55 text-center py-1.5">
                            ··· +{remainingTracks} MORE IN QUEUE
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {/* Plain Micro-Legend + Slug */}
                  <div className="border-t border-dashed border-[rgba(20,19,18,0.22)] pt-2.5 flex items-center justify-between gap-2 font-mono text-[9.5px] tracking-[0.08em] text-[#5C564E]">
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      <span className="inline-flex items-center gap-1">
                        <span aria-hidden="true" className="text-[#B53024]">●</span>
                        <span>PLAYED</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <span aria-hidden="true">○</span>
                        <span>QUEUED</span>
                      </span>
                    </span>
                    <span className="truncate max-w-[130px]">/{roomSlug}</span>
                  </div>

                  {/* Minimal Barcode + Archive Footer */}
                  <div className="flex flex-col items-center gap-1 pt-0.5">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 180 22"
                      className="w-[168px] h-[20px] text-[#141312]"
                      fill="currentColor"
                    >
                      <rect x="0" y="0" width="2" height="22" />
                      <rect x="4" y="0" width="1" height="22" />
                      <rect x="7" y="0" width="3" height="22" />
                      <rect x="13" y="0" width="1" height="22" />
                      <rect x="17" y="0" width="2" height="22" />
                      <rect x="22" y="0" width="4" height="22" />
                      <rect x="28" y="0" width="1" height="22" />
                      <rect x="32" y="0" width="2" height="22" />
                      <rect x="37" y="0" width="1" height="22" />
                      <rect x="41" y="0" width="3" height="22" />
                      <rect x="46" y="0" width="2" height="22" />
                      <rect x="51" y="0" width="1" height="22" />
                      <rect x="55" y="0" width="4" height="22" />
                      <rect x="62" y="0" width="2" height="22" />
                      <rect x="66" y="0" width="1" height="22" />
                      <rect x="70" y="0" width="3" height="22" />
                      <rect x="76" y="0" width="2" height="22" />
                      <rect x="81" y="0" width="1" height="22" />
                      <rect x="85" y="0" width="3" height="22" />
                      <rect x="91" y="0" width="2" height="22" />
                      <rect x="96" y="0" width="1" height="22" />
                      <rect x="100" y="0" width="4" height="22" />
                      <rect x="106" y="0" width="2" height="22" />
                      <rect x="111" y="0" width="1" height="22" />
                      <rect x="115" y="0" width="3" height="22" />
                      <rect x="121" y="0" width="2" height="22" />
                      <rect x="126" y="0" width="1" height="22" />
                      <rect x="130" y="0" width="2" height="22" />
                      <rect x="135" y="0" width="4" height="22" />
                      <rect x="142" y="0" width="1" height="22" />
                      <rect x="146" y="0" width="2" height="22" />
                      <rect x="151" y="0" width="3" height="22" />
                      <rect x="157" y="0" width="1" height="22" />
                      <rect x="161" y="0" width="2" height="22" />
                      <rect x="166" y="0" width="1" height="22" />
                      <rect x="170" y="0" width="3" height="22" />
                      <rect x="176" y="0" width="2" height="22" />
                    </svg>
                    <p className="font-mono text-[9px] tracking-[0.24em] text-[#5C564E] uppercase">
                      NOCTURNE ARCHIVE
                    </p>
                  </div>

                  {/* Archival Stamp or Honest Inline Error */}
                  {tornScope && (
                    <div className="pt-1 flex justify-center">
                      <span className="border-2 border-[#B53024] text-[#B53024] font-mono text-[10px] font-bold tracking-[0.14em] uppercase px-2.5 py-1 inline-block -rotate-2">
                        {tornScope === 'all'
                          ? `SAVED · FULL QUEUE (${tornCount})`
                          : `SAVED · PLAYED (${tornCount})`}
                      </span>
                    </div>
                  )}
                  {saveError && !tornScope && (
                    <p className="font-mono text-[10px] text-[#B53024] text-center">
                      {saveError}
                    </p>
                  )}
                </div>

                {/* Upper Slip Sawtooth Bottom Edge */}
                <svg
                  aria-hidden="true"
                  viewBox={`0 0 ${RECEIPT_WIDTH} 10`}
                  preserveAspectRatio="none"
                  className="w-full h-[10px] block"
                  style={{ color: 'var(--receipt-paper-bg, #F5F2EB)' }}
                >
                  <path d={UPPER_SAWTOOTH_PATH} fill="currentColor" />
                </svg>
              </div>

              {/* Bidirectional Rip-Across Tear Seam + Full-Width Paper Stub */}
              <div className="relative w-full -mt-[10px]">
                {/* Leading Vermilion Tension Line along Seam */}
                <span
                  ref={seamLineRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[5px] z-20 h-[1.5px] bg-[#B53024] opacity-0"
                  style={{ width: '0%' }}
                />

                <button
                  ref={stubRef}
                  type="button"
                  data-testid="receipt-tear-stub"
                  aria-hidden={Boolean(tornScope)}
                  tabIndex={tornScope ? -1 : 0}
                  aria-disabled={allTracks.length === 0 || Boolean(tornScope)}
                  style={{ touchAction: 'none' }}
                  onPointerDown={handleStubPointerDown}
                  onPointerMove={handleStubPointerMove}
                  onPointerUp={finishStubPointer}
                  onPointerCancel={finishStubPointer}
                  onKeyDown={handleStubKeyDown}
                  className={`nocturne-receipt-stub ${
                    tornScope
                      ? 'nocturne-receipt-stub--torn'
                      : isStubSpringing
                      ? 'nocturne-receipt-stub--spring'
                      : ''
                  } relative w-full h-[56px] rounded-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] focus-visible:ring-inset ${
                    allTracks.length === 0 ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  {/* Inverted Interlocked Sawtooth Top Edge */}
                  <svg
                    aria-hidden="true"
                    viewBox={`0 0 ${RECEIPT_WIDTH} 10`}
                    preserveAspectRatio="none"
                    className="w-full h-[10px] block"
                    style={{ color: 'var(--receipt-paper-bg, #F5F2EB)' }}
                  >
                    <path d={LOWER_SAWTOOTH_PATH} fill="currentColor" />
                  </svg>

                  {/* Seamless Flat Paper Face Below Sawtooth */}
                  <div className="nocturne-receipt-stub-face h-[46px] px-3 flex items-center justify-center">
                    <span
                      ref={stubLabelRef}
                      className="font-mono text-[9.5px] font-medium tracking-[0.08em] uppercase text-[#5C564E] whitespace-nowrap"
                    >
                      {restLabel}
                    </span>
                  </div>

                  <span className="sr-only">
                    Drag right or press ArrowRight to save full queue. Drag left or press ArrowLeft to save played tracks only.
                  </span>
                </button>

                <span className="sr-only" aria-live="polite">
                  {stubAnnouncement}
                </span>
              </div>
            </div>
          </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
