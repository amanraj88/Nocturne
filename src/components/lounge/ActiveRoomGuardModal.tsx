import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2 } from 'lucide-react';
import { playClick } from '@/lib/tactileAudio';

export interface ActiveRoomGuardModalProps {
  open: boolean;
  activeRoomTitle: string;
  isHost: boolean;
  busyAction?: 'leave' | 'end' | null;
  onReturn: () => void;
  onLeave: () => void;
  onEnd?: () => void;
  onClose: () => void;
}

export const ActiveRoomGuardModal: React.FC<ActiveRoomGuardModalProps> = ({
  open,
  activeRoomTitle,
  isHost,
  busyAction = null,
  onReturn,
  onLeave,
  onEnd,
  onClose,
}) => {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busyAction, onClose]);

  if (!open || !isMounted || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[160] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="active-room-guard-title"
      aria-describedby="active-room-guard-desc"
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity motion-reduce:transition-none"
        onClick={() => {
          if (!busyAction) onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-[420px] rounded-[10px] bg-[#FAF8F3] dark:bg-[#1A1714] border border-black/[0.12] dark:border-[#EFECE4]/[0.12] shadow-[0_24px_56px_rgba(0,0,0,0.32)] dark:shadow-[0_28px_64px_rgba(0,0,0,0.75)] p-5 sm:p-6 motion-reduce:transition-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="active-room-guard-title"
              className="font-serif font-normal text-[21px] leading-snug tracking-[-0.015em] text-[#181512] dark:text-[#EFECE4]"
            >
              Already in {activeRoomTitle}
            </h2>
            <p
              id="active-room-guard-desc"
              className="mt-2 text-[13.5px] leading-relaxed text-[#6E675E] dark:text-[#9E978E]"
            >
              Leave or close your current room before joining another
            </p>
          </div>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => {
              playClick();
              onClose();
            }}
            aria-label="Close dialog"
            className="min-h-[36px] min-w-[36px] w-9 h-9 -mr-1.5 -mt-1.5 rounded-[4px] inline-flex items-center justify-center text-[#6E675E] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0 disabled:opacity-45"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => {
              playClick();
              onReturn();
            }}
            className="nocturne-hw-key-vermilion h-10 w-full px-4 rounded-[4px] text-[13.5px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3] dark:focus-visible:ring-offset-[#1A1714]"
          >
            Return to room
          </button>

          <div className={`grid gap-2 ${isHost && onEnd ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => {
                playClick();
                onLeave();
              }}
              className="nocturne-hw-btn h-10 px-4 rounded-[4px] text-[13px] font-medium inline-flex items-center justify-center gap-2 disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#EFECE4]"
            >
              {busyAction === 'leave' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Leaving…</span>
                </>
              ) : (
                'Leave room'
              )}
            </button>

            {isHost && onEnd && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => {
                  playClick();
                  onEnd();
                }}
                className="h-10 px-4 rounded-[4px] border border-[#DF4A38]/40 bg-[#DF4A38]/10 hover:bg-[#DF4A38]/15 text-[#B53024] dark:text-[#FF8A7B] text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
              >
                {busyAction === 'end' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Ending…</span>
                  </>
                ) : (
                  'End room'
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
