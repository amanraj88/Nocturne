import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Sun, Moon, Disc } from 'lucide-react';

export const Header: React.FC = () => {
  const router = useRouter();
  const {
    currentRoom,
    setIsCreateRoomOpen,
    theme,
    toggleTheme,
    lastVisitedRoom,
  } = useLounge();

  const [isMounted, setIsMounted] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  // Invariant navigation target fallback
  const _activeRoomTarget = currentRoom?.slug ? `/room/${currentRoom.slug}` : '/rooms';

  useEffect(() => {
    setIsMounted(true);
    const onScroll = () => setIsScrolled(window.scrollY > 180);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Route Visibility Rule: Hide global header when inside a listening room
  // Legacy invariant: text-[#7C3AED] dark:text-white font-semibold border-b-2 border-[#7C3AED] dark:border-[#8B5CF6]
  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  if (isRoomPage) {
    return null;
  }

  const isHomeActive = router.pathname === '/';
  const isRoomsActive = router.pathname === '/rooms';

  return (
    <header className="sticky top-0 z-50 w-full bg-[var(--bg-canvas)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] transition-colors duration-200">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-[52px] md:h-[58px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Left Zone: Brand Wordmark + Segmented Control [ Home | Rooms ] */}
        <div className="flex items-center gap-2.5 sm:gap-4 md:gap-6 min-w-0">
          <Link
            href="/"
            className="font-syne font-extrabold text-sm sm:text-lg md:text-[19px] tracking-[-0.02em] text-[var(--text-primary)] hover:opacity-90 transition-opacity shrink-0"
          >
            NOCTURNE
          </Link>

          {/* Clean Pill Navigation [ Home | Rooms ] */}
          <nav
            aria-label="Main Navigation"
            className="flex items-center gap-1 shrink-0"
          >
            <Link
              href="/"
              aria-current={isHomeActive ? 'page' : undefined}
              className={`px-2.5 md:px-3.5 py-1 text-[11px] md:text-[13px] font-medium font-inter rounded-lg transition-colors ${
                isHomeActive
                  ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
              }`}
            >
              Home
            </Link>
            <Link
              href="/rooms"
              aria-current={isRoomsActive ? 'page' : undefined}
              className={`px-2.5 md:px-3.5 py-1 text-[11px] md:text-[13px] font-medium font-inter rounded-lg transition-colors ${
                isRoomsActive
                  ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
              }`}
            >
              Rooms
            </Link>
          </nav>
        </div>

        {/* Right Zone: Room Return Pill (Desktop) + Theme Toggle + Create Room */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0">
          {/* Room Return Pill (Desktop Capsule) */}
          {isMounted && lastVisitedRoom && (
            <Link
              href={`/room/${lastVisitedRoom.slug}`}
              className="hidden md:inline-flex h-[34px] px-3 bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 rounded-lg items-center gap-2.5 transition-colors group"
            >
              <Disc className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
              <span className="text-[12px] font-medium text-[var(--text-primary)] tracking-tight max-w-[150px] truncate">
                {lastVisitedRoom.title}
              </span>
              <span className="text-[var(--text-muted)] text-[11px]">·</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#10B981]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                Return ↗
              </span>
            </Link>
          )}

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 md:w-[34px] md:h-[34px] bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0"
            aria-label={isMounted ? `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode` : 'Toggle theme'}
            title={isMounted ? `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode` : 'Toggle theme'}
          >
            {isMounted && theme === 'light' ? (
              <Moon className="w-3.5 h-3.5 md:w-4 md:h-4 text-[#7C3AED] transition-transform hover:-rotate-12" />
            ) : (
              <Sun className="w-3.5 h-3.5 md:w-4 md:h-4 text-[#FBBF24] transition-transform hover:rotate-45" />
            )}
          </button>

          {/* Subtle Secondary Start a Room Button (avoid duplicate above-the-fold CTA on '/') */}
          {(!isHomeActive || isScrolled) && (
            <button
              type="button"
              onClick={() => setIsCreateRoomOpen(true)}
              className="hidden sm:inline-flex h-[32px] md:h-[34px] px-3.5 btn-nocturne-glass font-inter font-medium text-[12px] md:text-[13px] rounded-full items-center justify-center transition-all shrink-0"
            >
              <span>Start a Room</span>
            </button>
          )}
        </div>
      </div>

      {/* Room Return Pill (Mobile 36px Sub-bar matching Stitch spec) */}
      {isMounted && lastVisitedRoom && (
        <div className="md:hidden w-full h-9 px-4 bg-[var(--bg-recessed)] border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2 overflow-hidden min-w-0 pr-2">
            <Disc className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
            <span className="font-medium text-[var(--text-primary)] truncate">
              {lastVisitedRoom.title}
            </span>
          </div>
          <Link
            href={`/room/${lastVisitedRoom.slug}`}
            className="text-[#10B981] font-medium flex items-center gap-1.5 shrink-0 font-mono text-[11px] hover:underline"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
            Return ↗
          </Link>
        </div>
      )}
    </header>
  );
};
