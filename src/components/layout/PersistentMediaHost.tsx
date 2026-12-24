import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Minimize2, Pause, Play, Volume2, X } from 'lucide-react';
import { useLounge } from '@/context/LoungeContext';
import { useMediaSession } from '@/hooks/useMediaSession';
import { formatTime } from '@/lib/utils';
import {
  InFlightSeek,
  computeAccumulatedSeekTarget,
  evaluateMovieDriftStrategy,
  evaluatePlayerTick,
} from '@/lib/playbackSync';
import {
  resolveFreshTrackStartSeconds,
  shouldIgnoreYouTubeError,
} from '@/lib/trackLoadGuard';

const QUALITY_LABELS: Record<string, string> = {
  highres: 'HD',
  hd2160: 'HD',
  hd1440: 'HD',
  hd1080: 'HD',
  hd720: 'HD',
  large: 'SD',
  medium: 'SD',
  small: 'SD',
  tiny: 'SD',
  auto: 'Auto',
  default: 'Auto',
};

const OFFSCREEN_STYLE: React.CSSProperties = {
  position: 'fixed',
  left: '-9999px',
  top: '-9999px',
  width: '200px',
  height: '200px',
  opacity: 0.001,
  pointerEvents: 'none',
  zIndex: -1,
  borderRadius: '0px',
};

export const PersistentMediaHost: React.FC = () => {
  const {
    currentRoom,
    queue,
    currentTrack,
    isPlaying,
    playbackStatus,
    setPlaybackStatus,
    isPlaybackAdvancing,
    setIsPlaybackAdvancing,
    playbackRate,
    setPlaybackRate,
    lastSeekSignal,
    progressSeconds,
    durationSeconds,
    volume,
    isMuted,
    members,
    clientId,
    clientName,
    isHost: contextIsHost,
    canControlPlayback: contextCanControlPlayback,
    getExpectedPlaybackTime,
    getAuthoritativeIsPlaying,
    registerYouTubePlayer,
    registerYouTubeDuration,
    syncYouTubePlaybackState,
    youtubePlaybackBlocked,
    setYouTubePlaybackBlocked,
    togglePlay,
    seekTo,
    seekByDelta,
    skipTrack,
    videoSlot,
    videoSlotSyncTick,
    requestVideoSlotSync,
    isFullscreen,
    setIsFullscreen,
    exitFullscreen,
    preferredQuality,
    mediaUiState,
    setMediaUiState,
    registerHostControlActions,
    unmuteAndSyncYouTube,
    notifyHostProgrammaticSeek,
  } = useLounge();

  const isHost = Boolean(
    contextIsHost ||
      contextCanControlPlayback ||
      (currentRoom?.host?.id &&
        (currentRoom.host.id === clientId || currentRoom.host.name === clientName))
  );

  const hostWrapperRef = useRef<HTMLDivElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerInstanceRef = useRef<any>(null);
  const isInitializingPlayerRef = useRef(false);
  const loadedYoutubeIdRef = useRef<string | null>(null);
  const isSeekingDueToSyncRef = useRef(false);
  const lastProgrammaticSeekAtRef = useRef(0);
  const lastDriftSeekAtRef = useRef(0);
  const softCatchUpRateRef = useRef<number | null>(null);
  const lastObservedPlayerTimeRef = useRef(0);
  const inFlightSeekRef = useRef<InFlightSeek | null>(null);
  const wasBufferingRef = useRef(false);
  const isPlayerReadyRef = useRef(false);
  const trackLoadStartedAtRef = useRef<number>(0);
  const playerStateRef = useRef<number>(-1);
  const [playerState, setPlayerState] = useState<number>(-1);
  const isCssFullscreenRef = useRef(false);
  const wasNativeFullscreenRef = useRef(false);
  const [isFsSpeedOpen, setIsFsSpeedOpen] = useState(false);

  const listenerCount = Math.max(members.length, currentRoom?.listenerCount ?? 1);
  const canChangeSpeed = Boolean(isHost || listenerCount <= 1);
  const isVideoFullscreen = Boolean(
    isFullscreen && currentTrack?.youtubeId && currentRoom?.id && videoSlot.element
  );

  const autoSkipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoSkippedTrackKeyRef = useRef<string | null>(null);
  const autoplayMuteFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoplayUnblockedPromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Latest-value refs to avoid stale closures in YT callbacks & polling loops
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;
  const seekToRef = useRef(seekTo);
  seekToRef.current = seekTo;
  const seekByDeltaRef = useRef(seekByDelta);
  seekByDeltaRef.current = seekByDelta;
  const skipTrackRef = useRef(skipTrack);
  skipTrackRef.current = skipTrack;
  const togglePlayRef = useRef(togglePlay);
  togglePlayRef.current = togglePlay;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const preferredQualityRef = useRef(preferredQuality);
  preferredQualityRef.current = preferredQuality;
  const syncYouTubePlaybackStateRef = useRef(syncYouTubePlaybackState);
  syncYouTubePlaybackStateRef.current = syncYouTubePlaybackState;
  const registerYouTubePlayerRef = useRef(registerYouTubePlayer);
  registerYouTubePlayerRef.current = registerYouTubePlayer;
  const registerYouTubeDurationRef = useRef(registerYouTubeDuration);
  registerYouTubeDurationRef.current = registerYouTubeDuration;
  const setYouTubePlaybackBlockedRef = useRef(setYouTubePlaybackBlocked);
  setYouTubePlaybackBlockedRef.current = setYouTubePlaybackBlocked;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const currentRoomIdRef = useRef<string | undefined>(currentRoom?.id);
  currentRoomIdRef.current = currentRoom?.id;
  const currentYoutubeIdRef = useRef<string | undefined>(currentTrack?.youtubeId);
  currentYoutubeIdRef.current = currentTrack?.youtubeId;
  const currentTrackIdRef = useRef<string | undefined>(currentTrack?.id);
  currentTrackIdRef.current = currentTrack?.id;
  const currentDurationRef = useRef<number | null>(currentTrack?.durationSeconds ?? null);
  currentDurationRef.current = currentTrack?.durationSeconds ?? null;
  const durationSecondsRef = useRef<number>(durationSeconds);
  durationSecondsRef.current = durationSeconds;
  const queueLengthRef = useRef<number>(queue.length);
  queueLengthRef.current = queue.length;
  const progressSecondsRef = useRef(progressSeconds);
  progressSecondsRef.current = progressSeconds;
  const getExpectedPlaybackTimeRef = useRef(getExpectedPlaybackTime);
  getExpectedPlaybackTimeRef.current = getExpectedPlaybackTime;
  const getAuthoritativeIsPlayingRef = useRef(getAuthoritativeIsPlaying);
  getAuthoritativeIsPlayingRef.current = getAuthoritativeIsPlaying;
  const setMediaUiStateRef = useRef(setMediaUiState);
  setMediaUiStateRef.current = setMediaUiState;

  const updateMediaUi = useCallback(
    (patch: Partial<Parameters<typeof setMediaUiState>[0]> | ((prev: any) => any)) => {
      setMediaUiStateRef.current((prev) =>
        typeof patch === 'function' ? patch(prev) : { ...prev, ...patch }
      );
    },
    []
  );

  // Sync programmatic seek signals
  useEffect(() => {
    if (!lastSeekSignal) return;
    inFlightSeekRef.current = { target: lastSeekSignal.target, issuedAt: lastSeekSignal.issuedAt };
    lastObservedPlayerTimeRef.current = lastSeekSignal.target;
    lastProgrammaticSeekAtRef.current = lastSeekSignal.issuedAt;
    lastDriftSeekAtRef.current = lastSeekSignal.issuedAt;
  }, [lastSeekSignal]);

  // Register imperative control callbacks for VinylStage / MiniPlayer
  useEffect(() => {
    registerHostControlActions({
      unmuteAndSync: () => {
        const player =
          ytPlayerInstanceRef.current ||
          (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
        const liveTargetSec = Math.max(
          0,
          getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0
        );
        if (player) {
          try {
            player.unMute?.();
            player.setVolume?.(Math.round(volumeRef.current || 80));
            const cur =
              typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
            if (isPlayingRef.current && Math.abs(cur - liveTargetSec) > 0.6) {
              lastProgrammaticSeekAtRef.current = Date.now();
              inFlightSeekRef.current = { target: liveTargetSec, issuedAt: Date.now() };
              player.seekTo?.(liveTargetSec, true);
            }
            player.playVideo?.();
          } catch {}
        }
        updateMediaUi({ isAutoplayMutedFallback: false, showTapToUnmute: false });
        setYouTubePlaybackBlockedRef.current(false);
      },
      notifyProgrammaticSeek: (targetSeconds: number) => {
        const nowMs = Date.now();
        isSeekingDueToSyncRef.current = true;
        lastProgrammaticSeekAtRef.current = nowMs;
        lastDriftSeekAtRef.current = nowMs;
        lastObservedPlayerTimeRef.current = targetSeconds;
        softCatchUpRateRef.current = null;
        inFlightSeekRef.current = { target: targetSeconds, issuedAt: nowMs };
        updateMediaUi({ isSyncingDrift: true });
        window.setTimeout(() => {
          isSeekingDueToSyncRef.current = false;
          updateMediaUi({ isSyncingDrift: false });
        }, 1500);
      },
      localTogglePlayPause: () => {
        const player = ytPlayerInstanceRef.current;
        if (!player) return;
        try {
          if (isPlayingRef.current) {
            player.pauseVideo?.();
          } else {
            player.playVideo?.();
          }
        } catch {}
      },
      enterFullscreen: () => {
        const wrapper = hostWrapperRef.current;
        if (!wrapper) return;
        const isCoarseOrNarrow =
          typeof window !== 'undefined' &&
          (window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth < 768);
        setIsFullscreen(true);
        if (typeof wrapper.requestFullscreen === 'function') {
          try {
            const fsAttempt = wrapper.requestFullscreen({ navigationUI: 'hide' });
            isCssFullscreenRef.current = false;
            wasNativeFullscreenRef.current = true;
            if (isCoarseOrNarrow) {
              (window.screen?.orientation as any)?.lock?.('landscape')?.catch?.(() => {});
            }
            fsAttempt?.catch?.(() => {
              wasNativeFullscreenRef.current = false;
              isCssFullscreenRef.current = true;
            });
          } catch {
            wasNativeFullscreenRef.current = false;
            isCssFullscreenRef.current = true;
          }
        } else {
          wasNativeFullscreenRef.current = false;
          isCssFullscreenRef.current = true;
          if (isCoarseOrNarrow) {
            (window.screen?.orientation as any)?.lock?.('landscape')?.catch?.(() => {});
          }
        }
      },
      exitFullscreen: () => {
        isCssFullscreenRef.current = false;
        wasNativeFullscreenRef.current = false;
        setIsFsSpeedOpen(false);
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        try {
          (window.screen?.orientation as any)?.unlock?.();
        } catch {}
        setIsFullscreen(false);
        requestVideoSlotSync();
      },
    });
  }, [registerHostControlActions, updateMediaUi, setIsFullscreen, requestVideoSlotSync]);

  // Keep document fullscreenchange synced (e.g. Android Back button or Escape exits cleanly & unlocks portrait)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFullscreenChange = () => {
      const fsEl = document.fullscreenElement;
      if (fsEl) {
        if (fsEl === hostWrapperRef.current) {
          isCssFullscreenRef.current = false;
        }
        wasNativeFullscreenRef.current = true;
        setIsFullscreen(true);
      } else if (wasNativeFullscreenRef.current) {
        wasNativeFullscreenRef.current = false;
        isCssFullscreenRef.current = false;
        setIsFsSpeedOpen(false);
        try {
          (window.screen?.orientation as any)?.unlock?.();
        } catch {}
        setIsFullscreen(false);
        requestVideoSlotSync();
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [setIsFullscreen, requestVideoSlotSync]);

  // Escape exits CSS fullscreen fallback & auto-exits if track/room unmounts
  useEffect(() => {
    if (!isFullscreen) {
      setIsFsSpeedOpen(false);
      return;
    }
    if (!currentRoom?.id || !currentTrack?.youtubeId) {
      if (wasNativeFullscreenRef.current || isCssFullscreenRef.current) {
        exitFullscreen();
      }
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCssFullscreenRef.current) {
        e.preventDefault();
        exitFullscreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, currentRoom?.id, currentTrack?.youtubeId, exitFullscreen]);

  // Persistent Media Session lock-screen controls across all routes while in a room
  useMediaSession({
    enabled: Boolean(currentRoom?.id),
    title: currentTrack?.title,
    artist: currentTrack?.artist,
    artworkUrl:
      currentTrack?.albumArt ||
      (currentTrack?.youtubeId
        ? `https://i.ytimg.com/vi/${currentTrack.youtubeId}/hqdefault.jpg`
        : undefined),
    playbackStatus,
    isPlaybackAdvancing,
    onPlay: () => {
      if (isHostRef.current && !isPlayingRef.current) togglePlayRef.current();
    },
    onPause: () => {
      if (isHostRef.current && isPlayingRef.current) togglePlayRef.current();
    },
    onSeekBackward: (offset) => {
      if (!isHostRef.current) return;
      const player = ytPlayerInstanceRef.current;
      const pState = player?.getPlayerState?.() ?? -1;
      const rawCur = player?.getCurrentTime?.();
      const liveBase =
        typeof rawCur === 'number' && isFinite(rawCur) && (rawCur > 0 || pState === 1 || pState === 2)
          ? rawCur
          : progressSecondsRef.current;
      const { target, nextInFlightSeek } = computeAccumulatedSeekTarget({
        deltaSeconds: -offset,
        playerCurrentTime: liveBase,
        progressSeconds: progressSecondsRef.current,
        durationSeconds: durationSecondsRef.current,
        inFlightSeek: inFlightSeekRef.current,
      });
      inFlightSeekRef.current = nextInFlightSeek;
      lastProgrammaticSeekAtRef.current = nextInFlightSeek.issuedAt;
      lastDriftSeekAtRef.current = nextInFlightSeek.issuedAt;
      lastObservedPlayerTimeRef.current = target;
      softCatchUpRateRef.current = null;
      seekByDeltaRef.current(-offset);
    },
    onSeekForward: (offset) => {
      if (!isHostRef.current) return;
      const player = ytPlayerInstanceRef.current;
      const pState = player?.getPlayerState?.() ?? -1;
      const rawCur = player?.getCurrentTime?.();
      const liveBase =
        typeof rawCur === 'number' && isFinite(rawCur) && (rawCur > 0 || pState === 1 || pState === 2)
          ? rawCur
          : progressSecondsRef.current;
      const { target, nextInFlightSeek } = computeAccumulatedSeekTarget({
        deltaSeconds: offset,
        playerCurrentTime: liveBase,
        progressSeconds: progressSecondsRef.current,
        durationSeconds: durationSecondsRef.current,
        inFlightSeek: inFlightSeekRef.current,
      });
      inFlightSeekRef.current = nextInFlightSeek;
      lastProgrammaticSeekAtRef.current = nextInFlightSeek.issuedAt;
      lastDriftSeekAtRef.current = nextInFlightSeek.issuedAt;
      lastObservedPlayerTimeRef.current = target;
      softCatchUpRateRef.current = null;
      seekByDeltaRef.current(offset);
    },
    onSeekTo: (t) => {
      if (!isHostRef.current) return;
      const clamped = Math.max(
        0,
        Math.min(durationSecondsRef.current > 0 ? durationSecondsRef.current : Infinity, Math.round(t))
      );
      lastProgrammaticSeekAtRef.current = Date.now();
      lastDriftSeekAtRef.current = Date.now();
      lastObservedPlayerTimeRef.current = clamped;
      inFlightSeekRef.current = { target: clamped, issuedAt: Date.now() };
      seekToRef.current(clamped, true);
    },
    duration: durationSeconds,
    position: progressSeconds,
    playbackRate,
  });

  // Zero-reparenting slot projection: aligns fixed host container over registered videoSlot rect
  useEffect(() => {
    const wrapper = hostWrapperRef.current;
    if (!wrapper) return;

    const applyOffscreen = () => {
      wrapper.style.position = 'fixed';
      wrapper.style.left = '-9999px';
      wrapper.style.top = '-9999px';
      wrapper.style.width = '200px';
      wrapper.style.height = '200px';
      wrapper.style.opacity = '0.001';
      wrapper.style.pointerEvents = 'none';
      wrapper.style.zIndex = '-1';
      wrapper.style.borderRadius = '0px';
      wrapper.style.boxShadow = 'none';
    };

    const slotEl = videoSlot.element;
    const activeYtId = currentTrack?.youtubeId;
    if (!slotEl || !activeYtId || !currentRoom?.id) {
      applyOffscreen();
      return;
    }

    if (isFullscreen) {
      wrapper.style.position = 'fixed';
      wrapper.style.left = '0px';
      wrapper.style.top = '0px';
      wrapper.style.width = '100%';
      wrapper.style.height = '100%';
      wrapper.style.opacity = '1';
      wrapper.style.pointerEvents = 'auto';
      wrapper.style.zIndex = '9995';
      wrapper.style.borderRadius = '0px';
      wrapper.style.boxShadow = 'none';
      return;
    }

    const syncRect = () => {
      if (!slotEl.isConnected) {
        applyOffscreen();
        return;
      }
      const rect = slotEl.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) {
        applyOffscreen();
        return;
      }
      wrapper.style.position = 'fixed';
      wrapper.style.left = `${Math.round(rect.left)}px`;
      wrapper.style.top = `${Math.round(rect.top)}px`;
      wrapper.style.width = `${Math.round(rect.width)}px`;
      wrapper.style.height = `${Math.round(rect.height)}px`;
      wrapper.style.opacity = '1';
      wrapper.style.pointerEvents = 'auto';
      wrapper.style.zIndex = '20';
      wrapper.style.borderRadius = videoSlot.borderRadius || '0px';
      wrapper.style.boxShadow = 'none';
    };

    syncRect();

    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(syncRect) : null;
    ro?.observe(slotEl);
    window.addEventListener('resize', syncRect, { passive: true });
    window.addEventListener('orientationchange', syncRect, { passive: true });
    window.addEventListener('scroll', syncRect, { passive: true, capture: true });
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    vv?.addEventListener('resize', syncRect, { passive: true });

    // Settle animation frames (~450ms) during drawer close / layout transitions
    let rafId = 0;
    const startMs = performance.now();
    const tick = (now: number) => {
      syncRect();
      if (now - startMs < 450) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', syncRect);
      window.removeEventListener('orientationchange', syncRect);
      window.removeEventListener('scroll', syncRect, true);
      vv?.removeEventListener('resize', syncRect);
    };
  }, [
    videoSlot.element,
    videoSlot.borderRadius,
    videoSlot.isFullscreen,
    videoSlotSyncTick,
    isFullscreen,
    currentTrack?.youtubeId,
    currentRoom?.id,
  ]);

  // Reset auto-skip guard per track
  useEffect(() => {
    if (autoSkipTimeoutRef.current) {
      clearTimeout(autoSkipTimeoutRef.current);
      autoSkipTimeoutRef.current = null;
    }
    lastAutoSkippedTrackKeyRef.current = null;
  }, [currentTrack?.id, currentTrack?.youtubeId]);

  useEffect(() => {
    return () => {
      if (autoSkipTimeoutRef.current) clearTimeout(autoSkipTimeoutRef.current);
      if (autoplayMuteFallbackTimerRef.current) clearTimeout(autoplayMuteFallbackTimerRef.current);
      if (autoplayUnblockedPromptTimerRef.current) clearTimeout(autoplayUnblockedPromptTimerRef.current);
    };
  }, []);

  // Dynamically load YouTube IFrame API script once
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.YT) {
      const existing = document.getElementById('nocturne-yt-api-script');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'nocturne-yt-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
    }
  }, []);

  // Mobile Mid-Stream Autoplay Watchdog: 2500ms mute+play fallback, 2800ms Tap-to-Unmute prompt
  useEffect(() => {
    if (autoplayMuteFallbackTimerRef.current) {
      clearTimeout(autoplayMuteFallbackTimerRef.current);
      autoplayMuteFallbackTimerRef.current = null;
    }
    if (autoplayUnblockedPromptTimerRef.current) {
      clearTimeout(autoplayUnblockedPromptTimerRef.current);
      autoplayUnblockedPromptTimerRef.current = null;
    }

    if (!currentRoom?.id || !isPlaying || !currentTrack?.youtubeId) {
      return;
    }

    if (playerState === 1 || playerState === 3) {
      return;
    }

    autoplayMuteFallbackTimerRef.current = setTimeout(() => {
      const player = ytPlayerInstanceRef.current;
      if (!player || !isPlayingRef.current || !currentRoomIdRef.current) return;
      const liveState =
        typeof player.getPlayerState === 'function' ? player.getPlayerState() : playerStateRef.current;
      if (liveState === 1 || liveState === 3) return;

      const liveTargetSec = Math.max(
        0,
        getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0
      );
      try {
        player.mute?.();
        const cur = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
        if (Math.abs(cur - liveTargetSec) > 0.8) {
          lastProgrammaticSeekAtRef.current = Date.now();
          inFlightSeekRef.current = { target: liveTargetSec, issuedAt: Date.now() };
          player.seekTo?.(liveTargetSec, true);
        }
        player.playVideo?.();
      } catch {}

      updateMediaUi({ isAutoplayMutedFallback: true, showTapToUnmute: true });
      setPlaybackStatus('muted');
    }, 2500);

    autoplayUnblockedPromptTimerRef.current = setTimeout(() => {
      const player = ytPlayerInstanceRef.current;
      if (!player || !isPlayingRef.current || !currentRoomIdRef.current) return;
      const liveState =
        typeof player.getPlayerState === 'function' ? player.getPlayerState() : playerStateRef.current;
      if (liveState === -1 || liveState === 2 || liveState === 5) {
        updateMediaUi({ showTapToUnmute: true });
      }
    }, 2800);

    return () => {
      if (autoplayMuteFallbackTimerRef.current) clearTimeout(autoplayMuteFallbackTimerRef.current);
      if (autoplayUnblockedPromptTimerRef.current) clearTimeout(autoplayUnblockedPromptTimerRef.current);
    };
  }, [currentRoom?.id, isPlaying, currentTrack?.youtubeId, playerState, setPlaybackStatus, updateMediaUi]);

  // Initialize ONE persistent YouTube IFrame Player for the entire app lifetime
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let destroyed = false;

    const setupPlayer = () => {
      if (destroyed) return;
      if (!window.YT || !window.YT.Player) return;

      const activeYtId = currentYoutubeIdRef.current;
      if (!activeYtId || !currentRoomIdRef.current) return;

      const playerContainer = ytContainerRef.current;
      if (!playerContainer) return;

      if (ytPlayerInstanceRef.current || isInitializingPlayerRef.current) return;
      isInitializingPlayerRef.current = true;

      let playerElement = document.getElementById('nocturne-yt-player');
      if (!playerElement) {
        playerElement = document.createElement('div');
        playerElement.id = 'nocturne-yt-player';
        playerElement.className = 'w-full h-full';
        playerContainer.appendChild(playerElement);
      }

      try {
        new window.YT.Player('nocturne-yt-player', {
          height: '100%',
          width: '100%',
          videoId: activeYtId,
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            origin: window.location.origin,
            playsinline: 1,
            enablejsapi: 1,
          },
          events: {
            onReady: (event: any) => {
              if (destroyed) return;
              isInitializingPlayerRef.current = false;
              isPlayerReadyRef.current = true;
              ytPlayerInstanceRef.current = event.target;
              (window as any).__nocturneYtPlayer = event.target;
              (window as any).__NOCTURNE_YT_PLAYER__ = event.target;
              registerYouTubePlayerRef.current(event.target);

              try {
                const iframe = event.target?.getIframe?.();
                if (iframe) {
                  iframe.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
                  iframe.setAttribute('allowfullscreen', 'true');
                }
                if (isMutedRef.current || volumeRef.current === 0) {
                  event.target.mute();
                } else {
                  event.target.unMute();
                  event.target.setVolume(Math.round(volumeRef.current));
                }
                event.target.setPlaybackRate?.(Number(playbackRateRef.current));
                const rates = event.target.getAvailablePlaybackRates?.();
                if (Array.isArray(rates) && rates.length > 0) {
                  updateMediaUi({ availablePlaybackRates: rates.map(Number).filter(Number.isFinite) });
                }
              } catch {}

              const targetIdNow = currentYoutubeIdRef.current;
              if (targetIdNow && currentRoomIdRef.current) {
                loadedYoutubeIdRef.current = targetIdNow;
                trackLoadStartedAtRef.current = Date.now();
                updateMediaUi({ isTrackLoading: true });
                setIsPlaybackAdvancing(false);
                setPlaybackStatus('loading');
                const liveTargetSec = resolveFreshTrackStartSeconds({
                  requestedSeconds: Math.max(
                    0,
                    getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0
                  ),
                  durationSeconds: currentDurationRef.current,
                  isPlaying: isPlayingRef.current,
                });
                lastObservedPlayerTimeRef.current = liveTargetSec;
                if (isPlayingRef.current) {
                  lastProgrammaticSeekAtRef.current = Date.now();
                  inFlightSeekRef.current = { target: liveTargetSec, issuedAt: Date.now() };
                  event.target.loadVideoById({
                    videoId: targetIdNow,
                    startSeconds: liveTargetSec,
                  });
                  try {
                    event.target.playVideo?.();
                  } catch {}
                } else {
                  event.target.cueVideoById({
                    videoId: targetIdNow,
                    startSeconds: liveTargetSec,
                  });
                }
              }
            },
            onStateChange: (event: any) => {
              if (destroyed || !currentRoomIdRef.current) return;
              const state = event.data;
              if (state === window.YT.PlayerState.BUFFERING) {
                wasBufferingRef.current = true;
              }
              playerStateRef.current = state;
              setPlayerState(state);

              const playerDur = event.target.getDuration?.();
              if (playerDur && playerDur > 0) {
                registerYouTubeDurationRef.current(playerDur);
              }

              if (state === window.YT.PlayerState.PLAYING) {
                const player = event.target || ytPlayerInstanceRef.current;
                let isMutedNow = false;
                try {
                  isMutedNow =
                    typeof player?.isMuted === 'function' ? Boolean(player.isMuted()) : false;
                } catch {}
                updateMediaUi({
                  isTrackLoading: false,
                  ytErrorNotice: null,
                  ...(!isMutedNow
                    ? { isAutoplayMutedFallback: false, showTapToUnmute: false }
                    : {}),
                });
                setYouTubePlaybackBlockedRef.current(false);

                const liveCurTime =
                  player && typeof player.getCurrentTime === 'function'
                    ? Number(player.getCurrentTime() || 0)
                    : 0;
                const advancingNow = liveCurTime > 0;
                setIsPlaybackAdvancing(advancingNow);
                setPlaybackStatus(isMutedNow ? 'muted' : advancingNow ? 'playing' : 'loading');

                try {
                  player?.setPlaybackRate?.(Number(playbackRateRef.current));
                  const rates = player?.getAvailablePlaybackRates?.();
                  const liveQuality = player?.getPlaybackQuality?.();
                  const mappedQuality =
                    typeof liveQuality === 'string' && QUALITY_LABELS[liveQuality]
                      ? QUALITY_LABELS[liveQuality]
                      : undefined;
                  if (Array.isArray(rates) && rates.length > 0 || mappedQuality) {
                    updateMediaUi({
                      ...(Array.isArray(rates) && rates.length > 0
                        ? { availablePlaybackRates: rates.map(Number).filter(Number.isFinite) }
                        : {}),
                      ...(mappedQuality ? { activeQualityLabel: mappedQuality } : {}),
                    });
                  }
                } catch {}

                if (getAuthoritativeIsPlayingRef.current()) {
                  isPlayingRef.current = true;
                }
                if (!isPlayingRef.current) {
                  try {
                    player?.pauseVideo?.();
                  } catch {}
                  return;
                }

                if (Date.now() - lastProgrammaticSeekAtRef.current > 1500) {
                  syncYouTubePlaybackStateRef.current(true);
                }

                const targetSeconds = progressSecondsRef.current;
                const currentTime =
                  player && typeof player.getCurrentTime === 'function'
                    ? player.getCurrentTime()
                    : 0;

                if (wasBufferingRef.current) {
                  wasBufferingRef.current = false;
                  if (!isHostRef.current && Date.now() - lastProgrammaticSeekAtRef.current > 400) {
                    const expectedAfterBuffer = getExpectedPlaybackTimeRef.current();
                    if (Math.abs(expectedAfterBuffer - currentTime) > 1.8) {
                      const nowMs = Date.now();
                      lastProgrammaticSeekAtRef.current = nowMs;
                      lastDriftSeekAtRef.current = nowMs;
                      inFlightSeekRef.current = { target: expectedAfterBuffer, issuedAt: nowMs };
                      lastObservedPlayerTimeRef.current = expectedAfterBuffer;
                      softCatchUpRateRef.current = null;
                      try {
                        player?.setPlaybackRate?.(playbackRateRef.current || 1);
                        player?.seekTo?.(expectedAfterBuffer, true);
                      } catch {}
                      return;
                    }
                  }
                }

                const tick = evaluatePlayerTick({
                  playerTime: currentTime,
                  authoritativeTarget: targetSeconds,
                  isHost: isHostRef.current,
                  inFlightSeek: inFlightSeekRef.current,
                  lastProgrammaticSeekAt: lastProgrammaticSeekAtRef.current,
                  lastObservedPlayerTime: lastObservedPlayerTimeRef.current,
                });

                if (tick.clearInFlight) {
                  inFlightSeekRef.current = null;
                }
                lastObservedPlayerTimeRef.current = tick.nextObservedTime;

                if (tick.action === 'promote-native-seek' && typeof tick.seekTarget === 'number') {
                  lastProgrammaticSeekAtRef.current = Date.now();
                  inFlightSeekRef.current = { target: tick.seekTarget, issuedAt: Date.now() };
                  seekToRef.current(currentTime, true);
                } else if (tick.clearInFlight) {
                  const expectedTime = getExpectedPlaybackTimeRef.current();
                  const decision = evaluateMovieDriftStrategy({
                    isPlaying: isPlayingRef.current,
                    playerState: state,
                    expectedTime,
                    actualTime: currentTime,
                    baseRate: playbackRateRef.current || 1,
                    isCatchingUp: softCatchUpRateRef.current !== null,
                    lastDriftSeekAt: lastDriftSeekAtRef.current,
                  });
                  if (decision.action === 'restore-rate' && softCatchUpRateRef.current !== null) {
                    softCatchUpRateRef.current = null;
                    try {
                      player?.setPlaybackRate?.(decision.targetRate);
                    } catch {}
                  } else if (decision.action === 'soft-rate') {
                    softCatchUpRateRef.current = decision.targetRate;
                    try {
                      player?.setPlaybackRate?.(decision.targetRate);
                    } catch {}
                  } else if (
                    decision.action === 'hard-seek' &&
                    typeof decision.seekTarget === 'number'
                  ) {
                    const nowMs = Date.now();
                    lastProgrammaticSeekAtRef.current = nowMs;
                    lastDriftSeekAtRef.current = nowMs;
                    softCatchUpRateRef.current = null;
                    inFlightSeekRef.current = { target: decision.seekTarget, issuedAt: nowMs };
                    try {
                      player?.setPlaybackRate?.(decision.targetRate);
                      player?.seekTo?.(decision.seekTarget, true);
                    } catch {}
                  }
                }
              } else if (state === window.YT.PlayerState.PAUSED) {
                updateMediaUi({ isTrackLoading: false });
                setIsPlaybackAdvancing(false);
                setPlaybackStatus('paused');
                syncYouTubePlaybackStateRef.current(false);
              } else if (state === window.YT.PlayerState.CUED) {
                updateMediaUi({ isTrackLoading: false });
                setIsPlaybackAdvancing(false);
                if (!isPlayingRef.current) setPlaybackStatus('paused');
              } else if (state === window.YT.PlayerState.ENDED) {
                if (!isPlayerReadyRef.current || Date.now() - trackLoadStartedAtRef.current < 1500) {
                  return;
                }
                let targetVideoId = '';
                try {
                  targetVideoId = event?.target?.getVideoData?.()?.video_id || '';
                } catch {}
                if (
                  targetVideoId &&
                  currentYoutubeIdRef.current &&
                  targetVideoId !== currentYoutubeIdRef.current
                ) {
                  return;
                }
                skipTrackRef.current(true, { fromEnded: true });
              }
            },
            onPlaybackQualityChange: (event: any) => {
              const q = event?.data;
              if (typeof q === 'string') {
                updateMediaUi({ activeQualityLabel: QUALITY_LABELS[q] || '' });
              }
            },
            onError: (event: any) => {
              if (!currentRoomIdRef.current) return;
              const code = event.data;
              console.warn('[NOCTURNE YouTube] Playback error code:', code);
              let targetVideoId = '';
              let currentYtState = -1;
              try {
                targetVideoId = event?.target?.getVideoData?.()?.video_id || '';
                currentYtState =
                  typeof event?.target?.getPlayerState === 'function'
                    ? event.target.getPlayerState()
                    : -1;
              } catch {}
              if (
                shouldIgnoreYouTubeError({
                  isPlayerReady: isPlayerReadyRef.current,
                  currentYoutubeId: currentYoutubeIdRef.current || '',
                  targetVideoId,
                  playerState: currentYtState,
                  errorCode: Number(code),
                  msSinceLoadStart: Date.now() - trackLoadStartedAtRef.current,
                })
              ) {
                return;
              }
              setIsPlaybackAdvancing(false);
              setPlaybackStatus('unavailable');
              if (code === 101 || code === 150 || code === 100 || code === 2) {
                updateMediaUi({ isTrackLoading: false, ytErrorNotice: 'Unavailable — Retry or Skip' });
              } else {
                updateMediaUi({
                  isTrackLoading: false,
                  ytErrorNotice: 'Playback unavailable — Retry or Skip',
                });
              }
              const trackKey = currentTrackIdRef.current || currentYoutubeIdRef.current || '';
              if (queueLengthRef.current > 1 && lastAutoSkippedTrackKeyRef.current !== trackKey) {
                lastAutoSkippedTrackKeyRef.current = trackKey;
                if (autoSkipTimeoutRef.current) clearTimeout(autoSkipTimeoutRef.current);
                autoSkipTimeoutRef.current = setTimeout(() => {
                  autoSkipTimeoutRef.current = null;
                  if (playerStateRef.current === 1) {
                    updateMediaUi({ ytErrorNotice: null });
                    return;
                  }
                  skipTrackRef.current(isHostRef.current, { fromEnded: true });
                }, 2600);
              }
            },
          },
        });
      } catch (e) {
        isInitializingPlayerRef.current = false;
        console.error('[NOCTURNE YouTube] Setup error:', e);
      }
    };

    setupPlayer();
    const pollTimer = window.setInterval(() => {
      if (!ytPlayerInstanceRef.current && !isInitializingPlayerRef.current) {
        setupPlayer();
      }
    }, 500);

    return () => {
      destroyed = true;
      isInitializingPlayerRef.current = false;
      isPlayerReadyRef.current = false;
      window.clearInterval(pollTimer);
      if (ytPlayerInstanceRef.current) {
        try {
          ytPlayerInstanceRef.current.destroy();
        } catch {}
        ytPlayerInstanceRef.current = null;
      }
      try {
        delete (window as any).__nocturneYtPlayer;
        delete (window as any).__NOCTURNE_YT_PLAYER__;
      } catch {}
      registerYouTubePlayerRef.current(null);
    };
  }, [setIsPlaybackAdvancing, setPlaybackStatus, updateMediaUi]);

  // Synchronize track changes & room leave/end to YouTube Player without reloading on play/pause or navigation
  useEffect(() => {
    const player = ytPlayerInstanceRef.current;

    if (!currentRoom?.id || !currentTrack?.youtubeId) {
      loadedYoutubeIdRef.current = null;
      if (player) {
        try {
          player.pauseVideo?.();
          player.stopVideo?.();
        } catch {}
      }
      updateMediaUi({
        isTrackLoading: false,
        ytErrorNotice: null,
        showTapToUnmute: false,
        isAutoplayMutedFallback: false,
        bufferedPercent: 0,
      });
      setIsPlaybackAdvancing(false);
      if (!currentRoom?.id || !currentTrack) {
        setPlaybackStatus('idle');
      } else if (currentTrack.audioUrl) {
        setPlaybackStatus(isPlaying ? 'playing' : 'paused');
        setIsPlaybackAdvancing(Boolean(isPlaying));
      }
      return;
    }

    if (!player) return;

    try {
      const targetYtId = currentTrack.youtubeId;
      // Only reload or cue if the track itself has changed
      if (loadedYoutubeIdRef.current !== targetYtId) {
        loadedYoutubeIdRef.current = targetYtId;
        trackLoadStartedAtRef.current = Date.now();
        updateMediaUi({ isTrackLoading: true, ytErrorNotice: null });
        setIsPlaybackAdvancing(false);
        setPlaybackStatus(isPlaying ? 'loading' : 'paused');
        const startSec = resolveFreshTrackStartSeconds({
          requestedSeconds: progressSecondsRef.current || 0,
          durationSeconds: currentTrack.durationSeconds,
          isPlaying,
        });
        lastObservedPlayerTimeRef.current = startSec;
        if (isPlaying) {
          if (typeof player.loadVideoById === 'function') {
            player.loadVideoById({
              videoId: targetYtId,
              startSeconds: startSec,
            });
          }
        } else if (typeof player.cueVideoById === 'function') {
          player.cueVideoById({
            videoId: targetYtId,
            startSeconds: startSec,
          });
        }
      } else {
        // Track is already loaded: only toggle play/pause; do NOT reload video!
        const livePlayerState = player.getPlayerState?.();
        if (isPlaying) {
          if (
            livePlayerState !== window.YT?.PlayerState?.PLAYING &&
            livePlayerState !== window.YT?.PlayerState?.BUFFERING
          ) {
            const curTime = player.getCurrentTime?.() || 0;
            const targetSec = progressSecondsRef.current || 0;
            if (Math.abs(curTime - targetSec) > 2.0 && typeof player.seekTo === 'function') {
              lastProgrammaticSeekAtRef.current = Date.now();
              try {
                player.seekTo(targetSec, true);
              } catch {}
            }
            player.playVideo?.();
          }
        } else if (
          livePlayerState !== window.YT?.PlayerState?.PAUSED &&
          livePlayerState !== window.YT?.PlayerState?.CUED &&
          livePlayerState !== window.YT?.PlayerState?.ENDED
        ) {
          player.pauseVideo?.();
        }
      }
    } catch (e) {
      console.warn('[NOCTURNE YouTube] Track switch error:', e);
    }
  }, [currentRoom?.id, currentTrack, isPlaying, setIsPlaybackAdvancing, setPlaybackStatus, updateMediaUi]);

  // Periodic playhead tracking & soft rate catch-up drift compensation (runs every 1.5s only while PLAYING)
  useEffect(() => {
    if (!currentRoom?.id || !isPlaying) {
      softCatchUpRateRef.current = null;
      return;
    }

    const interval = setInterval(() => {
      try {
        const player = ytPlayerInstanceRef.current;
        if (!player || !currentRoomIdRef.current) return;
        if (!isPlayingRef.current || !isPlaying) return;
        const liveState = player.getPlayerState?.();
        // NEVER run drift correction or seekTo while buffering (3) or paused (2)
        if (liveState !== window.YT?.PlayerState?.PLAYING) return;

        const curTime = player.getCurrentTime?.();
        if (typeof curTime !== 'number' || !isFinite(curTime)) return;
        const prevObserved = lastObservedPlayerTimeRef.current;
        const isAdvancing = curTime > 0 || curTime > prevObserved;
        const isMutedNow =
          typeof player.isMuted === 'function' ? Boolean(player.isMuted()) : false;
        setIsPlaybackAdvancing(isAdvancing);
        if (isAdvancing) {
          updateMediaUi({ isTrackLoading: false });
          setPlaybackStatus(isMutedNow ? 'muted' : 'playing');
        } else if (isMutedNow) {
          updateMediaUi({ isTrackLoading: false });
          setPlaybackStatus('muted');
        }

        const targetSeconds = progressSecondsRef.current;
        const tick = evaluatePlayerTick({
          playerTime: curTime,
          authoritativeTarget: targetSeconds,
          isHost: isHostRef.current,
          inFlightSeek: inFlightSeekRef.current,
          lastProgrammaticSeekAt: lastProgrammaticSeekAtRef.current,
          lastObservedPlayerTime: lastObservedPlayerTimeRef.current,
        });

        if (tick.clearInFlight) {
          inFlightSeekRef.current = null;
        }
        lastObservedPlayerTimeRef.current = tick.nextObservedTime;

        if (tick.action === 'promote-native-seek' && typeof tick.seekTarget === 'number') {
          lastProgrammaticSeekAtRef.current = Date.now();
          inFlightSeekRef.current = { target: tick.seekTarget, issuedAt: Date.now() };
          seekToRef.current(curTime, true);
          return;
        }

        if ((tick.action === 'none' && !tick.clearInFlight) || isSeekingDueToSyncRef.current) return;

        const baseRate = playbackRateRef.current || 1;
        const expectedTime = getExpectedPlaybackTimeRef.current();
        const decision = evaluateMovieDriftStrategy({
          isPlaying: isPlayingRef.current,
          playerState: liveState,
          expectedTime,
          actualTime: curTime,
          baseRate,
          isCatchingUp: softCatchUpRateRef.current !== null,
          lastDriftSeekAt: lastDriftSeekAtRef.current,
        });

        if (decision.action === 'restore-rate') {
          if (softCatchUpRateRef.current !== null) {
            softCatchUpRateRef.current = null;
            player.setPlaybackRate?.(decision.targetRate);
          }
          return;
        }

        if (decision.action === 'soft-rate') {
          if (softCatchUpRateRef.current !== decision.targetRate) {
            softCatchUpRateRef.current = decision.targetRate;
            player.setPlaybackRate?.(decision.targetRate);
          }
          return;
        }

        if (decision.action === 'hard-seek' && typeof decision.seekTarget === 'number') {
          const nowMs = Date.now();
          isSeekingDueToSyncRef.current = true;
          lastProgrammaticSeekAtRef.current = nowMs;
          lastDriftSeekAtRef.current = nowMs;
          softCatchUpRateRef.current = null;
          inFlightSeekRef.current = { target: decision.seekTarget, issuedAt: nowMs };
          updateMediaUi({ isSyncingDrift: true });
          player.setPlaybackRate?.(decision.targetRate);
          if (typeof player.seekTo === 'function') {
            player.seekTo(decision.seekTarget, true);
          }
          setTimeout(() => {
            isSeekingDueToSyncRef.current = false;
            updateMediaUi({ isSyncingDrift: false });
          }, 800);
        }
      } catch {}
    }, 1500);

    return () => clearInterval(interval);
  }, [currentRoom?.id, isPlaying, setIsPlaybackAdvancing, setPlaybackStatus, updateMediaUi]);

  // Sample buffered range fraction cleanly while playing
  useEffect(() => {
    if (!currentRoom?.id || !currentTrack?.youtubeId) {
      updateMediaUi({ bufferedPercent: 0 });
      return;
    }
    const timer = setInterval(() => {
      const player = ytPlayerInstanceRef.current;
      if (player && typeof player.getVideoLoadedFraction === 'function') {
        try {
          const frac = player.getVideoLoadedFraction();
          if (typeof frac === 'number' && Number.isFinite(frac)) {
            updateMediaUi({ bufferedPercent: Math.max(0, Math.min(100, frac * 100)) });
          }
        } catch {}
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [currentRoom?.id, currentTrack?.youtubeId, updateMediaUi]);

  // Synchronize playbackRate to live YouTube player
  useEffect(() => {
    softCatchUpRateRef.current = null;
    const player =
      ytPlayerInstanceRef.current ||
      (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
    if (!player) return;
    try {
      player.setPlaybackRate?.(Number(playbackRate));
    } catch {}
  }, [playbackRate]);

  // Synchronize volume and mute states
  useEffect(() => {
    const player =
      ytPlayerInstanceRef.current ||
      (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
    if (!player) return;
    try {
      if (isMuted || volume === 0) {
        player.mute?.();
      } else {
        player.unMute?.();
        player.setVolume?.(Math.round(volume));
        updateMediaUi({ isAutoplayMutedFallback: false, showTapToUnmute: false });
      }
    } catch {}
  }, [volume, isMuted, updateMediaUi]);

  // Mobile tab-return audio recovery: on visible, seek to live playhead, unmute & resume
  useEffect(() => {
    let hiddenAt: number | null = null;
    let hiddenProgress = 0;

    const handleVisibilityChange = () => {
      const player =
        ytPlayerInstanceRef.current ||
        (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        hiddenProgress =
          (player && typeof player.getCurrentTime === 'function'
            ? player.getCurrentTime()
            : progressSecondsRef.current) || 0;
      } else if (document.visibilityState === 'visible') {
        if (player && isPlayingRef.current && currentRoomIdRef.current) {
          try {
            const rate = playbackRateRef.current || 1;
            const livePlayerTime =
              typeof player.getCurrentTime === 'function'
                ? player.getCurrentTime()
                : progressSecondsRef.current;
            let targetSec = getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0;
            if (isHostRef.current && hiddenAt && Date.now() - hiddenAt > 300) {
              const elapsedSec = ((Date.now() - hiddenAt) / 1000) * rate;
              targetSec = Math.min(
                durationSecondsRef.current > 0 ? durationSecondsRef.current : Infinity,
                hiddenProgress + elapsedSec
              );
              seekToRef.current(Math.floor(targetSec), true);
            }
            if (typeof livePlayerTime === 'number' && Math.abs(livePlayerTime - targetSec) > 1.8) {
              const nowMs = Date.now();
              lastProgrammaticSeekAtRef.current = nowMs;
              lastDriftSeekAtRef.current = nowMs;
              inFlightSeekRef.current = { target: targetSec, issuedAt: nowMs };
              player.seekTo?.(targetSec, true);
            }
            if (!isMutedRef.current && volumeRef.current > 0) {
              player.unMute?.();
              player.setVolume?.(Math.round(volumeRef.current || 80));
            }
            player.playVideo?.();
          } catch {}

          hiddenAt = null;

          setTimeout(() => {
            try {
              if (
                currentRoomIdRef.current &&
                (player.isMuted?.() ||
                  player.getPlayerState?.() !== window.YT?.PlayerState?.PLAYING)
              ) {
                updateMediaUi({ showTapToUnmute: true });
              }
            } catch {}
          }, 400);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleVisibilityChange);
    };
  }, [updateMediaUi]);

  const fsProgressPercent =
    durationSeconds > 0
      ? Math.min(100, Math.max(0, (progressSeconds / durationSeconds) * 100))
      : 0;
  const fsAvailableRates = ([0.5, 0.75, 1, 1.25, 1.5, 2] as const).filter(
    (r) => !mediaUiState.availablePlaybackRates?.length || mediaUiState.availablePlaybackRates.includes(r)
  );

  const handleFsScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isHost || durationSeconds <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = Math.round(ratio * durationSeconds);
    notifyHostProgrammaticSeek(targetSec);
    seekTo(targetSec, true);
  };

  return (
    <div
      ref={hostWrapperRef}
      style={OFFSCREEN_STYLE}
      aria-hidden={!videoSlot.element || !currentTrack?.youtubeId}
      className="overflow-hidden bg-black select-none"
    >
      <div ref={ytContainerRef} className="w-full h-full">
        <div id="nocturne-yt-player" className="w-full h-full" />
      </div>
      {/* Pointer-Shield Overlay: prevents breaking synchronization via native YouTube controls */}
      <div className="absolute inset-0 z-20 pointer-events-auto bg-transparent" />

      {/* Fullscreen HUD (owned inside wrapper so both native RequestFullscreen & CSS fallback stay interactive) */}
      {isVideoFullscreen && (
        <>
          {/* Always-visible, always-tappable Exit Fullscreen button (never auto-hides behind iframe) */}
          <button
            type="button"
            onClick={exitFullscreen}
            aria-label="Exit fullscreen"
            className="absolute top-[max(12px,env(safe-area-inset-top))] right-[max(12px,env(safe-area-inset-right))] z-[9999] pointer-events-auto w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-black/65 hover:bg-black/80 text-white border border-white/20 backdrop-blur-md flex items-center justify-center shadow-xl active:scale-95 transition-transform"
          >
            <Minimize2 className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Tap to Unmute pill inside fullscreen */}
          {(youtubePlaybackBlocked || mediaUiState.showTapToUnmute || mediaUiState.isAutoplayMutedFallback) && (
            <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-[9998] pointer-events-auto">
              <button
                type="button"
                onClick={unmuteAndSyncYouTube}
                className="px-4 py-2 rounded-full bg-[#E8E8E6] text-[#0A0A0B] text-xs font-semibold shadow-xl inline-flex items-center gap-2 active:scale-95 transition-transform"
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tap to Unmute</span>
              </button>
            </div>
          )}

          {/* Slim non-blocking bottom fullscreen control bar */}
          <div className="absolute inset-x-0 bottom-0 z-[9998] pointer-events-auto bg-gradient-to-t from-black/90 via-black/60 to-transparent pt-8 pb-[max(12px,env(safe-area-inset-bottom))] pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] flex flex-col gap-2">
            {/* Scrubber Row */}
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] tabular-nums text-white/80 w-10 shrink-0">
                {formatTime(progressSeconds)}
              </span>
              <div
                role="slider"
                tabIndex={isHost ? 0 : -1}
                aria-label="Seek playback"
                aria-valuemin={0}
                aria-valuemax={Math.max(0, Math.round(durationSeconds || 0))}
                aria-valuenow={Math.round(progressSeconds)}
                onPointerDown={handleFsScrub}
                className={`flex-1 h-9 flex items-center touch-none ${isHost ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <div className="w-full h-[3px] rounded-full bg-white/25 overflow-hidden relative">
                  <div
                    className="h-full rounded-full bg-[#E55343]"
                    style={{ width: `${fsProgressPercent}%` }}
                  />
                </div>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-white/80 w-10 text-right shrink-0">
                {formatTime(durationSeconds)}
              </span>
            </div>

            {/* Bottom Controls Row: Play/Pause + Horizontal Speed Pill + Exit */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isHost) togglePlay();
                  }}
                  disabled={!isHost}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#E8E8E6] text-[#0A0A0B] flex items-center justify-center shadow-lg active:scale-95 transition-transform disabled:opacity-45"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current translate-x-0.5" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2 min-w-0">
                {canChangeSpeed ? (
                  isFsSpeedOpen ? (
                    <div className="rounded-full overflow-x-auto no-scrollbar flex items-center gap-1 p-1 bg-black/65 border border-white/20 backdrop-blur-md max-w-[60vw]">
                      {fsAvailableRates.map((rateOption) => {
                        const isSelected = playbackRate === rateOption;
                        return (
                          <button
                            key={rateOption}
                            type="button"
                            onClick={() => {
                              setPlaybackRate(Number(rateOption));
                              setIsFsSpeedOpen(false);
                            }}
                            className={`min-h-[32px] h-8 px-2.5 rounded-full text-xs font-mono tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#E8E8E6] text-[#0A0A0B] font-semibold'
                                : 'text-white/80 hover:text-white'
                            }`}
                          >
                            {rateOption}×
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setIsFsSpeedOpen(false)}
                        aria-label="Close speed selector"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsFsSpeedOpen(true)}
                      aria-label="Playback speed"
                      className="min-w-[48px] min-h-[36px] h-9 px-3 rounded-full bg-white/15 border border-white/20 text-xs font-mono tabular-nums text-white inline-flex items-center justify-center active:scale-95 transition-transform"
                    >
                      {playbackRate}×
                    </button>
                  )
                ) : (
                  <span className="min-w-[42px] px-2 text-xs font-mono tabular-nums text-white/75 text-center">
                    {playbackRate}×
                  </span>
                )}

                <button
                  type="button"
                  onClick={exitFullscreen}
                  aria-label="Exit fullscreen bar button"
                  className="min-h-[36px] h-9 px-3 rounded-full bg-white/15 border border-white/20 text-xs font-medium text-white inline-flex items-center gap-1.5 active:scale-95 transition-transform shrink-0"
                >
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exit</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
