import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Home, Compass, Plus, Bookmark } from 'lucide-react';
import { useLounge } from '@/context/LoungeContext';

export const MobileBottomNav: React.FC = () => {
  const router = useRouter();
  const { setIsCreateRoomOpen } = useLounge();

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
      className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/90 dark:bg-[#0E0E14]/88 backdrop-blur-2xl border-t border-black/[0.08] dark:border-white/10 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 px-3 shadow-[0_-8px_30px_rgba(17,17,21,0.08)] dark:shadow-[0_-10px_36px_rgba(0,0,0,0.55)] transition-colors duration-200"
    >
      <div className="max-w-md mx-auto grid grid-cols-4 items-center gap-1">
        <Link
          href="/"
          aria-current={isHomeActive ? 'page' : undefined}
          className={`min-h-[44px] min-w-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-all touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
            isHomeActive
              ? 'text-[#F43F5E] font-semibold'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-[var(--text-primary)]'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </Link>

        <Link
          href="/rooms"
          aria-current={isRoomsActive ? 'page' : undefined}
          className={`min-h-[44px] min-w-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-all touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
            isRoomsActive
              ? 'text-[#F43F5E] font-semibold'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-[var(--text-primary)]'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span>Rooms</span>
        </Link>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => setIsCreateRoomOpen(true)}
            aria-label="Start a Room"
            className="btn-nocturne-primary min-h-[44px] min-w-[44px] h-10 px-3.5 rounded-2xl inline-flex items-center justify-center gap-1 text-xs font-semibold active:scale-95 transition-transform touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Start</span>
          </button>
        </div>

        <Link
          href="/rooms?tab=my-rooms"
          aria-current={isMyRoomsActive ? 'page' : undefined}
          className={`min-h-[44px] min-w-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium active:scale-95 transition-all touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60 ${
            isMyRoomsActive
              ? 'text-[#F43F5E] font-semibold'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-[var(--text-primary)]'
          }`}
        >
          <Bookmark className="w-5 h-5" />
          <span>My Rooms</span>
        </Link>
      </div>
    </nav>
  );
};
