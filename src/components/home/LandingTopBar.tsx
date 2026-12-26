import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sun, Moon, Plus } from 'lucide-react';
import { useLounge } from '@/context/LoungeContext';
import { playClick } from '@/lib/tactileAudio';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';

export const LandingTopBar: React.FC = () => {
  const { theme, toggleTheme, setIsCreateRoomOpen } = useLounge();
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  return (
    <header className="nocturne-kissa-header w-full border-b border-[var(--kissa-hairline)] bg-[var(--kissa-canvas)] transition-colors duration-200">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="font-serif text-[21px] leading-none tracking-[-0.02em] text-[var(--kissa-ink)] hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
        >
          nocturne
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-3 sm:gap-5">
          <Link
            href="/rooms"
            className="min-h-[40px] px-1.5 inline-flex items-center text-[13.5px] font-medium text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
          >
            Rooms
          </Link>

          <Link
            href="/rooms?tab=my"
            className="hidden sm:inline-flex min-h-[40px] px-1.5 items-center text-[13.5px] font-medium text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
          >
            My rooms
          </Link>

          <button
            type="button"
            onClick={(e) => {
              playClick();
              toggleTheme(e.currentTarget);
            }}
            aria-label={
              isMounted
                ? theme === 'dark'
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
                : 'Switch theme'
            }
            className="nocturne-pressable min-h-[40px] min-w-[40px] w-10 h-10 inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
          >
            <span
              key={isMounted ? theme : 'ssr'}
              className="nocturne-icon-blur-swap duration-[180ms] inline-flex items-center justify-center"
            >
              <Moon className="w-[17px] h-[17px] inline-block dark:hidden" aria-hidden="true" />
              <Sun className="w-[17px] h-[17px] hidden dark:inline-block" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              setIsCreateRoomOpen(true);
            }}
            className="nocturne-hw-btn-primary rounded-[4px] min-h-[40px] sm:min-h-0 sm:h-9 px-3.5 text-[13px] font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kissa-canvas)]"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <TactileLetterSwap label="Open a room" />
          </button>
        </nav>
      </div>
    </header>
  );
};
