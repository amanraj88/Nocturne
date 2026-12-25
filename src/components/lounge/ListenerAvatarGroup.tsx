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
        className={`nocturne-pressable h-9 rounded-full px-2.5 flex items-center gap-2 border border-black/[0.08] dark:border-white/[0.10] bg-[#F7F4EE]/90 dark:bg-[#121215]/90 hover:bg-[#EFEAE0] dark:hover:bg-[#1A1A1E] text-[#141312] dark:text-[#F5F5F4] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] ${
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
            const avatarTone = isHostUser
              ? 'bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B]'
              : 'bg-[#E7E2D8] text-[#2A2622] dark:bg-[#242429] dark:text-[#E4E4E7]';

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
                    className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50 px-2.5 py-1 rounded-xl bg-[#F7F4EE]/95 dark:bg-[#121215]/95 border border-black/[0.08] dark:border-white/[0.10] shadow-xl backdrop-blur-xl whitespace-nowrap flex items-center gap-1.5 text-[11px] font-medium text-[#141312] dark:text-[#F5F5F4]"
                  >
                    <span className="max-w-[120px] truncate">{p.name}</span>
                    {isHostUser && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[#141312]/[0.08] text-[#141312] dark:bg-white/[0.10] dark:text-[#F5F5F4]">
                        Host
                      </span>
                    )}
                    {isSelf && (
                      <span className="text-[10px] text-[#78716C] dark:text-[#71717A]">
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
                  className={`relative inline-flex w-[22px] h-[22px] rounded-full ring-2 ring-[#F5F2EB] dark:ring-[#0A0A0B] text-[9px] font-semibold items-center justify-center shrink-0 ${
                    isHovered ? 'z-20' : 'z-10'
                  } ${avatarTone}`}
                >
                  {getInitials(p.name)}
                </motion.span>
              </div>
            );
          })}
          {extraCount > 0 && (
            <span className="relative z-0 inline-flex h-[22px] min-w-[22px] px-1 rounded-full ring-2 ring-[#F5F2EB] dark:ring-[#0A0A0B] bg-[#E7E2D8] text-[#2A2622] dark:bg-[#242429] dark:text-[#E4E4E7] text-[9px] font-semibold tabular-nums items-center justify-center shrink-0">
              +{extraCount}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E55343] shrink-0" aria-hidden="true" />
          <span className="text-[13px] font-medium tabular-nums whitespace-nowrap text-[#141312] dark:text-[#F5F5F4]">
            {participants.length} <span className="hidden sm:inline">listening</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#5C564E] dark:text-[#A1A1AA] transition-transform duration-150 shrink-0 ${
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
