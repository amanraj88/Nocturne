import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sun, Moon } from 'lucide-react';
import { LayoutGroup } from 'framer-motion';
import { useLounge } from '@/context/LoungeContext';
import { useActiveRoomGuard } from '@/context/ActiveRoomGuardContext';
import { playClick } from '@/lib/tactileAudio';
import { LetterSwap } from '@/components/ui/LetterSwap';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';
import { NocturneWordmark } from '@/components/ui/NocturneWordmark';
import {
  NocturneWordmarkSilk,
  NocturneHangingSpider,
} from '@/components/home/NocturneSpider';

export interface LandingTopBarProps {
  spiderAssetSrc?: string | null;
}

export const LandingTopBar: React.FC<LandingTopBarProps> = ({
  spiderAssetSrc = null,
}) => {
  const { theme, toggleTheme, setIsCreateRoomOpen } = useLounge();
  const { guardRoomAction } = useActiveRoomGuard();
  const [isMounted, setIsMounted] = useState(false);
  const [themeSwapTick, setThemeSwapTick] = useState(0);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  return (
    <header className="nocturne-kissa-header sticky top-0 z-50 w-full border-b border-[var(--kissa-hairline)] bg-[var(--kissa-canvas)] transition-colors duration-200">
      <div className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 h-16 flex items-center justify-between gap-4">
        {/* Left Zone: Locked NOCTURNE wordmark + borderless underline nav (unified with Header.tsx) */}
        <div className="flex items-center gap-6 min-w-0 shrink-0">
          <div className="relative inline-flex items-center overflow-visible shrink-0">
            <Link
              href="/"
              className="nocturne-pressable relative inline-flex items-center overflow-visible hover:opacity-90 transition-opacity shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
            >
              <NocturneWordmark />
              <NocturneWordmarkSilk visible={Boolean(spiderAssetSrc)} />
            </Link>
            <NocturneHangingSpider assetSrc={spiderAssetSrc} />
          </div>

          <LayoutGroup id="landing-topbar">
          <nav
            aria-label="Main Navigation"
            className="hidden md:flex items-center gap-1 shrink-0"
          >
            <Link
              href="/"
              aria-current="page"
              className="relative px-2.5 py-1.5 text-[13.5px] font-medium text-[var(--kissa-ink)] bg-[#181512]/[0.06] dark:bg-[#EFECE4]/[0.06] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[5px]"
            >
              <LetterSwap label="Home" className="relative z-10" />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 right-2.5 bottom-0 h-[1.5px] bg-[#181512] dark:bg-[#EFECE4]"
              />
            </Link>

            <Link
              href="/rooms"
              className="relative px-2.5 py-1.5 text-[13.5px] font-medium text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.04] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[5px]"
            >
              <LetterSwap label="Rooms" className="relative z-10" />
            </Link>

            <Link
              href="/rooms?tab=my"
              className="relative px-2.5 py-1.5 text-[13.5px] font-medium text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.04] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[5px]"
            >
              <LetterSwap label="My rooms" className="relative z-10" />
            </Link>
          </nav>
          </LayoutGroup>
        </div>

        {/* Right Zone: Borderless Theme Toggle + Open a room */}
        <div className="flex items-center justify-end gap-2.5 sm:gap-4 min-w-0 shrink">
          <button
            type="button"
            onClick={(e) => {
              playClick();
              setThemeSwapTick((n) => n + 1);
              toggleTheme(e.currentTarget);
            }}
            aria-label={
              isMounted
                ? theme === 'dark'
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
                : 'Switch theme'
            }
            className="nocturne-pressable min-h-[40px] min-w-[40px] w-10 h-10 inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors rounded-[4px] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
          >
            <span
              key={themeSwapTick > 0 ? `toggle-${themeSwapTick}` : 'ssr'}
              className={`nocturne-icon-blur-swap duration-[180ms] inline-flex items-center justify-center ${
                themeSwapTick > 0 ? 'nocturne-theme-icon-swap' : ''
              }`}
            >
              <Moon className="w-[17px] h-[17px] inline-block dark:hidden" aria-hidden="true" />
              <Sun className="w-[17px] h-[17px] hidden dark:inline-block" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              guardRoomAction({
                onProceed: () => setIsCreateRoomOpen(true),
              });
            }}
            className="nocturne-hw-btn-primary rounded-[4px] min-h-[40px] sm:min-h-0 sm:h-9 px-3.5 text-[13px] font-medium inline-flex items-center justify-center whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kissa-canvas)]"
          >
            <TactileLetterSwap label="Open a room" />
          </button>
        </div>
      </div>
    </header>
  );
};
