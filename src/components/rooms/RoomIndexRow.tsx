import React from 'react';
import { Loader2, Lock } from 'lucide-react';
import { SlidingNumber } from '@/components/ui/tactile/SlidingNumber';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';

export interface RoomIndexRowProps {
  title: string;
  subtitle?: string;
  trackLine?: string;
  isTrackEmpty?: boolean;
  coverUrl: string | null;
  isPrivate?: boolean;
  isLive?: boolean;
  listenerCount?: number;
  showSlidingListenerCount?: boolean;
  rightMeta?: string;
  ctaLabel?: string;
  activeSessionRole?: 'host' | 'listener' | null;
  isLoading?: boolean;
  disabled?: boolean;
  secondaryActions?: React.ReactNode;
  onSelect: () => void;
}

function getMonogram(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'N';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

export const RoomIndexRow: React.FC<RoomIndexRowProps> = ({
  title,
  subtitle,
  trackLine,
  isTrackEmpty = false,
  coverUrl,
  isPrivate = false,
  isLive = false,
  listenerCount = 0,
  showSlidingListenerCount = false,
  rightMeta,
  ctaLabel = 'Join',
  activeSessionRole = null,
  isLoading = false,
  disabled = false,
  secondaryActions,
  onSelect,
}) => {
  const isCurrentActive = activeSessionRole === 'host' || activeSessionRole === 'listener';
  const showLiveDot = isLive && (listenerCount > 0 || isCurrentActive);

  return (
    <div className="group/row relative flex items-center justify-between gap-3 sm:gap-4 py-3.5 px-2 -mx-2 rounded-[2px] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.045] md:group-hover/list:opacity-60 md:hover:!opacity-100 transition-[background-color,opacity] duration-200">
      <button
        type="button"
        disabled={disabled || isLoading}
        onClick={onSelect}
        className="flex-1 min-w-0 flex items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px] disabled:opacity-55 disabled:cursor-not-allowed"
      >
        {/* Left cluster: 40x40 thumbnail / monogram + serif title + quiet metadata */}
        <div className="flex items-center gap-3.5 min-w-0 flex-1 sm:flex-none sm:w-[42%]">
          <div className="w-10 h-10 rounded-[2px] shrink-0 overflow-hidden bg-[var(--kissa-surface)] border border-[var(--kissa-hairline)] flex items-center justify-center">
            {coverUrl ? (
              <img
                src={coverUrl}
                alt=""
                width={40}
                height={40}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-serif text-[13.5px] text-[var(--kissa-muted)] select-none">
                {getMonogram(title)}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-serif text-[16.5px] sm:text-[17.5px] font-normal leading-snug text-[var(--kissa-ink)] truncate">
                {title}
              </h3>
              {isPrivate && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--kissa-muted)] shrink-0">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  <span>Private</span>
                </span>
              )}
            </div>

            {subtitle && (
              <p className="text-[12.5px] text-[var(--kissa-muted)] truncate mt-0.5">
                {subtitle}
              </p>
            )}

            {trackLine && (
              <p
                className={`sm:hidden text-[12.5px] truncate mt-0.5 ${
                  isTrackEmpty ? 'italic text-[var(--kissa-muted)]' : 'text-[var(--kissa-muted)]'
                }`}
              >
                {trackLine}
              </p>
            )}
          </div>
        </div>

        {/* Middle column: current track or quiet italic empty notice */}
        <div className="hidden sm:block flex-1 min-w-0">
          {trackLine ? (
            <p
              className={`text-[13.5px] truncate ${
                isTrackEmpty
                  ? 'italic text-[var(--kissa-muted)]'
                  : 'text-[var(--kissa-ink)]'
              }`}
            >
              {trackLine}
            </p>
          ) : null}
        </div>

        {/* Right cluster: status / count + Join cue */}
        <div className="flex items-center gap-3.5 shrink-0">
          {isCurrentActive ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[12px] tabular-nums text-[var(--kissa-ink)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38]" aria-hidden="true" />
              <span>{activeSessionRole === 'host' ? 'Hosting' : 'In room'}</span>
            </span>
          ) : showSlidingListenerCount ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[12.5px] tabular-nums text-[var(--kissa-muted)]">
              {showLiveDot && <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38]" aria-hidden="true" />}
              <span className="inline-flex items-center gap-1">
                <SlidingNumber value={listenerCount} />
                <span>listening</span>
              </span>
            </span>
          ) : rightMeta ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[12.5px] tabular-nums text-[var(--kissa-muted)]">
              {showLiveDot && <span className="w-1.5 h-1.5 rounded-full bg-[#DF4A38]" aria-hidden="true" />}
              <span>{rightMeta}</span>
            </span>
          ) : null}

          <span className="inline-flex items-center justify-end gap-1 sm:min-w-[66px] text-[13px] font-medium text-[var(--kissa-muted)] group-hover/row:text-[var(--kissa-ink)] transition-colors">
            {isLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span className="hidden sm:inline">Launching…</span>
              </>
            ) : (
              <span className="hidden sm:inline-flex">
                <TactileLetterSwap label={isCurrentActive ? 'Return' : ctaLabel} trailing="→" />
              </span>
            )}
          </span>
        </div>
      </button>

      {secondaryActions && (
        <div className="flex items-center gap-1 shrink-0 relative z-10">{secondaryActions}</div>
      )}
    </div>
  );
};
