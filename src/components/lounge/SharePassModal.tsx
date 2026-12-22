import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { X, Copy, Check, Share2, Users, Disc, QrCode, RotateCw, Smartphone } from 'lucide-react';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { extractRoomCode } from '@/lib/roomCode';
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
  finalFocus?: React.RefObject<HTMLElement | null>;
}

const TILT_MAX_DEG = 10;
const TILT_SMOOTHNESS = 0.16;

async function copyTextSafely(value: string): Promise<boolean> {
  if (!value) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {}

  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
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
  finalFocus,
}) => {
  const { playbackStatus } = useLounge();
  const [linkCopied, setLinkCopied] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [supportsGyro, setSupportsGyro] = useState(false);

  const tiltRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const targetTiltRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50 });
  const currentTiltRef = useRef({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Validate roomSlug strictly via extractRoomCode before building QR / invite URL
  const safeSlug = extractRoomCode(roomSlug);
  const runtimeOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://nocturne-listen.vercel.app';
  const shareUrl = safeSlug
    ? `${runtimeOrigin}/room/${encodeURIComponent(safeSlug)}`
    : getRoomShareUrl(roomSlug);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof DeviceOrientationEvent !== 'undefined') {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setSupportsGyro(hasTouch);
    }
  }, []);

  const scheduleTiltFrame = useCallback(() => {
    if (rafIdRef.current !== null) return;
    const step = () => {
      const el = tiltRef.current;
      if (!el) {
        rafIdRef.current = null;
        return;
      }
      const cur = currentTiltRef.current;
      const tgt = targetTiltRef.current;
      cur.rx += (tgt.rx - cur.rx) * TILT_SMOOTHNESS;
      cur.ry += (tgt.ry - cur.ry) * TILT_SMOOTHNESS;
      cur.gx += (tgt.gx - cur.gx) * TILT_SMOOTHNESS;
      cur.gy += (tgt.gy - cur.gy) * TILT_SMOOTHNESS;

      el.style.setProperty('--rx', `${cur.rx.toFixed(2)}deg`);
      el.style.setProperty('--ry', `${cur.ry.toFixed(2)}deg`);
      el.style.setProperty('--gx', `${Math.round(cur.gx)}%`);
      el.style.setProperty('--gy', `${Math.round(cur.gy)}%`);

      const settled =
        Math.abs(tgt.rx - cur.rx) < 0.05 &&
        Math.abs(tgt.ry - cur.ry) < 0.05 &&
        Math.abs(tgt.gx - cur.gx) < 0.5 &&
        Math.abs(tgt.gy - cur.gy) < 0.5;

      if (settled) {
        rafIdRef.current = null;
      } else {
        rafIdRef.current = requestAnimationFrame(step);
      }
    };
    rafIdRef.current = requestAnimationFrame(step);
  }, []);

  const clearTiltTarget = useCallback(() => {
    targetTiltRef.current = { rx: 0, ry: 0, gx: 50, gy: 50 };
    scheduleTiltFrame();
  }, [scheduleTiltFrame]);

  useEffect(() => {
    if (!isOpen) {
      setFlipped(false);
      setGyroEnabled(false);
      activePointerIdRef.current = null;
      pointerDownPosRef.current = null;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      return;
    }
    const handleBlur = () => clearTiltTarget();
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isOpen, clearTiltTarget]);

  useEffect(() => {
    if (!isOpen || !gyroEnabled || typeof window === 'undefined') return;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      const clampedGamma = Math.max(-30, Math.min(30, e.gamma));
      const clampedBeta = Math.max(-30, Math.min(30, e.beta - 35));
      targetTiltRef.current = {
        rx: Number(((-clampedBeta / 30) * TILT_MAX_DEG).toFixed(2)),
        ry: Number(((clampedGamma / 30) * TILT_MAX_DEG).toFixed(2)),
        gx: Math.round(50 + (clampedGamma / 30) * 35),
        gy: Math.round(50 + (clampedBeta / 30) * 35),
      };
      scheduleTiltFrame();
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [isOpen, gyroEnabled, scheduleTiltFrame]);

  const handleToggleGyro = async () => {
    if (gyroEnabled) {
      setGyroEnabled(false);
      clearTiltTarget();
      return;
    }
    try {
      const DOE = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof DOE?.requestPermission === 'function') {
        const result = await DOE.requestPermission();
        if (result !== 'granted') return;
      }
      setGyroEnabled(true);
    } catch {}
  };

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tiltRef.current) return;
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    const rect = tiltRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    targetTiltRef.current = {
      rx: Number(((0.5 - py) * TILT_MAX_DEG * 2).toFixed(2)),
      ry: Number(((px - 0.5) * TILT_MAX_DEG * 2).toFixed(2)),
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    };
    scheduleTiltFrame();
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    const downPos = pointerDownPosRef.current;
    activePointerIdRef.current = null;
    pointerDownPosRef.current = null;

    if (!downPos) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [role="button"]')) return;

    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (dist < 8) {
      setFlipped((prev) => !prev);
    }
  };

  const handleCardPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current === e.pointerId) {
      activePointerIdRef.current = null;
      pointerDownPosRef.current = null;
    }
    clearTiltTarget();
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(shareUrl);
    if (ok) {
      setLinkCopied(true);
      toast.success('Invite link copied', { id: 'share-pass-copy', duration: 2000 });
      setTimeout(() => setLinkCopied(false), 2000);
    } else {
      toast.error('Could not copy invite link', { id: 'share-pass-copy' });
    }
  };

  const handleCopyCode = async () => {
    const codeValue = safeSlug || roomSlug;
    const ok = await copyTextSafely(codeValue);
    if (ok) {
      setCodeCopied(true);
      toast.success('Room code copied', { id: 'share-pass-copy', duration: 2000 });
      setTimeout(() => setCodeCopied(false), 2000);
    } else {
      toast.error('Could not copy room code', { id: 'share-pass-copy' });
    }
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

  const playbackLabel = trackTitle
    ? playbackStatus === 'playing'
      ? `Playing: ${trackTitle}`
      : playbackStatus === 'muted'
      ? `Muted: ${trackTitle}`
      : playbackStatus === 'loading'
      ? `Loading: ${trackTitle}`
      : playbackStatus === 'unavailable'
      ? `Unavailable: ${trackTitle}`
      : `Paused: ${trackTitle}`
    : vibeTag || 'Synchronized Audio Room';

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="nocturne-dialog-backdrop fixed inset-0 z-[140] bg-black/75 backdrop-blur-sm" />
        <Dialog.Viewport className="fixed inset-0 z-[140] flex items-center justify-center p-4 overflow-y-auto">
          <Dialog.Popup
            finalFocus={finalFocus}
            aria-label="NOCTURNE Listening Pass"
            className="nocturne-dialog-popup w-full max-w-md space-y-3"
          >
            {/* 3D-Tilting & Flipping Studio Listener Pass */}
            <div className="nocturne-pass-scene w-full">
              <div
                ref={tiltRef}
                onPointerDown={handleCardPointerDown}
                onPointerMove={handleCardPointerMove}
                onPointerUp={handleCardPointerUp}
                onPointerLeave={() => {
                  activePointerIdRef.current = null;
                  pointerDownPosRef.current = null;
                  clearTiltTarget();
                }}
                onPointerCancel={handleCardPointerCancel}
                className="nocturne-pass-tilt-stage touch-none relative w-full"
              >
                <div
                  data-flipped={flipped ? 'true' : 'false'}
                  className="nocturne-pass-flipper w-full"
                >
                  {/* ================= FRONT FACE ================= */}
                  <div
                    aria-hidden={flipped ? 'true' : undefined}
                    className="nocturne-pass-face relative rounded-2xl overflow-hidden bg-[#F5F2EB] dark:bg-[#0F0F10] border border-black/[0.14] dark:border-[#242426] shadow-2xl"
                  >
                    <div aria-hidden="true" className="nocturne-pass-foil" />

                    <div className="relative z-20 p-5 space-y-4">
                      {/* Pass Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="nocturne-pass-z-float flex items-center gap-2 min-w-0">
                          <Disc className="w-4 h-4 text-[#B53024] dark:text-[#E55343] shrink-0" aria-hidden="true" />
                          <Dialog.Title className="font-syne text-sm font-bold text-[#181512] dark:text-[#F5F5F4] tracking-tight truncate">
                            Room Invite
                          </Dialog.Title>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="nocturne-segment-pill px-2.5 py-0.5 rounded-full text-[12px] font-mono inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                            <Users className="w-3 h-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                            <span className="nocturne-tabular">{listenerCount}</span>
                          </span>
                          <button
                            type="button"
                            tabIndex={flipped ? -1 : 0}
                            aria-pressed={flipped}
                            aria-label="Show QR code"
                            onClick={() => setFlipped(true)}
                            className="nocturne-pressable btn-nocturne-ghost min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-[#5C564E] dark:text-[#A1A1AA] hover:text-[#181512] dark:hover:text-[#F5F5F4] inline-flex items-center justify-center"
                            title="Show QR code"
                          >
                            <QrCode className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <Dialog.Close
                            render={
                              <button
                                type="button"
                                tabIndex={flipped ? -1 : 0}
                                aria-label="Close Room Invite"
                                className="nocturne-pressable btn-nocturne-ghost min-h-[36px] min-w-[36px] p-1.5 rounded-lg text-[#5C564E] dark:text-[#A1A1AA] hover:text-[#181512] dark:hover:text-[#F5F5F4] inline-flex items-center justify-center"
                              />
                            }
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </Dialog.Close>
                        </div>
                      </div>

                      {/* Artwork + Room Identity */}
                      <div className="flex items-center gap-3.5">
                        <div className="nocturne-pass-z-float shrink-0">
                          <TrackArtwork
                            src={trackCoverUrl || null}
                            alt={trackTitle || roomTitle}
                            size={64}
                            className="w-16 h-16"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h2 className="font-syne font-bold text-lg text-[#181512] dark:text-[#F5F5F4] truncate">
                            {roomTitle}
                          </h2>
                          <p className="text-xs text-[#5C564E] dark:text-[#A1A1AA] truncate mt-0.5">
                            Hosted by {hostName}
                          </p>
                          <p className="text-[11px] font-mono text-[#3D3831] dark:text-[#D6D3D1] truncate mt-1">
                            {playbackLabel}
                          </p>
                        </div>
                      </div>

                      <Dialog.Description className="text-xs text-[#5C564E] dark:text-[#A1A1AA] leading-relaxed">
                        Anyone with this code or link hears the same track at the same timestamp. Tap pass to flip for QR.
                      </Dialog.Description>

                      {/* Perforated Pass Divider + Room Code */}
                      <div className="nocturne-pass-perforation pt-3 border-t border-dashed border-black/[0.22] dark:border-[#242426] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-mono text-[#5C564E] dark:text-[#A1A1AA] block">
                            Room Code
                          </span>
                          <code className="nocturne-tabular font-mono text-sm font-semibold text-[#181512] dark:text-[#F5F5F4] tracking-wide">
                            {safeSlug || roomSlug}
                          </code>
                        </div>
                        <button
                          type="button"
                          tabIndex={flipped ? -1 : 0}
                          onClick={() => void handleCopyCode()}
                          className="btn-nocturne-glass nocturne-pressable min-w-[116px] min-h-[42px] sm:min-h-0 h-[42px] sm:h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                        >
                          <span key={codeCopied ? 'share-code-ok' : 'share-code-copy'} className="nocturne-icon-blur-swap">
                            {codeCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </span>
                          <span>{codeCopied ? 'Copied' : 'Copy Code'}</span>
                        </button>
                      </div>

                      {/* Action Buttons */}
                      <div className={`grid gap-2.5 pt-1 ${canNativeShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <button
                          type="button"
                          tabIndex={flipped ? -1 : 0}
                          onClick={() => void handleCopyLink()}
                          className="btn-nocturne-primary nocturne-pressable min-h-[44px] h-[44px] px-4 rounded-xl text-sm sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                        >
                          <span key={linkCopied ? 'share-link-ok' : 'share-link-copy'} className="nocturne-icon-blur-swap">
                            {linkCopied ? (
                              <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                            ) : (
                              <Copy className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                            )}
                          </span>
                          <span>{linkCopied ? 'Copied' : 'Copy Invite Link'}</span>
                        </button>
                        {canNativeShare && (
                          <button
                            type="button"
                            tabIndex={flipped ? -1 : 0}
                            onClick={() => void handleNativeShare()}
                            className="btn-nocturne-glass nocturne-pressable min-h-[44px] h-[44px] px-4 rounded-xl text-sm sm:text-xs font-medium inline-flex items-center justify-center gap-1.5"
                          >
                            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Share...</span>
                          </button>
                        )}
                      </div>

                      {supportsGyro && (
                        <div className="flex justify-center pt-0.5">
                          <button
                            type="button"
                            tabIndex={flipped ? -1 : 0}
                            aria-pressed={gyroEnabled}
                            onClick={() => void handleToggleGyro()}
                            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#5C564E] dark:text-[#A1A1AA] hover:text-[#181512] dark:hover:text-[#F5F5F4] transition-colors"
                          >
                            <Smartphone className="w-3 h-3" aria-hidden="true" />
                            <span>{gyroEnabled ? 'Motion tilt: On' : 'Motion tilt'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ================= BACK FACE (QR CODE) ================= */}
                  <div
                    aria-hidden={!flipped ? 'true' : undefined}
                    className="nocturne-pass-face nocturne-pass-face-back rounded-2xl overflow-hidden bg-[#F5F2EB] dark:bg-[#0F0F10] border border-black/[0.14] dark:border-[#242426] shadow-2xl flex flex-col justify-between p-5"
                  >
                    <div aria-hidden="true" className="nocturne-pass-foil" />

                    <div className="relative z-20 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-[#B53024] dark:bg-[#E55343]"
                        />
                        <span className="font-syne text-sm font-bold text-[#181512] dark:text-[#F5F5F4] tracking-tight">
                          Scan to Join
                        </span>
                      </div>
                      <button
                        type="button"
                        tabIndex={flipped ? 0 : -1}
                        aria-pressed={flipped}
                        aria-label="Show pass front"
                        onClick={() => setFlipped(false)}
                        className="nocturne-pressable btn-nocturne-glass h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5"
                      >
                        <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Front</span>
                      </button>
                    </div>

                    <div className="relative z-20 flex flex-col items-center justify-center py-3">
                      <div className="p-3 rounded-xl bg-[#FCFBF8] border border-black/[0.12] shadow-sm">
                        <QRCodeSVG
                          value={shareUrl}
                          size={148}
                          level="M"
                          marginSize={2}
                          bgColor="#FCFBF8"
                          fgColor="#181512"
                          title={`QR code for ${roomTitle}`}
                        />
                      </div>
                    </div>

                    <div className="relative z-20 nocturne-pass-perforation pt-3 border-t border-dashed border-black/[0.22] dark:border-[#242426] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <code className="nocturne-tabular font-mono text-xs font-semibold text-[#181512] dark:text-[#F5F5F4] block truncate">
                          {safeSlug || roomSlug}
                        </code>
                        <span className="text-[11px] font-mono text-[#5C564E] dark:text-[#A1A1AA] block truncate">
                          Point camera to join in sync
                        </span>
                      </div>
                      <button
                        type="button"
                        tabIndex={flipped ? 0 : -1}
                        onClick={() => void handleCopyLink()}
                        className="btn-nocturne-primary nocturne-pressable min-w-[96px] h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                      >
                        {linkCopied ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{linkCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
