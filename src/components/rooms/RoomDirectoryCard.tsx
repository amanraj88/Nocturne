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
  coverUrl: string | null;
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
  coverUrl,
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
      role="button"
      tabIndex={0}
      onClick={handleCardSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardSelect();
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const rect = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mouse-x', `${Math.round(e.clientX - rect.left)}px`);
        e.currentTarget.style.setProperty('--mouse-y', `${Math.round(e.clientY - rect.top)}px`);
      }}
      style={{ animationDelay: `${Math.min(staggerIndex, 8) * 45}ms` }}
      className="nocturne-spotlight-card nocturne-card-enter group cursor-pointer w-full max-w-full min-w-0 overflow-hidden box-border rounded-xl bg-[var(--bg-panel)] border border-[#E7E3ED] dark:border-white/10 hover:border-[#D5CFDF] dark:hover:border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_4px_16px_rgba(17,17,21,0.05)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_24px_rgba(0,0,0,0.35)] hover:shadow-lg hover:-translate-y-0.5 active:scale-[0.99] p-5 flex flex-col justify-between transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
    >
      <div>
        {/* Status & Category Header */}
        <div className="flex items-center justify-between min-w-0 gap-2">
          {isCurrentActive ? (
            <span className="text-[11px] font-medium text-[#10B981] flex items-center gap-1.5 font-mono shrink-0">
              <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                <span className="w-[2px] h-2 bg-[#10B981] rounded-full animate-pulse" />
                <span className="w-[2px] h-3 bg-[#10B981] rounded-full animate-pulse [animation-delay:150ms]" />
                <span className="w-[2px] h-1.5 bg-[#10B981] rounded-full animate-pulse [animation-delay:300ms]" />
              </span>
              {activeSessionRole === 'host' ? 'HOSTING LIVE' : 'IN ROOM'}
            </span>
          ) : isLive && listenerCount > 0 ? (
            <span className="text-[11px] font-medium text-[#10B981] flex items-center gap-1.5 font-mono shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
              LIVE · {listenerCount} listening
            </span>
          ) : isLive ? (
            <span className="text-[11px] font-medium text-rose-500 dark:text-rose-400 flex items-center gap-1.5 font-mono shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
              LIVE ROOM
            </span>
          ) : (
            <span className="text-[11px] font-medium tracking-wide text-zinc-500 dark:text-[#9B96A9] font-mono shrink-0">
              STARTER MIX
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-black/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-[#9B96A9] shrink-0">
            {categoryLabel}
          </span>
        </div>

        {/* 96x96 Tactile Vinyl Slipcover + Peeking Grooved Disc */}
        <div className="mt-4 flex items-center gap-3 min-w-0 w-full pr-1">
          <VinylSlipcover coverUrl={coverUrl} title={title} mood={categoryLabel} sizeClass="w-24 h-24" />

          <div className="flex-1 min-w-0 overflow-hidden">
            <h3 className="font-syne font-bold text-base text-[var(--text-primary)] truncate">
              {title}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 line-clamp-2 leading-relaxed">
              {subtitle}
            </p>
            {eyebrowText ? (
              <p className="text-xs text-zinc-600 dark:text-zinc-300/85 mt-1.5 line-clamp-1 font-mono">
                {eyebrowText}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Aligned Footer: Track/Listener Metadata + Actions + Action CTA */}
      <div className="mt-5 flex items-center justify-between gap-2 min-w-0">
        <div className="text-xs text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5 min-w-0 truncate font-mono">
          {isLive && <Users className="w-3.5 h-3.5 shrink-0" />}
          <span className="truncate">{footerMeta}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {secondaryActions}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            disabled={disabled}
            className={`${ctaClassName} rounded-xl px-4 py-1.5 text-xs font-medium inline-flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] active:scale-[0.96] transition-all duration-150 disabled:opacity-50 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
              isCurrentActive ? 'border-emerald-500/40 text-emerald-600 dark:text-emerald-300' : ''
            }`}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-current" />
                <span>Launching...</span>
              </>
            ) : isCurrentActive ? (
              <>
                <span className="inline-flex items-end gap-[1.5px] h-2.5 shrink-0" aria-hidden="true">
                  <span className="w-[2px] h-1.5 bg-emerald-400 rounded-full animate-pulse" />
                  <span className="w-[2px] h-2.5 bg-emerald-400 rounded-full animate-pulse [animation-delay:150ms]" />
                  <span className="w-[2px] h-1 bg-emerald-400 rounded-full animate-pulse [animation-delay:300ms]" />
                </span>
                <span>{activeSessionRole === 'host' ? 'Hosting · Return' : 'In Room · Return'}</span>
              </>
            ) : (
              <span>{ctaLabel}</span>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};
