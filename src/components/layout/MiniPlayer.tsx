import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { usePreviewAudio } from '@/context/PreviewAudioContext';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Maximize2,
  Loader2,
  X,
} from 'lucide-react';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { PlayingEqualizer } from '@/components/shared/PlayingEqualizer';
import { formatRoomTitle } from '@/lib/utils';

export const MiniPlayerBar: React.FC = () => {
  const router = useRouter();
  const {
    currentRoom,
    currentTrack,
    isPlaying,
    playbackStatus,
    isPlaybackAdvancing,
    isMuted,
    isHost,
    canControlPlayback,
    togglePlay,
    skipTrack,
    toggleMute,
    leaveRoom,
    localTogglePersistentPlayer,
  } = useLounge();

  const {
    currentTrack: previewTrack,
    playerStatus: previewStatus,
    isPreviewActive,
    isMuted: isPreviewMuted,
    togglePlay: togglePreviewPlay,
    stepTrack: stepPreviewTrack,
    toggleMute: togglePreviewMute,
    stopPreview,
  } = usePreviewAudio();

  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  const isHomePage = router.pathname === '/';

  const hasActiveRoom = Boolean(currentRoom?.id && currentRoom?.slug && !isRoomPage);
  const showActiveRoomMini = Boolean(hasActiveRoom && currentTrack);
  const showPreviewMini = Boolean(!hasActiveRoom && !isRoomPage && !isHomePage && isPreviewActive && previewTrack);

  if (!showActiveRoomMini && !showPreviewMini) {
    return null;
  }

  // Active Room Mini Player
  if (showActiveRoomMini && currentTrack) {
    const thumbUrl =
      currentTrack.albumArt ||
      (currentTrack.youtubeId ? `https://i.ytimg.com/vi/${currentTrack.youtubeId}/hqdefault.jpg` : '');
    const roomTitle = formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug;
    const isActivelySpinning =
      isPlaying && isPlaybackAdvancing && (playbackStatus === 'playing' || playbackStatus === 'muted');

    return (
      <aside
        aria-label="Active Room Mini-Player"
        className={`${isHomePage ? 'md:hidden ' : ''}fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-96 z-40 rounded-full md:rounded-[10px] bg-[#FAF8F3]/[0.95] dark:bg-[#1A1714]/[0.95] backdrop-blur-xl transform-gpu will-change-transform border border-black/[0.12] dark:border-[#EFECE4]/[0.12] shadow-[0_8px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.72)] px-2 py-1.5 md:p-2.5 flex items-center gap-2.5`}
      >
        <Link
          href={`/room/${encodeURIComponent(currentRoom.slug)}`}
          aria-label={`Return to ${roomTitle}`}
          className="min-w-0 flex-1 flex items-center gap-2.5 rounded-full md:rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#DF4A38]"
        >
          <TrackArtwork
            src={thumbUrl || null}
            videoId={currentTrack.youtubeId}
            alt={currentTrack.title}
            size={36}
            isActive={isActivelySpinning}
            className="w-9 h-9 md:w-10 md:h-10 rounded-[8px] md:rounded-[4px] shrink-0"
          />

          <div className="min-w-0 flex-1">
            <p className="text-[13px] md:text-[13px] md:font-serif font-semibold md:font-normal text-[#181512] dark:text-[#EFECE4] truncate leading-tight">
              {currentTrack.title}
            </p>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] md:text-[11.5px] text-[#5C564E] dark:text-[#9E978E] truncate">
              <PlayingEqualizer isPlaying={isActivelySpinning} />
              <span className="truncate">{currentTrack.artist || roomTitle}</span>
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (canControlPlayback || isHost) {
                togglePlay(true);
              } else {
                localTogglePersistentPlayer();
              }
            }}
            className="btn-nocturne-primary md:nocturne-hw-btn w-11 h-11 md:w-8 md:h-8 rounded-full md:rounded-[4px] flex items-center justify-center shrink-0 active:scale-95 transition-transform touch-manipulation"
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause track' : 'Play track'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current" />
            ) : (
              <Play className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleMute()}
            className="hidden md:flex w-8 h-8 rounded-[4px] items-center justify-center text-[#6E675E] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
            title={isMuted ? 'Unmute audio' : 'Mute audio'}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {isHost && (
            <button
              type="button"
              onClick={() => skipTrack(true)}
              className="hidden md:flex w-8 h-8 rounded-[4px] items-center justify-center text-[#6E675E] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
              title="Next track"
              aria-label="Next track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          <Link
            href={`/room/${encodeURIComponent(currentRoom.slug)}`}
            aria-label="Return to room"
            title="Return to room"
            className="hidden md:inline-flex h-8 px-2 rounded-[4px] border border-black/[0.12] dark:border-[#EFECE4]/[0.14] text-[#181512] dark:text-[#EFECE4] hover:bg-black/[0.04] dark:hover:bg-[#EFECE4]/[0.06] text-[11.5px] font-medium items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Maximize2 className="w-3 h-3" aria-hidden="true" />
            <span>Return</span>
          </Link>

          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="hidden md:inline-flex h-8 px-2 rounded-[4px] items-center justify-center text-[11.5px] font-medium text-[#6E675E] dark:text-[#9E978E] hover:text-[#DF4A38] transition-colors shrink-0"
            title="Leave room"
            aria-label="Leave room"
          >
            Leave
          </button>
        </div>
      </aside>
    );
  }

  // Persistent Preview Audio Mini Player (shown only on /rooms and non-/ non-/room routes when NOT in a room)
  if (showPreviewMini && previewTrack) {
    const isPreviewPlaying = previewStatus === 'playing';
    const isPreviewBuffering = previewStatus === 'buffering';

    return (
      <aside
        aria-label="Preview Audio Mini-Player"
        className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-[440px] z-40 rounded-full md:rounded-[10px] bg-[#FAF8F3]/[0.95] dark:bg-[#1A1714]/[0.95] backdrop-blur-xl transform-gpu will-change-transform border border-black/[0.12] dark:border-[#EFECE4]/[0.12] shadow-[0_8px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.72)] px-2.5 py-1.5 md:p-2.5 flex items-center gap-2.5"
      >
        <Link
          href="/"
          aria-label="Open deck on homepage"
          className="min-w-0 flex-1 flex items-center gap-2.5 rounded-full md:rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
        >
          {/* Mini spinning vinyl disc */}
          <div
            aria-hidden="true"
            className="nocturne-vinyl-disc w-9 h-9 md:w-10 md:h-10 shrink-0 flex items-center justify-center animate-spin motion-reduce:animate-none"
            style={{
              animationDuration: '8s',
              animationPlayState: isPreviewPlaying ? 'running' : 'paused',
            }}
          >
            <span className="w-3.5 h-3.5 rounded-full bg-[#DFCFAF] border border-[#181512]/30 flex items-center justify-center">
              <span className="w-1 h-1 rounded-full bg-[#181512]" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[13px] md:font-serif font-semibold md:font-normal text-[#181512] dark:text-[#EFECE4] truncate leading-tight">
              {previewTrack.title}
            </p>
            <p className="mt-0.5 text-[11px] md:text-[11.5px] text-[#5C564E] dark:text-[#9E978E] truncate">
              {isPreviewBuffering
                ? 'Buffering…'
                : previewStatus === 'error'
                ? 'Preview unavailable'
                : previewTrack.artist || 'Curated preview'}
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => stepPreviewTrack(-1)}
            aria-label="Previous preview track"
            className="hidden md:flex w-7 h-7 rounded-[4px] items-center justify-center text-[#6E675E] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
          >
            <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={togglePreviewPlay}
            aria-label={isPreviewPlaying ? 'Pause preview audio' : 'Play preview audio'}
            className="nocturne-hw-btn w-10 h-10 md:w-8 md:h-8 rounded-full md:rounded-[4px] flex items-center justify-center shrink-0"
          >
            {isPreviewBuffering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : isPreviewPlaying ? (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => stepPreviewTrack(1)}
            aria-label="Next preview track"
            className="hidden md:flex w-7 h-7 rounded-[4px] items-center justify-center text-[#6E675E] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
          >
            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={togglePreviewMute}
            aria-label={isPreviewMuted ? 'Unmute preview audio' : 'Mute preview audio'}
            className="hidden md:flex w-7 h-7 rounded-[4px] items-center justify-center text-[#6E675E] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
          >
            {isPreviewMuted ? (
              <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <Link
            href="/"
            className="hidden md:inline-flex h-8 px-2.5 rounded-[4px] border border-black/[0.12] dark:border-[#EFECE4]/[0.14] text-[#181512] dark:text-[#EFECE4] hover:bg-black/[0.04] dark:hover:bg-[#EFECE4]/[0.06] text-[11.5px] font-medium items-center whitespace-nowrap shrink-0 transition-colors"
          >
            Open deck
          </Link>

          <button
            type="button"
            onClick={stopPreview}
            aria-label="Close preview audio"
            title="Stop preview"
            className="w-8 h-8 md:w-7 md:h-7 rounded-full md:rounded-[4px] inline-flex items-center justify-center text-[#6E675E] dark:text-[#9E978E] hover:text-[#DF4A38] transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </aside>
    );
  }

  return null;
};

export const MiniPlayer = MiniPlayerBar;
