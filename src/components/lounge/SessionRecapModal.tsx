import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import NumberFlow from '@number-flow/react';
import { toast } from 'sonner';
import { X, Copy, Check, BookmarkPlus, ArrowRight, Disc, Receipt, Loader2, Download, RotateCcw } from 'lucide-react';
import type { Track } from '@/types';
import type { SavedPlaylistEntry } from '@/lib/savedPlaylists';
import { getAppOrigin, getRoomShareUrl } from '@/lib/utils';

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
  canSave?: boolean;
  onSaveSetlist?: (tracksToSave: Track[]) => SavedPlaylistEntry | null;
  onStartRoomWithSetlist?: (savedEntry: SavedPlaylistEntry) => Promise<void>;
  isLaunchingRoom?: boolean;
  onViewInRooms?: () => void;
  onDone: () => void;
  doneLabel?: string;
}

const TEAR_THRESHOLD_PX = 72;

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
  canSave = false,
  onSaveSetlist,
  onStartRoomWithSetlist,
  isLaunchingRoom = false,
  onViewInRooms,
  onDone,
  doneLabel = 'Done',
}) => {
  const [copied, setCopied] = useState(false);
  const [downloadPhase, setDownloadPhase] = useState<'idle' | 'drawing' | 'saved'>('idle');
  const [savedEntry, setSavedEntry] = useState<SavedPlaylistEntry | null>(null);
  const [savePhase, setSavePhase] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [saveScope, setSaveScope] = useState<'played' | 'full'>('played');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isLaunchingSetlist, setIsLaunchingSetlist] = useState(false);
  const [isStubTorn, setIsStubTorn] = useState(false);
  const [isStubSpringing, setIsStubSpringing] = useState(false);
  const [stubAnnouncement, setStubAnnouncement] = useState('');

  const stubRef = useRef<HTMLButtonElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const dragStartYRef = useRef<number>(0);
  const currentPullRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const saveTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const applyStubTransform = useCallback((pullPx: number) => {
    const el = stubRef.current;
    if (!el) return;
    const progress = Math.min(1, pullPx / TEAR_THRESHOLD_PX);
    el.style.setProperty('--stub-y', `${pullPx.toFixed(1)}px`);
    el.style.setProperty('--stub-rot', `${(progress * 1.4).toFixed(2)}deg`);
    el.style.setProperty('--stub-op', `${(1 - progress * 0.25).toFixed(2)}`);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      saveTimersRef.current.forEach((t) => clearTimeout(t));
      saveTimersRef.current = [];
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      activePointerIdRef.current = null;
      currentPullRef.current = 0;
      setCopied(false);
      setDownloadPhase('idle');
      setSavedEntry(null);
      setSavePhase('idle');
      setSaveScope('played');
      setSaveNotice(null);
      setIsLaunchingSetlist(false);
      setIsStubTorn(false);
      setIsStubSpringing(false);
      setStubAnnouncement('');
      applyStubTransform(0);
      return;
    }
    return () => {
      saveTimersRef.current.forEach((t) => clearTimeout(t));
      saveTimersRef.current = [];
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isOpen, applyStubTransform]);

  const showScopeToggle = Boolean(fullQueueTracks && fullQueueTracks.length > tracks.length);
  const activeTracks =
    showScopeToggle && saveScope === 'full' ? (fullQueueTracks as Track[]) : tracks;
  const visibleTracks = activeTracks.slice(0, 20);
  const extraCount = Math.max(0, activeTracks.length - visibleTracks.length);
  const formattedDate = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleCopySetlist = async () => {
    if (activeTracks.length === 0) return;
    const shareUrl = getRoomShareUrl(roomSlug);
    const lines = activeTracks.map(
      (t, i) => `${String(i + 1).padStart(2, '0')}. ${t.title}${t.artist ? ` - ${t.artist}` : ''}`
    );
    const body = [
      `NOCTURNE Session Receipt`,
      `${roomTitle} (Hosted by ${hostName}, ${formattedDate})`,
      `${tracks.length} ${tracks.length === 1 ? 'track played' : 'tracks played'}, ${sessionDurationLabel}, ${listenerCount} ${listenerCount === 1 ? 'listener' : 'listeners'}`,
      `---`,
      ...lines,
      `---`,
      shareUrl,
    ].join('\n');

    try {
      await navigator.clipboard?.writeText(body);
    } catch {}
    setCopied(true);
    const t = setTimeout(() => setCopied(false), 2000);
    saveTimersRef.current.push(t);
  };

  const handleDownloadReceiptPng = async () => {
    if (downloadPhase !== 'idle' || activeTracks.length === 0 || typeof document === 'undefined') return;
    setDownloadPhase('drawing');
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready.catch(() => {});
      }

      const isLight =
        document.documentElement.classList.contains('light') ||
        document.documentElement.getAttribute('data-theme') === 'light';

      const W = 1080;
      const H = 1350;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');

      const palette = isLight
        ? {
            bg: '#F5F2EB',
            card: '#FCFBF8',
            ink: '#181512',
            muted: '#625C54',
            hairline: 'rgba(24, 21, 18, 0.14)',
            groove: 'rgba(24, 21, 18, 0.045)',
            grain: 'rgba(24, 21, 18, 0.02)',
            vermilion: '#B53024',
          }
        : {
            bg: '#000000',
            card: '#0F0F10',
            ink: '#F5F5F4',
            muted: '#A1A1AA',
            hairline: 'rgba(245, 245, 244, 0.14)',
            groove: 'rgba(245, 245, 244, 0.045)',
            grain: 'rgba(245, 245, 244, 0.02)',
            vermilion: '#E55343',
          };

      const pad = 72;
      const cardX = pad;
      const cardY = pad;
      const cardW = W - pad * 2;
      const cardH = H - pad * 2;

      // Outer canvas background
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle procedural paper grain lines
      ctx.fillStyle = palette.grain;
      for (let y = 0; y < H; y += 6) {
        if ((y * 17) % 13 < 4) {
          ctx.fillRect(0, y, W, 1);
        }
      }

      // Elevated editorial card
      ctx.fillStyle = palette.card;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 28);
      ctx.fill();
      ctx.strokeStyle = palette.hairline;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Clip interior for concentric vinyl groove motif
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 28);
      ctx.clip();

      const gx = cardX + cardW - 110;
      const gy = cardY + 120;
      ctx.strokeStyle = palette.groove;
      ctx.lineWidth = 1.5;
      for (let r = 80; r <= 340; r += 22) {
        ctx.beginPath();
        ctx.arc(gx, gy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      const innerX = cardX + 64;
      const innerW = cardW - 128;

      const truncateText = (text: string, maxWidth: number): string => {
        if (!text) return '';
        if (ctx.measureText(text).width <= maxWidth) return text;
        let out = text;
        while (out.length > 0 && ctx.measureText(`${out}...`).width > maxWidth) {
          out = out.slice(0, -1);
        }
        return `${out.trimEnd()}...`;
      };

      // Top Brand + Receipt header
      let cursorY = cardY + 86;
      ctx.fillStyle = palette.ink;
      ctx.font = '800 32px "Syne", system-ui, -apple-system, sans-serif';
      ctx.fillText('NOCTURNE', innerX, cursorY);

      ctx.fillStyle = palette.muted;
      ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText('SESSION RECEIPT', innerX + innerW, cursorY - 2);
      ctx.textAlign = 'left';

      // Fine Needle Vermilion hairline accent rule
      cursorY += 28;
      ctx.fillStyle = palette.vermilion;
      ctx.fillRect(innerX, cursorY, innerW, 2);

      // Room title & metadata
      cursorY += 68;
      ctx.fillStyle = palette.ink;
      ctx.font = '700 44px "Syne", system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(roomTitle, innerW), innerX, cursorY);

      cursorY += 38;
      ctx.fillStyle = palette.muted;
      ctx.font = '500 22px "Inter", system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(`Hosted by ${hostName}, ${formattedDate}`, innerW), innerX, cursorY);

      cursorY += 42;
      ctx.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
      const statsLine = `${activeTracks.length} ${activeTracks.length === 1 ? 'track' : 'tracks'}   ${sessionDurationLabel}   ${listenerCount} ${listenerCount === 1 ? 'listener' : 'listeners'}`;
      ctx.fillText(statsLine, innerX, cursorY);

      // Dashed divider
      cursorY += 36;
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = palette.hairline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerX, cursorY);
      ctx.lineTo(innerX + innerW, cursorY);
      ctx.stroke();
      ctx.restore();

      // Tracklist (top 8 tracks cleanly numbered)
      const exportTracks = activeTracks.slice(0, 8);
      cursorY += 54;
      if (exportTracks.length === 0) {
        ctx.fillStyle = palette.muted;
        ctx.font = '500 22px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('No tracks played yet', innerX, cursorY);
      } else {
        exportTracks.forEach((t, idx) => {
          const num = String(idx + 1).padStart(2, '0');
          const dur =
            t.durationSeconds > 0
              ? `${Math.floor(t.durationSeconds / 60)}:${String(Math.floor(t.durationSeconds % 60)).padStart(2, '0')}`
              : '--:--';

          ctx.fillStyle = palette.muted;
          ctx.font = '600 20px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillText(num, innerX, cursorY);

          ctx.textAlign = 'right';
          ctx.fillText(dur, innerX + innerW, cursorY);
          ctx.textAlign = 'left';

          const textX = innerX + 52;
          const maxTextW = innerW - 148;

          ctx.fillStyle = palette.ink;
          ctx.font = '600 24px "Inter", system-ui, -apple-system, sans-serif';
          ctx.fillText(truncateText(t.title, maxTextW), textX, cursorY);

          if (t.artist) {
            ctx.fillStyle = palette.muted;
            ctx.font = '400 18px "Inter", system-ui, -apple-system, sans-serif';
            ctx.fillText(truncateText(t.artist, maxTextW), textX, cursorY + 26);
          }

          cursorY += t.artist ? 74 : 56;
        });

        const remaining = activeTracks.length - exportTracks.length;
        if (remaining > 0) {
          ctx.fillStyle = palette.muted;
          ctx.font = '500 18px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillText(`+ ${remaining} more ${remaining === 1 ? 'track' : 'tracks'}`, innerX + 52, cursorY + 4);
        }
      }

      // Footer anchored cleanly at bottom of card
      const footerLineY = cardY + cardH - 104;
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = palette.hairline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(innerX, footerLineY);
      ctx.lineTo(innerX + innerW, footerLineY);
      ctx.stroke();
      ctx.restore();

      const originLabel = getAppOrigin().replace(/^https?:\/\//i, '');
      ctx.fillStyle = palette.muted;
      ctx.font = '500 19px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(originLabel, innerX, footerLineY + 48);
      ctx.textAlign = 'right';
      ctx.fillText(formattedDate.toUpperCase(), innerX + innerW, footerLineY + 48);
      ctx.textAlign = 'left';

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Could not export PNG');

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeSlug = (roomSlug || roomTitle || 'nocturne')
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'nocturne';
      a.href = url;
      a.download = `${safeSlug}-receipt.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setDownloadPhase('saved');
      setStubAnnouncement('Receipt saved');
      const t = setTimeout(() => setDownloadPhase('idle'), 1800);
      saveTimersRef.current.push(t);
    } catch {
      setDownloadPhase('idle');
      setSaveNotice('Could not generate receipt image.');
      toast.error('Could not generate receipt image.');
    }
  };

  const commitTearStub = () => {
    if (isStubTorn || activeTracks.length === 0) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(12);
      } catch {}
    }
    setIsStubSpringing(false);
    setIsStubTorn(true);
    setStubAnnouncement('Receipt torn');
    void handleDownloadReceiptPng();
  };

  const handleStubPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isStubTorn || activeTracks.length === 0) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    dragStartYRef.current = e.clientY;
    currentPullRef.current = 0;
    setIsStubSpringing(false);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleStubPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId || isStubTorn) return;
    const rawDelta = Math.max(0, e.clientY - dragStartYRef.current);
    const dampedPull =
      rawDelta <= TEAR_THRESHOLD_PX
        ? rawDelta
        : Math.min(110, TEAR_THRESHOLD_PX + (rawDelta - TEAR_THRESHOLD_PX) * 0.25);
    currentPullRef.current = rawDelta;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      applyStubTransform(dampedPull);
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
    const pulled = currentPullRef.current;
    currentPullRef.current = 0;
    if (pulled >= TEAR_THRESHOLD_PX) {
      commitTearStub();
    } else {
      setIsStubSpringing(true);
      applyStubTransform(0);
    }
  };

  const handleStubKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      commitTearStub();
    }
  };

  const handleReprintStub = () => {
    setIsStubTorn(false);
    setIsStubSpringing(false);
    applyStubTransform(0);
    setStubAnnouncement('Receipt stub ready');
  };

  const handleSaveSetlist = () => {
    if (savedEntry || savePhase !== 'idle') return;
    if (!canSave || !onSaveSetlist) {
      setSaveNotice('Sign in to save setlists to your profile.');
      return;
    }
    if (activeTracks.length === 0) return;
    saveTimersRef.current.forEach((t) => clearTimeout(t));
    saveTimersRef.current = [];
    setSavePhase('saving');
    const snapshotTracks = [...activeTracks];
    const t1 = setTimeout(() => {
      const result = onSaveSetlist(snapshotTracks);
      if (result) {
        setSavePhase('saved');
        setSaveNotice(null);
        const t2 = setTimeout(() => {
          setSavedEntry(result);
          setSavePhase('idle');
        }, 420);
        saveTimersRef.current.push(t2);
      } else {
        setSavePhase('idle');
        setSaveNotice('Could not save setlist right now.');
      }
    }, 180);
    saveTimersRef.current.push(t1);
  };

  const handleLaunchSaved = async () => {
    if (!savedEntry || !onStartRoomWithSetlist || isLaunchingSetlist || isLaunchingRoom) return;
    setIsLaunchingSetlist(true);
    try {
      await onStartRoomWithSetlist(savedEntry);
    } finally {
      setIsLaunchingSetlist(false);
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
        <Dialog.Backdrop className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm nocturne-dialog-backdrop" />

        <Dialog.Popup
          finalFocus={finalFocus}
          aria-label="Tonight's Setlist Receipt"
          className="nocturne-dialog-popup fixed left-1/2 top-1/2 z-[121] -translate-x-1/2 -translate-y-1/2 w-[calc(100vw-2rem)] max-w-md outline-none"
        >
          {/* Thermal Printer Housing + Receipt Paper */}
          <div className="nocturne-receipt-card relative rounded-2xl overflow-hidden max-h-[90dvh] flex flex-col">
            {/* Recessed Thermal Printer Slot */}
            <div className="nocturne-printer-slot shrink-0 px-5 pt-3 pb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] shrink-0"
                />
                <Receipt className="w-3.5 h-3.5 text-[#B53024] dark:text-[#E55343] shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px] font-semibold tracking-tight truncate">
                  Session Receipt
                </span>
              </div>
              <Dialog.Close
                render={
                  <button
                    type="button"
                    className="btn-nocturne-ghost min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg opacity-80 hover:opacity-100 inline-flex items-center justify-center shrink-0"
                    aria-label="Close session receipt"
                  />
                }
              >
                <X className="w-4 h-4" />
              </Dialog.Close>
            </div>

            {/* Printed Receipt Paper Body */}
            <div className="nocturne-receipt-paper overflow-y-auto nocturne-scrollbar p-5 space-y-4">
              {/* Step 0: Session Header Block */}
              <div
                className="nocturne-receipt-section"
                style={{ '--print-step': 0 } as React.CSSProperties}
              >
                <Dialog.Title render={<h2 className="font-syne font-bold text-lg leading-snug truncate" />}>
                  {roomTitle}
                </Dialog.Title>
                <p className="nocturne-receipt-muted text-xs mt-0.5 truncate">
                  Hosted by {hostName}, {formattedDate}
                </p>
              </div>

              {/* Step 1: Numeric Stats with NumberFlow Rollover */}
              <div
                className="nocturne-receipt-section nocturne-receipt-muted flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[11px]"
                style={{ '--print-step': 1 } as React.CSSProperties}
              >
                <span className="inline-flex items-center gap-1 nocturne-tabular">
                  <NumberFlow value={tracks.length} respectMotionPreference className="nocturne-tabular" />
                  <span>{tracks.length === 1 ? 'track played' : 'tracks played'}</span>
                </span>
                <span className="nocturne-tabular">{sessionDurationLabel}</span>
                <span className="inline-flex items-center gap-1 nocturne-tabular">
                  <NumberFlow value={listenerCount} respectMotionPreference className="nocturne-tabular" />
                  <span>{listenerCount === 1 ? 'listener' : 'listeners'}</span>
                </span>
              </div>

              {/* Step 2: Numbered Liner-Notes Tracklist */}
              <div
                className="nocturne-receipt-section nocturne-receipt-divider border-t border-b border-dashed py-3"
                style={{ '--print-step': 2 } as React.CSSProperties}
              >
                {visibleTracks.length === 0 ? (
                  <p className="nocturne-receipt-muted py-4 text-center font-mono text-xs">
                    No tracks played yet
                  </p>
                ) : (
                  <ol
                    style={{ touchAction: 'pan-y' }}
                    className="max-h-56 overflow-y-auto pr-1 space-y-2 nocturne-scrollbar"
                  >
                    {visibleTracks.map((track, idx) => (
                      <li
                        key={`${track.id}-${idx}`}
                        className="flex items-baseline justify-between gap-2 text-xs"
                      >
                        <div className="flex items-baseline gap-2 min-w-0 flex-1">
                          <span className="nocturne-receipt-muted font-mono text-[11px] nocturne-tabular shrink-0 w-5">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1">
                            <span className="font-medium block truncate">{track.title}</span>
                            {track.artist && (
                              <span className="nocturne-receipt-muted text-[10px] block truncate">
                                {track.artist}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="nocturne-receipt-muted font-mono text-[10px] nocturne-tabular shrink-0">
                          {track.durationSeconds > 0
                            ? `${Math.floor(track.durationSeconds / 60)}:${String(Math.floor(track.durationSeconds % 60)).padStart(2, '0')}`
                            : '--:--'}
                        </span>
                      </li>
                    ))}
                    {extraCount > 0 && (
                      <li className="nocturne-receipt-muted pt-1 font-mono text-[11px] text-center">
                        +{extraCount} more {extraCount === 1 ? 'track' : 'tracks'}
                      </li>
                    )}
                  </ol>
                )}
              </div>

              {/* Step 3: Save Confirmation, Scope, Action Controls & Footer */}
              <div
                className="nocturne-receipt-section space-y-4"
                style={{ '--print-step': 3 } as React.CSSProperties}
              >
                {savedEntry && (
                  <div className="nocturne-segment-pill rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>Saved to My Setlists</span>
                      </span>
                      {onViewInRooms && (
                        <button
                          type="button"
                          onClick={onViewInRooms}
                          className="btn-nocturne-glass min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center shrink-0"
                        >
                          View in Rooms
                        </button>
                      )}
                    </div>
                    {onStartRoomWithSetlist && (
                      <button
                        type="button"
                        onClick={() => void handleLaunchSaved()}
                        disabled={isLaunchingSetlist || isLaunchingRoom}
                        className="btn-nocturne-primary w-full min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shrink-0"
                      >
                        {isLaunchingSetlist || isLaunchingRoom ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Launching...</span>
                          </>
                        ) : (
                          <span>Start Room with Setlist →</span>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {saveNotice && !savedEntry && (
                  <p className="nocturne-receipt-muted text-[11px] font-mono text-center">
                    {saveNotice}
                  </p>
                )}

                {showScopeToggle && !savedEntry && fullQueueTracks && (
                  <div
                    role="tablist"
                    aria-label="Setlist scope"
                    className="relative grid grid-cols-2 bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 p-0.5 rounded-xl text-[11px] font-mono"
                  >
                    <span
                      aria-hidden="true"
                      className={`nocturne-segment-pill pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 z-0 w-[calc(50%-2px)] rounded-lg transform-gpu ${
                        saveScope === 'full' ? 'translate-x-full' : 'translate-x-0'
                      }`}
                    />
                    <button
                      type="button"
                      role="tab"
                      aria-selected={saveScope === 'played'}
                      onClick={() => setSaveScope('played')}
                      className={`relative z-10 min-h-[38px] h-[38px] rounded-lg font-medium flex items-center justify-center transition-colors ${
                        saveScope === 'played'
                          ? 'nocturne-segment-tab-active'
                          : 'nocturne-receipt-muted hover:opacity-100'
                      }`}
                    >
                      Played ({tracks.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={saveScope === 'full'}
                      onClick={() => setSaveScope('full')}
                      className={`relative z-10 min-h-[38px] h-[38px] rounded-lg font-medium flex items-center justify-center transition-colors ${
                        saveScope === 'full'
                          ? 'nocturne-segment-tab-active'
                          : 'nocturne-receipt-muted hover:opacity-100'
                      }`}
                    >
                      Full Queue ({fullQueueTracks.length})
                    </button>
                  </div>
                )}

                {/* Action Controls */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                  {!savedEntry && activeTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSaveSetlist}
                      disabled={savePhase !== 'idle'}
                      className="nocturne-pressable btn-nocturne-primary w-full sm:w-auto sm:flex-1 min-w-[132px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-200 disabled:opacity-85 shrink-0"
                    >
                      {savePhase === 'saving' ? (
                        <span key="recap-saving" className="nocturne-icon-blur-swap inline-flex items-center gap-1.5">
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          <span>Saving...</span>
                        </span>
                      ) : savePhase === 'saved' ? (
                        <span key="recap-saved" className="nocturne-icon-blur-swap inline-flex items-center gap-1.5">
                          <Check className="w-4 h-4 shrink-0" />
                          <span>Saved ✓</span>
                        </span>
                      ) : (
                        <span key="recap-idle" className="nocturne-icon-blur-swap inline-flex items-center gap-1.5">
                          <BookmarkPlus className="w-4 h-4 shrink-0" />
                          <span>Save Setlist</span>
                        </span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDownloadReceiptPng()}
                    aria-disabled={downloadPhase !== 'idle' || activeTracks.length === 0}
                    className={`nocturne-pressable btn-nocturne-glass w-full sm:w-auto sm:flex-1 min-w-[164px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 shrink-0 ${
                      downloadPhase !== 'idle' || activeTracks.length === 0 ? 'opacity-65' : ''
                    }`}
                  >
                    <span
                      key={downloadPhase}
                      className="nocturne-icon-blur-swap inline-flex items-center justify-center gap-1.5"
                    >
                      {downloadPhase === 'drawing' ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                      ) : downloadPhase === 'saved' ? (
                        <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {downloadPhase === 'saved'
                          ? 'Saved ✓'
                          : downloadPhase === 'drawing'
                          ? 'Downloading…'
                          : 'Download PNG'}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopySetlist()}
                    aria-disabled={activeTracks.length === 0}
                    className={`nocturne-pressable btn-nocturne-glass w-full sm:w-auto sm:flex-1 min-w-[124px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 shrink-0 ${
                      activeTracks.length === 0 ? 'opacity-50' : ''
                    }`}
                  >
                    <span
                      key={copied ? 'recap-copied' : 'recap-copy'}
                      className="nocturne-icon-blur-swap inline-flex items-center justify-center gap-1.5"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{copied ? 'Copied ✓' : 'Copy Setlist'}</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onDone}
                    className="nocturne-pressable btn-nocturne-glass w-full sm:w-auto min-w-[84px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <span>{doneLabel}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Bottom Minimal Session Footer */}
                <div className="nocturne-receipt-divider pt-2.5 border-t border-dashed flex items-center justify-between font-mono text-[10px] nocturne-receipt-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Disc className="w-3 h-3 text-[#B53024] dark:text-[#E55343]" aria-hidden="true" />
                    <span>Session summary</span>
                  </span>
                  <span>/{roomSlug}</span>
                </div>

                {/* Isolated Zigzag Perforation + Pull-to-Tear Bottom Stub */}
                <div className="pt-1">
                  <div className="w-full overflow-hidden text-black/15 dark:text-white/15" aria-hidden="true">
                    <svg
                      viewBox="0 0 360 10"
                      preserveAspectRatio="none"
                      className="w-full h-2.5 block"
                    >
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeDasharray="3 3"
                        points="0,5 12,1 24,9 36,1 48,9 60,1 72,9 84,1 96,9 108,1 120,9 132,1 144,9 156,1 168,9 180,1 192,9 204,1 216,9 228,1 240,9 252,1 264,9 276,1 288,9 300,1 312,9 324,1 336,9 348,1 360,5"
                      />
                    </svg>
                  </div>

                  {isStubTorn ? (
                    <div className="mt-2 rounded-xl border border-dashed border-black/15 dark:border-white/15 px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Receipt torn &amp; saved</span>
                      </span>
                      <button
                        type="button"
                        onClick={handleReprintStub}
                        className="nocturne-pressable inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-black/15 dark:border-white/15 text-[11px] hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        <span>Reprint stub</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      ref={stubRef}
                      type="button"
                      data-testid="receipt-tear-stub"
                      aria-disabled={activeTracks.length === 0}
                      style={{ touchAction: 'none' }}
                      onPointerDown={handleStubPointerDown}
                      onPointerMove={handleStubPointerMove}
                      onPointerUp={finishStubPointer}
                      onPointerCancel={finishStubPointer}
                      onKeyDown={handleStubKeyDown}
                      className={`nocturne-receipt-stub ${
                        isStubSpringing ? 'nocturne-receipt-stub--spring' : ''
                      } mt-2 w-full min-h-[44px] rounded-xl border border-dashed border-black/20 dark:border-white/20 bg-black/[0.03] dark:bg-white/[0.03] px-3 py-2.5 flex items-center justify-between gap-2 font-mono text-[11px] nocturne-receipt-muted select-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] ${
                        activeTracks.length === 0 ? 'opacity-50 cursor-not-allowed' : ''
                      }`}
                    >
                      <span>Pull down to tear &amp; save</span>
                      <span className="text-[10px] uppercase tracking-wider">
                        Tear stub <span aria-hidden="true">↓</span>
                      </span>
                      <span className="sr-only"> (or press Enter to download PNG)</span>
                    </button>
                  )}

                  <span className="sr-only" aria-live="polite">
                    {stubAnnouncement}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
