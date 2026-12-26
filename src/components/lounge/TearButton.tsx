import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Check, AlertCircle } from 'lucide-react';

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
const MAX_PULL_PX = 132;
const TEAR_OFF_MS = 180;

/**
 * Physical Tear-Off Stub for destructive End Room confirmation.
 * Supports smooth 1:1 pointer drag past 72% threshold with a 180ms tear-away
 * transition, plus accessible 2-step keyboard Enter/Space confirmation.
 */
export const TearButton: React.FC<TearButtonProps> = ({
  label = 'Close session',
  description = 'Pull stub right to close session',
  stubLabel = 'Tear →',
  confirmedLabel = 'Room closed',
  confirmedDescription = 'Session ended for all listeners',
  resetAfter = 0,
  onConfirm,
  disabled = false,
  className = '',
}) => {
  const [pullPx, setPullPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isTearingOff, setIsTearingOff] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isArmed, setIsArmed] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const armTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (armTimerRef.current) clearTimeout(armTimerRef.current);
      if (tearTimerRef.current) clearTimeout(tearTimerRef.current);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const commitConfirm = useCallback(async () => {
    if (disabled || isConfirming || isConfirmed) return;
    setIsArmed(false);
    setErrorText(null);
    setIsConfirming(true);
    setIsConfirmed(true);

    try {
      await onConfirm();
      if (resetAfter > 0) {
        resetTimerRef.current = setTimeout(() => {
          setIsTearingOff(false);
          setIsConfirmed(false);
          setPullPx(0);
        }, resetAfter);
      }
    } catch (err: any) {
      setIsTearingOff(false);
      setIsConfirmed(false);
      setPullPx(0);
      setErrorText(err?.message || 'Could not end room. Please try again.');
    } finally {
      setIsConfirming(false);
    }
  }, [disabled, isConfirming, isConfirmed, onConfirm, resetAfter]);

  const triggerTearSequence = useCallback(
    (releaseX: number) => {
      if (disabled || isTearingOff || isConfirming || isConfirmed) return;
      setIsArmed(false);
      setErrorText(null);
      setPullPx(releaseX);
      setIsTearingOff(true);

      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(12);
        }
      } catch {}

      if (tearTimerRef.current) clearTimeout(tearTimerRef.current);
      tearTimerRef.current = setTimeout(() => {
        tearTimerRef.current = null;
        void commitConfirm();
      }, TEAR_OFF_MS);
    },
    [commitConfirm, disabled, isConfirmed, isConfirming, isTearingOff]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || isTearingOff || isConfirming || isConfirmed) return;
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
      triggerTearSequence(pullPx);
    } else {
      setPullPx(0);
    }
  };

  const handleStubKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || isTearingOff || isConfirming || isConfirmed) return;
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
    triggerTearSequence(Math.round(MAX_PULL_PX * TEAR_THRESHOLD));
  };

  const progress = Math.min(1, pullPx / MAX_PULL_PX);
  const isStubArmed = progress >= TEAR_THRESHOLD || isArmed;
  const isDetached = isTearingOff || isConfirmed;

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        className="relative w-full rounded-xl overflow-visible border border-black/[0.12] dark:border-white/[0.12] bg-[#FAF7F0] dark:bg-[#141417] md:border-[#181512]/[0.12] md:dark:border-[#EFECE4]/[0.12] md:bg-[#F3EFE6] md:dark:bg-[#1A1714] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] select-none"
        data-tear-confirmed={isConfirmed ? 'true' : 'false'}
      >
        {/* Two layered horizontal ticket tracks */}
        <div className="relative flex items-stretch min-h-[64px]">
          {/* Left Ticket Body */}
          <div className="relative z-10 flex-1 min-w-0 rounded-l-[11px] px-3.5 py-2.5 flex flex-col justify-center bg-[#FAF7F0] dark:bg-[#141417] md:bg-[#F3EFE6] md:dark:bg-[#1A1714] border-r border-dotted border-black/[0.24] dark:border-white/[0.22] md:border-[#181512]/[0.24] md:dark:border-[#EFECE4]/[0.22]">
            <span className="text-[10px] font-mono tracking-[0.14em] uppercase opacity-50 md:font-sans md:text-[11px] md:tracking-normal md:normal-case md:font-medium md:opacity-100 text-[#181512] dark:text-[#F5F5F4] md:text-[#6E675E] md:dark:text-[#9E978E] truncate">
              {isConfirmed ? confirmedLabel : label === 'Close session' ? (
                <>
                  <span className="md:hidden">END ROOM</span>
                  <span className="hidden md:inline">{label}</span>
                </>
              ) : label}
            </span>
            <span className="text-[13px] font-medium text-[#181512] dark:text-[#F5F5F4] md:dark:text-[#EFECE4] leading-snug mt-0.5">
              {isConfirmed
                ? confirmedDescription
                : isArmed
                ? 'Press Enter or Space again to confirm'
                : description}
            </span>
          </div>

          {/* Right Recessed Channel + Perforation Notches + Draggable Pull-Tab Stub */}
          <div className="relative w-[156px] sm:w-[172px] shrink-0 overflow-visible">
            {/* Fixed perforation seam notches */}
            <span aria-hidden="true" className="nocturne-tear-notch-t" />
            <span aria-hidden="true" className="nocturne-tear-notch-b" />

            {/* Recessed Sunken Vermilion Channel Revealed Behind Stub */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-r-[11px] bg-[#E55343]/[0.10] dark:bg-[#E55343]/[0.14] border-y border-dashed border-[#E55343]/35 dark:border-[#E55343]/40 md:bg-[#DF4A38]/[0.10] md:dark:bg-[#DF4A38]/[0.14] md:border-[#DF4A38]/35 shadow-[inset_0_2px_6px_rgba(20,19,18,0.08)] dark:shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] flex items-center justify-center px-2"
            >
              {isConfirmed ? (
                <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#B53024] dark:text-[#F28B82] whitespace-nowrap">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{confirmedLabel}</span>
                </span>
              ) : (
                <span className="text-[11.5px] font-medium text-[#B53024] dark:text-[#F28B82] whitespace-nowrap">
                  Release to end session
                </span>
              )}
            </div>

            {/* Draggable Pull-Tab Stub */}
            <button
              type="button"
              disabled={disabled || isConfirming || isDetached}
              aria-disabled={isDetached || disabled || isConfirming ? 'true' : undefined}
              aria-label={
                isArmed
                  ? 'Confirm: Tear stub to end room'
                  : 'Tear stub to end room'
              }
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onKeyDown={handleStubKeyDown}
              style={{
                transform: isDetached
                  ? `translate3d(${pullPx + 48}px, 6px, 0) rotate(9deg)`
                  : `translate3d(${pullPx}px, 0, 0) rotate(${(progress * 3.5).toFixed(2)}deg)`,
                opacity: isDetached ? 0 : 1,
                transition: isDragging
                  ? 'none'
                  : isDetached
                  ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease-out'
                  : 'transform 280ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms ease-out, color 150ms ease-out, box-shadow 150ms ease-out',
              }}
              className={`relative z-20 min-w-[104px] w-full h-full rounded-r-[11px] px-3 flex items-center justify-center select-none touch-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E55343] dark:focus-visible:ring-[#F5F5F4] md:focus-visible:ring-[#DF4A38] md:dark:focus-visible:ring-[#EFECE4] disabled:opacity-50 ${
                isStubArmed
                  ? 'bg-[#E55343] text-white md:bg-[#DF4A38] md:text-[#FAF8F4] shadow-[0_8px_24px_rgba(229,83,67,0.4)]'
                  : 'nocturne-tear-knurl bg-[#EBE5D9] hover:bg-[#E2DBCD] text-[#B53024] dark:bg-[#1C1C21] dark:hover:bg-[#232329] dark:text-[#E55343] md:bg-[#EAE4D7] md:hover:bg-[#E1D9C8] md:dark:bg-[#26221E] md:dark:hover:bg-[#2F2A25] md:dark:text-[#DF4A38] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
              }`}
            >
              <span className="text-[12.5px] font-semibold tracking-[0.01em] whitespace-nowrap">
                {isStubArmed ? 'Release' : stubLabel}
              </span>
            </button>
          </div>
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
