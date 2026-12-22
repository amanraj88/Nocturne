import React from 'react';
import { Loader2, Users } from 'lucide-react';
import { VinylSlipcover } from '@/components/ui/VinylSlipcover';

interface RoomDirectoryCardProps {
  title: string;
  subtitle: string;
  eyebrowText: string;
  isLive?: boolean;
  listenerCount?: number;
  categoryLabel: string;
  catalogNumber?: string;
  coverUrl: string | null;
  coverAspect?: '16:9' | '4:3';
  footerMeta: React.ReactNode;
  ctaLabel: string;
  activeSessionRole?: 'host' | 'listener' | null;
  secondaryActions?: React.ReactNode;
  isLoading?: boolean;
  disabled?: boolean;
  onSelect: () => void;
  ctaClassName?: string;
  staggerIndex?: number;
}

export const RoomDirectoryCard: React.FC<RoomDirectoryCardProps> = ({
  title,
  subtitle,
  eyebrowText,
  isLive = false,
  listenerCount = 0,
  categoryLabel,
  catalogNumber,
  coverUrl,
  coverAspect,
  footerMeta,
  ctaLabel,
  activeSessionRole = null,
  secondaryActions,
  isLoading = false,
  disabled = false,
  onSelect,
  ctaClassName = 'btn-nocturne-glass',
  staggerIndex = 0,
}) => {
  const isCurrentActive = activeSessionRole === 'host' || activeSessionRole === 'listener';
  const handleCardSelect = () => {
    if (disabled || isLoading) return;
    onSelect();
  };

  return (
    <article
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mouse-x', `${Math.round(e.clientX - rect.left)}px`);
        e.currentTarget.style.setProperty('--mouse-y', `${Math.round(e.clientY - rect.top)}px`);
      }}
      style={{ '--stagger-i': staggerIndex } as React.CSSProperties}
      className="nocturne-spotlight-card nocturne-card-pressable nocturne-card-hover group relative w-full max-w-full min-w-0 overflow-hidden box-border rounded-[24px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] hover:border-black/[0.22] dark:border-[#242426] dark:hover:border-white/[0.20] shadow-[0_1px_2px_rgba(24,21,18,0.05)] dark:shadow-none p-4 flex flex-col justify-between transition-colors duration-200 focus-within:ring-2 focus-within:ring-[#181512] dark:focus-within:ring-[#F5F5F4] focus-within:ring-offset-2 focus-within:ring-offset-[#F5F2EB] dark:focus-within:ring-offset-[#000000]"
    >
      <div>
        {/* Status & Category Header */}
        <div className="flex items-center justify-between min-w-0 gap-2">
          {isCurrentActive ? (
            <span className="text-[12px] font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-mono shrink-0">
              <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                <span className="w-[2px] h-2 bg-emerald-700 dark:bg-emerald-400 rounded-full animate-pulse" />
                <span className="w-[2px] h-3 bg-emerald-700 dark:bg-emerald-400 rounded-full animate-pulse [animation-delay:150ms]" />
                <span className="w-[2px] h-1.5 bg-emerald-700 dark:bg-emerald-400 rounded-full animate-pulse [animation-delay:300ms]" />
              </span>
              {activeSessionRole === 'host' ? 'Hosting' : 'In room'}
            </span>
          ) : isLive && listenerCount > 0 ? (
            <span className="text-[12px] font-medium text-[#B53024] dark:text-[#E55343] flex items-center gap-1.5 font-mono tabular-nums shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] nocturne-live-pulse" aria-hidden="true" />
              {listenerCount} listening
            </span>
          ) : isLive ? (
            <span className="text-[12px] font-medium text-[#B53024] dark:text-[#E55343] flex items-center gap-1.5 font-mono shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] nocturne-live-pulse" aria-hidden="true" />
              Live
            </span>
          ) : (
            <span className="text-[12px] font-medium tracking-wide text-[#625C54] dark:text-[#968F86] font-mono tabular-nums shrink-0">
              {catalogNumber || 'Mix'}
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EAE5DC] dark:bg-[#1D1B18] text-[#181512] dark:text-[#F5F2EB] border border-black/[0.08] dark:border-white/[0.10] shrink-0">
            {categoryLabel}
          </span>
        </div>

        {/* 96x96 Tactile Vinyl Slipcover + Peeking Grooved Disc */}
        <div className="mt-4 flex items-center gap-3 min-w-0 w-full pr-1">
          <VinylSlipcover
            coverUrl={coverUrl}
            title={title}
            mood={categoryLabel}
            sizeClass="w-24 h-24 nocturne-art-outline nocturne-card-artwork overflow-hidden"
            knownAspect={coverAspect}
          />

          <div className="flex-1 min-w-0 overflow-hidden">
            <h3 className="font-syne font-bold text-base text-[#181512] dark:text-[#F5F2EB] tracking-[-0.02em] truncate">
              {title}
            </h3>
            {subtitle ? (
              <p className="text-xs text-[#5C564E] dark:text-[#ABA49A] mt-1 line-clamp-1">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Aligned Footer: Track/Listener Metadata + Actions + Single Semantic CTA */}
      <div className="mt-5 flex items-center justify-between gap-2 min-w-0">
        <div className="text-xs text-[#625C54] dark:text-[#968F86] flex items-center gap-1.5 min-w-0 truncate font-mono tabular-nums">
          {isLive && <Users className="w-3.5 h-3.5 shrink-0" />}
          <span className="truncate">{footerMeta}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {secondaryActions ? <div className="relative z-10 flex items-center gap-1.5">{secondaryActions}</div> : null}
          <button
            type="button"
            onClick={handleCardSelect}
            disabled={disabled}
            className={`${ctaClassName} nocturne-pressable nocturne-cta-arrow static after:content-[''] after:absolute after:inset-0 after:z-0 rounded-[10px] h-9 px-3.5 text-[13px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed shrink-0 focus-visible:outline-none ${
              isCurrentActive ? 'border-emerald-700/40 dark:border-emerald-400/40 text-emerald-700 dark:text-emerald-400' : ''
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-current" />
                <span>Launching...</span>
              </>
            ) : isCurrentActive ? (
              <span className="inline-flex items-center gap-1">
                <span>{activeSessionRole === 'host' ? 'Hosting (Return)' : 'In room (Return)'}</span>
                <span aria-hidden="true" className="nocturne-arrow-nudge inline-block">→</span>
              </span>
            ) : (
              <span>{ctaLabel}</span>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};
