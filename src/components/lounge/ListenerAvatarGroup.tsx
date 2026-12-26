import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import type { UserProfile } from '@/types';

export interface ListenerAvatarGroupProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onToggle'> {
  participants: UserProfile[];
  hostId?: string | null;
  selfClientId: string;
  selfAuthUid?: string | null;
  isOpen: boolean;
  onToggle?: () => void;
  getInitials: (name: string) => string;
}

export const ListenerAvatarGroup = React.forwardRef<HTMLButtonElement, ListenerAvatarGroupProps>(
  (
    {
      participants,
      hostId,
      selfClientId,
      selfAuthUid,
      isOpen,
      onToggle,
      getInitials,
      className,
      onClick,
      ...buttonProps
    },
    ref
  ) => {
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const shouldReduceMotion = useReducedMotion();

    const visible = participants.slice(0, 3);
    const extraCount = Math.max(0, participants.length - visible.length);

    return (
      <button
        ref={ref}
        type="button"
        onClick={(e) => {
          onClick?.(e);
          if (!onClick) onToggle?.();
        }}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        {...buttonProps}
        className={`nocturne-pressable nocturne-pass-trigger h-9 rounded-lg px-2.5 inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] ${
          className || ''
        }`}
      >
        <div
          className="flex -space-x-1.5 items-center"
          onMouseLeave={() => setHoveredId(null)}
        >
          {visible.map((p) => {
            const isHovered = hoveredId === p.id;
            const isSelf = (Boolean(selfAuthUid) && p.id === selfAuthUid) || p.id === selfClientId;
            const isHostUser = p.role === 'host' || (Boolean(hostId) && p.id === hostId);
            const discTone = isHostUser
              ? 'bg-gradient-to-b from-[#3A342E] to-[#171411] text-[#EFECE4] border border-[#181512]/25 dark:from-[#3A342E] dark:to-[#171411] dark:text-[#EFECE4] dark:border-[#EFECE4]/25'
              : 'bg-gradient-to-b from-[#EAE3D5] to-[#D9D0BF] text-[#181512] border border-[#181512]/15 dark:from-[#2B2621] dark:to-[#171411] dark:text-[#EFECE4] dark:border-[#EFECE4]/15';

            return (
              <div
                key={p.id}
                className="relative"
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') setHoveredId(p.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse' && hoveredId === p.id) {
                    setHoveredId(null);
                  }
                }}
              >
                {isHovered && (
                  <motion.div
                    layoutId="listener-avatar-tooltip"
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 400, damping: 29 }
                    }
                    className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50 px-2.5 py-1 rounded-lg bg-[#F3EFE6]/95 dark:bg-[#1A1714]/95 border border-[#181512]/[0.12] dark:border-[#EFECE4]/[0.12] shadow-xl backdrop-blur-xl whitespace-nowrap flex items-center gap-1.5 text-[11px] font-medium text-[#181512] dark:text-[#EFECE4]"
                  >
                    <span className="max-w-[120px] truncate">{p.name}</span>
                    {isHostUser && (
                      <span className="nocturne-pass-nameplate rounded-[4px] px-1 py-[0.5px] text-[9px] font-bold tracking-[0.08em] uppercase">
                        HOST
                      </span>
                    )}
                    {isSelf && (
                      <span className="text-[10px] opacity-60">
                        You
                      </span>
                    )}
                  </motion.div>
                )}

                <motion.span
                  animate={
                    !shouldReduceMotion && isHovered
                      ? { y: -2, scale: 1.06 }
                      : { y: 0, scale: 1 }
                  }
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 300, damping: 17 }
                  }
                  className={`relative inline-flex w-5 h-5 rounded-full ring-2 ring-[#F3EFE6] dark:ring-[#12100E] text-[8.5px] font-semibold items-center justify-center shrink-0 ${
                    isHovered ? 'z-20' : 'z-10'
                  } ${discTone}`}
                >
                  {getInitials(p.name)}
                </motion.span>
              </div>
            );
          })}
          {extraCount > 0 && (
            <span className="relative z-0 inline-flex h-5 min-w-[20px] px-1 rounded-full ring-2 ring-[#F3EFE6] dark:ring-[#12100E] bg-[#EAE3D5] text-[#181512] border border-[#181512]/15 dark:bg-[#26221E] dark:text-[#EFECE4] dark:border-[#EFECE4]/15 text-[8.5px] font-semibold tabular-nums items-center justify-center shrink-0">
              +{extraCount}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5">
          <span
            className="nocturne-pass-led"
            style={{ width: 7, height: 7 }}
            aria-hidden="true"
          />
          <span className="text-[12.5px] font-medium tabular-nums whitespace-nowrap">
            {participants.length} <span className="hidden sm:inline">listening</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 opacity-65 transition-transform duration-150 shrink-0 ${
              isOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </span>
        <span className="sr-only"> — View active listeners</span>
      </button>
    );
  }
);

ListenerAvatarGroup.displayName = 'ListenerAvatarGroup';
