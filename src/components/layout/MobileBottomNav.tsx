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
    'pointer-events-none absolute inset-0 z-0 rounded-full will-change-transform bg-[#181512]/[0.07] border border-[#181512]/[0.10] dark:bg-[#EFECE4]/[0.09] dark:border-[#EFECE4]/[0.10]';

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
      <div className="pointer-events-auto max-w-md mx-auto grid grid-cols-3 items-center gap-1 rounded-full bg-[#F3EFE6]/[0.94] dark:bg-[#1A1714]/[0.94] backdrop-blur-xl border border-[#181512]/[0.10] dark:border-[#EFECE4]/[0.09] p-1 shadow-[0_8px_24px_rgba(24,21,18,0.12)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-colors duration-200">
        <Link
          href="/"
          onClick={(e) => handleTabClick(e, 'home', isHomeActive)}
          aria-current={isHomeActive ? 'page' : undefined}
          className={`relative z-10 min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-colors duration-150 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] ${
            isHomeActive
              ? 'text-[#181512] dark:text-[#EFECE4] font-semibold'
              : 'text-[#6E675E] dark:text-[#9E978E] font-medium'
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
          className={`relative z-10 min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-colors duration-150 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] ${
            isDiscoverActive
              ? 'text-[#181512] dark:text-[#EFECE4] font-semibold'
              : 'text-[#6E675E] dark:text-[#9E978E] font-medium'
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
          <span className="relative z-10">Rooms</span>
        </Link>

        <Link
          href="/rooms?tab=my"
          onClick={(e) => handleTabClick(e, 'my', isMyRoomsActive)}
          aria-current={isMyRoomsActive ? 'page' : undefined}
          className={`relative z-10 min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-colors duration-150 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] ${
            isMyRoomsActive
              ? 'text-[#181512] dark:text-[#EFECE4] font-semibold'
              : 'text-[#6E675E] dark:text-[#9E978E] font-medium'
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
          <span className="relative z-10">My rooms</span>
        </Link>
      </div>
    </nav>
  );
};
