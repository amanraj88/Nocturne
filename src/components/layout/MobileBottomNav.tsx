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
  const isRoomsActive = router.pathname === '/rooms' && !isMyRoomsActive;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="nocturne-bottom-dock fixed bottom-0 inset-x-0 z-40 md:hidden pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 px-3 transition-colors duration-200"
    >
      <div className="max-w-md mx-auto grid grid-cols-3 items-center gap-1">
        <Link
          href="/"
          aria-current={isHomeActive ? 'page' : undefined}
          className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-all touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
            isHomeActive
              ? 'text-[#111115] dark:text-white font-semibold'
              : 'text-[#5C564E] dark:text-zinc-400 hover:text-[var(--text-primary)]'
          }`}
        >
          <Home className={`w-5 h-5 ${isHomeActive ? 'text-[#181512] dark:text-[#F5F2EB]' : ''}`} />
          <span>Home</span>
          <span
            className={`w-1 h-1 rounded-full transition-opacity ${
              isHomeActive ? 'bg-[#B53024] dark:bg-[#E55343] opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          />
        </Link>

        <Link
          href="/rooms"
          aria-current={isRoomsActive ? 'page' : undefined}
          className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-all touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
            isRoomsActive
              ? 'text-[#111115] dark:text-white font-semibold'
              : 'text-[#5C564E] dark:text-zinc-400 hover:text-[var(--text-primary)]'
          }`}
        >
          <Compass className={`w-5 h-5 ${isRoomsActive ? 'text-[#181512] dark:text-[#F5F2EB]' : ''}`} />
          <span>Rooms</span>
          <span
            className={`w-1 h-1 rounded-full transition-opacity ${
              isRoomsActive ? 'bg-[#B53024] dark:bg-[#E55343] opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          />
        </Link>

        <Link
          href="/rooms?tab=my-rooms"
          aria-current={isMyRoomsActive ? 'page' : undefined}
          className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-all touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
            isMyRoomsActive
              ? 'text-[#111115] dark:text-white font-semibold'
              : 'text-[#5C564E] dark:text-zinc-400 hover:text-[var(--text-primary)]'
          }`}
        >
          <Bookmark className={`w-5 h-5 ${isMyRoomsActive ? 'text-[#181512] dark:text-[#F5F2EB]' : ''}`} />
          <span>My Rooms</span>
          <span
            className={`w-1 h-1 rounded-full transition-opacity ${
              isMyRoomsActive ? 'bg-[#B53024] dark:bg-[#E55343] opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          />
        </Link>
      </div>
    </nav>
  );
};
