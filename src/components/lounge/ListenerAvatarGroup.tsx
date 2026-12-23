import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { UserProfile } from '@/types';

export interface ListenerAvatarGroupProps {
  participants: UserProfile[];
  hostId?: string | null;
  selfClientId: string;
  selfAuthUid?: string | null;
  isOpen: boolean;
  onToggle: () => void;
  getInitials: (name: string) => string;
}

const AVATAR_TONES = [
  'bg-[#F4E9D6] border border-amber-500/40 text-amber-800 dark:bg-[#231C14] dark:border-amber-400/40 dark:text-amber-300',
  'bg-[#ECE7F8] border border-violet-500/40 text-violet-800 dark:bg-[#1E1929] dark:border-violet-400/40 dark:text-violet-300',
  'bg-[#F5E7E5] border border-rose-500/40 text-rose-800 dark:bg-[#271817] dark:border-rose-400/40 dark:text-rose-300',
];

export const ListenerAvatarGroup: React.FC<ListenerAvatarGroupProps> = ({
  participants,
  hostId,
  selfClientId,
  selfAuthUid,
  isOpen,
  onToggle,
  getInitials,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const visible = participants.slice(0, 4);
  const extraCount = Math.max(0, participants.length - visible.length);

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      aria-haspopup="dialog"
      className="nocturne-pressable relative flex items-center rounded-lg px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB]"
    >
      <div
        className="flex -space-x-2 items-center"
        onMouseLeave={() => setHoveredId(null)}
      >
        {visible.map((p, idx) => {
          const isHovered = hoveredId === p.id;
          const isSelf = (Boolean(selfAuthUid) && p.id === selfAuthUid) || p.id === selfClientId;
          const isHostUser = p.role === 'host' || (Boolean(hostId) && p.id === hostId);
          const toneClass = AVATAR_TONES[idx % AVATAR_TONES.length];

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
                  className="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 z-50 px-2 py-1 rounded-[8px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] dark:border-[#242426] shadow-md whitespace-nowrap flex items-center gap-1.5 text-[11px] font-medium text-[#181512] dark:text-[#F5F5F4]"
                >
                  <span className="max-w-[120px] truncate">{p.name}</span>
                  {isHostUser && (
                    <span className="px-1 py-0.2 rounded text-[9px] font-mono font-semibold bg-[#B53024]/12 dark:bg-[#E55343]/18 text-[#B53024] dark:text-[#E55343]">
                      HOST
                    </span>
                  )}
                  {isSelf && (
                    <span className="text-[10px] font-mono text-[#5C564E] dark:text-[#A1A1AA]">
                      You
                    </span>
                  )}
                </motion.div>
              )}

              <motion.span
                animate={
                  !shouldReduceMotion && isHovered
                    ? { y: -3, scale: 1.08 }
                    : { y: 0, scale: 1 }
                }
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 300, damping: 17 }
                }
                className={`relative inline-flex w-[24px] h-[24px] sm:w-[26px] sm:h-[26px] rounded-full ring-2 ring-[var(--bg-canvas)] text-[9px] sm:text-[10px] font-mono font-medium items-center justify-center shrink-0 ${
                  isHovered ? 'z-20' : 'z-10'
                } ${toneClass}`}
              >
                {getInitials(p.name)}
              </motion.span>
            </div>
          );
        })}
        {extraCount > 0 && (
          <span className="relative z-0 inline-flex w-[24px] h-[24px] sm:w-[26px] sm:h-[26px] rounded-full ring-2 ring-[var(--bg-canvas)] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[9px] font-mono font-semibold text-[var(--text-muted)] items-center justify-center shrink-0">
            +{extraCount}
          </span>
        )}
      </div>
      <span className="nocturne-tabular text-[11px] sm:text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] ml-2 transition-colors">
        {participants.length} <span className="hidden sm:inline">listening </span>
        <span aria-hidden="true">▾</span>
      </span>
      <span className="sr-only"> — View active listeners</span>
    </button>
  );
};
