import React, { useState, useEffect, useRef } from 'react';
import { X, Copy, Check, Share2, Users, Disc } from 'lucide-react';
import { NocturneCoverFallback } from '@/components/rooms/NocturneCoverFallback';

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
  const [linkCopied, setLinkCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });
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

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/room/${roomSlug}`
      : `https://nocturne.fm/room/${roomSlug}`;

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
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const ry = (px - 0.5) * 10; // capped at +/-5 deg
    const rx = (0.5 - py) * 10;
    setTilt({ rx, ry, gx: Math.round(px * 100), gy: Math.round(py * 100) });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });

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
        {/* 3D-Tilting Studio Boarding Pass Card */}
        <div
          ref={cardRef}
          onPointerMove={handleCardPointerMove}
          onPointerLeave={resetTilt}
          style={{
            transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
          className="relative rounded-2xl overflow-hidden max-h-[90dvh] overflow-y-auto bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-2xl transition-transform duration-200 ease-out will-change-transform"
        >
          {/* Subtle Specular Sheen synced with cursor */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 opacity-45 transition-opacity duration-200"
            style={{
              background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.14), transparent 70%)`,
            }}
          />

          <div className="relative z-20 p-5 space-y-4">
            {/* Pass Header: NOCTURNE Wordmark + Live Count + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Disc className="w-4 h-4 text-[#F43F5E]" />
                <span className="font-syne text-xs font-bold tracking-[0.18em] text-[var(--text-primary)] uppercase">
                  NOCTURNE PASS
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="nocturne-segment-pill px-2.5 py-0.5 rounded-full text-[11px] font-mono inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <Users className="w-3 h-3 text-emerald-400" />
                  <span>{listenerCount}</span>
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-nocturne-ghost min-h-[42px] min-w-[42px] sm:min-h-0 sm:min-w-0 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center justify-center"
                  aria-label="Close Listening Pass"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Artwork + Room Identity */}
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[#181624] shrink-0 shadow-md">
                {trackCoverUrl ? (
                  <img
                    src={trackCoverUrl}
                    alt={trackTitle || roomTitle}
                    className="w-full h-full object-cover scale-[1.25]"
                  />
                ) : (
                  <NocturneCoverFallback mood={vibeTag} iconClassName="w-6 h-6 text-rose-200/85" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="font-syne font-bold text-lg text-[var(--text-primary)] truncate">
                  {roomTitle}
                </h2>
                <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                  Hosted by {hostName}
                </p>
                <p className="text-[11px] font-mono text-[var(--text-primary)]/85 truncate mt-1">
                  {trackTitle ? `Playing: ${trackTitle}` : vibeTag || 'Synchronized Audio Room'}
                </p>
              </div>
            </div>

            {/* Perforated Pass Divider + Room Code */}
            <div className="pt-3 border-t border-dashed border-[var(--border-strong)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] block">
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
                  {codeCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </span>
                <span>{codeCopied ? 'Copied' : 'Copy Code'}</span>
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
