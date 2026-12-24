import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { motion, useReducedMotion } from 'framer-motion';
import { Home, Compass, Bookmark } from 'lucide-react';

type MobileNavTab = 'home' | 'discover' | 'my';

export const MobileBottomNav: React.FC = () => {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const tabParam = typeof router.query.tab === 'string' ? router.query.tab : '';
  const routeTab: MobileNavTab | null =
    router.pathname === '/'
      ? 'home'
      : router.pathname === '/rooms' && (tabParam === 'my' || tabParam === 'my-rooms')
      ? 'my'
      : router.pathname === '/rooms'
      ? 'discover'
      : null;

  const [optimisticTab, setOptimisticTab] = useState<MobileNavTab | null>(routeTab);

  useEffect(() => {
    setOptimisticTab(routeTab);
  }, [routeTab]);

  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  if (isRoomPage) {
    return null;
  }

  const isHomeActive = optimisticTab === 'home';
  const isMyRoomsActive = optimisticTab === 'my';
  const isDiscoverActive = optimisticTab === 'discover';

  const pillTransition = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 520, damping: 36, mass: 0.6 };

  const pillClassName =
    'pointer-events-none absolute inset-0 z-0 rounded-full will-change-transform bg-gradient-to-b from-[#141312]/[0.10] to-[#141312]/[0.05] border border-[#141312]/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_2px_8px_rgba(20,19,18,0.06)] dark:bg-gradient-to-b dark:from-white/[0.16] dark:to-white/[0.07] dark:border-white/[0.15] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_12px_rgba(0,0,0,0.3)]';

  const handleTabClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetTab: MobileNavTab,
    isActive: boolean
  ) => {
    if (isActive && typeof window !== 'undefined') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setOptimisticTab(targetTab);
  };

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-40 md:hidden px-3 pointer-events-none"
    >
      <div className="nocturne-bottom-dock pointer-events-auto max-w-md mx-auto grid grid-cols-3 items-center gap-1 rounded-full bg-[#FAF8F3]/[0.92] dark:bg-[#0B0B0C]/[0.92] backdrop-blur-xl border border-black/[0.12] dark:border-[#27272A] p-1 shadow-[0_8px_30px_rgba(0,0,0,0.14)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.65)] transition-colors duration-200">
        <Link
          href="/"
          onClick={(e) => handleTabClick(e, 'home', isHomeActive)}
          aria-current={isHomeActive ? 'page' : undefined}
          className={`relative z-10 min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-colors duration-150 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
            isHomeActive
              ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
              : 'text-[#6E685F] dark:text-[#8E8E93] font-medium'
          }`}
        >
          {isHomeActive && (
            <motion.span
              layoutId="mobile-nav-liquid-pill"
              transition={pillTransition}
              aria-hidden="true"
              className={pillClassName}
            />
          )}
          <Home
            className="relative z-10 w-[18px] h-[18px]"
            strokeWidth={isHomeActive ? 2.2 : 1.75}
            fill="none"
            aria-hidden="true"
          />
          <span className="relative z-10">Home</span>
        </Link>

        <Link
          href="/rooms"
          onClick={(e) => handleTabClick(e, 'discover', isDiscoverActive)}
          aria-current={isDiscoverActive ? 'page' : undefined}
          className={`relative z-10 min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-colors duration-150 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
            isDiscoverActive
              ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
              : 'text-[#6E685F] dark:text-[#8E8E93] font-medium'
          }`}
        >
          {isDiscoverActive && (
            <motion.span
              layoutId="mobile-nav-liquid-pill"
              transition={pillTransition}
              aria-hidden="true"
              className={pillClassName}
            />
          )}
          <Compass
            className="relative z-10 w-[18px] h-[18px]"
            strokeWidth={isDiscoverActive ? 2.2 : 1.75}
            fill="none"
            aria-hidden="true"
          />
          <span className="relative z-10">Discover</span>
        </Link>

        <Link
          href="/rooms?tab=my"
          onClick={(e) => handleTabClick(e, 'my', isMyRoomsActive)}
          aria-current={isMyRoomsActive ? 'page' : undefined}
          className={`relative z-10 min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-colors duration-150 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
            isMyRoomsActive
              ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
              : 'text-[#6E685F] dark:text-[#8E8E93] font-medium'
          }`}
        >
          {isMyRoomsActive && (
            <motion.span
              layoutId="mobile-nav-liquid-pill"
              transition={pillTransition}
              aria-hidden="true"
              className={pillClassName}
            />
          )}
          <Bookmark
            className="relative z-10 w-[18px] h-[18px]"
            strokeWidth={isMyRoomsActive ? 2.2 : 1.75}
            fill="none"
            aria-hidden="true"
          />
          <span className="relative z-10">My Rooms</span>
        </Link>
      </div>
    </nav>
  );
};
