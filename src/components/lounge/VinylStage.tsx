import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import { useLounge } from '@/context/LoungeContext';
import { useMediaSession } from '@/hooks/useMediaSession';
import { ArtworkRenderer } from '@/components/artwork';
import { ExpressiveEmoji, EXPRESSIVE_REACTIONS } from '@/components/ui/ExpressiveEmoji';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { PlayingEqualizer } from '@/components/shared/PlayingEqualizer';
import { STARTER_TAPES, sampleFreshRoomQueue } from '@/data/starterTapes';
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
import {
  MOOD_ATMOSPHERES,
  MoodAtmosphereId,
  VALID_MOOD_IDS,
  createRainAmbienceController,
  resolveMoodAtmosphere,
} from '@/lib/moodAtmospheres';
import {
  Heart,
  Maximize2,
  Minimize2,
  Tv,
  Image as ImageIcon,
  SkipForward,
  SkipBack,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Volume1,
  Radio,
  AlertCircle,
  CloudRain,
  Timer,
  EyeOff,
  Eye,
  Sparkles,
  Sticker,
  MessageSquare,
  MessageSquareOff,
  RotateCcw,
  ChevronDown,
  Check,
  Disc3,
  Plus,
} from 'lucide-react';

const FS_CHAT_OVERLAY_KEY = 'nocturne_fs_chat_overlay_v1';

export interface VinylStageProps {
  activeMood?: MoodAtmosphereId | null;
  onMoodChange?: (mood: MoodAtmosphereId | null) => void;
  isFocusChatHidden?: boolean;
  onToggleFocusChat?: () => void;
  isRainOn?: boolean;
  onToggleRain?: () => void;
  viewMode?: 'video' | 'artwork';
  onViewModeChange?: (mode: 'video' | 'artwork') => void;
  isMobileSheetOpen?: boolean;
}

export const VinylStage: React.FC<VinylStageProps> = ({
  activeMood,
  onMoodChange,
  isFocusChatHidden = false,
  onToggleFocusChat,
  isRainOn: externalRainOn,
  onToggleRain: externalToggleRain,
  viewMode: controlledViewMode,
  onViewModeChange,
  isMobileSheetOpen = false,
}) => {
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
    youtubePlaybackBlocked,
    audioPlaybackBlocked,
    togglePlay,
    seekTo,
    seekByDelta,
    skipTrack,
    previousTrack,
    isQueueFinished,
    restartQueue,
    volume,
    setVolume,
    isMuted,
    toggleMute,
    clientId,
    clientName,
    isHost: contextIsHost,
    canControlPlayback: contextCanControlPlayback,
    getExpectedPlaybackTime,
    getAuthoritativeIsPlaying,
    registerYouTubePlayer,
    registerYouTubeDuration,
    syncYouTubePlaybackState,
    setYouTubePlaybackBlocked,
    triggerReaction,
    activeVibePill,
    sleeveStickers,
    sendSleeveSticker,
    clearSleeveStickers,
    isCurrentTrackLiked,
    toggleLikeCurrentTrack,
    chatMessages,
    addTrackToQueue,
    addTracksBatch,
  } = useLounge();

  // Role check: Host or Admin/Co-Host vs Member
  const isHost = Boolean(
    contextIsHost ||
    contextCanControlPlayback ||
    (currentRoom?.host?.id && (currentRoom.host.id === clientId || currentRoom.host.name === clientName))
  );

  // View mode: default to 'artwork'
  const [internalViewMode, setInternalViewMode] = useState<'video' | 'artwork'>('artwork');
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = (nextMode: 'video' | 'artwork') => {
    if (onViewModeChange) onViewModeChange(nextMode);
    else setInternalViewMode(nextMode);
  };
  const isVideoVisible = Boolean(currentTrack?.youtubeId && viewMode === 'video');
  const [likeBurst, setLikeBurst] = useState(false);
  const [likeToast, setLikeToast] = useState<string | null>(null);
  const likeToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [ytErrorNotice, setYtErrorNotice] = useState<string | null>(null);
  const [showTapToUnmute, setShowTapToUnmute] = useState(false);
  const [playerState, setPlayerState] = useState<number>(-1);
  const [isAutoplayMutedFallback, setIsAutoplayMutedFallback] = useState(false);
  const playerStateRef = useRef<number>(-1);
  const autoplayMuteFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoplayUnblockedPromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [preferredQuality, setPreferredQuality] = useState<'default' | 'hd1080' | 'hd720' | 'large' | 'medium'>('default');
  const [activeQualityLabel, setActiveQualityLabel] = useState<string>('Auto');
  const [localMoodOverride, setLocalMoodOverride] = useState<MoodAtmosphereId | null>(null);
  const [isFsChatOverlayEnabled, setIsFsChatOverlayEnabled] = useState<boolean>(true);
  const [fsOverlayMessages, setFsOverlayMessages] = useState<
    Array<{ id: string; initial: string; text: string; fading: boolean }>
  >([]);
  const seenFsMessageIdsRef = useRef<Set<string>>(new Set());
  const fsMessageTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const autoSkipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoSkippedTrackKeyRef = useRef<string | null>(null);
  const [localRainOn, setLocalRainOn] = useState(false);
  const isRainOn = externalRainOn !== undefined ? externalRainOn : localRainOn;
  const rainControllerRef = useRef<ReturnType<typeof createRainAmbienceController> | null>(null);
  const [pomodoroPhase, setPomodoroPhase] = useState<'focus' | 'break'>('focus');
  const [pomodoroSecondsLeft, setPomodoroSecondsLeft] = useState(25 * 60);
  const [isPomodoroRunning, setIsPomodoroRunning] = useState(false);
  const [stageReactionBursts, setStageReactionBursts] = useState<Array<{ id: string; emoji: string; offset: number }>>([]);
  const [hoverScrubPercent, setHoverScrubPercent] = useState<number | null>(null);
  const [bufferedPercent, setBufferedPercent] = useState<number>(0);
  const [playDetentFlash, setPlayDetentFlash] = useState(false);
  const [skipKick, setSkipKick] = useState<{ dir: 'back' | 'fwd'; key: number } | null>(null);
  const playDetentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipKickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isStickerMenuOpen, setIsStickerMenuOpen] = useState(false);
  const [isMoodMenuOpen, setIsMoodMenuOpen] = useState(false);
  const moodMenuRef = useRef<HTMLDivElement | null>(null);
  const [partyHeartTick, setPartyHeartTick] = useState(0);
  const [partyHeartPulsing, setPartyHeartPulsing] = useState(false);
  const partyHeartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [vinylScrubDelta, setVinylScrubDelta] = useState<number | null>(null);
  const vinylDiscRef = useRef<HTMLDivElement | null>(null);
  const vinylAngleRef = useRef<number>(0);
  const vinylVelocityRef = useRef<number>(0);
  const vinylDragRef = useRef<{ active: boolean; startX: number; baseAngle: number; baseSec: number; deltaSec: number }>({
    active: false,
    startX: 0,
    baseAngle: 0,
    baseSec: 0,
    deltaSec: 0,
  });

  const effectiveMoodId = activeMood !== undefined ? activeMood : localMoodOverride;
  const resolvedMood = effectiveMoodId
    ? MOOD_ATMOSPHERES[effectiveMoodId]
    : resolveMoodAtmosphere(currentRoom?.vibeTag || currentRoom?.slug || currentRoom?.title);

  // Stop Web Audio rain ambience cleanly if leaving Sad mood or unmounting
  useEffect(() => {
    if (externalRainOn !== undefined) return;
    if (resolvedMood?.id !== 'Sad' && localRainOn) {
      rainControllerRef.current?.stop();
      setLocalRainOn(false);
    }
  }, [resolvedMood?.id, localRainOn, externalRainOn]);

  useEffect(() => {
    return () => {
      rainControllerRef.current?.dispose();
      rainControllerRef.current = null;
      if (partyHeartTimerRef.current) clearTimeout(partyHeartTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isMoodMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (moodMenuRef.current && !moodMenuRef.current.contains(event.target as Node)) {
        setIsMoodMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMoodMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMoodMenuOpen]);

  // Study Pomodoro timer (25:00 Focus / 05:00 Break)
  useEffect(() => {
    if (!isPomodoroRunning) return;
    const timer = setInterval(() => {
      setPomodoroSecondsLeft((prev) => {
        if (prev <= 1) {
          const nextPhase = pomodoroPhase === 'focus' ? 'break' : 'focus';
          setPomodoroPhase(nextPhase);
          return nextPhase === 'focus' ? 25 * 60 : 5 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isPomodoroRunning, pomodoroPhase]);

  const handleToggleRainAmbience = () => {
    if (externalToggleRain) {
      externalToggleRain();
      return;
    }
    if (typeof window === 'undefined') return;
    if (!rainControllerRef.current) {
      rainControllerRef.current = createRainAmbienceController();
    }
    if (localRainOn) {
      rainControllerRef.current.stop();
      setLocalRainOn(false);
    } else {
      rainControllerRef.current.start();
      setLocalRainOn(true);
    }
  };

  const handlePartyReaction = (emoji: string) => {
    if (emoji === '❤️') {
      setPartyHeartTick((t) => t + 1);
      setPartyHeartPulsing(true);
      if (partyHeartTimerRef.current) clearTimeout(partyHeartTimerRef.current);
      partyHeartTimerRef.current = setTimeout(() => setPartyHeartPulsing(false), 440);
    }
    const burstId = `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const offset = Math.floor(Math.random() * 68) - 10;
    setStageReactionBursts((prev) => [...prev.slice(-8), { id: burstId, emoji, offset }]);
    setTimeout(() => {
      setStageReactionBursts((prev) => prev.filter((item) => item.id !== burstId));
    }, 1200);
    triggerReaction(emoji);
  };

  // Expose test & automation hooks on window
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__nocturneSeekTo = (sec: number) => seekTo(sec, true);
      (window as any).__nocturneTogglePlay = () => togglePlay();
      (window as any).__nocturneSkipTrack = () => skipTrack(true);
      (window as any).__nocturnePlay = () => {
        if (!isPlayingRef.current) togglePlay();
        try { ytPlayerInstanceRef.current?.playVideo?.(); } catch {}
      };
      (window as any).__nocturnePause = () => {
        if (isPlayingRef.current) togglePlay();
        try { ytPlayerInstanceRef.current?.pauseVideo?.(); } catch {}
      };
      (window as any).__nocturneIsPlaying = () => isPlayingRef.current;
    }
  }, [seekTo, togglePlay, skipTrack]);

  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ytPlayerInstanceRef = useRef<any>(null);
  const isInitializingPlayerRef = useRef(false);
  const loadedYoutubeIdRef = useRef<string | null>(null);
  const isSeekingDueToSyncRef = useRef(false);
  const isScriptLoadedRef = useRef(false);
  // Track programmatic seek timestamps to suppress BUFFERING→PLAYING re-broadcasts
  const lastProgrammaticSeekAtRef = useRef(0);
  const lastDriftSeekAtRef = useRef(0);
  const softCatchUpRateRef = useRef<number | null>(null);
  // Track last observed player timestamp to detect native YouTube iframe seeks (arrow keys / scrubber)
  const lastObservedPlayerTimeRef = useRef(0);
  // Track active in-flight programmatic seek target so rapid ±10s clicks accumulate & never fight drift
  const inFlightSeekRef = useRef<InFlightSeek | null>(null);
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);
  const scrubPreviewRef = useRef<number | null>(null);
  const isScrubbingRef = useRef(false);
  const [scrubPreviewSeconds, setScrubPreviewSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (!lastSeekSignal) return;
    inFlightSeekRef.current = { target: lastSeekSignal.target, issuedAt: lastSeekSignal.issuedAt };
    lastObservedPlayerTimeRef.current = lastSeekSignal.target;
    lastProgrammaticSeekAtRef.current = lastSeekSignal.issuedAt;
    lastDriftSeekAtRef.current = lastSeekSignal.issuedAt;
  }, [lastSeekSignal]);

  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;
  const seekToRef = useRef(seekTo);
  seekToRef.current = seekTo;
  const seekByDeltaRef = useRef(seekByDelta);
  seekByDeltaRef.current = seekByDelta;
  const wasBufferingRef = useRef(false);
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const preferredQualityRef = useRef(preferredQuality);
  preferredQualityRef.current = preferredQuality;

  const skipTrackRef = useRef(skipTrack);
  skipTrackRef.current = skipTrack;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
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
  const currentYoutubeIdRef = useRef<string | undefined>(currentTrack?.youtubeId);
  currentYoutubeIdRef.current = currentTrack?.youtubeId;
  const currentTrackIdRef = useRef<string | undefined>(currentTrack?.id);
  currentTrackIdRef.current = currentTrack?.id;
  const currentDurationRef = useRef<number | null>(currentTrack?.durationSeconds ?? null);
  currentDurationRef.current = currentTrack?.durationSeconds ?? null;
  const queueLengthRef = useRef<number>(queue.length);
  queueLengthRef.current = queue.length;
  const isPlayerReadyRef = useRef(false);
  const trackLoadStartedAtRef = useRef<number>(0);
  const [isTrackLoading, setIsTrackLoading] = useState(false);
  const progressSecondsRef = useRef(progressSeconds);
  progressSecondsRef.current = progressSeconds;
  const getExpectedPlaybackTimeRef = useRef(getExpectedPlaybackTime);
  getExpectedPlaybackTimeRef.current = getExpectedPlaybackTime;
  const getAuthoritativeIsPlayingRef = useRef(getAuthoritativeIsPlaying);
  getAuthoritativeIsPlayingRef.current = getAuthoritativeIsPlaying;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(FS_CHAT_OVERLAY_KEY);
      if (saved === 'false') {
        setIsFsChatOverlayEnabled(false);
      }
    } catch {}
  }, []);

  const toggleFsChatOverlay = useCallback(() => {
    setIsFsChatOverlayEnabled((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(FS_CHAT_OVERLAY_KEY, next ? 'true' : 'false');
        } catch {}
      }
      if (!next) {
        setFsOverlayMessages([]);
      }
      return next;
    });
  }, []);

  // Initialize seen chat IDs when entering fullscreen so only newly arriving messages surface
  useEffect(() => {
    if (!isFullscreen) {
      setFsOverlayMessages([]);
      for (const t of fsMessageTimersRef.current) clearTimeout(t);
      fsMessageTimersRef.current = [];
      return;
    }
    seenFsMessageIdsRef.current = new Set(chatMessages.map((m) => m.id));
  }, [isFullscreen]);

  // Surface newly arriving user chat messages as boxless translucent lines in fullscreen
  useEffect(() => {
    if (!isFullscreen || !isFsChatOverlayEnabled) return;
    const fresh = chatMessages.filter((msg) => {
      if (!msg?.id || seenFsMessageIdsRef.current.has(msg.id)) return false;
      seenFsMessageIdsRef.current.add(msg.id);
      if (
        msg.isSystem ||
        msg.text.startsWith('🎵') ||
        msg.text.startsWith('Queued ') ||
        msg.text.includes('felt:') ||
        msg.text.startsWith('Shared audio')
      ) {
        return false;
      }
      return true;
    });

    if (fresh.length === 0) return;

    const entries = fresh.slice(-3).map((msg) => ({
      id: msg.id,
      initial: (msg.user?.name || (msg as any).userName || 'L').trim().charAt(0).toUpperCase() || 'L',
      text: msg.text,
      fading: false,
    }));

    setFsOverlayMessages((prev) => [...prev, ...entries].slice(-3));

    for (const entry of entries) {
      const fadeTimer = setTimeout(() => {
        setFsOverlayMessages((prev) =>
          prev.map((item) => (item.id === entry.id ? { ...item, fading: true } : item))
        );
      }, 4000);
      const removeTimer = setTimeout(() => {
        setFsOverlayMessages((prev) => prev.filter((item) => item.id !== entry.id));
      }, 4500);
      fsMessageTimersRef.current.push(fadeTimer, removeTimer);
    }
  }, [chatMessages, isFullscreen, isFsChatOverlayEnabled]);

  useEffect(() => {
    if (autoSkipTimeoutRef.current) {
      clearTimeout(autoSkipTimeoutRef.current);
      autoSkipTimeoutRef.current = null;
    }
    lastAutoSkippedTrackKeyRef.current = null;
  }, [currentTrack?.id, currentTrack?.youtubeId]);

  useEffect(() => {
    return () => {
      if (autoSkipTimeoutRef.current) {
        clearTimeout(autoSkipTimeoutRef.current);
        autoSkipTimeoutRef.current = null;
      }
      if (autoplayMuteFallbackTimerRef.current) {
        clearTimeout(autoplayMuteFallbackTimerRef.current);
        autoplayMuteFallbackTimerRef.current = null;
      }
      if (autoplayUnblockedPromptTimerRef.current) {
        clearTimeout(autoplayUnblockedPromptTimerRef.current);
        autoplayUnblockedPromptTimerRef.current = null;
      }
      for (const t of fsMessageTimersRef.current) clearTimeout(t);
      fsMessageTimersRef.current = [];
    };
  }, []);

  // Mobile Mid-Stream Autoplay Watchdog: 900ms mute+play fallback, 1400ms Tap-to-Unmute prompt
  useEffect(() => {
    if (autoplayMuteFallbackTimerRef.current) {
      clearTimeout(autoplayMuteFallbackTimerRef.current);
      autoplayMuteFallbackTimerRef.current = null;
    }
    if (autoplayUnblockedPromptTimerRef.current) {
      clearTimeout(autoplayUnblockedPromptTimerRef.current);
      autoplayUnblockedPromptTimerRef.current = null;
    }

    if (!isPlaying || !currentTrack?.youtubeId) {
      return;
    }

    if (playerState === 1 || playerState === 3) {
      return;
    }

    autoplayMuteFallbackTimerRef.current = setTimeout(() => {
      const player = ytPlayerInstanceRef.current;
      if (!player || !isPlayingRef.current) return;
      const liveState = typeof player.getPlayerState === 'function' ? player.getPlayerState() : playerStateRef.current;
      if (liveState === 1 || liveState === 3) return;

      const liveTargetSec = Math.max(0, getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0);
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

      setIsAutoplayMutedFallback(true);
      setShowTapToUnmute(true);
      setPlaybackStatus('muted');
    }, 2500);

    autoplayUnblockedPromptTimerRef.current = setTimeout(() => {
      const player = ytPlayerInstanceRef.current;
      if (!player || !isPlayingRef.current) return;
      const liveState = typeof player.getPlayerState === 'function' ? player.getPlayerState() : playerStateRef.current;
      if (liveState === -1 || liveState === 2 || liveState === 5) {
        setShowTapToUnmute(true);
      }
    }, 2800);

    return () => {
      if (autoplayMuteFallbackTimerRef.current) {
        clearTimeout(autoplayMuteFallbackTimerRef.current);
        autoplayMuteFallbackTimerRef.current = null;
      }
      if (autoplayUnblockedPromptTimerRef.current) {
        clearTimeout(autoplayUnblockedPromptTimerRef.current);
        autoplayUnblockedPromptTimerRef.current = null;
      }
    };
  }, [isPlaying, currentTrack?.youtubeId, playerState]);

  const displayedProgressSeconds = scrubPreviewSeconds !== null ? scrubPreviewSeconds : progressSeconds;
  const progressPercent =
    durationSeconds > 0
      ? Math.min(100, Math.max(0, (displayedProgressSeconds / durationSeconds) * 100))
      : 0;

  const commitSeekSeconds = useCallback(
    (targetSeconds: number) => {
      const clamped = Math.max(
        0,
        Math.min(durationSeconds > 0 ? durationSeconds : Infinity, Math.round(targetSeconds))
      );
      const nowMs = Date.now();
      isSeekingDueToSyncRef.current = true;
      lastProgrammaticSeekAtRef.current = nowMs;
      lastDriftSeekAtRef.current = nowMs;
      lastObservedPlayerTimeRef.current = clamped;
      softCatchUpRateRef.current = null;
      inFlightSeekRef.current = { target: clamped, issuedAt: nowMs };
      seekToRef.current(clamped, true);
      setTimeout(() => {
        isSeekingDueToSyncRef.current = false;
      }, 1500);
    },
    [durationSeconds]
  );

  const handleDeltaSeek = useCallback(
    (deltaSeconds: number) => {
      if (!isHost) return;
      const player = ytPlayerInstanceRef.current;
      const pState = player && typeof player.getPlayerState === 'function' ? player.getPlayerState() : -1;
      const rawCur = player && typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : undefined;
      const liveBase =
        typeof rawCur === 'number' && isFinite(rawCur) && (rawCur > 0 || pState === 1 || pState === 2)
          ? rawCur
          : progressSecondsRef.current;

      const { target, nextInFlightSeek } = computeAccumulatedSeekTarget({
        deltaSeconds,
        playerCurrentTime: liveBase,
        progressSeconds: progressSecondsRef.current,
        durationSeconds,
        inFlightSeek: inFlightSeekRef.current,
      });

      inFlightSeekRef.current = nextInFlightSeek;
      lastProgrammaticSeekAtRef.current = nextInFlightSeek.issuedAt;
      lastDriftSeekAtRef.current = nextInFlightSeek.issuedAt;
      lastObservedPlayerTimeRef.current = target;
      softCatchUpRateRef.current = null;
      seekByDeltaRef.current(deltaSeconds);
      setSkipKick((prev) => ({ dir: deltaSeconds < 0 ? 'back' : 'fwd', key: (prev?.key || 0) + 1 }));
      if (skipKickTimerRef.current) clearTimeout(skipKickTimerRef.current);
      skipKickTimerRef.current = setTimeout(() => setSkipKick(null), 260);
    },
    [isHost, durationSeconds]
  );

  const calcScrubSeconds = useCallback(
    (clientX: number, rect: DOMRect) => {
      if (rect.width <= 0 || durationSeconds <= 0) return 0;
      const clickX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      return Math.round((clickX / rect.width) * durationSeconds);
    },
    [durationSeconds]
  );

  // Scrubber drag handler with local preview & pointer-up debounced seek commit
  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isHost || durationSeconds <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const initialSec = calcScrubSeconds(e.clientX, rect);
    isScrubbingRef.current = true;
    scrubPreviewRef.current = initialSec;
    setScrubPreviewSeconds(initialSec);

    const handlePointerMove = (moveEvt: PointerEvent) => {
      if (!isScrubbingRef.current || !scrubberTrackRef.current) return;
      const nextRect = scrubberTrackRef.current.getBoundingClientRect();
      const previewSec = calcScrubSeconds(moveEvt.clientX, nextRect);
      scrubPreviewRef.current = previewSec;
      setScrubPreviewSeconds(previewSec);
    };

    const finishScrub = (endEvt?: PointerEvent) => {
      if (!isScrubbingRef.current) return;
      isScrubbingRef.current = false;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishScrub);
      window.removeEventListener('pointercancel', finishScrub);
      const finalSec =
        endEvt && scrubberTrackRef.current
          ? calcScrubSeconds(endEvt.clientX, scrubberTrackRef.current.getBoundingClientRect())
          : (scrubPreviewRef.current ?? initialSec);
      scrubPreviewRef.current = null;
      setScrubPreviewSeconds(null);
      commitSeekSeconds(finalSec);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', finishScrub);
    window.addEventListener('pointercancel', finishScrub);
  };

  // Smooth turntable spin-up & coast-down rotational inertia in Artwork mode
  useEffect(() => {
    if (viewMode !== 'artwork' || typeof window === 'undefined') return;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!vinylDragRef.current.active) {
        const targetVelocity = isPlayingRef.current ? 20 : 0;
        const smoothing = isPlayingRef.current ? 0.08 : 0.075;
        vinylVelocityRef.current += (targetVelocity - vinylVelocityRef.current) * smoothing;
        if (Math.abs(vinylVelocityRef.current) > 0.04) {
          vinylAngleRef.current = (vinylAngleRef.current + vinylVelocityRef.current * dt) % 360;
        }
        if (vinylDiscRef.current) {
          vinylDiscRef.current.style.transform = `rotate(${vinylAngleRef.current.toFixed(2)}deg)`;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [viewMode]);

  const handleVinylPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!currentTrack || viewMode !== 'artwork') return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const baseSec = getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0;
    vinylDragRef.current = {
      active: true,
      startX: e.clientX,
      baseAngle: vinylAngleRef.current,
      baseSec,
      deltaSec: 0,
    };
    if (isHost) {
      setVinylScrubDelta(0);
    }
  };

  const handleVinylPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!vinylDragRef.current.active) return;
    const dx = e.clientX - vinylDragRef.current.startX;
    if (isHost) {
      const clampedDelta = Math.max(-15, Math.min(15, Math.round((dx / 120) * 15)));
      vinylDragRef.current.deltaSec = clampedDelta;
      setVinylScrubDelta(clampedDelta);
      vinylAngleRef.current = vinylDragRef.current.baseAngle + dx * 0.6;
    } else {
      const wobble = Math.max(-14, Math.min(14, dx * 0.25));
      vinylAngleRef.current = vinylDragRef.current.baseAngle + wobble;
    }
    if (vinylDiscRef.current) {
      vinylDiscRef.current.style.transform = `rotate(${vinylAngleRef.current.toFixed(2)}deg)`;
    }
  };

  const handleVinylPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!vinylDragRef.current.active) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const { baseSec, deltaSec, baseAngle } = vinylDragRef.current;
    vinylDragRef.current.active = false;
    setVinylScrubDelta(null);

    if (isHost && Math.abs(deltaSec) >= 1) {
      const maxDur = durationSeconds > 0 ? durationSeconds : baseSec + 30;
      const targetSec = Math.max(0, Math.min(maxDur, Math.round(baseSec + deltaSec)));
      seekToRef.current(targetSec, true);
    } else if (!isHost) {
      vinylAngleRef.current = baseAngle;
      if (vinylDiscRef.current) {
        vinylDiscRef.current.style.transform = `rotate(${baseAngle.toFixed(2)}deg)`;
      }
    }
  };

  // Fallback click seek for synthetic/accessible clicks without pointerdown/up pair
  const handleWaveformSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isHost || durationSeconds <= 0 || isScrubbingRef.current) return;
    if (lastProgrammaticSeekAtRef.current && Date.now() - lastProgrammaticSeekAtRef.current < 350) {
      return;
    }
    const targetSeconds = calcScrubSeconds(e.clientX, e.currentTarget.getBoundingClientRect());
    commitSeekSeconds(targetSeconds);
  };

  // Fullscreen toggle handler
  const toggleFullscreen = useCallback(() => {
    if (!stageRootRef.current) return;
    if (!document.fullscreenElement) {
      stageRootRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handleFsEvent = () => toggleFullscreen();
    const handleDetentEvent = () => {
      setPlayDetentFlash(true);
      if (playDetentTimerRef.current) clearTimeout(playDetentTimerRef.current);
      playDetentTimerRef.current = setTimeout(() => setPlayDetentFlash(false), 120);
    };
    window.addEventListener('nocturne:toggle-fullscreen', handleFsEvent);
    window.addEventListener('nocturne:play-detent', handleDetentEvent);
    return () => {
      window.removeEventListener('nocturne:toggle-fullscreen', handleFsEvent);
      window.removeEventListener('nocturne:play-detent', handleDetentEvent);
      if (playDetentTimerRef.current) clearTimeout(playDetentTimerRef.current);
      if (skipKickTimerRef.current) clearTimeout(skipKickTimerRef.current);
    };
  }, [toggleFullscreen]);

  // Sample buffered range fraction cleanly while playing
  useEffect(() => {
    if (!currentTrack?.youtubeId) {
      setBufferedPercent(0);
      return;
    }
    const timer = setInterval(() => {
      const player = ytPlayerInstanceRef.current;
      if (player && typeof player.getVideoLoadedFraction === 'function') {
        try {
          const frac = player.getVideoLoadedFraction();
          if (typeof frac === 'number' && Number.isFinite(frac)) {
            setBufferedPercent(Math.max(0, Math.min(100, frac * 100)));
          }
        } catch {}
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [currentTrack?.youtubeId]);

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
      if (isHostRef.current && !isPlayingRef.current) togglePlay();
    },
    onPause: () => {
      if (isHostRef.current && isPlayingRef.current) togglePlay();
    },
    onSeekBackward: (offset) => handleDeltaSeek(-offset),
    onSeekForward: (offset) => handleDeltaSeek(offset),
    onSeekTo: (t) => {
      if (isHostRef.current) commitSeekSeconds(t);
    },
    duration: durationSeconds,
    position: progressSeconds,
    playbackRate,
  });

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const resetFullscreenIdleTimer = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (isFullscreen && isPlaying) {
      idleTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
      }, 2500);
    }
  }, [isFullscreen, isPlaying]);

  useEffect(() => {
    if (!isFullscreen || !isPlaying) {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      setControlsVisible(true);
      return;
    }

    resetFullscreenIdleTimer();

    const events: Array<keyof WindowEventMap> = ['mousemove', 'mousedown', 'touchstart', 'keydown'];
    events.forEach((evt) => window.addEventListener(evt, resetFullscreenIdleTimer, { passive: true }));

    return () => {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      events.forEach((evt) => window.removeEventListener(evt, resetFullscreenIdleTimer));
    };
  }, [isFullscreen, isPlaying, resetFullscreenIdleTimer]);

  // Global ArrowLeft / ArrowRight -10s / +10s shortcuts for Host
  useEffect(() => {
    if (typeof window === 'undefined' || !isHost) return;

    const handleSeekKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      e.preventDefault();
      const delta = e.code === 'ArrowLeft' ? -10 : 10;
      handleDeltaSeek(delta);
      setControlsVisible(true);
      resetFullscreenIdleTimer();
    };

    window.addEventListener('keydown', handleSeekKeyDown);
    return () => window.removeEventListener('keydown', handleSeekKeyDown);
  }, [isHost, handleDeltaSeek, resetFullscreenIdleTimer]);

  // Dynamically load YouTube IFrame API script
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!window.YT) {
      const existing = document.getElementById('nocturne-yt-api-script');
      if (!existing) {
        const tag = document.createElement('script');
        tag.id = 'nocturne-yt-api-script';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
        isScriptLoadedRef.current = true;
      }
    }
  }, []);

  // Initialize official YouTube IFrame Player with persistent DOM presence and backup polling
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let destroyed = false;

    const setupPlayer = () => {
      if (destroyed) return;
      if (!window.YT || !window.YT.Player) {
        return;
      }

      const activeYtId = currentYoutubeIdRef.current;
      // Do not mount a blank YouTube iframe when no valid videoId is queued yet.
      if (!activeYtId) {
        return;
      }

      const playerContainer = containerRef.current;
      if (!playerContainer) return;

      if (ytPlayerInstanceRef.current || isInitializingPlayerRef.current) return;
      isInitializingPlayerRef.current = true;

      // Ensure target element exists inside container
      let playerElement = document.getElementById('nocturne-yt-player');
      if (!playerElement) {
        playerElement = document.createElement('div');
        playerElement.id = 'nocturne-yt-player';
        playerElement.className = 'w-full h-full';
        playerContainer.appendChild(playerElement);
      }

      try {
        const playerConfig: any = {
          height: '100%',
          width: '100%',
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
                if (isMutedRef.current || volumeRef.current === 0) {
                  event.target.mute();
                } else {
                  event.target.unMute();
                  event.target.setVolume(Math.round(volumeRef.current));
                }
                event.target.setPlaybackRate?.(playbackRateRef.current);
                if (preferredQualityRef.current !== 'default') {
                  event.target.setPlaybackQuality?.(preferredQualityRef.current);
                  event.target.setPlaybackQualityRange?.(preferredQualityRef.current, preferredQualityRef.current);
                }
              } catch (e) {}

              if (activeYtId) {
                loadedYoutubeIdRef.current = activeYtId;
                trackLoadStartedAtRef.current = Date.now();
                setIsTrackLoading(true);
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
                    videoId: activeYtId,
                    startSeconds: liveTargetSec,
                  });
                  try {
                    event.target.playVideo?.();
                  } catch {}
                } else {
                  event.target.cueVideoById({
                    videoId: activeYtId,
                    startSeconds: liveTargetSec,
                  });
                }
              }
            },
            onStateChange: (event: any) => {
              if (destroyed) return;
              const state = event.data;
              if (state === window.YT.PlayerState.BUFFERING) {
                wasBufferingRef.current = true;
              }
              playerStateRef.current = state;
              setPlayerState(state);

              // Read true video duration from live player
              const playerDur = event.target.getDuration?.();
              if (playerDur && playerDur > 0) {
                registerYouTubeDurationRef.current(playerDur);
              }

              if (state === window.YT.PlayerState.PLAYING) {
                setIsTrackLoading(false);
                setYtErrorNotice(null);
                setYouTubePlaybackBlockedRef.current(false);
                const player = event.target || ytPlayerInstanceRef.current;
                let isMutedNow = false;
                try {
                  isMutedNow = typeof player?.isMuted === 'function' ? Boolean(player.isMuted()) : false;
                  if (!isMutedNow) {
                    setIsAutoplayMutedFallback(false);
                    setShowTapToUnmute(false);
                  }
                } catch {}
                const liveCurTime = player && typeof player.getCurrentTime === 'function' ? Number(player.getCurrentTime() || 0) : 0;
                const advancingNow = liveCurTime > 0;
                setIsPlaybackAdvancing(advancingNow);
                setPlaybackStatus(isMutedNow ? 'muted' : advancingNow ? 'playing' : 'loading');
                try {
                  player?.setPlaybackRate?.(playbackRateRef.current);
                  const liveQuality = player?.getPlaybackQuality?.();
                  if (liveQuality) {
                    const labelMap: Record<string, string> = {
                      highres: '4K',
                      hd2160: '4K',
                      hd1440: '1440p',
                      hd1080: '1080p',
                      hd720: '720p',
                      large: '480p',
                      medium: '360p',
                      small: '240p',
                      tiny: '144p',
                    };
                    setActiveQualityLabel(labelMap[liveQuality] || 'Auto');
                  }
                } catch {}

                // Prevent buffered/stale PLAYING callback from auto-resuming right after 1-click Pause
                if (getAuthoritativeIsPlayingRef.current()) {
                  isPlayingRef.current = true;
                }
                if (!isPlayingRef.current) {
                  try {
                    player?.pauseVideo?.();
                  } catch {}
                  return;
                }

                // Suppress sync re-broadcast if this PLAYING event was triggered by a programmatic seek/buffer
                if (Date.now() - lastProgrammaticSeekAtRef.current > 1500) {
                  syncYouTubePlaybackStateRef.current(true);
                }

                const targetSeconds = progressSecondsRef.current;
                const currentTime = player && typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;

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
                    try { player?.setPlaybackRate?.(decision.targetRate); } catch (err) {}
                  } else if (decision.action === 'soft-rate') {
                    softCatchUpRateRef.current = decision.targetRate;
                    try { player?.setPlaybackRate?.(decision.targetRate); } catch (err) {}
                  } else if (decision.action === 'hard-seek' && typeof decision.seekTarget === 'number') {
                    const nowMs = Date.now();
                    lastProgrammaticSeekAtRef.current = nowMs;
                    lastDriftSeekAtRef.current = nowMs;
                    softCatchUpRateRef.current = null;
                    inFlightSeekRef.current = { target: decision.seekTarget, issuedAt: nowMs };
                    if (player && typeof player.seekTo === 'function') {
                      try {
                        player.setPlaybackRate?.(decision.targetRate);
                        player.seekTo(decision.seekTarget, true);
                      } catch (err) {}
                    }
                  }
                }
              } else if (state === window.YT.PlayerState.PAUSED) {
                setIsTrackLoading(false);
                setIsPlaybackAdvancing(false);
                setPlaybackStatus('paused');
                // Do not flash "Autoplay blocked" on transient PAUSED events during track cue/load;
                // the 2500ms autoplay watchdog handles genuine stalls.
                syncYouTubePlaybackStateRef.current(false);
              } else if (state === window.YT.PlayerState.CUED) {
                setIsTrackLoading(false);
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
                if (targetVideoId && currentYoutubeIdRef.current && targetVideoId !== currentYoutubeIdRef.current) {
                  return;
                }
                skipTrackRef.current(true, { fromEnded: true });
              }
            },
            onPlaybackQualityChange: (event: any) => {
              const q = event?.data;
              if (typeof q === 'string') {
                const labelMap: Record<string, string> = {
                  highres: '4K',
                  hd2160: '4K',
                  hd1440: '1440p',
                  hd1080: '1080p',
                  hd720: '720p',
                  large: '480p',
                  medium: '360p',
                  small: '240p',
                  tiny: '144p',
                };
                setActiveQualityLabel(labelMap[q] || 'Auto');
              }
            },
            onError: (event: any) => {
              const code = event.data;
              console.warn('[NOCTURNE YouTube] Playback error code:', code);
              let targetVideoId = '';
              let currentYtState = -1;
              try {
                targetVideoId = event?.target?.getVideoData?.()?.video_id || '';
                currentYtState = typeof event?.target?.getPlayerState === 'function' ? event.target.getPlayerState() : -1;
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
              setIsTrackLoading(false);
              setIsPlaybackAdvancing(false);
              setPlaybackStatus('unavailable');
              if (code === 101 || code === 150 || code === 100 || code === 2) {
                setYtErrorNotice('Unavailable — Retry or Skip');
              } else {
                setYtErrorNotice('Playback unavailable — Retry or Skip');
              }
              const trackKey = currentTrackIdRef.current || currentYoutubeIdRef.current || '';
              if (queueLengthRef.current > 1 && lastAutoSkippedTrackKeyRef.current !== trackKey) {
                lastAutoSkippedTrackKeyRef.current = trackKey;
                if (autoSkipTimeoutRef.current) clearTimeout(autoSkipTimeoutRef.current);
                autoSkipTimeoutRef.current = setTimeout(() => {
                  autoSkipTimeoutRef.current = null;
                  if (playerStateRef.current === 1) {
                    setYtErrorNotice(null);
                    return;
                  }
                  skipTrackRef.current(isHostRef.current, { fromEnded: true });
                }, 2600);
              }
            },
          },
        };
        if (activeYtId) {
          playerConfig.videoId = activeYtId;
        }
        const player = new window.YT.Player('nocturne-yt-player', playerConfig);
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
        } catch (e) {}
        ytPlayerInstanceRef.current = null;
      }
      try {
        delete (window as any).__nocturneYtPlayer;
        delete (window as any).__NOCTURNE_YT_PLAYER__;
      } catch (e) {}
      registerYouTubePlayer(null);
    };
  }, []);

  // Synchronize track changes to YouTube Player without reloading on play/pause
  useEffect(() => {
    const player = ytPlayerInstanceRef.current;
    if (!currentTrack?.youtubeId) {
      setIsTrackLoading(false);
      setIsPlaybackAdvancing(false);
      if (!currentTrack) {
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
        setIsTrackLoading(true);
        setIsPlaybackAdvancing(false);
        setPlaybackStatus(isPlaying ? 'loading' : 'paused');
        const startSec = resolveFreshTrackStartSeconds({
          requestedSeconds: progressSecondsRef.current || 0,
          durationSeconds: currentTrack.durationSeconds,
          isPlaying,
        });
        lastObservedPlayerTimeRef.current = startSec;
        setYtErrorNotice(null);
        if (isPlaying) {
          if (typeof player.loadVideoById === 'function') {
            player.loadVideoById({
              videoId: targetYtId,
              startSeconds: startSec,
            });
          }
        } else {
          if (typeof player.cueVideoById === 'function') {
            player.cueVideoById({
              videoId: targetYtId,
              startSeconds: startSec,
            });
          }
        }
      } else {
        // Track is already loaded: only toggle play/pause; do NOT reload video!
        const playerState = player.getPlayerState?.();
        if (isPlaying) {
          if (playerState !== window.YT?.PlayerState?.PLAYING && playerState !== window.YT?.PlayerState?.BUFFERING) {
            // Verify playback position has not drifted before resuming
            const curTime = player.getCurrentTime?.() || 0;
            const targetSec = progressSecondsRef.current || 0;
            if (Math.abs(curTime - targetSec) > 2.0 && typeof player.seekTo === 'function') {
              lastProgrammaticSeekAtRef.current = Date.now();
              try { player.seekTo(targetSec, true); } catch (e) {}
            }
            player.playVideo?.();
          }
        } else if (
          playerState !== window.YT?.PlayerState?.PAUSED &&
          playerState !== window.YT?.PlayerState?.CUED &&
          playerState !== window.YT?.PlayerState?.ENDED
        ) {
          player.pauseVideo?.();
        }
      }
    } catch (e) {
      console.warn('[NOCTURNE YouTube] Track switch error:', e);
    }
  }, [currentTrack?.youtubeId, isPlaying]);

  // Periodic playhead tracking & soft rate catch-up drift compensation (runs every 1.5s only while PLAYING)
  useEffect(() => {
    if (!isPlaying) {
      softCatchUpRateRef.current = null;
      return;
    }

    const interval = setInterval(() => {
      try {
        const player = ytPlayerInstanceRef.current;
        if (!player) return;
        if (!isPlayingRef.current || !isPlaying) return;
        const liveState = player.getPlayerState?.();
        // NEVER run drift correction or seekTo while buffering (3) or paused (2)
        if (liveState !== window.YT?.PlayerState?.PLAYING) return;

        const curTime = player.getCurrentTime?.();
        if (typeof curTime !== 'number' || !isFinite(curTime)) return;
        const prevObserved = lastObservedPlayerTimeRef.current;
        const isAdvancing = curTime > 0 || curTime > prevObserved;
        const isMutedNow = typeof player.isMuted === 'function' ? Boolean(player.isMuted()) : false;
        setIsPlaybackAdvancing(isAdvancing);
        if (isAdvancing) {
          setIsTrackLoading(false);
          setPlaybackStatus(isMutedNow ? 'muted' : 'playing');
        } else if (isMutedNow) {
          setIsTrackLoading(false);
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
          player.setPlaybackRate?.(decision.targetRate);
          if (typeof player.seekTo === 'function') {
            player.seekTo(decision.seekTarget, true);
          }
          setTimeout(() => {
            isSeekingDueToSyncRef.current = false;
          }, 800);
        }
      } catch (err) {}
    }, 1500);

    return () => clearInterval(interval);
  }, [isPlaying]);

  // Synchronize playbackRate to live YouTube player
  useEffect(() => {
    softCatchUpRateRef.current = null;
    const player = ytPlayerInstanceRef.current || (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
    if (!player) return;
    try {
      player.setPlaybackRate?.(playbackRate);
    } catch (e) {}
  }, [playbackRate]);

  // Synchronize volume and mute states
  useEffect(() => {
    const player = ytPlayerInstanceRef.current || (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
    if (!player) return;
    try {
      if (isMuted || volume === 0) {
        player.mute?.();
      } else {
        player.unMute?.();
        player.setVolume?.(Math.round(volume));
        setIsAutoplayMutedFallback(false);
        setShowTapToUnmute(false);
      }
    } catch (e) {}
  }, [volume, isMuted]);

  // Mobile tab-return audio recovery: on visible, seek to live playhead, unmute & resume
  useEffect(() => {
    let hiddenAt: number | null = null;
    let hiddenProgress = 0;

    const handleVisibilityChange = () => {
      const player = ytPlayerInstanceRef.current || (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        hiddenProgress = (player && typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : progressSecondsRef.current) || 0;
      } else if (document.visibilityState === 'visible') {
        if (player && isPlayingRef.current) {
          try {
            const rate = playbackRateRef.current || 1;
            const livePlayerTime =
              typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : progressSecondsRef.current;
            let targetSec = getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0;
            if (isHostRef.current && hiddenAt && Date.now() - hiddenAt > 300) {
              const elapsedSec = ((Date.now() - hiddenAt) / 1000) * rate;
              targetSec = Math.min(durationSeconds > 0 ? durationSeconds : Infinity, hiddenProgress + elapsedSec);
              seekTo(Math.floor(targetSec), true);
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
          } catch (e) {}

          hiddenAt = null;

          setTimeout(() => {
            try {
              if (player.isMuted?.() || player.getPlayerState?.() !== window.YT?.PlayerState?.PLAYING) {
                setShowTapToUnmute(true);
              }
            } catch (e) {}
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
  }, [durationSeconds, seekTo]);

  const activeArtworkId = currentTrack?.artworkId || currentRoom.artworkId || 'noc-01';
  const [isLoadingQuickMix, setIsLoadingQuickMix] = useState(false);
  const [quickAddingId, setQuickAddingId] = useState<string | null>(null);

  const starterChips = [
    { tape: STARTER_TAPES[0], track: STARTER_TAPES[0]?.tracks.find((t) => t.youtubeId === 'vKDsAB1ccn0') || STARTER_TAPES[0]?.tracks[0], mood: 'Romantic' },
    { tape: STARTER_TAPES[3], track: STARTER_TAPES[3]?.tracks.find((t) => t.youtubeId === 'U77d9912lrw') || STARTER_TAPES[3]?.tracks[0], mood: 'Study' },
    { tape: STARTER_TAPES[2], track: STARTER_TAPES[2]?.tracks.find((t) => t.youtubeId === 'FRWYs1sKfms') || STARTER_TAPES[2]?.tracks[0], mood: 'Party' },
    { tape: STARTER_TAPES[5], track: STARTER_TAPES[5]?.tracks.find((t) => t.youtubeId === 'XXYlFuWEuKI') || STARTER_TAPES[5]?.tracks[0], mood: 'English' },
  ].filter((item) => Boolean(item.track));

  const handleOpenAddSong = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nocturne:focus-queue-search'));
    }
  };

  const handleQuickAddStarterTrack = async (track: any) => {
    if (!track || quickAddingId) return;
    setQuickAddingId(track.youtubeId);
    try {
      await addTrackToQueue({
        title: track.title,
        artist: track.artist,
        sourceType: 'youtube',
        youtubeId: track.youtubeId,
        durationSeconds: track.durationSeconds,
        albumArt: `https://i.ytimg.com/vi/${track.youtubeId}/maxresdefault.jpg`,
      });
    } finally {
      setQuickAddingId(null);
    }
  };

  const handleLoadCuratedMix = async () => {
    if (isLoadingQuickMix) return;
    setIsLoadingQuickMix(true);
    try {
      const targetMood = resolvedMood?.id || 'Romantic';
      const targetTape = STARTER_TAPES.find((t) => t.mood === targetMood) || STARTER_TAPES[0];
      const tracks = sampleFreshRoomQueue(targetTape.id, 12).map((t) => ({
        title: t.title,
        artist: t.artist,
        sourceType: 'youtube' as const,
        youtubeId: t.youtubeId,
        durationSeconds: t.durationSeconds,
        albumArt: t.thumbnailUrl,
      }));
      if (tracks.length > 0) {
        await addTracksBatch(tracks);
      }
    } finally {
      setIsLoadingQuickMix(false);
    }
  };

  const displayTitle = currentTrack?.title || 'Nothing spinning yet';
  const adderName = currentTrack?.addedBy?.name?.trim() || '';
  const displaySubtitle = currentTrack
    ? `${currentTrack.artist || 'NOCTURNE Selection'}, added by ${adderName || 'Curator'}`
    : 'Add any YouTube song or playlist to listen in sync.';
  const mobileMetaSubtitle = currentTrack
    ? currentTrack.artist
      ? adderName
        ? `${currentTrack.artist} · Added by ${adderName}`
        : currentTrack.artist
      : adderName
      ? `Added by ${adderName}`
      : 'Queued track'
    : 'Add any YouTube song or playlist';
  const trackArtworkUrl = currentTrack?.albumArt || null;

  return (
    <div
      ref={stageRootRef}
      className={`flex-1 w-full h-full flex flex-col justify-start lg:justify-between relative overflow-hidden ${
        isFullscreen
          ? `!fixed inset-0 !w-screen !h-screen bg-black z-[9999]${!controlsVisible ? ' cursor-none' : ''}`
          : 'bg-[var(--bg-canvas)]'
      }`}
    >
      {/* Autoplay Blocked Tap-to-Sync Notice */}
      {(youtubePlaybackBlocked || audioPlaybackBlocked) && (
        <div className="absolute top-3 left-4 right-4 z-40 p-2.5 rounded-lg bg-[var(--bg-panel)] border border-amber-700/30 dark:border-amber-400/40 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <Radio className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 animate-pulse" />
            <span>Autoplay blocked by browser. Tap to sync audio.</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (ytPlayerInstanceRef.current?.playVideo) {
                ytPlayerInstanceRef.current.playVideo();
                setYouTubePlaybackBlocked(false);
              }
            }}
            className="btn-nocturne-primary px-2.5 py-1 font-medium rounded-md text-[11px]"
          >
            Tap to Sync &amp; Listen
          </button>
        </div>
      )}

      {/* YouTube Error Alert */}
      {ytErrorNotice && (
        <div
          role="alert"
          className="absolute top-3 left-3 right-3 md:left-4 md:right-4 z-40 p-3 md:p-2.5 rounded-xl md:rounded-lg bg-[#FCFBF8] dark:bg-[#141311] border border-rose-700/30 dark:border-rose-400/40 text-rose-700 dark:text-rose-300 text-xs flex flex-col md:flex-row items-center justify-center md:justify-between text-center md:text-left gap-2 shadow-xl"
        >
          <div className="flex items-center justify-center md:justify-start gap-2 min-w-0 max-w-full">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-700 dark:text-rose-300" />
            <span className="text-xs leading-snug line-clamp-2 md:truncate">{ytErrorNotice}</span>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => skipTrack(true)}
              className="btn-nocturne-primary shrink-0 px-3.5 py-1.5 md:px-2.5 md:py-1 font-semibold md:font-medium rounded-full md:rounded-md text-xs md:text-[11px]"
            >
              Skip Track
            </button>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* MOOD ATMOSPHERE RIBBON (Desktop only; mobile uses Room Options ⋯)  */}
      {/* ================================================================== */}
      {!isFullscreen && (
        <div className="hidden md:flex w-full px-5 pt-2.5 pb-1 flex-wrap items-center justify-between gap-2 z-20 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            {resolvedMood && (
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium tracking-wide shrink-0 ${resolvedMood.badgeClass}`}>
                <Sparkles className="w-3 h-3" />
                {resolvedMood.id}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {/* Sad Mood: Optional Web Audio Rain Ambience Toggle */}
            {resolvedMood?.id === 'Sad' && (
              <button
                type="button"
                onClick={handleToggleRainAmbience}
                className={`h-7 px-2.5 rounded-full text-[11px] font-mono inline-flex items-center gap-1.5 border transition-colors ${
                  isRainOn
                    ? 'bg-indigo-500/20 border-indigo-400/45 text-indigo-200'
                    : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                title="Layer gentle filtered rain ambience"
              >
                <CloudRain className="w-3 h-3" />
                <span>Rain: {isRainOn ? 'On' : 'Off'}</span>
              </button>
            )}

            {/* Party Mood: Quick-React Stage Emoji Bar */}
            {resolvedMood?.id === 'Party' && (
              <div className="inline-flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full bg-[var(--bg-recessed)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5">
                {EXPRESSIVE_REACTIONS.map(({ emoji, label }) => {
                  const isHeartReaction = emoji === '❤️';
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handlePartyReaction(emoji)}
                      className="relative w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 transition-transform active:scale-110"
                      title={label}
                      aria-label={`React ${label}`}
                    >
                      {isHeartReaction && partyHeartPulsing && (
                        <span
                          key={`ring-${partyHeartTick}`}
                          aria-hidden="true"
                          className="animate-liquid-heart-ring pointer-events-none absolute inset-0 rounded-full border border-rose-400/80"
                        />
                      )}
                      <span
                        key={isHeartReaction ? `heart-${partyHeartTick}` : emoji}
                        className={isHeartReaction && partyHeartPulsing ? 'animate-liquid-heart inline-flex' : 'inline-flex'}
                      >
                        <ExpressiveEmoji emoji={emoji} label={label} size={22} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Study Mood: Compact Pomodoro + Focus Mode (Hide Chat) */}
            {resolvedMood?.id === 'Study' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsPomodoroRunning((r) => !r)}
                  onDoubleClick={() => {
                    const nextPhase = pomodoroPhase === 'focus' ? 'break' : 'focus';
                    setPomodoroPhase(nextPhase);
                    setPomodoroSecondsLeft(nextPhase === 'focus' ? 25 * 60 : 5 * 60);
                    setIsPomodoroRunning(false);
                  }}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-mono inline-flex items-center gap-1.5 border transition-colors ${
                    isPomodoroRunning
                      ? 'bg-emerald-500/15 border-emerald-700/35 dark:border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                  title="Click to start/pause Pomodoro (double-click to switch Focus/Break)"
                >
                  <Timer className="w-3 h-3" />
                  <span>
                    {pomodoroPhase === 'focus' ? 'Focus' : 'Break'} {formatTime(pomodoroSecondsLeft)}
                  </span>
                </button>
                {onToggleFocusChat && (
                  <button
                    type="button"
                    onClick={onToggleFocusChat}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-mono inline-flex items-center gap-1.5 border transition-colors ${
                      isFocusChatHidden
                        ? 'bg-emerald-500/15 border-emerald-700/35 dark:border-emerald-400/45 text-emerald-700 dark:text-emerald-300'
                        : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {isFocusChatHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{isFocusChatHidden ? 'Show Chat' : 'Focus Mode'}</span>
                  </button>
                )}
              </>
            )}

            {/* Compact Mood Switcher Pill + Origin-Aware Top-Right Popover */}
            <div ref={moodMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={isMoodMenuOpen}
                aria-haspopup="menu"
                onClick={() => setIsMoodMenuOpen((open) => !open)}
                className="h-7 px-2.5 rounded-full bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[10px] sm:text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Switch room atmosphere"
              >
                <span>{effectiveMoodId || resolvedMood?.id ? `Mood: ${effectiveMoodId || resolvedMood?.id}` : 'Atmosphere: Auto'}</span>
                <ChevronDown className={`w-3 h-3 opacity-70 transition-transform duration-150 ${isMoodMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {isMoodMenuOpen && (
                <div
                  role="menu"
                  aria-label="Mood atmosphere options"
                  className="nocturne-popover-tr absolute right-0 top-full mt-1.5 w-44 max-w-[calc(100vw-1.5rem)] rounded-xl dark:bg-[#13131A]/95 bg-white/95 backdrop-blur-xl border border-black/10 dark:border-white/15 shadow-2xl p-1.5 z-50 space-y-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      if (onMoodChange) onMoodChange(null);
                      else setLocalMoodOverride(null);
                      setIsMoodMenuOpen(false);
                    }}
                    className="btn-nocturne-ghost w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-mono flex items-center justify-between text-[var(--text-primary)]"
                  >
                    <span>Atmosphere: Auto</span>
                    {!(effectiveMoodId || resolvedMood?.id) && <Check className="w-3 h-3 text-[#F43F5E]" />}
                  </button>
                  {VALID_MOOD_IDS.map((m) => {
                    const isSelected = (effectiveMoodId || resolvedMood?.id) === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          if (onMoodChange) onMoodChange(m);
                          else setLocalMoodOverride(m);
                          setIsMoodMenuOpen(false);
                        }}
                        className="btn-nocturne-ghost w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-mono flex items-center justify-between text-[var(--text-primary)]"
                      >
                        <span>Mood: {m}</span>
                        {isSelected && <Check className="w-3 h-3 text-[#F43F5E]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MOBILE SLIM CENTERED VINYL | VIDEO SWITCHER (< md, sheet closed)   */}
      {/* ================================================================== */}
      {!isFullscreen && !isMobileSheetOpen && (
        <div className="flex md:hidden justify-center pt-2 pb-1 z-20 shrink-0">
          <div className="relative inline-grid grid-cols-2 h-[36px] p-0.5 rounded-full bg-[#EAE5DC] dark:bg-[#0E0E10] border border-black/[0.11] dark:border-[#27272A]">
            <button
              type="button"
              onClick={() => {
                setIsStickerMenuOpen(false);
                setViewMode('artwork');
              }}
              className={`relative z-10 w-[78px] rounded-full text-xs font-medium flex items-center justify-center transition-colors ${
                viewMode === 'artwork'
                  ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
                  : 'text-[#5C564E] dark:text-[#8E8E93]'
              }`}
            >
              {viewMode === 'artwork' && (
                <motion.span
                  layoutId="mobile-stage-mode-pill"
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 rounded-full bg-[#FCFBF8] dark:bg-[#27272A] shadow-sm"
                />
              )}
              <span className="relative z-10">Vinyl</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsStickerMenuOpen(false);
                setViewMode('video');
              }}
              className={`relative z-10 w-[78px] rounded-full text-xs font-medium flex items-center justify-center transition-colors ${
                viewMode === 'video'
                  ? 'text-[#141312] dark:text-[#F5F5F4] font-semibold'
                  : 'text-[#5C564E] dark:text-[#8E8E93]'
              }`}
            >
              {viewMode === 'video' && (
                <motion.span
                  layoutId="mobile-stage-mode-pill"
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 rounded-full bg-[#FCFBF8] dark:bg-[#27272A] shadow-sm"
                />
              )}
              <span className="relative z-10">Video</span>
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MOBILE VINYL SPLIT-VIEW PINNED MINI-STRIP (~60px)                  */}
      {/* ================================================================== */}
      {!isFullscreen && isMobileSheetOpen && viewMode === 'artwork' && (
        <div className="flex md:hidden h-[60px] w-full items-center justify-between gap-3 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] shrink-0 z-20">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <TrackArtwork
              src={trackArtworkUrl}
              videoId={currentTrack?.youtubeId}
              alt={displayTitle}
              size={40}
              isActive={isPlaying}
              className="w-10 h-10 rounded-[8px] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate leading-tight">
                {displayTitle}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                {currentTrack?.artist || mobileMetaSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isHost) togglePlay();
            }}
            disabled={!isHost || !currentTrack}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] flex items-center justify-center shrink-0 active:scale-95 transition-transform disabled:opacity-45"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current translate-x-0.5" />
            )}
          </button>
        </div>
      )}

      {/* ================================================================== */}
      {/* CENTER STAGE: Frameless Artwork-First Vinyl Stage / Video Display   */}
      {/* ================================================================== */}
      <div className={`flex-1 min-h-0 w-full flex items-center justify-center relative isolate overflow-hidden select-none ${
        isFullscreen
          ? 'p-0'
          : isMobileSheetOpen && viewMode === 'video'
          ? 'max-md:p-0 max-md:flex-none max-md:h-auto md:px-4 md:py-3 md:max-lg:flex-none md:max-lg:h-[260px]'
          : isMobileSheetOpen && viewMode === 'artwork'
          ? 'max-md:h-0 max-md:min-h-0 max-md:p-0 max-md:flex-none md:px-4 md:py-3 md:max-lg:flex-none md:max-lg:h-[260px]'
          : !currentTrack && viewMode === 'artwork'
          ? 'px-4 py-4 max-md:flex-1 md:max-lg:flex-none md:max-lg:min-h-[220px] md:max-lg:h-auto'
          : viewMode === 'video'
          ? 'max-md:px-0 max-md:py-2 max-md:flex-1 md:px-4 md:py-3 md:max-lg:flex-none md:max-lg:h-[260px]'
          : 'px-4 py-3 max-md:flex-1 md:max-lg:flex-none md:max-lg:h-[260px]'
      }`}>
        {/* Modern Thumbnail Ambient Aura (Artwork mode only — keeps Video stage pure #0B0A09/#000) */}
        {!isFullscreen && !isVideoVisible && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none overflow-hidden absolute inset-0 -z-10"
          >
            {trackArtworkUrl ? (
              <img
                src={trackArtworkUrl}
                alt=""
                aria-hidden="true"
                className="w-full h-full object-cover scale-125 blur-3xl saturate-150 opacity-[0.12] dark:opacity-[0.12] transform-gpu transition-opacity duration-700"
              />
            ) : (
              <div
                className="w-full h-full opacity-25 dark:opacity-30 transition-opacity duration-700"
                style={{
                  background:
                    resolvedMood?.backdropGradient ||
                    'radial-gradient(circle at 50% 40%, rgba(139, 92, 246, 0.25), rgba(244, 63, 94, 0.14), transparent 72%)',
                }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-white/75 via-white/65 to-white/85 dark:from-[#0B0B0C]/65 dark:via-[#0B0B0C]/55 dark:to-[#000000]/85" />
          </div>
        )}
        {/* Live Vibe Presence Pill (Top-Left, non-stacking, fades out after 2.8s) */}
        {!isFullscreen && activeVibePill && (
          <div
            aria-live="polite"
            className="nocturne-segment-pill pointer-events-none absolute top-3 left-3 z-30 max-w-[220px] px-2.5 py-1 rounded-full text-[11px] flex items-center gap-1.5 shadow-md animate-in fade-in duration-150"
          >
            <ExpressiveEmoji emoji={activeVibePill.emoji} size={14} className="shrink-0" />
            <span className="truncate font-medium text-[var(--text-primary)]">
              {activeVibePill.userName}: {activeVibePill.label}
            </span>
          </div>
        )}

        {/* Mood-Tailored Full Stage Atmosphere Tint + Optional Sad Rain Bokeh (Artwork mode only) */}
        {!isFullscreen && !isVideoVisible && resolvedMood && (
          <div
            className="absolute inset-0 pointer-events-none transition-all duration-700 -z-0 opacity-65"
            style={{ background: resolvedMood.backdropGradient }}
          />
        )}
        {!isFullscreen && !isVideoVisible && resolvedMood?.id === 'Sad' && (
          <div className="absolute inset-0 nocturne-rain-streaks pointer-events-none -z-0 opacity-70" />
        )}

        <div
          className={`absolute w-[360px] h-[360px] sm:w-[440px] sm:h-[440px] rounded-full blur-[80px] opacity-20 dark:opacity-25 pointer-events-none transition-all duration-700 -z-0 ${
            isFullscreen || isVideoVisible ? 'hidden' : ''
          }`}
          style={{
            background: trackArtworkUrl
              ? `url('${trackArtworkUrl}') center / cover no-repeat`
              : 'radial-gradient(circle, rgba(139, 92, 246, 0.4) 0%, rgba(244, 63, 94, 0.2) 60%, transparent 100%)',
          }}
        />

        {/* Video Mode Container: YouTube IFrame displayed in 16:9 with pointer shield */}
        {/* Invariant: Room Audio • Stereo */}
        <div
          ref={containerRef}
          className={`z-10 overflow-hidden bg-black transition-opacity duration-300 ${
            isVideoVisible
              ? 'relative w-full aspect-video opacity-100 flex items-center justify-center' + (isFullscreen ? ' h-full !aspect-auto !max-w-none' : ' max-md:rounded-none max-md:border-0 md:max-w-[min(100%,calc((100vh-250px)*16/9))] xl:max-w-[min(100%,calc((100vh-240px)*16/9))] md:rounded-xl md:ring-1 md:ring-black/10 md:shadow-[0_8px_30px_rgba(0,0,0,0.08)] md:dark:ring-0 md:dark:border md:dark:border-white/[0.08] md:dark:shadow-2xl')
              : 'fixed -left-[9999px] top-0 w-[240px] h-[240px] min-h-[205px] opacity-0 pointer-events-none'
          }`}
        >
          <div id="nocturne-yt-player" className={`${
            isFullscreen && isVideoVisible
              ? 'w-full h-full aspect-video max-h-screen max-w-[177.78vh]'
              : 'w-full h-full'
          }`} />
          {/* Transparent Pointer-Shield Overlay: prevents breaking synchronization via native YouTube controls */}
          <div className="absolute inset-0 z-20 pointer-events-auto bg-transparent" />
          {/* Mobile Subtle Synced Pill Overlay in Video Mode */}
          {!isFullscreen && isVideoVisible && (
            <div className="md:hidden pointer-events-none absolute top-2.5 right-2.5 z-30 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[10px] font-mono text-[#F5F5F4]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isSeekingDueToSyncRef.current
                    ? 'bg-amber-400 animate-pulse'
                    : currentRoom?.host?.isListening === false
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
                aria-hidden="true"
              />
              <span>
                {isSeekingDueToSyncRef.current
                  ? 'Syncing'
                  : currentRoom?.host?.isListening === false
                  ? 'Host Offline'
                  : 'Synced'}
              </span>
            </div>
          )}
        </div>

        {/* Video Mode Empty Placeholder when no valid YouTube videoId is loaded */}
        {viewMode === 'video' && !currentTrack?.youtubeId && (
          <div className="relative z-10 w-full aspect-video min-h-[205px] max-w-[min(100%,calc((100vh-250px)*16/9))] xl:max-w-[min(100%,calc((100vh-240px)*16/9))] rounded-xl border border-black/10 dark:border-white/10 bg-[#EAE5DC] dark:bg-[#141311] flex flex-col items-center justify-center gap-2 px-6 text-center">
            <Tv className="w-6 h-6 text-[#625C54] dark:text-[#968F86]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#181512] dark:text-[#F5F2EB]">
              No video queued yet
            </p>
            <p className="text-xs text-[#5C564E] dark:text-[#ABA49A] max-w-xs">
              Add a YouTube song or playlist to start watching together in sync.
            </p>
          </div>
        )}

        {/* Artwork Mode Assembly: Calm Empty Onboarding OR Active Vinyl Sleeve + Turntable Spin Inertia */}
        {viewMode === 'artwork' && !currentTrack && (
          <div className="w-full max-w-md mx-auto flex flex-col items-center text-center relative z-10 py-1 sm:py-4 px-2">
            {/* Quiet matte empty sleeve (zero neon glow, zero blank video iframe) */}
            <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-[6px] bg-[#EAE5DC] dark:bg-[#1D1B18] ring-1 ring-inset ring-black/[0.11] dark:ring-white/[0.10] shadow-[0_1px_3px_rgba(24,21,18,0.12)] dark:shadow-none flex flex-col items-center justify-center gap-1 mb-3 sm:mb-4">
              <Disc3 className="w-7 h-7 sm:w-9 sm:h-9 text-[#625C54] dark:text-[#968F86] opacity-75" strokeWidth={1.4} />
              <span className="font-mono text-[11px] sm:text-[12px] tracking-wider text-[#625C54] dark:text-[#968F86] tabular-nums">
                NO. 00
              </span>
            </div>

            <h2 className="font-syne text-lg sm:text-2xl font-bold tracking-[-0.025em] text-[#181512] dark:text-[#F5F2EB]">
              Nothing spinning yet
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-[#5C564E] dark:text-[#ABA49A] max-w-sm leading-relaxed">
              Add any YouTube song or playlist and everyone in the room hears it in sync.
            </p>

            {/* Single unmistakable primary keycap CTA */}
            <button
              type="button"
              onClick={handleOpenAddSong}
              className="btn-nocturne-primary mt-4 min-h-[40px] h-10 px-5 rounded-[10px] text-sm font-medium inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000]"
            >
              <Plus className="w-4 h-4" />
              <span>Add a song</span>
            </button>

            {/* 1-tap starter track chips (no auto-play on room create) */}
            {starterChips.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 max-w-sm">
                {starterChips.map(({ track, mood }) => (
                  <button
                    key={track.youtubeId}
                    type="button"
                    disabled={Boolean(quickAddingId) || isLoadingQuickMix}
                    onClick={() => void handleQuickAddStarterTrack(track)}
                    className="btn-nocturne-glass min-h-[40px] h-10 sm:min-h-[34px] sm:h-[34px] px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed"
                    title={`Queue ${track.title} (${mood})`}
                  >
                    <Plus className="w-3 h-3 text-[#625C54] dark:text-[#968F86]" />
                    <span className="max-w-[140px] truncate">{track.title}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={isLoadingQuickMix || Boolean(quickAddingId)}
              onClick={() => void handleLoadCuratedMix()}
              className="btn-nocturne-ghost mt-2.5 min-h-[40px] h-10 sm:min-h-0 sm:h-8 px-3 rounded-[10px] text-[12px] font-medium text-[#5C564E] dark:text-[#ABA49A] hover:text-[#181512] dark:hover:text-[#F5F2EB] disabled:opacity-45"
            >
              {isLoadingQuickMix ? 'Loading mix...' : 'Load a curated mix'}
            </button>
          </div>
        )}

        {viewMode === 'artwork' && currentTrack && !(isMobileSheetOpen && !isFullscreen) && (
          <div className={`w-full flex items-center justify-center relative z-10 ${isMobileSheetOpen ? 'hidden md:flex' : ''}`}>
          {trackArtworkUrl && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-24 z-0 overflow-hidden"
              style={{
                maskImage: 'radial-gradient(circle at center, black 25%, transparent 72%)',
                WebkitMaskImage: 'radial-gradient(circle at center, black 25%, transparent 72%)',
              }}
            >
              <img
                key={trackArtworkUrl}
                src={trackArtworkUrl}
                alt=""
                aria-hidden="true"
                className="w-full h-full object-cover blur-[72px] saturate-[1.15] scale-125 opacity-[0.12] dark:opacity-[0.20] transition-opacity duration-500 transform-gpu"
              />
            </div>
          )}
          <div className="relative z-10 flex items-center justify-center mx-auto -translate-x-[23px] sm:-translate-x-[35px] lg:-translate-x-[45px]">
            {/* Scrubbing Delta Floating Badge (Host/Admin Drag Scrubbing) */}
            {isHost && vinylScrubDelta !== null && (
              <div className="nocturne-segment-pill nocturne-segment-tab-active pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 z-30 px-2.5 py-1 rounded-full text-[11px] font-mono tabular-nums shadow-md">
                {vinylScrubDelta > 0 ? `+${vinylScrubDelta}s` : `${vinylScrubDelta}s`}
              </div>
            )}

            {/* Peeking Grooved Vinyl Disc Wrapper (keeps responsive X offset decoupled from spin transform) */}
            <div
              onPointerDown={handleVinylPointerDown}
              onPointerMove={handleVinylPointerMove}
              onPointerUp={handleVinylPointerUp}
              onPointerCancel={handleVinylPointerUp}
              title={isHost ? 'Drag disc to scrub ±15s' : 'Vinyl turntable'}
              className={`touch-none absolute w-[184px] h-[184px] sm:w-[240px] sm:h-[240px] lg:w-[340px] lg:h-[340px] translate-x-[52px] sm:translate-x-[70px] lg:translate-x-[90px] z-0 ${
                isHost && currentTrack ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
              }`}
            >
              <div
                ref={vinylDiscRef}
                className={`w-full h-full rounded-full vinyl-grooves border border-black/15 dark:border-white/15 flex items-center justify-center shadow-[0_14px_38px_rgba(0,0,0,0.65)] will-change-transform ${
                  resolvedMood?.accentRimClass || ''
                } ${resolvedMood?.id === 'Party' && isPlaying ? 'nocturne-beat-pulse' : ''}`}
              >
                {/* Center Spindle Paper Label */}
                <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-28 lg:h-28 rounded-full bg-[#1D1B18] ring-1 ring-black/15 dark:ring-white/15 flex flex-col items-center justify-center relative shadow-inner">
                  <span className="text-[7px] sm:text-[8px] lg:text-[9px] font-syne font-bold tracking-wider text-[#E55343] uppercase">
                    NOCTURNE
                  </span>
                  <span className="text-[5.5px] sm:text-[6.5px] lg:text-[7.5px] font-mono tracking-widest text-[#ABA49A] mt-0.5">
                    33 RPM
                  </span>
                  <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-zinc-200 dark:bg-zinc-900 ring-1 ring-black/20 dark:ring-white/25 mt-0.5 sm:mt-1" />
                </div>
              </div>
            </div>

            {/* Square Album Artwork Sleeve */}
            <div className="w-[180px] h-[180px] sm:w-56 sm:h-56 lg:w-72 lg:h-72 rounded-[8px] sm:rounded-[6px] ring-1 ring-inset ring-black/[0.10] dark:ring-white/[0.10] shadow-[0_14px_38px_rgba(0,0,0,0.45)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.65)] relative z-10 overflow-hidden bg-[#EAE5DC] dark:bg-[#1D1B18] shrink-0">
              {currentTrack && trackArtworkUrl ? (
                <TrackArtwork
                  src={trackArtworkUrl}
                  videoId={currentTrack.youtubeId}
                  alt={displayTitle}
                  size={288}
                  priority
                  isActive={isPlaying}
                  className="w-full h-full !rounded-none !ring-0 !shadow-none"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center vinyl-grooves relative overflow-hidden select-none">
                  {/* Pressed-Vinyl Disc SVG: Concentric subtle grooves */}
                  <svg viewBox="0 0 200 200" className="w-full h-full text-black/[0.08] dark:text-white/[0.07]">
                    <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="1" />
                    <circle cx="100" cy="100" r="82" fill="none" stroke="currentColor" strokeWidth="0.8" />
                    <circle cx="100" cy="100" r="72" fill="none" stroke="currentColor" strokeWidth="0.8" />
                    <circle cx="100" cy="100" r="62" fill="none" stroke="currentColor" strokeWidth="0.8" />
                    <circle cx="100" cy="100" r="52" fill="none" stroke="currentColor" strokeWidth="0.8" />
                  </svg>
                  {/* Center Label */}
                  <div className="absolute w-14 h-14 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full bg-[#181624] ring-1 ring-black/10 dark:ring-white/15 border border-[#8B5CF6]/40 flex flex-col items-center justify-center shadow-inner">
                    <span className="text-[7px] sm:text-[8px] lg:text-[9px] font-syne font-bold tracking-wider text-[#C4B5FD] uppercase">
                      NOCTURNE
                    </span>
                    <span className="text-[5.5px] sm:text-[6.5px] lg:text-[7.5px] font-mono tracking-widest text-[var(--text-muted)] mt-0.5">
                      33 RPM
                    </span>
                    <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-zinc-200 dark:bg-zinc-900 ring-1 ring-black/20 dark:ring-white/25 mt-0.5 sm:mt-1" />
                  </div>
                </div>
              )}
              {/* Collectible Vinyl Sleeve Stickers (max 3 pinned at fixed corners) */}
              {sleeveStickers.slice(-3).map((sticker, idx) => {
                const posClass =
                  idx === 0
                    ? 'bottom-2 left-2 -rotate-3'
                    : idx === 1
                    ? 'top-2 right-2 rotate-3'
                    : 'bottom-2 right-2 -rotate-2';
                const badgeConfig =
                  sticker.badgeId === 'certified'
                    ? { text: '★ CERTIFIED', cls: 'bg-amber-500/90 text-zinc-950 border-amber-200/70' }
                    : sticker.badgeId === 'latenight'
                    ? { text: '🌙 LATE NIGHT', cls: 'bg-indigo-950/90 text-indigo-100 border-indigo-300/40' }
                    : sticker.badgeId === 'repeat'
                    ? { text: '🔁 ON REPEAT', cls: 'bg-emerald-950/90 text-emerald-100 border-emerald-400/40' }
                    : { text: '🔥 NO SKIPS', cls: 'bg-rose-950/90 text-rose-100 border-rose-400/45' };
                return (
                  <span
                    key={sticker.id}
                    title={`Stamped by ${sticker.userName}`}
                    className={`pointer-events-none absolute z-20 ${posClass} px-2 py-0.5 rounded-md border text-[9px] sm:text-[10px] font-mono font-bold tracking-wider shadow-lg backdrop-blur-md animate-in zoom-in-90 fade-in duration-150 ${badgeConfig.cls}`}
                  >
                    {badgeConfig.text}
                  </span>
                );
              })}
              {/* Subtle Ambient Lighting Gloss */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
            </div>
          </div>
          </div>
        )}

        {/* Loading track indicator while YouTube player initializes/cues */}
        {Boolean(currentTrack?.youtubeId) && isTrackLoading && !ytErrorNotice && !isQueueFinished && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-black/75 text-[#F5F2EB] text-[11px] font-mono border border-white/15 backdrop-blur-md shadow-lg">
            Loading track…
          </div>
        )}

        {/* Queue Finished — Start Over Overlay */}
        {isQueueFinished && !isTrackLoading && !isPlaying && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="w-full max-w-sm rounded-2xl bg-[#101018]/92 backdrop-blur-xl border border-white/12 p-6 text-center shadow-2xl">
              <p className="text-[11px] font-mono text-[#F43F5E] mb-1.5">
                End of Queue
              </p>
              <h3 className="font-syne text-lg font-bold text-white tracking-tight">
                Your queue is finished
              </h3>
              <p className="text-xs text-zinc-300 mt-1.5 leading-relaxed">
                Replay from the start or add more songs to keep listening.
              </p>
              {isHost && (
                <button
                  type="button"
                  onClick={restartQueue}
                  className="btn-nocturne-primary mt-4 h-9 px-5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2 mx-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Start Over</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Floating Tap to Unmute Pill */}
        {Boolean(currentTrack?.youtubeId) && (showTapToUnmute || isAutoplayMutedFallback) && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40">
            <button
              type="button"
              onClick={() => {
                const player = ytPlayerInstanceRef.current || (typeof window !== 'undefined' ? (window as any).__nocturneYtPlayer : null);
                const liveTargetSec = Math.max(
                  0,
                  getExpectedPlaybackTimeRef.current() || progressSecondsRef.current || 0
                );
                if (player) {
                  try {
                    player.unMute?.();
                    player.setVolume?.(Math.round(volumeRef.current || 80));
                    const cur = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
                    if (isPlayingRef.current && Math.abs(cur - liveTargetSec) > 0.6) {
                      lastProgrammaticSeekAtRef.current = Date.now();
                      inFlightSeekRef.current = { target: liveTargetSec, issuedAt: Date.now() };
                      player.seekTo?.(liveTargetSec, true);
                    }
                    player.playVideo?.();
                  } catch (e) {}
                }
                setIsAutoplayMutedFallback(false);
                setShowTapToUnmute(false);
                setYouTubePlaybackBlocked(false);
              }}
              className="btn-nocturne-primary nocturne-pressable px-4 py-2 text-xs font-semibold rounded-full shadow-xl flex items-center gap-2 transition-opacity duration-[180ms]"
            >
              <Volume2 className="w-3.5 h-3.5 nocturne-live-pulse" aria-hidden="true" />
              Tap to Unmute
            </button>
          </div>
        )}

        {/* Floating Party Vibe Emoji Bursts */}
        {stageReactionBursts.length > 0 && (
          <div className="absolute bottom-8 right-8 z-30 pointer-events-none flex items-end gap-2">
            {stageReactionBursts.map((burst) => (
              <span
                key={burst.id}
                style={{ transform: `translateY(${-Math.abs(burst.offset) % 36}px)` }}
                className="inline-flex items-center justify-center animate-bounce drop-shadow-lg"
              >
                <ExpressiveEmoji emoji={burst.emoji} size={32} />
              </span>
            ))}
          </div>
        )}

        {/* Floating Heart Burst Effect */}
        {likeBurst && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none animate-ping">
            <ExpressiveEmoji emoji="❤️" label="Love" size={40} />
          </div>
        )}

        {/* Like Song Toast Confirmation */}
        {likeToast && (
          <div
            role="status"
            aria-live="polite"
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full dark:bg-[#13131A]/95 bg-white/95 border border-black/10 dark:border-white/15 shadow-xl text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-150"
          >
            <Heart className={`w-3.5 h-3.5 ${isCurrentTrackLiked ? 'text-[#E11D48] fill-[#E11D48]' : 'text-[var(--text-muted)]'}`} />
            <span>{likeToast}</span>
          </div>
        )}

        {/* Fullscreen Boxless Translucent Chat Overlay + 1-Tap Mute Toggle */}
        {isFullscreen && (
          <>
            <button
              type="button"
              onClick={toggleFsChatOverlay}
              className={`absolute top-4 right-4 z-40 h-8 px-2.5 rounded-full bg-black/35 hover:bg-black/55 text-white/80 hover:text-white backdrop-blur-sm text-[11px] font-medium inline-flex items-center gap-1.5 transition-all duration-300 ${
                controlsVisible ? 'opacity-100' : 'opacity-25 hover:opacity-100'
              }`}
              title={isFsChatOverlayEnabled ? 'Mute fullscreen chat overlay' : 'Show fullscreen chat overlay'}
              aria-label={isFsChatOverlayEnabled ? 'Chat Overlay: On' : 'Chat Overlay: Off'}
            >
              {isFsChatOverlayEnabled ? (
                <MessageSquare className="w-3.5 h-3.5" />
              ) : (
                <MessageSquareOff className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                Chat Overlay: {isFsChatOverlayEnabled ? 'On' : 'Off'}
              </span>
            </button>

            {isFsChatOverlayEnabled && fsOverlayMessages.length > 0 && (
              <div
                aria-live="polite"
                className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 max-w-[78vw] sm:max-w-xs flex flex-col items-end text-right z-40 pointer-events-none select-none gap-1.5"
              >
                {fsOverlayMessages.map((item) => (
                  <p
                    key={item.id}
                    className={`text-white/85 text-xs sm:text-sm font-medium [text-shadow:0_1px_8px_rgba(0,0,0,0.92),0_0_2px_rgba(0,0,0,0.98)] transition-all duration-500 break-words ${
                      item.fading ? 'opacity-0 translate-y-1' : 'opacity-100 translate-y-0'
                    }`}
                  >
                    <span className="text-white/70 font-semibold">{item.initial}</span>
                    <span className="text-white/40 mx-1.5"> </span>
                    <span>{item.text}</span>
                  </p>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* ================================================================== */}
      {/* 148px 3-TIER INTEGRATED PLAYER DECK                                */}
      {/* ================================================================== */}
      <div
        onMouseMove={isFullscreen ? resetFullscreenIdleTimer : undefined}
        onMouseDown={isFullscreen ? resetFullscreenIdleTimer : undefined}
        onTouchStart={isFullscreen ? resetFullscreenIdleTimer : undefined}
        className={`w-full mx-auto flex flex-col justify-between shrink-0 ${
          isFullscreen
            ? `absolute bottom-0 inset-x-0 z-30 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-6 pb-5 pt-12 max-w-none gap-2 transition-all duration-300 ${
                controlsVisible
                  ? 'opacity-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 translate-y-2 pointer-events-none'
              }`
            : `${isMobileSheetOpen ? 'hidden md:flex' : 'flex'} relative z-30 max-w-[840px] md:border-t md:border-[var(--border-subtle)] px-4 sm:px-6 pt-1 pb-3 sm:py-3 gap-2 md:bg-[#F6F5F1]/95 md:dark:bg-[#09090D]/95`
        }`}
      >
        {/* Mobile (< md) Decluttered Track Meta Row: 17px Semibold Title + Artist · Added by + 44x44 Heart */}
        <div className="flex md:hidden items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-sans text-[17px] font-semibold tracking-[-0.02em] leading-tight truncate text-[var(--text-primary)]">
              {displayTitle}
            </h2>
            <p className="text-[12px] text-[var(--text-muted)] truncate mt-0.5 font-inter">
              {mobileMetaSubtitle}
            </p>
          </div>
          {currentTrack && (
            <button
              type="button"
              onClick={() => {
                const nowLiked = toggleLikeCurrentTrack();
                if (nowLiked) {
                  setLikeBurst(true);
                  setTimeout(() => setLikeBurst(false), 900);
                  triggerReaction('❤️');
                }
                setLikeToast(nowLiked ? 'Saved to Liked Songs' : 'Removed from Liked Songs');
                if (likeToastTimerRef.current) clearTimeout(likeToastTimerRef.current);
                likeToastTimerRef.current = setTimeout(() => setLikeToast(null), 2200);
              }}
              aria-pressed={isCurrentTrackLiked}
              aria-label={isCurrentTrackLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              className={`min-h-[44px] min-w-[44px] w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-transform shrink-0 ${
                isCurrentTrackLiked
                  ? 'text-[#B53024] dark:text-[#E55343]'
                  : 'text-[#5C564E] dark:text-[#A1A1AA] hover:text-[var(--text-primary)]'
              }`}
            >
              <Heart className={`w-5 h-5 ${isCurrentTrackLiked ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>

        {/* Desktop & Tablet (>= md) Tier 1: Track Identity + [ Video | Artwork ] + Sticker + Heart + Fullscreen */}
        <div className="hidden md:flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-3 sm:min-h-[40px] sm:h-10">
          <div className="min-w-0 w-full sm:flex-1 overflow-hidden sm:pr-2">
            <h2 className={`font-syne text-[14px] sm:text-[18px] font-bold tracking-[-0.02em] leading-tight truncate min-w-0 w-full flex items-center gap-2 ${
              isFullscreen ? 'text-white' : 'text-[var(--text-primary)]'
            }`}>
              {currentTrack && <PlayingEqualizer isPlaying={isPlaying} />}
              <motion.span
                key={currentTrack?.id || 'idle-title'}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                className="truncate"
              >
                {displayTitle}
              </motion.span>
            </h2>
            <p className={`text-[11px] sm:text-xs truncate mt-0.5 font-inter ${
              isFullscreen ? 'text-white/60' : 'text-[var(--text-muted)]'
            }`}>
              {displaySubtitle}
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2.5 shrink-0 w-full sm:w-auto">
            {/* Contextual Segmented Control [ Video | Artwork ] with shared layoutId pill */}
            <div className="relative grid grid-cols-2 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] p-0.5 rounded-xl text-xs shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsStickerMenuOpen(false);
                  setViewMode('video');
                }}
                className={`nocturne-pressable relative z-10 w-[82px] sm:w-[90px] py-1 rounded-lg font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors duration-150 min-h-[40px] sm:min-h-[32px] shrink-0 ${
                  viewMode === 'video'
                    ? 'nocturne-segment-tab-active'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                title="Video View"
              >
                {viewMode === 'video' && (
                  <motion.span
                    layoutId="stage-mode-pill"
                    transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                    aria-hidden="true"
                    className="nocturne-segment-pill pointer-events-none absolute inset-0 z-0 rounded-lg"
                  />
                )}
                <Tv className="relative z-10 w-3.5 h-3.5 text-[#5C564E] dark:text-[#ABA49A] shrink-0" />
                <span className="relative z-10">Video</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('artwork');
                }}
                className={`nocturne-pressable relative z-10 w-[82px] sm:w-[90px] py-1 rounded-lg font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors duration-150 min-h-[40px] sm:min-h-[32px] shrink-0 ${
                  viewMode === 'artwork'
                    ? 'nocturne-segment-tab-active'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                title="Artwork View"
              >
                {viewMode === 'artwork' && (
                  <motion.span
                    layoutId="stage-mode-pill"
                    transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                    aria-hidden="true"
                    className="nocturne-segment-pill pointer-events-none absolute inset-0 z-0 rounded-lg"
                  />
                )}
                <ImageIcon className="relative z-10 w-3.5 h-3.5 text-[#5C564E] dark:text-[#ABA49A] shrink-0" />
                <span className="relative z-10">Artwork</span>
              </button>
            </div>

            {/* Collectible Vinyl Sleeve Stamp Trigger (Reserved slot so Video | Artwork toggle never shifts) */}
            {!isFullscreen && (
              <div
                aria-hidden={viewMode !== 'artwork'}
                className={`relative shrink-0 min-h-[40px] min-w-[40px] w-10 h-10 sm:min-h-0 sm:min-w-0 sm:w-8 sm:h-8 transition-opacity duration-150 ${
                  viewMode === 'artwork'
                    ? 'opacity-100 pointer-events-auto'
                    : 'opacity-0 pointer-events-none'
                }`}
              >
                <button
                  type="button"
                  disabled={viewMode !== 'artwork'}
                  tabIndex={viewMode === 'artwork' ? 0 : -1}
                  onClick={() => {
                    if (viewMode === 'artwork') setIsStickerMenuOpen((o) => !o);
                  }}
                  aria-expanded={viewMode === 'artwork' ? isStickerMenuOpen : false}
                  aria-label="Stamp artwork sleeve"
                  title="Stamp sleeve sticker"
                  className="btn-nocturne-glass min-h-[40px] min-w-[40px] w-10 h-10 sm:min-h-0 sm:min-w-0 sm:w-8 sm:h-8 rounded-[10px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <Sticker className="w-4 h-4" />
                </button>
                {viewMode === 'artwork' && isStickerMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="Sleeve Stickers"
                    className="nocturne-segment-pill nocturne-popover-br absolute bottom-full right-0 mb-2 w-44 max-w-[calc(100vw-1.5rem)] rounded-xl backdrop-blur-xl p-1.5 z-50 shadow-2xl space-y-1 bg-[var(--bg-panel)]"
                  >
                    {(
                      [
                        { id: 'certified', label: '★ CERTIFIED' },
                        { id: 'latenight', label: '🌙 LATE NIGHT' },
                        { id: 'repeat', label: '🔁 ON REPEAT' },
                        { id: 'noskips', label: '🔥 NO SKIPS' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          sendSleeveSticker(st.id);
                          setIsStickerMenuOpen(false);
                        }}
                        className="btn-nocturne-ghost w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] font-mono font-semibold text-[var(--text-primary)]"
                      >
                        {st.label}
                      </button>
                    ))}
                    {isHost && sleeveStickers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          clearSleeveStickers();
                          setIsStickerMenuOpen(false);
                        }}
                        className="btn-nocturne-ghost w-full px-2.5 py-1 rounded-lg text-left text-[10px] font-mono text-[#A8281D] dark:text-[#F26D5E] border-t border-[var(--border-subtle)] mt-1 pt-1.5"
                      >
                        Clear stickers
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Heart / Like Song Button (Hidden when Idle) */}
            {currentTrack && (
              <button
                type="button"
                onClick={() => {
                  const nowLiked = toggleLikeCurrentTrack();
                  if (nowLiked) {
                    setLikeBurst(true);
                    setTimeout(() => setLikeBurst(false), 900);
                    triggerReaction('❤️');
                  }
                  setLikeToast(nowLiked ? 'Saved to Liked Songs' : 'Removed from Liked Songs');
                  if (likeToastTimerRef.current) clearTimeout(likeToastTimerRef.current);
                  likeToastTimerRef.current = setTimeout(() => setLikeToast(null), 2200);
                }}
                aria-pressed={isCurrentTrackLiked}
                aria-label={isCurrentTrackLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                className={`btn-nocturne-glass relative min-h-[40px] min-w-[40px] w-10 h-10 sm:min-h-0 sm:min-w-0 sm:w-8 sm:h-8 rounded-[10px] flex items-center justify-center active:scale-90 transition-all ${
                  isCurrentTrackLiked
                    ? 'bg-rose-500/15 border-rose-500/35 text-[#E11D48]'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white hover:border-rose-500/30'
                }`}
                title={isCurrentTrackLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              >
                {likeBurst && (
                  <span
                    aria-hidden="true"
                    className="animate-liquid-heart-ring pointer-events-none absolute inset-0 rounded-lg border border-rose-400/80"
                  />
                )}
                <Heart className={`w-4 h-4 ${isCurrentTrackLiked ? 'text-[#E11D48] fill-[#E11D48]' : ''} ${likeBurst ? 'animate-liquid-heart' : ''}`} />
              </button>
            )}

            {/* Fullscreen Toggle Button (Hidden when Idle) */}
            {currentTrack && (
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen stage'}
                className="btn-nocturne-glass nocturne-pressable nocturne-fs-btn min-h-[40px] min-w-[40px] w-10 h-10 sm:min-h-0 sm:min-w-0 sm:w-8 sm:h-8 rounded-[10px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Stage'}
              >
                <span key={isFullscreen ? 'fs-exit' : 'fs-enter'} className="nocturne-icon-blur-swap">
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Tier 2 (52px): Flat Progress Scrubber (>= 36px hit zone) & Monospace Timestamps */}
        <div className="h-10 sm:h-11 flex items-center gap-2 sm:gap-3">
          <span className="nocturne-tabular font-mono text-[11px] sm:text-xs text-[var(--text-muted)] tabular-nums shrink-0 w-9 sm:w-11">
            {formatTime(displayedProgressSeconds)}
          </span>

          {/* Straight Horizontal Timeline Scrubber with >=36px Hit Zone & Keyboard Slider Support */}
          <div
            ref={scrubberTrackRef}
            role="slider"
            tabIndex={currentTrack && isHost ? 0 : -1}
            data-base-ui-swipe-ignore="x"
            aria-label="Seek playback"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, Math.round(durationSeconds || 0))}
            aria-valuenow={Math.round(currentTrack ? displayedProgressSeconds : 0)}
            aria-valuetext={formatTime(currentTrack ? displayedProgressSeconds : 0)}
            aria-disabled={!isHost || !currentTrack}
            onKeyDown={(e) => {
              if (!isHost || !currentTrack || durationSeconds <= 0) return;
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handleDeltaSeek(-5);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                handleDeltaSeek(5);
              } else if (e.key === 'Home') {
                e.preventDefault();
                seekTo(0, true);
              } else if (e.key === 'End') {
                e.preventDefault();
                seekTo(Math.max(0, Math.floor(durationSeconds) - 1), true);
              }
            }}
            onPointerDown={handleScrubPointerDown}
            onPointerMove={(e) => {
              if (durationSeconds <= 0) return;
              const rect = e.currentTarget.getBoundingClientRect();
              if (rect.width <= 0) return;
              const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
              setHoverScrubPercent(pct);
            }}
            onPointerLeave={() => setHoverScrubPercent(null)}
            onClick={handleWaveformSeek}
            className={`flex-1 relative min-h-[36px] h-10 flex items-center group touch-none rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] ${isHost && currentTrack ? 'cursor-pointer' : 'cursor-default'}`}
            title={isHost ? 'Seek playback' : 'Host controls playback position'}
          >
            {(scrubPreviewSeconds !== null || hoverScrubPercent !== null) && durationSeconds > 0 && (() => {
              const previewPct =
                scrubPreviewSeconds !== null
                  ? Math.max(0, Math.min(100, (scrubPreviewSeconds / durationSeconds) * 100))
                  : (hoverScrubPercent ?? 0);
              const previewSec =
                scrubPreviewSeconds !== null
                  ? scrubPreviewSeconds
                  : Math.round((previewPct / 100) * durationSeconds);
              return (
                <div
                  style={{ left: `${previewPct}%` }}
                  className="nocturne-segment-pill nocturne-segment-tab-active nocturne-tabular pointer-events-none absolute bottom-full mb-1 -translate-x-1/2 px-2 py-0.5 rounded-md text-[10px] font-mono tabular-nums shadow-md z-30 transition-opacity duration-150 delay-[250ms]"
                >
                  {formatTime(previewSec)}
                </div>
              );
            })()}
            <div className={`w-full h-[3px] ${scrubPreviewSeconds !== null ? 'scale-y-[2]' : 'group-hover:scale-y-[2]'} origin-center transition-transform duration-150 rounded-full relative overflow-hidden ${currentTrack ? 'bg-black/[0.12] dark:bg-white/[0.14]' : 'bg-black/[0.10] dark:bg-white/[0.12]'}`}>
              {currentTrack && bufferedPercent > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-black/[0.14] dark:bg-white/[0.16] rounded-full transition-[width] duration-300"
                  style={{ width: `${bufferedPercent}%` }}
                />
              )}
              <div
                className={`relative z-10 h-full rounded-full transition-[width] duration-150 ease-linear ${
                  currentTrack ? 'bg-[#B53024] dark:bg-[#E55343]' : 'bg-black/[0.22] dark:bg-white/[0.22]'
                }`}
                style={{ width: `${currentTrack ? progressPercent : 0}%` }}
              />
            </div>

            {/* Precision Thumb (scales 0 -> 1 on hover/focus/drag) */}
            <div
              className="absolute -translate-x-1/2 flex flex-col items-center pointer-events-none transition-[left] duration-150 ease-linear"
              style={{ left: `${currentTrack ? progressPercent : 0}%` }}
            >
              <span
                className={`w-3 h-3 rounded-full transition-transform duration-150 ${
                  scrubPreviewSeconds !== null
                    ? 'scale-100'
                    : 'scale-0 group-hover:scale-100 group-focus-visible:scale-100'
                } ${
                  currentTrack
                    ? 'bg-[#B53024] dark:bg-[#E55343]'
                    : 'bg-[#625C54]/55 dark:bg-[#968F86]/55'
                }`}
              />
            </div>
          </div>

          <span className="nocturne-tabular font-mono text-[11px] sm:text-xs text-[var(--text-muted)] tabular-nums shrink-0 w-9 sm:w-11 text-right">
            {formatTime(durationSeconds)}
          </span>
        </div>

        {/* Mobile (< md) Thumb-Zone Transport: Strictly 3 Centered Controls (Prev, 58x58 Satin-Pearl Play/Pause, Next) */}
        <div className="flex md:hidden items-center justify-center gap-7 py-1">
          <button
            type="button"
            onClick={() => {
              if (isHost) previousTrack(true);
            }}
            disabled={!isHost || !currentTrack}
            aria-label="Previous track"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#181512] dark:text-[#F5F5F4] active:scale-90 transition-transform disabled:opacity-40"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isHost) togglePlay();
            }}
            disabled={!isHost || !currentTrack}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-[58px] h-[58px] rounded-full bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] flex items-center justify-center shadow-lg active:scale-95 transition-transform duration-100 disabled:opacity-40 shrink-0"
          >
            <span key={isPlaying ? 'm-pause' : 'm-play'} className="nocturne-icon-blur-swap">
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current translate-x-0.5" />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isHost) skipTrack(true);
            }}
            disabled={!isHost || !currentTrack}
            aria-label="Skip track"
            className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#181512] dark:text-[#F5F5F4] active:scale-90 transition-transform disabled:opacity-40"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>
        </div>

        {/* Desktop & Tablet (>= md) Tier 3 (44px): Role-Aware Transport Controls, Sync Status & Volume Slider */}
        <div className="hidden md:flex h-[44px] flex-nowrap items-center justify-between gap-x-1.5 sm:gap-x-2 w-full">
          {/* Left: Transport Cluster (legible disabled controls at 45% opacity, no double-fade) */}
          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            {/* Previous / Restart Button */}
            <button
              type="button"
              onClick={() => {
                if (isHost) {
                  previousTrack(true);
                }
              }}
              disabled={!isHost || !currentTrack}
              aria-label="Previous track"
              className="btn-nocturne-ghost min-h-[44px] min-w-[40px] sm:min-h-0 sm:min-w-0 w-9 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[#181512] dark:text-[#F5F2EB] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-45 disabled:cursor-not-allowed"
              title={isHost ? 'Previous / Restart Track' : 'Host controls playback'}
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            {/* -10s Seek Button */}
            <button
              type="button"
              onClick={() => handleDeltaSeek(-10)}
              disabled={!isHost || !currentTrack}
              aria-label="-10s, seek back"
              className="nocturne-pressable btn-nocturne-ghost relative min-h-[44px] sm:min-h-0 px-2 sm:px-1.5 h-10 sm:h-8 rounded-lg flex items-center justify-center text-[12px] font-mono tabular-nums font-medium text-[#181512] dark:text-[#F5F2EB] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-45 disabled:cursor-not-allowed"
              title={isHost ? 'Seek back 10s (Left Arrow)' : 'Host controls playback'}
            >
              <span
                className={`inline-block transition-transform duration-[180ms] ease-[var(--ease-out)] ${
                  skipKick?.dir === 'back' ? '-rotate-[15deg]' : 'rotate-0'
                }`}
              >
                -10s
              </span>
            </button>

            {/* Circular Primary Keycap Play/Pause Button (Strictly 42px+) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isHost) {
                  togglePlay();
                }
              }}
              disabled={!isHost || !currentTrack}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className={`btn-nocturne-primary relative z-10 w-[44px] h-[44px] rounded-full flex items-center justify-center active:scale-[0.94] transition-transform duration-[140ms] disabled:opacity-45 shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                playDetentFlash ? 'scale-[0.94]' : ''
              }`}
              title={isHost ? (isPlaying ? 'Pause' : 'Play') : 'Host controls playback'}
            >
              <span key={isPlaying ? 'pause' : 'play'} className="nocturne-icon-blur-swap">
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current translate-x-0.5" />
                )}
              </span>
            </button>

            {/* +10s Seek Button */}
            <button
              type="button"
              onClick={() => handleDeltaSeek(10)}
              disabled={!isHost || !currentTrack}
              aria-label="+10s, seek forward"
              className="nocturne-pressable btn-nocturne-ghost relative min-h-[44px] sm:min-h-0 px-2 sm:px-1.5 h-10 sm:h-8 rounded-lg flex items-center justify-center text-[12px] font-mono tabular-nums font-medium text-[#181512] dark:text-[#F5F2EB] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-45 disabled:cursor-not-allowed"
              title={isHost ? 'Seek forward 10s (Right Arrow)' : 'Host controls playback'}
            >
              <span
                className={`inline-block transition-transform duration-[180ms] ease-[var(--ease-out)] ${
                  skipKick?.dir === 'fwd' ? 'rotate-[15deg]' : 'rotate-0'
                }`}
              >
                +10s
              </span>
            </button>

            {/* Skip Track Button */}
            <button
              type="button"
              onClick={() => {
                if (isHost) {
                  skipTrack(true);
                }
              }}
              disabled={!isHost || !currentTrack}
              aria-label="Skip track"
              className="btn-nocturne-ghost min-h-[44px] min-w-[40px] sm:min-h-0 sm:min-w-0 w-9 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[#181512] dark:text-[#F5F2EB] hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-45 disabled:cursor-not-allowed"
              title={isHost ? 'Skip Track' : 'Host controls playback'}
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>

          {/* Right: Speed, Quality, Honest Sync Indicator + Local Elastic Volume Slider */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 ml-auto">
            {/* Synced Playback Speed Cycler Pill (<NumberFlow>) */}
            {currentTrack && (
              isHost ? (
                <button
                  type="button"
                  aria-label="Playback speed"
                  onClick={() => {
                    const rates = [0.75, 1, 1.25, 1.5, 2];
                    const idx = rates.indexOf(playbackRate);
                    const nextRate = rates[(idx + 1) % rates.length];
                    setPlaybackRate(nextRate);
                  }}
                  className="nocturne-pressable nocturne-tabular hidden md:inline-flex items-center justify-center min-w-[54px] h-7 px-2 rounded-md bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-primary)] cursor-pointer hover:border-black/[0.22] dark:hover:border-white/[0.22]"
                  title="Cycle synced playback speed"
                >
                  <NumberFlow
                    value={playbackRate}
                    suffix="x"
                    format={{ minimumFractionDigits: 0, maximumFractionDigits: 2 }}
                  />
                </button>
              ) : playbackRate !== 1 ? (
                <span
                  className="nocturne-tabular min-w-[54px] inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-[#EAE5DC] dark:bg-[#1D1B18] border border-black/[0.11] dark:border-white/[0.10] text-xs font-mono text-[#181512] dark:text-[#F5F2EB] shrink-0"
                  title="Synced playback speed (Host controlled)"
                >
                  <NumberFlow
                    value={playbackRate}
                    suffix="x"
                    format={{ minimumFractionDigits: 0, maximumFractionDigits: 2 }}
                  />
                </span>
              ) : null
            )}

            {/* Local Video Quality Pill (per-viewer, never broadcast) */}
            {isVideoVisible && (
              <select
                aria-label="Video quality"
                value={preferredQuality}
                onChange={(e) => {
                  const q = e.target.value as 'default' | 'hd1080' | 'hd720' | 'large' | 'medium';
                  setPreferredQuality(q);
                  const qMap: Record<string, string> = {
                    default: 'Auto',
                    hd1080: '1080p',
                    hd720: '720p',
                    large: '480p',
                    medium: '360p',
                  };
                  setActiveQualityLabel(qMap[q] || 'Auto');
                  const player = ytPlayerInstanceRef.current;
                  try {
                    player?.setPlaybackQuality?.(q);
                    player?.setPlaybackQualityRange?.(q, q);
                  } catch {}
                }}
                className="hidden md:inline-flex h-7 px-1.5 rounded-md bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[10px] sm:text-xs font-mono text-[var(--text-primary)] cursor-pointer focus:outline-none focus:border-[#8B5CF6]"
                title={`Local video quality (${activeQualityLabel})`}
              >
                <option value="default">Auto</option>
                <option value="hd1080">1080p</option>
                <option value="hd720">720p</option>
                <option value="large">480p</option>
                <option value="medium">360p</option>
              </select>
            )}

            {/* Honest Sync Indicator (Hidden on narrow <sm mobile to avoid an unexplained bare dot beside Mute) */}
            {!currentTrack ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-[var(--text-muted)] shrink-0" title="No track playing">
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
                <span>Idle</span>
              </span>
            ) : currentRoom?.host?.isListening === false ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-amber-700 dark:text-amber-300 shrink-0" title="Host is currently disconnected">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-700 dark:bg-amber-300" />
                <span>Host Offline</span>
              </span>
            ) : isSeekingDueToSyncRef.current ? (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-amber-700 dark:text-amber-300 shrink-0" title="Synchronizing drift">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-700 dark:bg-amber-300 animate-pulse" />
                <span>Syncing</span>
              </span>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-emerald-700 dark:text-emerald-400 shrink-0" title="Playback in lockstep">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 dark:bg-emerald-400" />
                <span>Synced</span>
              </span>
            )}

            {/* Local Elastic Volume Slider */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="min-h-[40px] min-w-[40px] w-10 h-10 sm:min-h-0 sm:min-w-0 sm:w-7 sm:h-7 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0"
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                <span
                  key={isMuted || volume === 0 ? 'muted' : volume < 50 ? 'low' : 'high'}
                  className="nocturne-icon-swap"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-[#A8281D] dark:text-[#F26D5E]" />
                  ) : volume < 50 ? (
                    <Volume1 className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </span>
              </button>

              {/* Slim Violet Volume Track with 10px Thumb (Hidden on < md) */}
              <div className="hidden md:flex w-20 md:w-24 h-1.5 bg-[#0B0B0F] border border-white/[0.07] rounded-full relative items-center cursor-pointer group">
                <div
                  className="h-full bg-[#8B5CF6] rounded-full transition-all"
                  style={{ width: `${isMuted ? 0 : volume}%` }}
                />
                <div
                  className="w-2.5 h-2.5 rounded-full bg-white absolute -translate-x-1/2 shadow transition-all"
                  style={{ left: `${isMuted ? 0 : volume}%` }}
                />
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  aria-label="Volume slider"
                />
              </div>

              <span className="hidden sm:inline font-mono text-xs text-[var(--text-muted)] tabular-nums w-8 text-right">
                {isMuted ? '0%' : `${volume}%`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
