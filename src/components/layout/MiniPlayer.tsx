import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Play, Pause, SkipForward, X } from 'lucide-react';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { PlayingEqualizer } from '@/components/shared/PlayingEqualizer';

export const MiniPlayerBar: React.FC = () => {
  const router = useRouter();
  const {
    currentRoom,
    currentTrack,
    isPlaying,
    isHost,
    togglePlay,
    skipTrack,
    leaveRoom,
    localTogglePersistentPlayer,
  } = useLounge();

  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  const isActiveMini = Boolean(currentRoom?.id && currentRoom?.slug && currentTrack && !isRoomPage);

  if (!isActiveMini || !currentTrack) {
    return null;
  }

  const thumbUrl =
    currentTrack.albumArt ||
    (currentTrack.youtubeId ? `https://i.ytimg.com/vi/${currentTrack.youtubeId}/hqdefault.jpg` : '');

  return (
    <>

      <aside
        aria-label="Active Lounge Mini-Player"
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-96 z-40 rounded-full md:rounded-2xl bg-[#FAF8F3]/[0.92] dark:bg-[#141416]/[0.92] backdrop-blur-xl transform-gpu will-change-transform border border-black/[0.12] dark:border-[#3F3F46] shadow-[0_8px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.7)] px-2 py-1.5 md:p-2.5 flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-200"
      >
        {/* Tapping capsule on mobile (or track info on desktop) returns to /room/[id] */}
        <Link
          href={`/room/${currentRoom.slug}`}
          aria-label={`Return to ${currentRoom.title}`}
          className="min-w-0 flex-1 flex items-center gap-2.5 rounded-full md:rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
        >
          {/* Artwork Thumbnail (36px mobile / 40px desktop) */}
          <TrackArtwork
            src={thumbUrl || null}
            videoId={currentTrack.youtubeId}
            alt={currentTrack.title}
            size={36}
            isActive={isPlaying}
            className="w-9 h-9 md:w-10 md:h-10 rounded-[10px] shrink-0"
          />

          {/* Track Title + Live Room Name */}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] md:text-xs font-semibold text-[#181512] dark:text-[#F5F5F4] truncate leading-tight">
              {currentTrack.title}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] md:text-[10px] font-mono text-[#5C564E] dark:text-[#8E8E93] truncate">
              <PlayingEqualizer isPlaying={isPlaying} />
              <span className="truncate">{currentRoom.title}</span>
            </div>
          </div>
        </Link>

        {/* Transport & Room Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (isHost) {
                togglePlay(true);
              } else {
                localTogglePersistentPlayer();
              }
            }}
            className="btn-nocturne-primary w-11 h-11 md:w-8 md:h-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform touch-manipulation"
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause track' : 'Play track'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current" />
            ) : (
              <Play className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current translate-x-0.5" />
            )}
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => skipTrack(true)}
              className="btn-nocturne-glass hidden md:flex w-8 h-8 rounded-full items-center justify-center shrink-0"
              title="Next Track"
              aria-label="Next track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          <Link
            href={`/room/${currentRoom.slug}`}
            className="btn-nocturne-glass hidden md:inline-flex h-8 px-2.5 rounded-full text-[11px] font-medium items-center justify-center shrink-0"
            title="Return to Room"
          >
            <span>Return</span>
          </Link>

          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="hidden md:flex w-7 h-7 rounded-full items-center justify-center text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
            title="Leave session"
            aria-label="Leave room session"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    </>
  );
};

export const MiniPlayer = MiniPlayerBar;
