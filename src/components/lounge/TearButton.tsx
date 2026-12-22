import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Power, Check, ChevronRight, AlertCircle } from 'lucide-react';

export interface TearButtonProps {
  label?: string;
  description?: string;
  stubLabel?: string;
  confirmedLabel?: string;
  confirmedDescription?: string;
  resetAfter?: number;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  className?: string;
}

const TEAR_THRESHOLD = 0.72;
const MAX_PULL_PX = 128;

/**
 * Kokonut UI BT-10 Tear Button port for destructive End Room confirmation.
 * Supports pointer drag past 72% threshold AND accessible 2-step keyboard Enter/Space confirm.
 */
export const TearButton: React.FC<TearButtonProps> = ({
  label = 'End Room',
  description = 'Tear off the stub to close session',
  stubLabel = 'Tear',
  confirmedLabel = 'Room closed',
  confirmedDescription = 'Session ended for all listeners',
  resetAfter = 0,
  onConfirm,
  disabled = false,
  className = '',
}) => {
  const [pullPx, setPullPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isArmed, setIsArmed] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const armTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (armTimerRef.current) clearTimeout(armTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const commitConfirm = useCallback(async () => {
    if (disabled || isConfirming || isConfirmed) return;
    setIsArmed(false);
    setErrorText(null);
    setIsConfirming(true);
    setIsConfirmed(true);
    setPullPx(MAX_PULL_PX);

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }
    } catch {}

    try {
      await onConfirm();
      if (resetAfter > 0) {
        resetTimerRef.current = setTimeout(() => {
          setIsConfirmed(false);
          setPullPx(0);
        }, resetAfter);
      }
    } catch (err: any) {
      setIsConfirmed(false);
      setPullPx(0);
      setErrorText(err?.message || 'Could not end room. Please try again.');
    } finally {
      setIsConfirming(false);
    }
  }, [disabled, isConfirming, isConfirmed, onConfirm, resetAfter]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || isConfirming || isConfirmed) return;
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    setIsDragging(true);
    setErrorText(null);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging || activePointerIdRef.current !== e.pointerId) return;
    const dx = Math.max(0, Math.min(MAX_PULL_PX, e.clientX - startXRef.current));
    setPullPx(dx);
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDragging || activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    const ratio = pullPx / MAX_PULL_PX;
    if (ratio >= TEAR_THRESHOLD) {
      void commitConfirm();
    } else {
      setPullPx(0);
    }
  };

  const handleStubKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || isConfirming || isConfirmed) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    setErrorText(null);

    if (!isArmed) {
      setIsArmed(true);
      if (armTimerRef.current) clearTimeout(armTimerRef.current);
      armTimerRef.current = setTimeout(() => {
        setIsArmed(false);
      }, 4000);
      return;
    }

    if (armTimerRef.current) {
      clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    void commitConfirm();
  };

  const progress = Math.min(1, pullPx / MAX_PULL_PX);

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        className="relative w-full rounded-xl overflow-hidden border border-black/[0.14] dark:border-[#242426] bg-[#F5F2EB] dark:bg-[#0F0F10] select-none"
        data-tear-confirmed={isConfirmed ? 'true' : 'false'}
      >
        {/* Reveal underlay behind stub */}
        <div
          aria-hidden="true"
          className="absolute inset-y-0 right-0 w-[144px] bg-[#B53024] dark:bg-[#E55343] text-[#FCFBF8] dark:text-[#0F0F10] flex items-center justify-center gap-1.5 text-xs font-mono font-semibold"
          style={{ opacity: isConfirmed ? 1 : 0.25 + progress * 0.75 }}
        >
          {isConfirmed ? (
            <>
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{confirmedLabel}</span>
            </>
          ) : (
            <>
              <Power className="w-3.5 h-3.5 shrink-0" />
              <span>Release to end</span>
            </>
          )}
        </div>

        {/* Main ticket body + perforated tear stub */}
        <div className="relative flex items-stretch min-h-[58px]">
          <div className="flex-1 min-w-0 px-3.5 py-2.5 flex flex-col justify-center bg-[#F5F2EB] dark:bg-[#0F0F10]">
            <span className="text-xs font-semibold text-[#181512] dark:text-[#F5F5F4] truncate">
              {isConfirmed ? confirmedLabel : label}
            </span>
            <span className="text-[11px] font-mono text-[#5C564E] dark:text-[#A1A1AA] truncate mt-0.5">
              {isConfirmed
                ? confirmedDescription
                : isArmed
                ? 'Press Enter or Space again to confirm'
                : description}
            </span>
          </div>

          {/* Perforated Stub Handle */}
          <button
            type="button"
            disabled={disabled || isConfirming}
            aria-disabled={isConfirmed || disabled || isConfirming ? 'true' : undefined}
            aria-label={
              isArmed
                ? `Press again to confirm ${label}`
                : `${stubLabel} to ${label}. Drag right or press Enter twice.`
            }
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onKeyDown={handleStubKeyDown}
            style={{
              transform: `translate3d(${pullPx}px, 0, 0) rotate(${Math.round(progress * 5)}deg)`,
              opacity: isConfirmed ? 0 : 1,
              transition: isDragging
                ? 'none'
                : 'transform 280ms cubic-bezier(0.23, 1, 0.32, 1), opacity 180ms var(--ease-out)',
            }}
            className="touch-none relative w-[108px] shrink-0 border-l border-dashed border-black/[0.28] dark:border-[#242426] bg-[#EAE5DC] dark:bg-[#17171A] hover:bg-[#DFD9CE] dark:hover:bg-[#1E1E22] px-3 flex items-center justify-center gap-1.5 text-xs font-mono font-semibold text-[#B53024] dark:text-[#E55343] cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] disabled:opacity-50"
          >
            <span aria-hidden="true" className="nocturne-tear-notch-t" />
            <span aria-hidden="true" className="nocturne-tear-notch-b" />
            <span>{isArmed ? 'Confirm' : stubLabel}</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Screen-reader live region for keyboard 2-step arming */}
      <div aria-live="polite" className="sr-only">
        {isArmed ? 'Press again to confirm end room' : isConfirmed ? confirmedLabel : ''}
      </div>

      {errorText && (
        <div
          role="alert"
          className="flex items-center gap-1.5 text-[11px] font-medium text-[#A8281D] dark:text-[#F26D5E]"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{errorText}</span>
        </div>
      )}
    </div>
  );
};
