import React, { useState, useEffect, useRef } from 'react';
import { X, Copy, Check, Share2, Users, Disc } from 'lucide-react';
import { NocturneCoverFallback } from '@/components/rooms/NocturneCoverFallback';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { getRoomShareUrl } from '@/lib/utils';
import { useLounge } from '@/context/LoungeContext';

interface SharePassModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomTitle: string;
  roomSlug: string;
  hostName: string;
  listenerCount: number;
  vibeTag?: string;
  trackTitle?: string;
  trackCoverUrl?: string | null;
}

export const SharePassModal: React.FC<SharePassModalProps> = ({
  isOpen,
  onClose,
  roomTitle,
  roomSlug,
  hostName,
  listenerCount,
  vibeTag,
  trackTitle,
  trackCoverUrl,
}) => {
  const { playbackStatus } = useLounge();
  const [linkCopied, setLinkCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const shareUrl = getRoomShareUrl(roomSlug);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard?.writeText(shareUrl);
    } catch {}
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText(roomSlug);
    } catch {}
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({
        title: roomTitle,
        text: `Join "${roomTitle}" on NOCTURNE`,
        url: shareUrl,
      });
    } catch {}
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const ry = ((px - 0.5) * 10).toFixed(2); // clamped ±5 deg
    const rx = ((0.5 - py) * 10).toFixed(2);
    cardRef.current.style.setProperty('--rx', `${rx}deg`);
    cardRef.current.style.setProperty('--ry', `${ry}deg`);
    cardRef.current.style.setProperty('--shine-x', `${Math.round(px * 100)}%`);
    cardRef.current.style.setProperty('--shine-y', `${Math.round(py * 100)}%`);
  };

  const resetTilt = () => {
    if (!cardRef.current) return;
    cardRef.current.style.setProperty('--rx', '0deg');
    cardRef.current.style.setProperty('--ry', '0deg');
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/70 nocturne-modal-backdrop"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="NOCTURNE Listening Pass"
        className="relative z-10 w-full max-w-md space-y-3 animate-in zoom-in-95 fade-in duration-200"
      >
        {/* 3D-Tilting Studio Boarding Pass Card (CSS-var gated ±3° tilt + pearl foil) */}
        <div
          ref={cardRef}
          onPointerMove={handleCardPointerMove}
          onPointerLeave={resetTilt}
          onPointerCancel={resetTilt}
          className="nocturne-pass-tilt relative rounded-2xl overflow-hidden max-h-[90dvh] overflow-y-auto bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-2xl"
        >
          <div className="relative z-20 p-5 space-y-4">
            {/* Pass Header: Wordmark + Listener Count + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Disc className="w-4 h-4 text-[#B53024] dark:text-[#E55343]" />
                <span className="font-syne text-sm font-bold text-[var(--text-primary)] tracking-tight">
                  Room Invite
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="nocturne-segment-pill px-2.5 py-0.5 rounded-full text-[12px] font-mono inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <Users className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                  <span>{listenerCount}</span>
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-nocturne-ghost min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center justify-center"
                  aria-label="Close Room Invite"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Artwork + Room Identity */}
            <div className="flex items-center gap-3.5">
              <TrackArtwork
                src={trackCoverUrl || null}
                alt={trackTitle || roomTitle}
                size={64}
                className="w-16 h-16 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h2 className="font-syne font-bold text-lg text-[var(--text-primary)] truncate">
                  {roomTitle}
                </h2>
                <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  Hosted by {hostName}
                </p>
                <p className="text-[11px] font-mono text-[var(--text-primary)]/85 truncate mt-1">
                  {trackTitle
                    ? playbackStatus === 'playing'
                      ? `Playing: ${trackTitle}`
                      : playbackStatus === 'muted'
                      ? `Muted: ${trackTitle}`
                      : playbackStatus === 'loading'
                      ? `Loading: ${trackTitle}`
                      : playbackStatus === 'unavailable'
                      ? `Unavailable: ${trackTitle}`
                      : `Paused: ${trackTitle}`
                    : vibeTag || 'Synchronized Audio Room'}
                </p>
              </div>
            </div>

            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Anyone with this code or link hears the same track at the same timestamp.
            </p>

            {/* Perforated Pass Divider + Room Code */}
            <div className="pt-3 border-t border-dashed border-[var(--border-strong)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-mono text-[var(--text-muted)] block">
                  Room Code
                </span>
                <code className="font-mono text-sm font-semibold text-[var(--text-primary)] tracking-wide">
                  {roomSlug}
                </code>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="btn-nocturne-glass min-w-[112px] min-h-[42px] sm:min-h-0 h-[42px] sm:h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <span key={codeCopied ? 'share-code-ok' : 'share-code-copy'} className="nocturne-icon-swap">
                  {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </span>
                <span>{codeCopied ? 'Copied ✓' : 'Copy Code'}</span>
              </button>
            </div>

            {/* Action Buttons */}
            <div className={`grid gap-2.5 pt-1 ${canNativeShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="btn-nocturne-primary min-h-[44px] h-[44px] px-4 rounded-xl text-sm sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <span key={linkCopied ? 'share-link-ok' : 'share-link-copy'} className="nocturne-icon-swap">
                  {linkCopied ? <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" /> : <Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
                </span>
                <span>{linkCopied ? 'Copied ✓' : 'Copy Invite Link'}</span>
              </button>
              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="btn-nocturne-glass min-h-[44px] h-[44px] px-4 rounded-xl text-sm sm:text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share...</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
