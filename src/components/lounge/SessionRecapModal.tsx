import React, { useState, useEffect, useRef } from 'react';
import { X, Copy, Check, BookmarkPlus, ArrowRight, Disc, Receipt, Loader2, Download } from 'lucide-react';
import type { Track } from '@/types';
import type { SavedPlaylistEntry } from '@/lib/savedPlaylists';
import { getAppOrigin, getRoomShareUrl } from '@/lib/utils';

interface SessionRecapModalProps {
  isOpen: boolean;
  onClose: () => void;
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

export const SessionRecapModal: React.FC<SessionRecapModalProps> = ({
  isOpen,
  onClose,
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
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const cardRef = useRef<HTMLDivElement | null>(null);
  const saveTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    if (!isOpen) {
      saveTimersRef.current.forEach((t) => clearTimeout(t));
      saveTimersRef.current = [];
      setCopied(false);
      setDownloadPhase('idle');
      setSavedEntry(null);
      setSavePhase('idle');
      setSaveScope('played');
      setSaveNotice(null);
      setIsLaunchingSetlist(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      saveTimersRef.current.forEach((t) => clearTimeout(t));
      saveTimersRef.current = [];
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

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
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadReceiptPng = async () => {
    if (downloadPhase !== 'idle' || typeof document === 'undefined') return;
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
      const t = setTimeout(() => setDownloadPhase('idle'), 2000);
      saveTimersRef.current.push(t);
    } catch {
      setDownloadPhase('idle');
      setSaveNotice('Could not generate receipt image.');
    }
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

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const ry = (px - 0.5) * 10; // capped +/-5 deg
    const rx = (0.5 - py) * 10;
    setTilt({ rx, ry, gx: Math.round(px * 100), gy: Math.round(py * 100) });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm nocturne-modal-backdrop"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tonight's Setlist Receipt"
        className="relative z-10 w-full max-w-md animate-in zoom-in-95 fade-in duration-200"
      >
        {/* 3D-Tilting Archival Paper / Carbon-Vellum Studio Receipt */}
        <div
          ref={cardRef}
          onPointerMove={handleCardPointerMove}
          onPointerLeave={resetTilt}
          style={{
            transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
          className="nocturne-receipt-card relative rounded-2xl overflow-hidden max-h-[90dvh] overflow-y-auto transition-transform duration-200 ease-out will-change-transform"
        >
          {/* Top Perforated Studio Edge */}
          <div className="nocturne-receipt-divider relative z-20 mx-5 pt-4 pb-3 border-b border-dashed flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Receipt className="w-3.5 h-3.5 text-[#F43F5E] shrink-0" />
              <span className="font-mono text-[11px] font-semibold tracking-tight truncate">
                Session Receipt
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-nocturne-ghost min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg opacity-75 hover:opacity-100 inline-flex items-center justify-center shrink-0"
              aria-label="Close session receipt"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative z-20 p-5 space-y-4">
            {/* Session Header Block */}
            <div>
              <h2 className="font-syne font-bold text-lg leading-snug truncate">
                {roomTitle}
              </h2>
              <p className="nocturne-receipt-muted text-xs mt-0.5 truncate">
                Hosted by {hostName}, {formattedDate}
              </p>
              <div className="nocturne-receipt-muted mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 font-mono text-[11px]">
                <span>{tracks.length} {tracks.length === 1 ? 'track played' : 'tracks played'}</span>
                <span>{sessionDurationLabel}</span>
                <span>{listenerCount} {listenerCount === 1 ? 'listener' : 'listeners'}</span>
              </div>
            </div>

            {/* Numbered Liner-Notes Tracklist */}
            <div className="nocturne-receipt-divider border-t border-b border-dashed py-3">
              {visibleTracks.length === 0 ? (
                <p className="nocturne-receipt-muted py-4 text-center font-mono text-xs">
                  No tracks played yet
                </p>
              ) : (
                <ol className="max-h-56 overflow-y-auto pr-1 space-y-2 custom-scrollbar">
                  {visibleTracks.map((track, idx) => (
                    <li
                      key={`${track.id}-${idx}`}
                      style={{ '--stagger-i': idx } as React.CSSProperties}
                      className="nocturne-stagger-item flex items-baseline justify-between gap-2 text-xs"
                    >
                      <div className="flex items-baseline gap-2 min-w-0 flex-1">
                        <span className="nocturne-receipt-muted font-mono text-[11px] shrink-0 w-5">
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
                      <span className="nocturne-receipt-muted font-mono text-[10px] shrink-0">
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

            {/* Confirmation State After Saving Setlist */}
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

            {/* Optional Scope Selector: Played Only vs Full Queue */}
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
                  className="btn-nocturne-primary w-full sm:w-auto sm:flex-1 min-w-[132px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all duration-200 disabled:opacity-85 shrink-0"
                >
                  {savePhase === 'saving' ? (
                    <span key="recap-saving" className="nocturne-icon-swap gap-1.5">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>Saving...</span>
                    </span>
                  ) : savePhase === 'saved' ? (
                    <span key="recap-saved" className="nocturne-icon-swap gap-1.5">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Saved ✓</span>
                    </span>
                  ) : (
                    <span key="recap-idle" className="nocturne-icon-swap gap-1.5">
                      <BookmarkPlus className="w-4 h-4 shrink-0" />
                      <span>Save Setlist</span>
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleDownloadReceiptPng()}
                disabled={downloadPhase === 'drawing' || activeTracks.length === 0}
                className="btn-nocturne-glass w-full sm:w-auto sm:flex-1 min-w-[148px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
              >
                <span key={downloadPhase} className="nocturne-icon-swap">
                  {downloadPhase === 'drawing' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : downloadPhase === 'saved' ? (
                    <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                </span>
                <span>{downloadPhase === 'saved' ? 'Saved ✓' : downloadPhase === 'drawing' ? 'Exporting...' : 'Download Receipt'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopySetlist()}
                disabled={activeTracks.length === 0}
                className="btn-nocturne-glass w-full sm:w-auto sm:flex-1 min-w-[124px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0"
              >
                <span key={copied ? 'recap-copied' : 'recap-copy'} className="nocturne-icon-swap">
                  {copied ? <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </span>
                <span>{copied ? 'Copied ✓' : 'Copy Setlist'}</span>
              </button>
              <button
                type="button"
                onClick={onDone}
                className="btn-nocturne-glass w-full sm:w-auto min-w-[84px] min-h-[44px] h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <span>{doneLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Bottom Minimal Session Footer */}
            <div className="nocturne-receipt-divider pt-2.5 border-t border-dashed flex items-center justify-between font-mono text-[10px] nocturne-receipt-muted">
              <span className="inline-flex items-center gap-1.5">
                <Disc className="w-3 h-3 text-[#F43F5E]" />
                <span>Session summary</span>
              </span>
              <span>/{roomSlug}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
