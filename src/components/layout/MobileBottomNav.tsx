import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Home, Compass, Bookmark } from 'lucide-react';

export const MobileBottomNav: React.FC = () => {
  const router = useRouter();

  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  if (isRoomPage) {
    return null;
  }

  const tabParam = typeof router.query.tab === 'string' ? router.query.tab : '';
  const isHomeActive = router.pathname === '/';
  const isMyRoomsActive =
    router.pathname === '/rooms' && (tabParam === 'my' || tabParam === 'my-rooms');
  const isDiscoverActive = router.pathname === '/rooms' && !isMyRoomsActive;

  const handleTabClick = (e: React.MouseEvent<HTMLAnchorElement>, isActive: boolean) => {
    if (isActive && typeof window !== 'undefined') {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-40 md:hidden px-3 pointer-events-none"
    >
      <div className="nocturne-bottom-dock pointer-events-auto max-w-md mx-auto grid grid-cols-3 items-center gap-1 rounded-full bg-[#FAF8F3]/[0.92] dark:bg-[#0B0B0C]/[0.92] backdrop-blur-xl border border-black/[0.12] dark:border-[#27272A] p-1 shadow-[0_8px_30px_rgba(0,0,0,0.14)] dark:shadow-[0_10px_32px_rgba(0,0,0,0.65)] transition-colors duration-200">
        <Link
          href="/"
          onClick={(e) => handleTabClick(e, isHomeActive)}
          aria-current={isHomeActive ? 'page' : undefined}
          className={`min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-transform duration-100 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
            isHomeActive
              ? 'text-[#181512] dark:text-[#F5F5F4] font-semibold'
              : 'text-[#5C564E] dark:text-[#8E8E93] font-medium'
          }`}
        >
          <Home
            className="w-[18px] h-[18px]"
            strokeWidth={isHomeActive ? 2 : 1.75}
            fill={isHomeActive ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          <span>Home</span>
        </Link>

        <Link
          href="/rooms"
          onClick={(e) => handleTabClick(e, isDiscoverActive)}
          aria-current={isDiscoverActive ? 'page' : undefined}
          className={`min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-transform duration-100 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
            isDiscoverActive
              ? 'text-[#181512] dark:text-[#F5F5F4] font-semibold'
              : 'text-[#5C564E] dark:text-[#8E8E93] font-medium'
          }`}
        >
          <Compass
            className="w-[18px] h-[18px]"
            strokeWidth={isDiscoverActive ? 2 : 1.75}
            fill={isDiscoverActive ? 'currentColor' : 'none'}
            stroke={isDiscoverActive ? 'var(--bg-canvas)' : 'currentColor'}
            aria-hidden="true"
          />
          <span>Discover</span>
        </Link>

        <Link
          href="/rooms?tab=my"
          onClick={(e) => handleTabClick(e, isMyRoomsActive)}
          aria-current={isMyRoomsActive ? 'page' : undefined}
          className={`min-h-[46px] rounded-full flex flex-col items-center justify-center gap-1 text-[11px] leading-none whitespace-nowrap active:scale-95 transition-transform duration-100 touch-manipulation select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
            isMyRoomsActive
              ? 'text-[#181512] dark:text-[#F5F5F4] font-semibold'
              : 'text-[#5C564E] dark:text-[#8E8E93] font-medium'
          }`}
        >
          <Bookmark
            className="w-[18px] h-[18px]"
            strokeWidth={isMyRoomsActive ? 2 : 1.75}
            fill={isMyRoomsActive ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
          <span>My Rooms</span>
        </Link>
      </div>
    </nav>
  );
};
