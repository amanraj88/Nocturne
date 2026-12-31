import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useHotkeys } from 'react-hotkeys-hook';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { useLounge } from '@/context/LoungeContext';
import { Tooltip } from '@/components/ui/Tooltip';
import { NocturneWordmark } from '@/components/ui/NocturneWordmark';
import {
  DEFAULT_SPIDER_ASSET_SRC,
  NocturneHangingSpider,
  NocturneWordmarkSilk,
} from '@/components/home/NocturneSpider';
import { ListenerAvatarGroup } from '@/components/lounge/ListenerAvatarGroup';
import { KeyboardShortcutsModal } from '@/components/lounge/KeyboardShortcutsModal';
import { ActiveRoomGuardModal } from '@/components/lounge/ActiveRoomGuardModal';
import { VinylStage } from '@/components/lounge/VinylStage';
import { QueueDock } from '@/components/lounge/QueueDock';
import { SocialDock } from '@/components/lounge/SocialDock';
import { SharePassModal } from '@/components/lounge/SharePassModal';
import { TearButton } from '@/components/lounge/TearButton';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { Popover } from '@base-ui/react/popover';
import { Switch } from '@base-ui/react/switch';
import { SessionRecapModal } from '@/components/lounge/SessionRecapModal';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import type { Track } from '@/types';
import { MoodAtmosphereId, VALID_MOOD_IDS, createRainAmbienceController, resolveMoodAtmosphere } from '@/lib/moodAtmospheres';
import { useLiveDocumentTitle } from '@/hooks/useLiveDocumentTitle';
import {
  clearPersistedReceiptState,
  loadPersistedReceiptState,
  mergePlayedTracks,
  savePersistedReceiptState,
} from '@/lib/receiptPersistence';
import { getRoomDisplayUrl, getRoomShareUrl } from '@/lib/utils';
import { extractRoomCode } from '@/lib/roomCode';
import {
  Sun,
  Moon,
  ChevronLeft,
  ChevronDown,
  Check,
  MessageSquare,
  Users,
  Pencil,
  Copy,
  X,
  Radio,
  Globe,
  Lock,
  Bookmark,
  BookmarkCheck,
  Loader2,
  MoreHorizontal,
  CloudRain,
  Keyboard,
  ListMusic,
  Eye,
  EyeOff,
  LogOut,
  Power,
  Share2,
  Ticket,
  Receipt,
  Search,
  Crown,
  Link2,
  Plus,
} from 'lucide-react';

export default function RoomPage() {
  const router = useRouter();
  const { id } = router.query;
  const {
    currentRoom,
    roomLoadState,
    resolveAndSetRoom,
    queue,
    members,
    chatMessages,
    currentTrack,
    isPlaying,
    playbackStatus,
    isPlaybackAdvancing,
    clientId,
    authUid,
    clientName,
    setClientName,
    theme,
    toggleTheme,
    leaveRoom,
    endRoom,
    isHost,
    isAdmin,
    canControlPlayback,
    promoteToHost,
    promoteToAdmin,
    isRoomSaved,
    toggleSaveRoom,
    toggleRoomVisibility,
    saveCurrentQueueAsPlaylist,
    launchSavedPlaylistRoom,
    isCreatingRoom,
    linkedPlaylist,
    queuePlaylistStatus,
    lastImportedPlaylistName,
    setIsCreateRoomOpen,
    isSearchOpen,
    setIsSearchOpen,
    togglePlay,
    seekByDelta,
    toggleMute,
    isFullscreen,
    requestVideoSlotSync,
  } = useLounge();

  const [isMounted, setIsMounted] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const isLeavingRef = useRef(false);
  const [isLeaveMenuOpen, setIsLeaveMenuOpen] = useState(false);
  const [isEndModalOpen, setIsEndModalOpen] = useState(false);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [isClosingSessionFlow, setIsClosingSessionFlow] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isTogglingVisibility, setIsTogglingVisibility] = useState(false);
  const [visibilityNotice, setVisibilityNotice] = useState<string | null>(null);
  const [isAvatarPopoverOpen, setIsAvatarPopoverOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const isEditingNameRef = useRef(false);
  isEditingNameRef.current = isEditingName;
  const [newNameInput, setNewNameInput] = useState('');
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [confirmingPromoteId, setConfirmingPromoteId] = useState<string | null>(null);
  const [promoteNotice, setPromoteNotice] = useState<string | null>(null);
  const [activeMood, setActiveMood] = useState<MoodAtmosphereId | null>(null);
  const [isFocusChatHidden, setIsFocusChatHidden] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeMobileSheet, setActiveMobileSheet] = useState<'none' | 'chat' | 'queue' | 'listeners' | 'more'>('none');
  const [mobileStageMode, setMobileStageMode] = useState<'video' | 'artwork'>('artwork');
  const [splitSnapPoint, setSplitSnapPoint] = useState<number | string | null>(0.8);
  const [isSharePassOpen, setIsSharePassOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const shortcutsBtnRef = useRef<HTMLButtonElement | null>(null);
  const passBtnRef = useRef<HTMLButtonElement | null>(null);
  const recapBtnRef = useRef<HTMLButtonElement | null>(null);
  const leaveBtnRef = useRef<HTMLButtonElement | null>(null);
  const [arrivalFlashName, setArrivalFlashName] = useState<string | null>(null);
  const prevParticipantIdsRef = useRef<Set<string> | null>(null);
  const arrivalFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playedHistory, setPlayedHistory] = useState<Track[]>([]);
  const [totalListenedSeconds, setTotalListenedSeconds] = useState(0);
  const totalListenedSecondsRef = useRef(0);
  totalListenedSecondsRef.current = totalListenedSeconds;
  const playedHistoryRef = useRef<Track[]>([]);
  playedHistoryRef.current = playedHistory;
  const receiptRoomKey = (currentRoom?.slug || (typeof id === 'string' ? id : '')).trim().toLowerCase();
  const receiptRoomKeyRef = useRef(receiptRoomKey);
  receiptRoomKeyRef.current = receiptRoomKey;
  const hydratedReceiptKeyRef = useRef<string>('');
  const activeTrackTimerRef = useRef<{ key: string; seconds: number; track: Track } | null>(null);
  const prevTrackedTrackRef = useRef<{ key: string; track: Track; playedSeconds: number } | null>(null);
  const isPlayingLiveRef = useRef<boolean>(isPlaying);
  isPlayingLiveRef.current = isPlaying;
  const playbackStatusLiveRef = useRef(playbackStatus);
  playbackStatusLiveRef.current = playbackStatus;
  const isPlaybackAdvancingLiveRef = useRef(isPlaybackAdvancing);
  isPlaybackAdvancingLiveRef.current = isPlaybackAdvancing;
  const [recapModalData, setRecapModalData] = useState<{
    open: boolean;
    afterEnd: boolean;
    tracks: Track[];
    fullQueueTracks?: Track[];
    roomTitle: string;
    roomSlug: string;
    hostName: string;
    listenerCount: number;
    durationLabel: string;
    roomId?: string;
  } | null>(null);
  const [mobileTab, setMobileTab] = useState<'queue' | 'chat' | 'people'>('chat');
  const [hasUnreadChat, setHasUnreadChat] = useState(false);
  const [isLookupTimedOut, setIsLookupTimedOut] = useState(false);
  const [blockedTargetSlug, setBlockedTargetSlug] = useState<string | null>(null);
  const [guardBusyAction, setGuardBusyAction] = useState<'leave' | 'end' | null>(null);
  const [isRetryingConnection, setIsRetryingConnection] = useState(false);
  const [retrySlugInput, setRetrySlugInput] = useState('');
  const [retrySlugError, setRetrySlugError] = useState<string | null>(null);
  const [isRetryShaking, setIsRetryShaking] = useState(false);
  const retryShakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [queueBadgePop, setQueueBadgePop] = useState(false);

  useEffect(() => {
    if (roomLoadState !== 'loading' || isLookupTimedOut) {
      setIsRetryingConnection(false);
    }
  }, [roomLoadState, isLookupTimedOut]);

  useEffect(() => {
    return () => {
      if (retryShakeTimerRef.current) clearTimeout(retryShakeTimerRef.current);
    };
  }, []);

  const triggerRetryShake = () => {
    setIsRetryShaking(false);
    if (retryShakeTimerRef.current) clearTimeout(retryShakeTimerRef.current);
    requestAnimationFrame(() => {
      setIsRetryShaking(true);
      retryShakeTimerRef.current = setTimeout(() => setIsRetryShaking(false), 300);
    });
  };

  const handleNotFoundRetrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = extractRoomCode(retrySlugInput);
    if (!slug) {
      setRetrySlugError('Enter a valid NOCTURNE room code or invite link.');
      triggerRetryShake();
      return;
    }
    setRetrySlugError(null);
    setRetrySlugInput('');
    void router.push(`/room/${encodeURIComponent(slug)}`);
  };

  const handleNotFoundRetryPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted || !pasted.trim()) return;
    const extracted = extractRoomCode(pasted);
    e.preventDefault();
    if (extracted) {
      setRetrySlugInput(extracted);
      setRetrySlugError(null);
    } else {
      setRetrySlugError('Invalid room link or code.');
      triggerRetryShake();
    }
  };
  const prevQueueCountRef = useRef<number>(queue.length);
  const prevChatCountRef = useRef<number>(chatMessages.length);

  useEffect(() => {
    if (queue.length > prevQueueCountRef.current) {
      setQueueBadgePop(false);
      const raf = requestAnimationFrame(() => setQueueBadgePop(true));
      const t = setTimeout(() => setQueueBadgePop(false), 240);
      prevQueueCountRef.current = queue.length;
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(t);
      };
    }
    prevQueueCountRef.current = queue.length;
  }, [queue.length]);
  const [isRainOn, setIsRainOn] = useState(false);
  const rainControllerRef = useRef<ReturnType<typeof createRainAmbienceController> | null>(null);
  const rosterNameInputRef = useRef<HTMLInputElement | null>(null);
  const leaveMenuRef = useRef<HTMLDivElement | null>(null);
  const userOverrodeMoodRef = useRef<boolean>(false);

  const resolvedMobileMood = activeMood || resolveMoodAtmosphere(currentRoom?.vibeTag || currentRoom?.slug || currentRoom?.title)?.id || null;

  useEffect(() => {
    if (resolvedMobileMood !== 'Sad' && isRainOn) {
      rainControllerRef.current?.stop();
      setIsRainOn(false);
    }
  }, [resolvedMobileMood, isRainOn]);

  useEffect(() => {
    if (isSearchOpen) {
      setActiveMobileSheet('none');
      setIsMobileMenuOpen(false);
    }
  }, [isSearchOpen]);

  const openMobileSheet = (sheet: 'none' | 'chat' | 'queue' | 'listeners' | 'more') => {
    if (sheet !== 'none') {
      setIsSearchOpen(false);
    }
    if (sheet === 'chat' || sheet === 'queue') {
      setMobileTab(sheet);
      setSplitSnapPoint(mobileStageMode === 'video' ? 0.58 : 0.8);
    }
    setIsMobileMenuOpen(sheet === 'more');
    setActiveMobileSheet(sheet);
  };

  useEffect(() => {
    const isViewingChat = mobileTab === 'chat' || activeMobileSheet === 'chat';
    if (isViewingChat) {
      setHasUnreadChat(false);
      prevChatCountRef.current = chatMessages.length;
      return;
    }
    if (chatMessages.length > prevChatCountRef.current) {
      setHasUnreadChat(true);
    }
    prevChatCountRef.current = chatMessages.length;
  }, [chatMessages.length, mobileTab, activeMobileSheet]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const lockDocumentScroll = () => {
      if (window.innerWidth < 1024 && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', lockDocumentScroll);
    vv?.addEventListener('scroll', lockDocumentScroll);
    window.addEventListener('focusin', lockDocumentScroll);

    return () => {
      vv?.removeEventListener('resize', lockDocumentScroll);
      vv?.removeEventListener('scroll', lockDocumentScroll);
      window.removeEventListener('focusin', lockDocumentScroll);
    };
  }, []);

  useEffect(() => {
    requestVideoSlotSync();
  }, [activeMobileSheet, mobileStageMode, isFullscreen, requestVideoSlotSync]);

  useEffect(() => {
    return () => {
      rainControllerRef.current?.dispose();
      rainControllerRef.current = null;
    };
  }, []);

  const handleToggleRainAmbience = () => {
    if (typeof window === 'undefined') return;
    if (!rainControllerRef.current) {
      rainControllerRef.current = createRainAmbienceController();
    }
    if (isRainOn) {
      rainControllerRef.current.stop();
      setIsRainOn(false);
    } else {
      rainControllerRef.current.start();
      setIsRainOn(true);
    }
  };

  useEffect(() => {
    userOverrodeMoodRef.current = false;
    setActiveMood(null);
    activeTrackTimerRef.current = null;
    prevTrackedTrackRef.current = null;
  }, [id]);

  useEffect(() => {
    if (!receiptRoomKey) return;
    const persisted = loadPersistedReceiptState(receiptRoomKey);
    if (hydratedReceiptKeyRef.current !== receiptRoomKey) {
      hydratedReceiptKeyRef.current = receiptRoomKey;
      setPlayedHistory(persisted.playedHistory);
      setTotalListenedSeconds(persisted.listenedSeconds);
    } else if (persisted.listenedSeconds > 0 || persisted.playedHistory.length > 0) {
      setPlayedHistory((prev) => mergePlayedTracks(persisted.playedHistory, prev));
      setTotalListenedSeconds((prev) => Math.max(prev, persisted.listenedSeconds));
    }
  }, [receiptRoomKey]);

  // Track cumulative playback time and record ONLY tracks that actually played (>= 10s or transitioned after playing)
  useEffect(() => {
    const currKey = currentTrack ? (currentTrack.youtubeId || currentTrack.id) : '';
    const prev = prevTrackedTrackRef.current;
    if (prev && prev.key !== currKey && prev.playedSeconds >= 3) {
      setPlayedHistory((list) => {
        const last = list[list.length - 1];
        if (last && (last.youtubeId || last.id) === prev.key) return list;
        if (list.some((t) => (t.youtubeId || t.id) === prev.key)) return list;
        return [...list, prev.track];
      });
    }

    if (!currentTrack || !currKey) {
      activeTrackTimerRef.current = null;
      prevTrackedTrackRef.current = null;
      return;
    }

    if (!activeTrackTimerRef.current || activeTrackTimerRef.current.key !== currKey) {
      activeTrackTimerRef.current = { key: currKey, seconds: 0, track: currentTrack };
    } else {
      activeTrackTimerRef.current.track = currentTrack;
    }
    prevTrackedTrackRef.current = {
      key: currKey,
      track: currentTrack,
      playedSeconds: activeTrackTimerRef.current.seconds,
    };
  }, [currentTrack]);

  useEffect(() => {
    if (!currentTrack || !isPlaying || !isPlaybackAdvancing || (playbackStatus !== 'playing' && playbackStatus !== 'muted')) return;
    const timer = setInterval(() => {
      if (
        !isPlayingLiveRef.current ||
        !isPlaybackAdvancingLiveRef.current ||
        (playbackStatusLiveRef.current !== 'playing' && playbackStatusLiveRef.current !== 'muted')
      ) {
        return;
      }
      setTotalListenedSeconds((s) => {
        const nextTotal = s + 1;
        totalListenedSecondsRef.current = nextTotal;
        return nextTotal;
      });
      const curr = activeTrackTimerRef.current;
      if (!curr) {
        if (receiptRoomKeyRef.current) {
          savePersistedReceiptState(receiptRoomKeyRef.current, {
            listenedSeconds: totalListenedSecondsRef.current,
            playedHistory: playedHistoryRef.current,
          });
        }
        return;
      }
      curr.seconds += 1;
      prevTrackedTrackRef.current = {
        key: curr.key,
        track: curr.track,
        playedSeconds: curr.seconds,
      };
      const mergedTracks = curr.seconds >= 1
        ? mergePlayedTracks(playedHistoryRef.current, [curr.track])
        : playedHistoryRef.current;
      if (curr.seconds >= 10) {
        setPlayedHistory((list) => {
          const last = list[list.length - 1];
          if (last && (last.youtubeId || last.id) === curr.key) return list;
          if (list.some((t) => (t.youtubeId || t.id) === curr.key)) return list;
          const nextList = [...list, curr.track];
          playedHistoryRef.current = nextList;
          return nextList;
        });
      }
      if (receiptRoomKeyRef.current) {
        savePersistedReceiptState(receiptRoomKeyRef.current, {
          listenedSeconds: totalListenedSecondsRef.current,
          playedHistory: mergedTracks,
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [currentTrack, isPlaying, playbackStatus, isPlaybackAdvancing]);

  useEffect(() => {
    if (!router.isReady || userOverrodeMoodRef.current) return;
    const qMood = typeof router.query.mood === 'string' ? router.query.mood : null;
    if (qMood) {
      const fromQuery = resolveMoodAtmosphere(qMood);
      if (fromQuery) {
        setActiveMood(fromQuery.id);
        return;
      }
    }
    const fromRoom = currentRoom?.vibeTag || currentRoom?.slug || currentRoom?.title;
    if (fromRoom) {
      const resolved = resolveMoodAtmosphere(fromRoom);
      if (resolved) {
        setActiveMood(resolved.id);
      }
    }
  }, [router.isReady, router.query.mood, currentRoom?.id, currentRoom?.vibeTag, currentRoom?.slug, currentRoom?.title]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFocusQueue = () => {
      if (window.innerWidth < 1024) {
        setMobileTab('queue');
      }
    };
    window.addEventListener('nocturne:focus-queue-search', handleFocusQueue);
    return () => window.removeEventListener('nocturne:focus-queue-search', handleFocusQueue);
  }, []);

  useEffect(() => {
    if (isLeavingRef.current) return;
    if (router.isReady && typeof id === 'string') {
      const normalizedTarget = id.trim().toLowerCase();
      const activeId = (currentRoom?.id || '').trim().toLowerCase();
      const activeSlug = (currentRoom?.slug || '').trim().toLowerCase();
      if (
        activeId &&
        activeSlug &&
        normalizedTarget &&
        normalizedTarget !== activeId &&
        normalizedTarget !== activeSlug
      ) {
        setBlockedTargetSlug(id);
        return;
      }
      setBlockedTargetSlug(null);
      setIsLookupTimedOut(false);
      void resolveAndSetRoom(id);
    }
  }, [router.isReady, id, currentRoom?.id, currentRoom?.slug, resolveAndSetRoom]);

  useEffect(() => {
    if (roomLoadState !== 'loading') {
      setIsLookupTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsLookupTimedOut(true);
    }, 9500);
    return () => window.clearTimeout(timer);
  }, [roomLoadState, isMounted, currentRoom?.id, id]);

  const closeRoster = () => {
    setIsAvatarPopoverOpen(false);
    setIsEditingName(false);
    setConfirmingPromoteId(null);
  };

  useEffect(() => {
    if (!isEditingName) return;
    const raf = requestAnimationFrame(() => {
      rosterNameInputRef.current?.focus();
      rosterNameInputRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
  }, [isEditingName]);

  // Close Host Leave/End dropdown on outside click or Escape
  useEffect(() => {
    if (!isLeaveMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (leaveMenuRef.current && !leaveMenuRef.current.contains(e.target as Node)) {
        setIsLeaveMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLeaveMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLeaveMenuOpen]);

  const handlePromoteAdmin = async (targetUserId: string, targetUserName: string, demote = false) => {
    setConfirmingPromoteId(null);
    setPromotingId(targetUserId);
    try {
      const res = await promoteToAdmin(targetUserId, targetUserName, demote);
      if (res.success) {
        setPromoteNotice(
          demote ? `${targetUserName} is now a Listener` : `${targetUserName} promoted to Admin`
        );
        setTimeout(() => setPromoteNotice(null), 4000);
      } else {
        setPromoteNotice(res.error || 'Failed to update member role');
        setTimeout(() => setPromoteNotice(null), 4000);
      }
    } catch {
      setPromoteNotice('Failed to update member role');
      setTimeout(() => setPromoteNotice(null), 4000);
    } finally {
      setPromotingId(null);
    }
  };

  const handlePromoteHost = async (targetUserId: string, targetUserName: string) => {
    if (confirmingPromoteId !== targetUserId) {
      setConfirmingPromoteId(targetUserId);
      return;
    }
    setConfirmingPromoteId(null);
    setPromotingId(targetUserId);
    try {
      const res = await promoteToHost(targetUserId, targetUserName);
      if (res.success) {
        setPromoteNotice(`Handed over host to ${targetUserName}`);
        setTimeout(() => setPromoteNotice(null), 4000);
      } else {
        setPromoteNotice(res.error || 'Failed to transfer host');
        setTimeout(() => setPromoteNotice(null), 4000);
      }
    } catch {
      setPromoteNotice('Failed to transfer host');
      setTimeout(() => setPromoteNotice(null), 4000);
    } finally {
      setPromotingId(null);
    }
  };

  const handleCopyInvite = async () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const rawSlug = currentRoom.slug || (typeof id === 'string' ? id : '');
    const url = `${window.location.origin}/room/${encodeURIComponent(rawSlug)}`;
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setIsCopied(true);
      toast.success('Invite link copied');
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/room/${currentRoom.slug || id}`;
    const roomTitle = currentRoom.title || 'NOCTURNE Listening Room';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: roomTitle,
          text: `Join "${roomTitle}" on NOCTURNE`,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    await handleCopyInvite();
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (newNameInput.trim()) {
      setClientName(newNameInput.trim());
      setIsEditingName(false);
    }
  };

  const handleLeaveOnly = async () => {
    if (isLeavingRef.current) return;
    isLeavingRef.current = true;
    setIsLeaveMenuOpen(false);
    setIsMobileMenuOpen(false);
    setIsLeaving(true);
    try {
      await Promise.race([
        leaveRoom(),
        new Promise((resolve) => setTimeout(resolve, 450)),
      ]);
    } catch (e) {
      console.warn('[NOCTURNE] Leave room error:', e);
    } finally {
      void router.replace('/rooms');
    }
  };

  const formatListeningDuration = (seconds: number) => {
    const clean = Math.max(0, Math.floor(seconds));
    if (clean < 60) return `${clean}s listened`;
    const mins = Math.floor(clean / 60);
    const secs = clean % 60;
    if (mins < 60) {
      return secs > 0 ? `${mins}m ${secs}s listened` : `${mins}m listened`;
    }
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hrs}h ${remMins}m listened` : `${hrs}h listened`;
  };

  const buildReceiptTracks = () => {
    const list = [...playedHistory];
    if (currentTrack) {
      const currKey = currentTrack.youtubeId || currentTrack.id;
      if (!list.some((t) => (t.youtubeId || t.id) === currKey)) {
        list.push(currentTrack);
      }
    }
    return list;
  };

  const getCapturedListenedSeconds = () =>
    Math.max(totalListenedSeconds, activeTrackTimerRef.current?.seconds || 0);

  const openMidSessionRecap = () => {
    const tracks = buildReceiptTracks();
    setIsMobileMenuOpen(false);
    setActiveMobileSheet('none');
    setRecapModalData({
      open: true,
      afterEnd: false,
      tracks,
      fullQueueTracks: [...queue],
      roomTitle: currentRoom?.title || 'NOCTURNE Session',
      roomSlug: currentRoom?.slug || (typeof id === 'string' ? id : ''),
      hostName: currentRoom?.host?.name || clientName || 'Host',
      listenerCount: Math.max(1, allParticipants.length),
      durationLabel: formatListeningDuration(getCapturedListenedSeconds()),
      roomId: currentRoom?.id,
    });
  };

  const executeEndRoom = async () => {
    if (isEndingSession) return;
    setIsEndingSession(true);
    setIsClosingSessionFlow(true);
    const capturedFullQueue = [...queue];
    const capturedTracks = buildReceiptTracks();
    const capturedDuration = formatListeningDuration(getCapturedListenedSeconds());
    const capturedSnapshot =
      capturedTracks.length > 0 || capturedFullQueue.length > 0
        ? {
            open: true,
            afterEnd: true,
            tracks: capturedTracks,
            fullQueueTracks: capturedFullQueue,
            roomTitle: currentRoom?.title || 'NOCTURNE Session',
            roomSlug: currentRoom?.slug || (typeof id === 'string' ? id : ''),
            hostName: currentRoom?.host?.name || clientName || 'Host',
            listenerCount: Math.max(1, allParticipants.length),
            durationLabel: capturedDuration,
            roomId: currentRoom?.id,
          }
        : null;

    setIsLeaveMenuOpen(false);
    setIsMobileMenuOpen(false);
    setIsEndModalOpen(false);
    isLeavingRef.current = true;
    setIsLeaving(true);
    try {
      await Promise.race([
        endRoom(),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch (e) {
      console.warn('[NOCTURNE] End room error:', e);
    } finally {
      clearPersistedReceiptState(receiptRoomKeyRef.current);
      setIsEndingSession(false);
      if (capturedSnapshot) {
        setRecapModalData(capturedSnapshot);
        isLeavingRef.current = false;
        setIsLeaving(false);
      } else {
        void router.replace('/rooms');
      }
    }
  };

  const handleSmartEndRoomTrigger = async () => {
    setIsLeaveMenuOpen(false);
    setIsMobileMenuOpen(false);
    setIsEndModalOpen(true);
  };

  const roomName = (currentRoom as any)?.name || currentRoom?.title;
  const pageTitle = roomName ? `${roomName} | NOCTURNE` : 'Room | NOCTURNE';

  const livePageTitle = useLiveDocumentTitle({
    isActiveRoom: Boolean(roomLoadState === 'ready' && currentRoom?.id && !isLeaving),
    isPlaying,
    isPlaybackAdvancing,
    playbackStatus,
    trackTitle: currentTrack?.title,
    fallbackTitle: pageTitle,
  });

  // Build full participant list with unique IDs
  const allParticipants = React.useMemo(() => {
    const list = [...members];
    const selfIds = new Set([authUid, clientId].filter(Boolean));
    // Ensure current user is in participants list
    if (!list.some((m) => Boolean(m.id && selfIds.has(m.id)))) {
      list.push({
        id: authUid || clientId,
        name: clientName,
        role: isHost ? 'host' : isAdmin ? 'cohost' : 'listener',
        isListening: true,
        joinedAt: 'Just now',
      });
    }
    return list;
  }, [members, authUid, clientId, clientName, isHost, isAdmin, currentRoom.host]);

  // Participant initials helper
  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const renderRosterAvatar = (
    name: string,
    userIsHost: boolean,
    _userIsAdmin: boolean,
    _size: 'sm' | 'md' = 'sm'
  ) => {
    const avatarTone = userIsHost
      ? 'bg-[#141312] text-[#F5F2EB] ring-1 ring-black/15 dark:bg-[#E8E8E6] dark:text-[#0A0A0B] dark:ring-white/25'
      : 'bg-[#E7E2D8] text-[#1C1917] border border-black/[0.08] dark:bg-[#222227] dark:text-[#E4E4E7] dark:border-white/[0.10]';

    return (
      <div className="relative shrink-0">
        <span
          className={`w-8 h-8 text-[11px] rounded-full ${avatarTone} font-semibold flex items-center justify-center`}
        >
          {getInitials(name)}
        </span>
        <span
          aria-hidden="true"
          className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-[#E55343] ring-2 ring-[#F7F4EE] dark:ring-[#111114]"
        />
      </div>
    );
  };

  const renderRoleBadge = (userIsHost: boolean, userIsAdmin: boolean) => {
    if (userIsHost) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-[#141312]/[0.08] text-[#141312] border border-black/[0.10] dark:bg-white/[0.10] dark:text-[#F5F5F4] dark:border-white/[0.14]">
          <Crown className="w-[11px] h-[11px]" aria-hidden="true" />
          <span>Host</span>
        </span>
      );
    }
    if (userIsAdmin) {
      return (
        <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-black/[0.04] text-[#5C564E] border border-black/[0.08] dark:bg-white/[0.06] dark:text-[#A1A1AA] dark:border-white/[0.10]">
          Co-host
        </span>
      );
    }
    return null;
  };

  const anyModalOpen =
    isShortcutsOpen ||
    isSharePassOpen ||
    Boolean(recapModalData?.open) ||
    isEndModalOpen ||
    isMobileMenuOpen;
  const hotkeysEnabled = Boolean(roomLoadState === 'ready' && currentRoom?.id && !anyModalOpen);

  useHotkeys(
    'space',
    (e) => {
      e.preventDefault();
      if (isHost) {
        togglePlay();
        window.dispatchEvent(new CustomEvent('nocturne:play-detent'));
      }
    },
    { enabled: hotkeysEnabled, preventDefault: true },
    [hotkeysEnabled, isHost, togglePlay]
  );

  useHotkeys(
    'left',
    (e) => {
      e.preventDefault();
      if (isHost) seekByDelta(-10);
    },
    { enabled: hotkeysEnabled, preventDefault: true },
    [hotkeysEnabled, isHost, seekByDelta]
  );

  useHotkeys(
    'right',
    (e) => {
      e.preventDefault();
      if (isHost) seekByDelta(10);
    },
    { enabled: hotkeysEnabled, preventDefault: true },
    [hotkeysEnabled, isHost, seekByDelta]
  );

  useHotkeys(
    'm',
    () => {
      toggleMute();
    },
    { enabled: hotkeysEnabled },
    [hotkeysEnabled, toggleMute]
  );

  useHotkeys(
    'f',
    () => {
      window.dispatchEvent(new CustomEvent('nocturne:toggle-fullscreen'));
    },
    { enabled: hotkeysEnabled },
    [hotkeysEnabled]
  );

  useHotkeys(
    'slash',
    (e) => {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('nocturne:focus-queue-search'));
    },
    { enabled: hotkeysEnabled, preventDefault: true },
    [hotkeysEnabled]
  );

  useHotkeys(
    'shift+/',
    (e) => {
      e.preventDefault();
      setIsShortcutsOpen((o) => !o);
    },
    {
      enabled: Boolean(
        roomLoadState === 'ready' &&
          currentRoom?.id &&
          !isSharePassOpen &&
          !recapModalData?.open &&
          !isEndModalOpen
      ),
      preventDefault: true,
    },
    [roomLoadState, currentRoom?.id, isSharePassOpen, recapModalData?.open, isEndModalOpen]
  );

  // Arrival flash when a new immutable participant ID joins (skip initial hydration)
  useEffect(() => {
    if (roomLoadState !== 'ready' || !currentRoom?.id) {
      prevParticipantIdsRef.current = null;
      return;
    }
    const currentIds = new Set(allParticipants.map((p) => p.id));
    if (prevParticipantIdsRef.current === null) {
      prevParticipantIdsRef.current = currentIds;
      return;
    }
    const newlyJoined = allParticipants.find(
      (p) =>
        !prevParticipantIdsRef.current!.has(p.id) &&
        p.id !== clientId &&
        (!authUid || p.id !== authUid)
    );
    prevParticipantIdsRef.current = currentIds;
    if (newlyJoined) {
      setArrivalFlashName(newlyJoined.name);
      if (arrivalFlashTimerRef.current) clearTimeout(arrivalFlashTimerRef.current);
      arrivalFlashTimerRef.current = setTimeout(() => setArrivalFlashName(null), 2400);
    }
  }, [allParticipants, roomLoadState, currentRoom?.id, clientId, authUid]);

  useEffect(() => {
    return () => {
      if (arrivalFlashTimerRef.current) clearTimeout(arrivalFlashTimerRef.current);
    };
  }, []);

  return (
    <>
      <Head>
        <title>{livePageTitle}</title>
        <meta
          name="description"
          content={
            roomLoadState === 'ready'
              ? `Collaborative listening room: ${currentRoom.title}. ${currentRoom.description}`
              : 'NOCTURNE shared listening room.'
          }
        />
        <meta property="og:site_name" content="NOCTURNE" />
        <meta property="og:title" content={pageTitle} />
        <meta
          property="og:description"
          content={
            roomLoadState === 'ready'
              ? `Listen together in ${currentRoom.title} on NOCTURNE.`
              : 'NOCTURNE shared listening room.'
          }
        />
        <meta property="og:type" content="website" />
        <meta
          property="og:url"
          content={getRoomShareUrl(currentRoom?.slug || (typeof id === 'string' ? id : ''))}
        />
        <meta name="twitter:card" content="summary" />
      </Head>

      {isLeaving ? (
        <div className="nocturne-kissa min-h-screen bg-[#F5F2EB] dark:bg-[#000000] text-[#181512] dark:text-[#F5F5F4] md:bg-[#F3EFE6] md:dark:bg-[#12100E] md:text-[#181512] md:dark:text-[#EFECE4] flex items-center justify-center p-4 relative">
          <div aria-hidden="true" className="nocturne-grain" />
          <div className="relative z-10 flex flex-col items-center gap-3">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-[#E55343] shadow-[0_0_12px_rgba(229,83,67,0.7)] md:bg-[#DF4A38] md:shadow-[0_0_12px_rgba(223,74,56,0.65)] inline-block animate-pulse motion-reduce:animate-none"
            />
            <p className="text-xs font-mono tracking-[0.04em] text-[#5C564E] dark:text-[#A1A1AA] md:text-[#6E675E] md:dark:text-[#9E978E]">
              {isClosingSessionFlow || isEndingSession ? 'Closing session...' : 'Leaving room...'}
            </p>
          </div>
        </div>
      ) : !isMounted || roomLoadState !== 'ready' || !currentRoom?.id ? (
        roomLoadState === 'loading' && !isLookupTimedOut ? (
          <div
            role="status"
            aria-live="polite"
            aria-label="Loading listening room"
            className="nocturne-kissa min-h-[calc(100dvh-52px)] w-full bg-[#F5F2EB] dark:bg-[#000000] text-[var(--text-primary)] md:bg-[#F3EFE6] md:dark:bg-[#12100E] md:text-[var(--kissa-ink)] p-4 sm:p-6 flex flex-col gap-4 relative"
          >
            <div aria-hidden="true" className="nocturne-grain" />
            <span className="sr-only">Finding the room</span>
            {/* Top Bar Skeleton */}
            <div className="h-12 w-full rounded-[14px] bg-[#EAE5DC] dark:bg-[#0F0F10] border border-black/[0.08] dark:border-[#242426] md:rounded-none md:bg-transparent md:dark:bg-transparent md:border-0 md:border-b md:border-[var(--kissa-hairline)] px-4 flex items-center justify-between motion-reduce:animate-none animate-pulse">
              <div className="h-4 w-36 rounded bg-black/[0.08] dark:bg-white/[0.08]" />
              <div className="h-7 w-24 rounded-[8px] md:rounded-[4px] bg-black/[0.08] dark:bg-white/[0.08]" />
            </div>

            {/* 2-Column Live Room Skeleton */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0">
              {/* Left Stage Column */}
              <div className="lg:col-span-8 rounded-[20px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.08] dark:border-[#242426] md:rounded-none md:bg-transparent md:dark:bg-transparent md:border-0 p-5 flex flex-col justify-between gap-6 motion-reduce:animate-none animate-pulse">
                <div className="flex items-center justify-between">
                  <div className="h-4 w-28 rounded bg-black/[0.08] dark:bg-white/[0.08]" />
                  <div className="h-6 w-20 rounded-full md:rounded bg-black/[0.08] dark:bg-white/[0.08]" />
                </div>
                <div className="flex-1 flex items-center justify-center py-8">
                  <div className="w-48 h-48 sm:w-64 sm:h-64 rounded-2xl bg-[#EAE5DC] dark:bg-[#0A0A0B] border border-black/[0.06] dark:border-white/[0.06] md:rounded-full md:bg-[#EAE4D7] md:dark:bg-[#1A1714] md:border-[var(--kissa-hairline)]" />
                </div>
                <div className="space-y-3">
                  <div className="h-2 md:h-[2px] w-full rounded-full md:rounded-none bg-black/[0.08] dark:bg-white/[0.08]" />
                  <div className="flex items-center justify-center gap-4">
                    <div className="w-10 h-10 md:w-9 md:h-9 rounded-full bg-black/[0.08] dark:bg-white/[0.08]" />
                    <div className="w-12 h-12 md:w-11 md:h-11 rounded-full bg-black/[0.12] dark:bg-white/[0.12]" />
                    <div className="w-10 h-10 md:w-9 md:h-9 rounded-full bg-black/[0.08] dark:bg-white/[0.08]" />
                  </div>
                </div>
              </div>

              {/* Right Queue / Chat Column */}
              <div className="lg:col-span-4 rounded-[20px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.08] dark:border-[#242426] md:rounded-none md:bg-transparent md:dark:bg-transparent md:border-0 md:border-l md:border-[var(--kissa-hairline)] p-4 flex flex-col gap-3 motion-reduce:animate-none animate-pulse">
                <div className="h-9 md:h-8 w-full rounded-[10px] md:rounded-[4px] bg-black/[0.08] dark:bg-white/[0.08]" />
                <div className="space-y-2.5 flex-1">
                  {[1, 2, 3, 4].map((row) => (
                    <div key={row} className="h-14 md:h-12 w-full rounded-[12px] md:rounded-[2px] bg-[#EAE5DC] dark:bg-[#0A0A0B] md:dark:bg-[#1A1714]" />
                  ))}
                </div>
                <div className="h-10 md:h-9 w-full rounded-[10px] md:rounded-none bg-black/[0.08] dark:bg-white/[0.08]" />
              </div>
            </div>
          </div>
        ) : roomLoadState === 'ended' && (isClosingSessionFlow || isEndingSession || Boolean(recapModalData?.open)) ? (
        <div className="nocturne-kissa min-h-[calc(100dvh-52px)] bg-[#F5F2EB] dark:bg-[#000000] md:bg-[#F3EFE6] md:dark:bg-[#12100E]" />
        ) : (
        <div className="nocturne-kissa min-h-[calc(100dvh-52px)] bg-[#F5F2EB] dark:bg-[#000000] text-[var(--text-primary)] md:bg-[#F3EFE6] md:dark:bg-[#12100E] md:text-[var(--kissa-ink)] flex items-center justify-center px-4 py-12 relative">
          <div aria-hidden="true" className="nocturne-grain" />
          <section
            className="relative z-10 w-full max-w-md border border-black/[0.11] dark:border-[#242426] bg-[#FCFBF8] dark:bg-[#0F0F10] md:border-[var(--kissa-hairline)] md:bg-[#EAE4D7] md:dark:bg-[#1A1714] p-4 md:p-5 text-center rounded-[24px] md:rounded-[6px] shadow-xl transition-colors"
            aria-live="polite"
          >
            {isLookupTimedOut ? (
              <div role="alert" className="p-4 md:p-3">
                <p className="text-xs font-mono font-semibold text-[#B53024] dark:text-[#E55343] uppercase tracking-wider md:font-medium md:text-[#DF4A38] md:normal-case md:tracking-wide">
                  Connection timed out
                </p>
                <h1 className="mt-2 font-syne text-2xl font-bold text-[var(--text-primary)] md:font-serif md:font-normal md:text-[var(--kissa-ink)]">
                  Couldn&apos;t reach this room
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)] md:text-[var(--kissa-muted)]">
                  The room lookup took too long. Check your connection and try again.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    aria-disabled={isRetryingConnection || undefined}
                    onClick={() => {
                      if (isRetryingConnection) return;
                      setIsRetryingConnection(true);
                      setIsLookupTimedOut(false);
                      if (typeof id === 'string') void resolveAndSetRoom(id);
                    }}
                    className="btn-nocturne-primary nocturne-pressable rounded-[10px] md:rounded-[4px] md:bg-[#DF4A38] md:hover:bg-[#C93E2D] md:text-[#FAF8F4] md:border-0 px-5 py-2.5 text-sm font-semibold md:font-medium inline-flex items-center gap-2 aria-disabled:opacity-60 transition-colors"
                  >
                    {isRetryingConnection ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Retrying…</span>
                      </>
                    ) : (
                      <span>Retry</span>
                    )}
                  </button>
                  <Link
                    href="/rooms"
                    className="btn-nocturne-glass nocturne-pressable rounded-[10px] md:rounded-[4px] md:bg-transparent md:border-[var(--kissa-hairline)] md:hover:bg-[#181512]/[0.04] md:dark:hover:bg-[#EFECE4]/[0.045] px-5 py-2.5 text-sm font-medium md:text-[var(--kissa-ink)] inline-flex items-center transition-colors"
                  >
                    Back to Rooms
                  </Link>
                </div>
              </div>
            ) : roomLoadState === 'ended' ? (
              <div className="rounded-[14px] md:rounded-[4px] border border-dashed border-black/[0.16] dark:border-white/[0.16] bg-[#F5F2EB]/60 dark:bg-[#0A0A0B] md:border-[var(--kissa-hairline)] md:bg-[#F3EFE6]/60 md:dark:bg-[#12100E]/60 p-6">
                <span className="inline-block px-2.5 py-0.5 rounded-full md:rounded-none text-[11px] font-mono uppercase tracking-wider bg-black/[0.06] dark:bg-white/[0.08] text-[#5C564E] dark:text-[#A1A1AA] md:bg-transparent md:dark:bg-transparent md:normal-case md:tracking-normal md:text-[var(--kissa-muted)]">
                  Session archived · 410
                </span>
                <h1 className="mt-3 font-syne text-2xl font-bold text-[var(--text-primary)] md:font-serif md:font-normal md:text-[var(--kissa-ink)]">
                  This room has been closed
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)] md:text-[var(--kissa-muted)]">
                  The host has wrapped up this listening session.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsCreateRoomOpen(true)}
                    className="btn-nocturne-primary nocturne-pressable inline-flex items-center justify-center rounded-[10px] md:rounded-[4px] md:bg-[#DF4A38] md:hover:bg-[#C93E2D] md:text-[#FAF8F4] md:border-0 px-5 py-2.5 text-sm font-semibold md:font-medium transition-colors"
                  >
                    Open a new room
                  </button>
                  <Link
                    href="/rooms"
                    className="btn-nocturne-glass nocturne-pressable inline-flex items-center justify-center rounded-[10px] md:rounded-[4px] md:bg-transparent md:border-[var(--kissa-hairline)] md:hover:bg-[#181512]/[0.04] md:dark:hover:bg-[#EFECE4]/[0.045] px-5 py-2.5 text-sm font-medium md:text-[var(--kissa-ink)] transition-colors"
                  >
                    Back to Rooms
                  </Link>
                </div>
              </div>
            ) : roomLoadState === 'not-found' ? (
              <div className="p-4 md:p-3">
                <h1 className="mt-1 font-syne text-2xl font-bold text-[var(--text-primary)] md:font-serif md:font-normal md:text-[var(--kissa-ink)]">
                  Room not found
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)] md:text-[var(--kissa-muted)]">
                  This room has ended or the link is invalid.
                </p>

                <form
                  onSubmit={handleNotFoundRetrySubmit}
                  className={`mt-5 min-h-[46px] w-full rounded-[12px] md:rounded-[4px] bg-[#F5F2EB] dark:bg-[#0A0A0B] md:bg-[#F3EFE6] md:dark:bg-[#12100E] border transition-colors duration-150 focus-within:ring-2 md:focus-within:ring-1 p-1 pl-3 flex items-center gap-1.5 ${
                    isRetryShaking ? 'nocturne-error-shake' : ''
                  } ${
                    retrySlugError
                      ? 'border-[#B53024] dark:border-[#E55343] md:border-[#DF4A38] focus-within:border-[#B53024] dark:focus-within:border-[#E55343] focus-within:ring-[#B53024]/20 dark:focus-within:ring-[#E55343]/25'
                      : 'border-black/[0.11] dark:border-white/[0.10] md:border-[var(--kissa-hairline)] focus-within:border-black/[0.25] dark:focus-within:border-white/[0.25] focus-within:ring-[#181512]/15 dark:focus-within:ring-[#F5F2EB]/20'
                  }`}
                >
                  <input
                    type="text"
                    value={retrySlugInput}
                    onChange={(e) => {
                      setRetrySlugInput(e.target.value);
                      if (retrySlugError) setRetrySlugError(null);
                    }}
                    onPaste={handleNotFoundRetryPaste}
                    placeholder="Try another code or link"
                    aria-label="Try another room code or invite link"
                    aria-invalid={Boolean(retrySlugError) || undefined}
                    className="flex-1 min-w-0 bg-transparent border-0 shadow-none ring-0 outline-none focus:outline-none focus:ring-0 focus:border-0 text-base sm:text-sm text-[#181512] dark:text-[#F5F2EB] md:dark:text-[#EFECE4] placeholder:text-[#625C54] dark:placeholder:text-[#A1A1AA] md:placeholder:text-[#6E675E] md:dark:placeholder:text-[#9E978E] p-0"
                  />
                  {retrySlugInput.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRetrySlugInput('');
                        setRetrySlugError(null);
                      }}
                      aria-label="Clear room code"
                      className="nocturne-pressable min-w-[40px] min-h-[40px] w-10 h-10 rounded-lg md:rounded-[4px] inline-flex items-center justify-center text-[#625C54] dark:text-[#A1A1AA] md:text-[var(--kissa-muted)] hover:text-[#181512] dark:hover:text-[#F5F2EB] md:hover:text-[var(--kissa-ink)] shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn-nocturne-glass nocturne-pressable min-h-[38px] h-9 px-3.5 rounded-[8px] md:rounded-[4px] md:bg-transparent md:border-[var(--kissa-hairline)] text-xs font-medium shrink-0"
                  >
                    Go
                  </button>
                </form>
                {retrySlugError && (
                  <p role="alert" className="mt-1.5 text-xs text-[#B53024] dark:text-[#E55343] md:text-[#DF4A38] text-left">
                    {retrySlugError}
                  </p>
                )}

                <Link
                  href="/rooms"
                  className="btn-nocturne-primary nocturne-pressable mt-5 inline-flex rounded-[10px] md:rounded-[4px] md:bg-[#EFECE4] md:text-[#12100E] px-6 py-2.5 text-sm font-semibold md:font-medium"
                >
                  Back to Rooms
                </Link>
              </div>
            ) : (
              <div role="alert" className="p-4">
                <h1 className="mt-1 font-syne text-2xl font-bold text-[var(--text-primary)]">
                  Couldn&apos;t load this room
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Check your connection and try again.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    aria-disabled={isRetryingConnection || undefined}
                    onClick={() => {
                      if (isRetryingConnection) return;
                      setIsRetryingConnection(true);
                      if (typeof id === 'string') void resolveAndSetRoom(id);
                    }}
                    className="btn-nocturne-primary nocturne-pressable rounded-[10px] px-6 py-2.5 text-sm font-semibold inline-flex items-center gap-2 aria-disabled:opacity-60"
                  >
                    {isRetryingConnection ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Retrying…</span>
                      </>
                    ) : (
                      <span>Retry</span>
                    )}
                  </button>
                  <Link
                    href="/rooms"
                    className="btn-nocturne-glass nocturne-pressable rounded-[10px] px-6 py-2.5 text-sm font-medium inline-flex items-center"
                  >
                    Back to Rooms
                  </Link>
                </div>
              </div>
            )}
          </section>
        </div>
        )
      ) : (
        <div className="nocturne-kissa flex flex-col w-full max-w-full h-[100dvh] max-h-[100dvh] overflow-hidden overscroll-none max-lg:fixed max-lg:inset-0 lg:static lg:h-[100dvh] lg:max-h-[100dvh] lg:overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] md:bg-[var(--kissa-canvas)] md:text-[var(--kissa-ink)] select-none relative">
          {!(mobileStageMode === 'video' && Boolean(currentTrack?.youtubeId)) && (
            <div aria-hidden="true" className="nocturne-grain" />
          )}
          {/* ============================================================== */}
          {/* 1. DEDICATED ROOM TOP BAR (48px mobile / 52px desktop)         */}
          {/* ============================================================== */}
          <header className="nocturne-kissa-header h-[48px] lg:h-[52px] w-full bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] md:bg-[var(--kissa-canvas)] md:border-[var(--kissa-hairline)] px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-1.5 sm:gap-3.5 shrink-0 z-30 md:z-50">
            {/* Mobile (< md) Minimal 48px Bar (Exact PRE_7C): Minimize Chevron | Title + Listening Pill | Share + Overflow */}
            <div className="flex md:hidden w-full items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void router.push('/rooms')}
                aria-label="Minimize room"
                title="Minimize room"
                className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.09] dark:border-white/[0.10] backdrop-blur-md flex items-center justify-center text-[var(--text-primary)] active:scale-95 transition-transform shrink-0"
              >
                <ChevronDown className="w-5 h-5" aria-hidden="true" />
              </button>

              <div className="min-w-0 flex-1 flex flex-col items-center justify-center text-center px-1">
                <h1 className="font-sans text-[14px] font-semibold text-[var(--text-primary)] tracking-[-0.01em] truncate max-w-full leading-tight">
                  {currentRoom.title}
                </h1>
                <button
                  type="button"
                  onClick={() => openMobileSheet('listeners')}
                  aria-label={`${allParticipants.length} listening, open listeners`}
                  className="mt-0.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.08] text-[10px] font-mono text-[var(--text-muted)] active:scale-95 transition-transform"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] shrink-0" aria-hidden="true" />
                  <span className="nocturne-tabular">{allParticipants.length} listening</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    openMobileSheet('none');
                    setIsSharePassOpen(true);
                  }}
                  className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.09] dark:border-white/[0.10] backdrop-blur-md flex items-center justify-center text-[var(--text-primary)] active:scale-95 transition-transform shrink-0"
                  title="Share Listening Pass"
                  aria-label="Open Listening Pass"
                >
                  {isCopied ? (
                    <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => openMobileSheet('more')}
                  className="w-11 h-11 min-h-[44px] min-w-[44px] rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.09] dark:border-white/[0.10] backdrop-blur-md flex items-center justify-center text-[var(--text-primary)] active:scale-95 transition-transform shrink-0"
                  title="Room Options"
                  aria-label="Room Options"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Desktop & Tablet (>= md) Card-Free Editorial Top Bar */}
            <div className="hidden md:flex w-full max-w-[1920px] mx-auto flex-1 min-w-0 items-center justify-between gap-3.5">
            {/* Left Zone: Locked NOCTURNE Wordmark + Divider + Room Title + Copy Icon */}
            <div className="flex-1 min-w-0 flex items-center gap-2.5 sm:gap-3">
              <div className="relative inline-flex items-center overflow-visible shrink-0">
                <Link
                  href="/rooms"
                  aria-label="Back to rooms"
                  className="nocturne-pressable nocturne-back-link relative overflow-visible min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 justify-center sm:justify-start hover:opacity-80 flex items-center transition-opacity shrink-0 rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
                >
                  <NocturneWordmark />
                  <NocturneWordmarkSilk visible />
                </Link>
                <NocturneHangingSpider
                  assetSrc={DEFAULT_SPIDER_ASSET_SRC}
                  mode="web-only"
                />
              </div>

              <span aria-hidden="true" className="hidden sm:inline-block h-4 w-[1px] bg-[#181512]/[0.18] dark:bg-[#EFECE4]/[0.18] shrink-0" />

              <Tooltip content={isCopied ? 'Invite link copied' : 'Copy invite link'} side="bottom">
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  aria-label={`Copy invite link for ${currentRoom.title}`}
                  className="group nocturne-pressable inline-flex items-center gap-2 min-w-0 flex-1 sm:flex-initial sm:max-w-[260px] lg:max-w-[360px] rounded-[6px] px-2 py-1 -ml-1 hover:bg-[#181512]/[0.06] dark:hover:bg-[#EFECE4]/[0.07] transition-colors text-left"
                >
                  <h1 className="font-serif text-[16px] sm:text-[17px] font-normal text-[var(--kissa-ink)] tracking-[-0.015em] truncate min-w-[60px]">
                    {currentRoom.title}
                  </h1>
                  <span
                    key={isCopied ? 'title-copied' : 'title-copy'}
                    className={`nocturne-icon-blur-swap hidden sm:inline-flex items-center justify-center gap-1 h-6 rounded-[4px] px-1.5 text-[11px] font-mono shrink-0 border transition-colors ${
                      isCopied
                        ? 'border-emerald-700/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:text-emerald-400'
                        : 'border-[#181512]/[0.20] dark:border-[#EFECE4]/[0.18] bg-[#FAF7F1]/80 dark:bg-[#1E1A16]/85 text-[#2C2620] dark:text-[#DFD9CE] group-hover:text-[var(--kissa-ink)] group-hover:border-[#181512]/[0.32] dark:group-hover:border-[#EFECE4]/[0.30]'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                  </span>
                </button>
              </Tooltip>

              <AnimatePresence>
                {arrivalFlashName && (
                  <motion.span
                    initial={{ opacity: 0, y: 3 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="hidden md:inline-flex items-center text-[11px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0"
                  >
                    + {arrivalFlashName} joined
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            {/* Right Zone: Avatar Stack / Popover + Invite Ticket/Button + Exit Action */}
            <div className="flex items-center gap-1 sm:gap-2.5 shrink-0 relative">
              {/* Participant Avatar Stack & Portaled Anodized Hardware Listener Pass (Desktop lg+ only) */}
              <div className="hidden lg:flex items-center">
                <Popover.Root
                  open={isAvatarPopoverOpen}
                  onOpenChange={(open, eventDetails) => {
                    if (open) {
                      setIsAvatarPopoverOpen(true);
                      return;
                    }
                    if (eventDetails.reason === 'escape-key' && isEditingNameRef.current) {
                      eventDetails.cancel();
                      isEditingNameRef.current = false;
                      setIsEditingName(false);
                      return;
                    }
                    closeRoster();
                  }}
                >
                  <Popover.Trigger
                    render={
                      <ListenerAvatarGroup
                        participants={allParticipants}
                        hostId={currentRoom.host?.id}
                        selfClientId={clientId}
                        selfAuthUid={authUid}
                        isOpen={isAvatarPopoverOpen}
                        getInitials={getInitials}
                      />
                    }
                  />
                  <Popover.Portal>
                    <Popover.Positioner side="bottom" align="end" sideOffset={10} className="z-[70]">
                      <Popover.Popup
                        aria-label="Live Room Roster"
                        className="nocturne-popover-tr w-[336px] sm:w-[356px] rounded-[20px] overflow-hidden nocturne-pass-chassis outline-none"
                      >
                        {(() => {
                          const hostParticipant =
                            allParticipants.find(
                              (p) => p.role === 'host' || p.id === currentRoom.host?.id
                            ) ||
                            (currentRoom.host
                              ? {
                                  id: currentRoom.host.id,
                                  name: currentRoom.host.name,
                                  role: 'host' as const,
                                  isListening: true,
                                  joinedAt: 'Host',
                                }
                              : allParticipants[0]);
                          const nonHostListeners = allParticipants.filter(
                            (p) => p.id !== hostParticipant?.id
                          );
                          const isHostSelf = Boolean(
                            hostParticipant &&
                              ((Boolean(authUid) && hostParticipant.id === authUid) ||
                                hostParticipant.id === clientId)
                          );
                          const roomSerialSlug = (
                            currentRoom.slug ||
                            (typeof id === 'string' ? id : '') ||
                            'LIVE'
                          )
                            .slice(0, 10)
                            .toUpperCase();

                          return (
                            <>
                              {/* 1. Top Hardware Header */}
                              <div className="px-5 pt-4 pb-3.5 relative border-b border-black/[0.08] dark:border-white/[0.08]">
                                <div
                                  className="nocturne-pass-grille absolute top-3.5 right-4"
                                  aria-hidden="true"
                                />
                                <div className="pr-9 flex items-end justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="font-serif text-[18px] font-normal tracking-[-0.015em] leading-none">
                                      Listener Pass
                                    </p>
                                    <p className="text-[11px] opacity-60 mt-1.5 truncate">
                                      {currentRoom.title || 'Listening room'}
                                    </p>
                                  </div>
                                  <div className="inline-flex items-center gap-1.5 shrink-0 pb-[1px]">
                                    <span className="nocturne-pass-led" aria-hidden="true" />
                                    <span className="text-[11.5px] font-mono font-medium tabular-nums opacity-85">
                                      {allParticipants.length} listening
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {promoteNotice && (
                                <div className="mx-5 mt-3 p-2 rounded-[4px] bg-black/[0.05] dark:bg-white/[0.05] border border-black/[0.08] dark:border-white/[0.10] text-[11px] font-medium text-center whitespace-normal break-words leading-snug">
                                  {promoteNotice}
                                </div>
                              )}

                              {/* Host Module */}
                              {hostParticipant && (
                                <div className="px-5 py-4">
                                  <p className="text-[11px] font-medium opacity-55 mb-3">
                                    Host
                                  </p>
                                  <div className="flex items-center gap-3.5">
                                    <div className="nocturne-pass-host-disc shrink-0 flex items-center justify-center">
                                      <span className="text-[16px] font-semibold tracking-tight">
                                        {getInitials(hostParticipant.name)}
                                      </span>
                                    </div>
                                    <div className="min-w-0 flex-1 pb-2.5 border-b border-black/[0.08] dark:border-white/[0.08]">
                                      {isHostSelf && isEditingName ? (
                                        <form onSubmit={handleSaveName} className="flex items-center gap-1.5">
                                          <input
                                            ref={rosterNameInputRef}
                                            type="text"
                                            value={newNameInput}
                                            onChange={(e) => setNewNameInput(e.target.value)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Escape') {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                isEditingNameRef.current = false;
                                                setIsEditingName(false);
                                              }
                                            }}
                                            maxLength={30}
                                            placeholder="Your nickname..."
                                            aria-label="Edit your display name"
                                            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-black/[0.06] dark:bg-black/40 border border-black/[0.16] dark:border-white/[0.18] text-base sm:text-sm font-medium placeholder:opacity-50 focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                                          />
                                          <button
                                            type="submit"
                                            className="nocturne-pass-keycap min-h-[32px] min-w-[32px] w-8 h-8 inline-flex items-center justify-center shrink-0"
                                            aria-label="Save display name"
                                          >
                                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                          </button>
                                        </form>
                                      ) : (
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-[18px] font-semibold tracking-tight truncate max-w-[168px]">
                                            {hostParticipant.name}
                                          </span>
                                          <span className="nocturne-pass-nameplate rounded-[4px] px-1.5 py-[1px] text-[10px] font-bold tracking-[0.08em] uppercase shrink-0">
                                            HOST
                                          </span>
                                          {isHostSelf && (
                                            <span className="text-[10px] font-mono opacity-60 shrink-0">
                                              You
                                            </span>
                                          )}
                                          {isHostSelf && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setNewNameInput(clientName);
                                                setIsEditingName(true);
                                              }}
                                              className="min-h-[28px] min-w-[28px] w-7 h-7 rounded-md inline-flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-all shrink-0"
                                              aria-label="Edit display name"
                                              title="Edit display name"
                                            >
                                              <Pencil className="w-3 h-3" aria-hidden="true" />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Synced Participants */}
                              <div className="px-5 pt-1 pb-5">
                                <p className="text-[11px] font-medium opacity-55 mb-3.5">
                                  In the room
                                </p>

                                {nonHostListeners.length > 0 ? (
                                  <div className="grid grid-cols-3 gap-x-2 gap-y-4 max-h-[190px] overflow-y-auto pr-0.5">
                                    {nonHostListeners.map((p, idx) => {
                                      const isSelf =
                                        (Boolean(authUid) && p.id === authUid) ||
                                        p.id === clientId;
                                      const userIsAdmin =
                                        p.role === 'cohost' || p.role === 'admin';
                                      const subCaption =
                                        userIsAdmin && isSelf
                                          ? 'Co-host, You'
                                          : userIsAdmin
                                          ? 'Co-host'
                                          : isSelf
                                          ? 'You'
                                          : '';

                                      return (
                                        <div
                                          key={p.id}
                                          style={{ '--stagger-i': idx } as React.CSSProperties}
                                          className={`nocturne-stagger-item group flex flex-col items-center text-center relative ${
                                            isSelf && isEditingName ? 'col-span-3' : ''
                                          }`}
                                        >
                                          <div className="nocturne-pass-listener-disc shrink-0 flex items-center justify-center">
                                            <span className="text-[13px] font-semibold">
                                              {getInitials(p.name)}
                                            </span>
                                          </div>

                                          {isSelf && isEditingName ? (
                                            <form
                                              onSubmit={handleSaveName}
                                              className="w-full flex items-center gap-1.5 mt-2"
                                            >
                                              <input
                                                ref={rosterNameInputRef}
                                                type="text"
                                                value={newNameInput}
                                                onChange={(e) => setNewNameInput(e.target.value)}
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Escape') {
                                                    e.preventDefault();
                                                    e.stopPropagation();
                                                    isEditingNameRef.current = false;
                                                    setIsEditingName(false);
                                                  }
                                                }}
                                                maxLength={30}
                                                placeholder="Your nickname..."
                                                aria-label="Edit your display name"
                                                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-black/[0.06] dark:bg-black/40 border border-black/[0.16] dark:border-white/[0.18] text-base sm:text-sm font-medium placeholder:opacity-50 focus:outline-none focus:ring-2 focus:ring-black/15 dark:focus:ring-white/20"
                                              />
                                              <button
                                                type="submit"
                                                className="nocturne-pass-keycap min-h-[32px] min-w-[32px] w-8 h-8 inline-flex items-center justify-center shrink-0"
                                                aria-label="Save display name"
                                              >
                                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                              </button>
                                            </form>
                                          ) : (
                                            <>
                                              <div className="flex items-center justify-center gap-1 max-w-full mt-2">
                                                <span className="text-[12.5px] font-medium truncate">
                                                  {p.name}
                                                </span>
                                                {isSelf && (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setNewNameInput(clientName);
                                                      setIsEditingName(true);
                                                    }}
                                                    className="min-h-[24px] min-w-[24px] w-6 h-6 rounded-md inline-flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-all shrink-0"
                                                    aria-label="Edit display name"
                                                    title="Edit display name"
                                                  >
                                                    <Pencil className="w-3 h-3" aria-hidden="true" />
                                                  </button>
                                                )}
                                              </div>

                                              {subCaption && (
                                                <span className="text-[10px] opacity-60 leading-tight mt-0.5">
                                                  {subCaption}
                                                </span>
                                              )}

                                              <svg
                                                viewBox="0 0 20 10"
                                                className="h-2.5 w-5 mt-1 opacity-45 motion-reduce:animate-none"
                                                aria-hidden="true"
                                              >
                                                <rect x="1" y="3" width="2" height="4" rx="1" fill="currentColor" />
                                                <rect x="5" y="1.5" width="2" height="7" rx="1" fill="currentColor" />
                                                <rect x="9" y="0.5" width="2" height="9" rx="1" fill="currentColor" />
                                                <rect x="13" y="2" width="2" height="6" rx="1" fill="currentColor" />
                                                <rect x="17" y="3.5" width="2" height="3" rx="1" fill="currentColor" />
                                              </svg>

                                              {isHost && !isSelf && (
                                                <div
                                                  className={`mt-1.5 flex items-center justify-center transition-opacity ${
                                                    promotingId === p.id
                                                      ? 'opacity-100'
                                                      : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100'
                                                  }`}
                                                >
                                                  <button
                                                    type="button"
                                                    onClick={() => handlePromoteAdmin(p.id, p.name, userIsAdmin)}
                                                    disabled={Boolean(promotingId)}
                                                    className="nocturne-pass-keycap px-2 py-0.5 text-[10px] font-medium disabled:opacity-50"
                                                    title={
                                                      userIsAdmin
                                                        ? `Demote ${p.name} to listener`
                                                        : `Grant ${p.name} playback & queue control`
                                                    }
                                                  >
                                                    {promotingId === p.id
                                                      ? 'Saving...'
                                                      : userIsAdmin
                                                      ? 'Demote'
                                                      : 'Make Admin'}
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handlePromoteHost(p.id, p.name)}
                                                    disabled={Boolean(promotingId)}
                                                    className="sr-only"
                                                    title={`Transfer host ownership to ${p.name}`}
                                                  >
                                                    {confirmingPromoteId === p.id ? 'Confirm?' : 'Make Host'}
                                                  </button>
                                                </div>
                                              )}
                                            </>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="flex flex-col items-center justify-center py-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyInvite()}
                                      aria-label="Invite listener to room"
                                      className="w-11 h-11 rounded-full border border-dashed border-black/20 dark:border-white/20 bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.07] dark:hover:bg-white/[0.08] flex items-center justify-center transition-colors active:scale-95"
                                    >
                                      <Plus className="w-4 h-4 opacity-65" aria-hidden="true" />
                                    </button>
                                    <p className="text-[11px] opacity-55 mt-2">
                                      Awaiting sync, tap to invite
                                    </p>
                                  </div>
                                )}
                              </div>

                              {/* 4. Perforated Backstage Ticket Stub Footer */}
                              <div className="nocturne-pass-perforation px-5 py-3.5 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <svg
                                    viewBox="0 0 24 14"
                                    className="w-6 h-3.5 opacity-45 shrink-0"
                                    aria-hidden="true"
                                  >
                                    <rect x="1" y="5" width="2" height="4" rx="1" fill="currentColor" />
                                    <rect x="5" y="2" width="2" height="10" rx="1" fill="currentColor" />
                                    <rect x="9" y="0.5" width="2" height="13" rx="1" fill="currentColor" />
                                    <rect x="13" y="3" width="2" height="8" rx="1" fill="currentColor" />
                                    <rect x="17" y="4" width="2" height="6" rx="1" fill="currentColor" />
                                    <rect x="21" y="5.5" width="2" height="3" rx="1" fill="currentColor" />
                                  </svg>
                                  <div className="min-w-0 text-[10px] font-mono opacity-55 leading-tight">
                                    <p className="truncate">Pass {roomSerialSlug}</p>
                                    <p>Synced session</p>
                                  </div>
                                </div>

                                <div className="nocturne-pass-key-well shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyInvite()}
                                    className="nocturne-pass-keycap px-3.5 py-2 text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
                                  >
                                    <span
                                      key={isCopied ? 'roster-invite-copied' : 'roster-invite-copy'}
                                      className="nocturne-icon-swap inline-flex items-center"
                                    >
                                      {isCopied ? (
                                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                      ) : (
                                        <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                    </span>
                                    <span>{isCopied ? 'Pass Link Copied' : 'Copy Pass Link'}</span>
                                  </button>
                                </div>
                              </div>
                            </>
                          );
                        })()}
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </div>

              {/* Utility Icon Tray: Theme + Keyboard Shortcuts (>= md) */}
              <div className="nocturne-header-tray hidden md:inline-flex items-center p-0.5 rounded-[7px] gap-0.5 shrink-0">
                <Tooltip
                  content={isMounted ? (theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode') : 'Switch theme'}
                  side="bottom"
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const isKeyboard = e.clientX === 0 && e.clientY === 0;
                      const x = isKeyboard ? rect.left + rect.width / 2 : e.clientX;
                      const y = isKeyboard ? rect.top + rect.height / 2 : e.clientY;
                      toggleTheme({ x, y });
                    }}
                    className="nocturne-pressable inline-flex w-7 h-7 rounded-[5px] items-center justify-center text-[#4E4841] dark:text-[#C8C2B9] hover:text-[var(--kissa-ink)] hover:bg-[#181512]/[0.07] dark:hover:bg-[#EFECE4]/[0.08] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#EFECE4]"
                    aria-label="Switch theme"
                  >
                    <span className="nocturne-icon-blur-swap inline-flex items-center justify-center">
                      <Moon className="w-3.5 h-3.5 inline-block dark:hidden" aria-hidden="true" />
                      <Sun className="w-3.5 h-3.5 hidden dark:inline-block" aria-hidden="true" />
                    </span>
                  </button>
                </Tooltip>

                <span aria-hidden="true" className="h-3.5 w-[1px] bg-[#181512]/[0.12] dark:bg-[#EFECE4]/[0.12]" />

                <Tooltip content="Keyboard shortcuts (?)" side="bottom">
                  <button
                    ref={shortcutsBtnRef}
                    type="button"
                    onClick={() => setIsShortcutsOpen(true)}
                    aria-label="Keyboard shortcuts"
                    className="nocturne-pressable inline-flex w-7 h-7 rounded-[5px] items-center justify-center text-[#4E4841] dark:text-[#C8C2B9] hover:text-[var(--kissa-ink)] hover:bg-[#181512]/[0.07] dark:hover:bg-[#EFECE4]/[0.08] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#EFECE4]"
                  >
                    <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </Tooltip>
              </div>

              {/* Room Tools Tier: Recap + Pass + Bookmark + Public/Private (>= md) */}
              {(playedHistory.length > 0 || Boolean(currentTrack)) && (
                <Tooltip content="Tonight's Setlist Receipt" side="bottom">
                  <button
                    ref={recapBtnRef}
                    type="button"
                    onClick={openMidSessionRecap}
                    className="nocturne-pressable nocturne-header-chip hidden md:inline-flex min-h-[38px] md:min-h-0 h-8 px-2.5 rounded-[6px] text-xs font-medium items-center gap-1.5 shrink-0"
                  >
                    <Receipt className="w-3.5 h-3.5 text-[#DF4A38]" aria-hidden="true" />
                    <span>Recap</span>
                  </button>
                </Tooltip>
              )}

              <Tooltip content="Open NOCTURNE Listening Pass" side="bottom">
                <button
                  ref={passBtnRef}
                  type="button"
                  onClick={() => setIsSharePassOpen(true)}
                  className="nocturne-pressable nocturne-header-chip hidden md:inline-flex h-8 px-2.5 rounded-[6px] text-xs font-medium items-center gap-1.5 shrink-0"
                >
                  <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pass</span>
                </button>
              </Tooltip>

              {currentRoom?.slug && (
                <Tooltip content={isRoomSaved(currentRoom.slug) ? 'Saved in My Rooms' : 'Save room'} side="bottom">
                  <button
                    type="button"
                    onClick={() => toggleSaveRoom(currentRoom)}
                    className="nocturne-pressable nocturne-header-chip hidden md:inline-flex w-8 h-8 rounded-[6px] items-center justify-center shrink-0"
                    aria-label={isRoomSaved(currentRoom.slug) ? 'Save Room (saved)' : 'Save Room'}
                  >
                    {isRoomSaved(currentRoom.slug) ? (
                      <BookmarkCheck className="w-4 h-4 text-[#DF4A38]" aria-hidden="true" />
                    ) : (
                      <Bookmark className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </Tooltip>
              )}

              {isHost && currentRoom?.id && !currentRoom?.isFeatured && (
                <Tooltip
                  content={
                    currentRoom.isPublic !== false && !currentRoom.isPrivate
                      ? 'Public, listed when live (click to make private)'
                      : 'Private, invite-only (click to make public)'
                  }
                  side="bottom"
                >
                  <button
                    type="button"
                    disabled={isTogglingVisibility}
                    onClick={async () => {
                      setIsTogglingVisibility(true);
                      setVisibilityNotice(null);
                      const result = await toggleRoomVisibility(currentRoom.id);
                      setIsTogglingVisibility(false);
                      if (!result.success && result.error) {
                        setVisibilityNotice(result.error);
                        setTimeout(() => setVisibilityNotice(null), 3500);
                      }
                    }}
                    className={`nocturne-pressable hidden md:inline-flex h-8 px-2.5 rounded-[6px] text-xs font-medium items-center gap-1.5 transition-colors shrink-0 disabled:opacity-50 ${
                      currentRoom.isPublic !== false && !currentRoom.isPrivate
                        ? 'nocturne-header-status-public'
                        : 'nocturne-header-status-private'
                    }`}
                    aria-label={`${currentRoom.isPublic !== false && !currentRoom.isPrivate ? 'Public' : 'Private'}, toggle room visibility`}
                  >
                    {isTogglingVisibility ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : currentRoom.isPublic !== false && !currentRoom.isPrivate ? (
                      <>
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Public</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Private</span>
                      </>
                    )}
                  </button>
                </Tooltip>
              )}

              <span aria-hidden="true" className="hidden md:inline-block h-4 w-[1px] bg-[#181512]/[0.16] dark:bg-[#EFECE4]/[0.16] mx-0.5 shrink-0" />

              {visibilityNotice && (
                <span className="hidden lg:inline-block text-[11px] font-mono text-[#DF4A38] max-w-[200px] truncate">
                  {visibilityNotice}
                </span>
              )}

              {/* Mobile One-Tap Pass Button (< md) */}
              <button
                type="button"
                onClick={() => setIsSharePassOpen(true)}
                className="flex md:hidden min-h-[40px] min-w-[40px] w-10 h-10 rounded-[4px] hover:bg-[#181512]/[0.06] dark:hover:bg-[#EFECE4]/[0.06] items-center justify-center active:scale-95 transition-transform shrink-0"
                title="Open Listening Pass"
                aria-label="Open Listening Pass"
              >
                {isCopied ? (
                  <Check className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
              </button>

              {/* Mobile "⋯" Room Options Trigger (< md) */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(true)}
                className="flex md:hidden min-h-[40px] min-w-[40px] w-10 h-10 rounded-[4px] hover:bg-[#181512]/[0.06] dark:hover:bg-[#EFECE4]/[0.06] items-center justify-center active:scale-95 transition-transform shrink-0"
                title="Room Options"
                aria-label="Room Options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {/* Unified Single Leave Button (Host opens Leave Room / End Room dropdown; Listener leaves directly) */}
              <div ref={leaveMenuRef} className="relative shrink-0">
                <button
                  ref={leaveBtnRef}
                  type="button"
                  onClick={() => {
                    if (isHost) {
                      setIsLeaveMenuOpen((prev) => !prev);
                    } else {
                      void handleLeaveOnly();
                    }
                  }}
                  aria-expanded={isHost ? isLeaveMenuOpen : undefined}
                  aria-haspopup={isHost ? 'menu' : undefined}
                  className="nocturne-pressable nocturne-header-leave min-h-[40px] h-10 md:min-h-0 md:h-8 px-3 rounded-[6px] text-xs font-medium inline-flex items-center gap-1 shrink-0"
                >
                  <span>Leave</span>
                  {isHost && <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${isLeaveMenuOpen ? 'rotate-180' : ''}`} />}
                </button>

                {isHost && isLeaveMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Host exit options"
                    className="nocturne-popover-tr absolute right-0 top-full mt-2 w-48 rounded-[6px] bg-[#F3EFE6]/95 dark:bg-[#1A1714]/95 backdrop-blur-xl border border-[var(--kissa-hairline)] shadow-2xl py-1.5 z-50"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleLeaveOnly()}
                      className="w-full px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] flex items-center gap-2 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium">Leave Room</div>
                        <div className="text-[10px] text-[var(--text-muted)]">Keep session live</div>
                      </div>
                    </button>
                    <div className="my-1 border-t border-[var(--border-subtle)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleSmartEndRoomTrigger()}
                      className="w-full px-3 py-2 text-left text-xs text-[#A8281D] dark:text-[#F26D5E] hover:bg-[#B53024]/10 flex items-center gap-2 transition-colors font-medium"
                    >
                      <Power className="w-3.5 h-3.5 shrink-0" />
                      <span>End Room</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
            </div>
          </header>

          {/* ============================================================== */}
          {/* MOBILE "•••" OVERFLOW ACTION SHEET (< md, Base UI Drawer)       */}
          {/* ============================================================== */}
          <Drawer.Root
            open={activeMobileSheet === 'more'}
            onOpenChange={(open) => {
              if (!open) openMobileSheet('none');
            }}
            swipeDirection="down"
          >
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Backdrop className="nocturne-create-backdrop fixed inset-0 z-50 md:hidden" />
                <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center md:hidden">
                  <Drawer.Popup
                    aria-label="Room Options"
                    className="nocturne-drawer-popup nocturne-create-shell w-full max-h-[88dvh] flex flex-col rounded-t-[28px] rounded-b-none border-t border-[rgba(20,19,18,0.14)] dark:border-[#52525B] overflow-hidden outline-none"
                    style={{ paddingBottom: 'var(--drawer-keyboard-inset, 0px)' }}
                  >
                    <div className="shrink-0 h-12 flex items-center justify-center">
                      <span aria-hidden="true" className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/25" />
                    </div>
                    {/* Context Header: 42x42 Artwork + Title + Live Visibility/Count + Close */}
                    <div className="shrink-0 px-4 pb-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <TrackArtwork
                          src={currentTrack?.albumArt || currentRoom.artworkUrl || null}
                          videoId={currentTrack?.youtubeId}
                          alt={currentRoom.title}
                          size={42}
                          className="w-[42px] h-[42px] rounded-[10px] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <Drawer.Title className="font-sans text-[16px] font-semibold text-[#141312] dark:text-[#F5F5F4] truncate leading-tight">
                            {currentRoom.title}
                          </Drawer.Title>
                          <Drawer.Description className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono text-[#5C564E] dark:text-[#A1A1AA] truncate nocturne-tabular">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] shrink-0" aria-hidden="true" />
                            <span>
                              {currentRoom.isPublic !== false && !currentRoom.isPrivate ? 'Public' : 'Private'} · {allParticipants.length} listening
                            </span>
                          </Drawer.Description>
                        </div>
                      </div>
                      <Drawer.Close
                        render={
                          <button
                            type="button"
                            aria-label="Close Room Options"
                            className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-[#F5F2EB] dark:bg-[#18181B] border border-[rgba(20,19,18,0.14)] dark:border-[#27272A] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] shrink-0"
                          />
                        }
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </Drawer.Close>
                    </div>

                    <Drawer.Content className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
                      {/* Single-Row Mood Strip */}
                      <div aria-label="Room Atmosphere" className="space-y-2">
                        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x pb-0.5">
                          {VALID_MOOD_IDS.map((m) => {
                            const isSelected = resolvedMobileMood === m;
                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setActiveMood(m)}
                                className={`min-h-[34px] h-[34px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                                  isSelected
                                    ? 'bg-[#EAE5DC] text-[#141312] font-semibold dark:bg-[#27272A] dark:text-[#F5F5F4] dark:shadow-[inset_0_1px_0_#3F3F46]'
                                    : 'bg-black/[0.04] dark:bg-[#121214] border border-black/[0.08] dark:border-[#222225] text-[#5C564E] dark:text-[#A1A1AA]'
                                }`}
                              >
                                {m}
                              </button>
                            );
                          })}
                        </div>
                        {resolvedMobileMood === 'Sad' && (
                          <button
                            type="button"
                            onClick={handleToggleRainAmbience}
                            className="w-full min-h-[40px] px-3.5 rounded-full bg-[#FCFBF8] dark:bg-[#121214] border border-black/[0.10] dark:border-[#222225] text-xs font-medium text-[#141312] dark:text-[#F5F5F4] flex items-center justify-between"
                          >
                            <span className="flex items-center gap-2">
                              <CloudRain className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA]" aria-hidden="true" />
                              <span>Rain Ambience</span>
                            </span>
                            <span className="font-mono text-[11px] text-[#5C564E] dark:text-[#A1A1AA]">
                              {isRainOn ? 'On' : 'Off'}
                            </span>
                          </button>
                        )}
                        {resolvedMobileMood === 'Study' && (
                          <button
                            type="button"
                            onClick={() => setIsFocusChatHidden((h) => !h)}
                            className="w-full min-h-[40px] px-3.5 rounded-full bg-[#FCFBF8] dark:bg-[#121214] border border-black/[0.10] dark:border-[#222225] text-xs font-medium text-[#141312] dark:text-[#F5F5F4] flex items-center justify-between"
                          >
                            <span className="flex items-center gap-2">
                              {isFocusChatHidden ? (
                                <Eye className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA]" aria-hidden="true" />
                              ) : (
                                <EyeOff className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA]" aria-hidden="true" />
                              )}
                              <span>DND Focus Mode</span>
                            </span>
                            <span className="font-mono text-[11px] text-[#5C564E] dark:text-[#A1A1AA]">
                              {isFocusChatHidden ? 'On' : 'Off'}
                            </span>
                          </button>
                        )}
                      </div>

                      {/* Card 1: Room & Appearance */}
                      <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#121214] border border-black/[0.10] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                        {/* Your Name */}
                        <div className="px-3.5 py-2.5">
                          {isEditingName ? (
                            <form onSubmit={handleSaveName} className="flex items-center gap-2 min-h-[36px]">
                              <input
                                type="text"
                                value={newNameInput}
                                onChange={(e) => setNewNameInput(e.target.value)}
                                maxLength={30}
                                placeholder="Your name..."
                                aria-label="Edit your display name"
                                className="flex-1 min-w-0 min-h-[38px] px-3 rounded-full bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[16px] text-[var(--text-primary)] focus:outline-none"
                                autoFocus
                              />
                              <button
                                type="submit"
                                className="min-h-[36px] px-4 rounded-full bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] text-xs font-semibold shrink-0"
                              >
                                Save
                              </button>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setNewNameInput(clientName);
                                setIsEditingName(true);
                              }}
                              className="w-full min-h-[36px] flex items-center justify-between gap-3 text-left"
                            >
                              <span className="flex items-center gap-2.5 text-[13px] font-medium text-[#141312] dark:text-[#F5F5F4]">
                                <Pencil className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                                <span>Your Name</span>
                              </span>
                              <span className="text-xs text-[#5C564E] dark:text-[#A1A1AA] truncate max-w-[150px]">
                                {clientName}
                              </span>
                            </button>
                          )}
                        </div>

                        {/* Public Room Switch */}
                        <div className="px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3">
                          <span className="flex items-center gap-2.5 text-[13px] font-medium text-[#141312] dark:text-[#F5F5F4]">
                            <Globe className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                            <span>Public Room</span>
                          </span>
                          <Switch.Root
                            aria-label="Public Room"
                            checked={currentRoom.isPublic !== false && !currentRoom.isPrivate}
                            disabled={!isHost || !currentRoom?.id || Boolean(currentRoom?.isFeatured) || isTogglingVisibility}
                            onCheckedChange={async () => {
                              if (!isHost || !currentRoom?.id || currentRoom?.isFeatured || isTogglingVisibility) return;
                              setIsTogglingVisibility(true);
                              setVisibilityNotice(null);
                              const result = await toggleRoomVisibility(currentRoom.id);
                              setIsTogglingVisibility(false);
                              if (!result.success && result.error) {
                                setVisibilityNotice(result.error);
                              }
                            }}
                            className={`relative inline-flex items-center h-[26px] w-[46px] rounded-full transition-colors p-[2px] disabled:opacity-45 shrink-0 ${
                              currentRoom.isPublic !== false && !currentRoom.isPrivate
                                ? 'bg-[#141312] dark:bg-[#E8E8E6]'
                                : 'bg-black/[0.15] dark:bg-[#27272A]'
                            }`}
                          >
                            <Switch.Thumb
                              className={`block w-[22px] h-[22px] rounded-full transition-transform duration-150 ${
                                currentRoom.isPublic !== false && !currentRoom.isPrivate
                                  ? 'translate-x-[20px] bg-[#F5F2EB] dark:bg-[#0A0A0B]'
                                  : 'translate-x-0 bg-[#FCFBF8] dark:bg-[#A1A1AA]'
                              }`}
                            />
                          </Switch.Root>
                        </div>

                        {/* Appearance */}
                        <button
                          type="button"
                          onClick={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            toggleTheme({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
                          }}
                          className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.04]"
                          aria-label="Switch theme"
                        >
                          <span className="flex items-center gap-2.5 text-[13px] font-medium text-[#141312] dark:text-[#F5F5F4]">
                            <Moon className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] inline-block dark:hidden shrink-0" aria-hidden="true" />
                            <Sun className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] hidden dark:inline-block shrink-0" aria-hidden="true" />
                            <span>Appearance</span>
                          </span>
                          <span className="text-xs text-[#5C564E] dark:text-[#A1A1AA]">
                            <span className="inline dark:hidden">Light</span>
                            <span className="hidden dark:inline">Dark</span>
                          </span>
                        </button>
                      </div>

                      {visibilityNotice && (
                        <p className="text-[11px] font-mono text-[#B53024] dark:text-[#E55343] text-center">{visibilityNotice}</p>
                      )}

                      {/* Card 2: Session */}
                      <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#121214] border border-black/[0.10] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                        {currentRoom?.slug && (
                          <button
                            type="button"
                            onClick={() => toggleSaveRoom(currentRoom)}
                            className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.04]"
                          >
                            <span className="flex items-center gap-2.5 text-[13px] font-medium text-[#141312] dark:text-[#F5F5F4]">
                              {isRoomSaved(currentRoom.slug) ? (
                                <BookmarkCheck className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                              ) : (
                                <Bookmark className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                              )}
                              <span>Save to My Rooms</span>
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                                isRoomSaved(currentRoom.slug)
                                  ? 'bg-[#141312] text-[#F5F2EB] dark:bg-[#27272A] dark:text-[#F5F5F4]'
                                  : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#5C564E] dark:text-[#A1A1AA]'
                              }`}
                            >
                              {isRoomSaved(currentRoom.slug) ? 'Saved' : 'Save'}
                            </span>
                          </button>
                        )}

                        {(playedHistory.length > 0 || Boolean(currentTrack)) && (
                          <button
                            type="button"
                            onClick={openMidSessionRecap}
                            className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.04]"
                          >
                            <span className="flex items-center gap-2.5 text-[13px] font-medium text-[#141312] dark:text-[#F5F5F4]">
                              <Receipt className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                              <span>Session Recap</span>
                            </span>
                            <span className="text-xs font-mono text-[#5C564E] dark:text-[#A1A1AA] nocturne-tabular">
                              {playedHistory.length > 0 ? playedHistory.length : 1}{' '}
                              {(playedHistory.length > 0 ? playedHistory.length : 1) === 1 ? 'track' : 'tracks'}
                            </span>
                          </button>
                        )}
                      </div>

                      {/* Card 3: Exit */}
                      <div className="rounded-[18px] bg-[#FCFBF8] dark:bg-[#121214] border border-black/[0.10] dark:border-[#222225] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => void handleLeaveOnly()}
                          className="w-full px-3.5 py-2.5 min-h-[48px] flex items-center justify-between gap-3 text-left active:bg-black/[0.03] dark:active:bg-white/[0.04]"
                        >
                          <span className="flex items-center gap-2.5 text-[13px] font-medium text-[#141312] dark:text-[#F5F5F4]">
                            <LogOut className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                            <span>Leave Room</span>
                          </span>
                          <span className="text-xs text-[#5C564E] dark:text-[#8E8E93]">Keep live</span>
                        </button>

                        {isHost && (
                          <div className="p-3 space-y-2.5">
                            <div className="flex items-center gap-2.5">
                              <Power className="w-4 h-4 text-[#B53024] dark:text-[#E55343] shrink-0" aria-hidden="true" />
                              <div>
                                <p className="text-[13px] font-medium text-[#B53024] dark:text-[#E55343] leading-tight">
                                  End Room
                                </p>
                                <p className="text-[11px] text-[#5C564E] dark:text-[#8E8E93]">
                                  Close session for everyone
                                </p>
                              </div>
                            </div>
                            <TearButton
                              onConfirm={executeEndRoom}
                              disabled={isEndingSession}
                            />
                          </div>
                        )}
                      </div>
                    </Drawer.Content>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>

          {/* ============================================================== */}
          {/* MOBILE LISTENERS BOTTOM SHEET (< md, Base UI Drawer)           */}
          {/* ============================================================== */}
          <Drawer.Root
            open={activeMobileSheet === 'listeners'}
            onOpenChange={(open) => {
              if (!open) openMobileSheet('none');
            }}
            swipeDirection="down"
          >
            <Drawer.VirtualKeyboardProvider>
              <Drawer.Portal>
                <Drawer.Backdrop className="nocturne-create-backdrop fixed inset-0 z-50 md:hidden" />
                <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center md:hidden">
                  <Drawer.Popup
                    aria-label="Room Listeners"
                    className="nocturne-drawer-popup nocturne-create-shell w-full max-h-[82dvh] flex flex-col rounded-t-[28px] rounded-b-none border-t border-[rgba(20,19,18,0.14)] dark:border-[#52525B] overflow-hidden outline-none"
                    style={{ paddingBottom: 'var(--drawer-keyboard-inset, 0px)' }}
                  >
                    <div className="shrink-0 h-12 flex items-center justify-center">
                      <span aria-hidden="true" className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/25" />
                    </div>
                    <div className="shrink-0 px-4 pb-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
                      <div>
                        <Drawer.Title className="font-sans text-[16px] font-semibold text-[#141312] dark:text-[#F5F5F4]">
                          Listeners
                        </Drawer.Title>
                        <Drawer.Description className="text-[11px] font-mono text-[#5C564E] dark:text-[#A1A1AA]">
                          {allParticipants.length} in room
                        </Drawer.Description>
                      </div>
                      <Drawer.Close
                        render={
                          <button
                            type="button"
                            aria-label="Close listeners"
                            className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-[#F5F2EB] dark:bg-[#18181B] border border-[rgba(20,19,18,0.14)] dark:border-[#27272A] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] shrink-0"
                          />
                        }
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </Drawer.Close>
                    </div>

                    <Drawer.Content className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-2">
                      {allParticipants.map((p) => {
                        const isSelf =
                          (Boolean(authUid) && p.id === authUid) || p.id === clientId;
                        const userIsHost = p.role === 'host' || p.id === currentRoom.host?.id;
                        const userIsAdmin = !userIsHost && (p.role === 'cohost' || p.role === 'admin');

                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#EAE5DC] dark:bg-[#141416] border border-[var(--border-subtle)]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              {renderRosterAvatar(p.name, userIsHost, userIsAdmin, 'md')}
                              {isSelf && isEditingName ? (
                                <form onSubmit={handleSaveName} className="flex items-center gap-1.5 flex-1 min-w-0">
                                  <input
                                    type="text"
                                    value={newNameInput}
                                    onChange={(e) => setNewNameInput(e.target.value)}
                                    maxLength={30}
                                    placeholder="Your nickname..."
                                    aria-label="Edit your display name"
                                    className="flex-1 min-w-0 h-9 px-3 rounded-full bg-[var(--bg-panel)] border border-[var(--border-subtle)] text-[16px] font-medium text-[var(--text-primary)] focus:outline-none"
                                    autoFocus
                                  />
                                  <button
                                    type="submit"
                                    className="btn-nocturne-primary min-h-[36px] min-w-[36px] w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0"
                                    aria-label="Save display name"
                                  >
                                    <Check className="w-4 h-4" />
                                  </button>
                                </form>
                              ) : (
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                      {p.name}
                                    </span>
                                    {isSelf && (
                                      <span className="text-[10px] font-mono text-[var(--text-muted)]">(You)</span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    {renderRoleBadge(userIsHost, userIsAdmin) || (
                                      <span className="text-[10px] font-mono text-[var(--text-muted)]">Listener</span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>

                            {(!isSelf || !isEditingName) && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isHost && !userIsHost && !isSelf && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handlePromoteAdmin(p.id, p.name, userIsAdmin)}
                                      disabled={Boolean(promotingId)}
                                      className="btn-nocturne-glass h-8 px-2.5 rounded-full text-[11px] font-medium disabled:opacity-50"
                                    >
                                      {promotingId === p.id ? 'Saving...' : userIsAdmin ? 'Demote' : 'Make Admin'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handlePromoteHost(p.id, p.name)}
                                      disabled={Boolean(promotingId)}
                                      className="btn-nocturne-glass h-8 px-2.5 rounded-full text-[11px] font-medium disabled:opacity-50"
                                    >
                                      {confirmingPromoteId === p.id ? 'Confirm Host?' : 'Make Host'}
                                    </button>
                                  </>
                                )}
                                {isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNewNameInput(clientName);
                                      setIsEditingName(true);
                                    }}
                                    className="min-h-[36px] min-w-[36px] w-9 h-9 rounded-full inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                    aria-label="Edit display name"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </Drawer.Content>

                    <div className="shrink-0 p-4 border-t border-[var(--border-subtle)] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                      <button
                        type="button"
                        onClick={() => void handleNativeShare()}
                        className="nocturne-pearl-cta min-h-[46px] w-full rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>{isCopied ? 'Copied ✓' : 'Invite Friends'}</span>
                      </button>
                    </div>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.VirtualKeyboardProvider>
          </Drawer.Root>

          {/* ============================================================== */}
          {/* SMART HOST "END ROOM" CONFIRMATION MODAL (Base UI Dialog + TearButton) */}
          {/* ============================================================== */}
          {isHost && (
            <BaseDialog.Root open={isEndModalOpen} onOpenChange={setIsEndModalOpen}>
              <BaseDialog.Portal>
                <BaseDialog.Backdrop className="nocturne-dialog-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
                <BaseDialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
                  <BaseDialog.Popup
                    finalFocus={leaveBtnRef}
                    aria-label="End Room Confirmation"
                    className="nocturne-dialog-popup relative w-full max-w-md overflow-visible rounded-2xl bg-[#F5F2EB] dark:bg-[#111114] border border-black/[0.10] dark:border-white/[0.11] md:rounded-[12px] md:bg-[#F3EFE6] md:dark:bg-[#1A1714] md:border-[var(--kissa-hairline)] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_24px_52px_rgba(20,19,18,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_28px_64px_rgba(0,0,0,0.85)] space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <BaseDialog.Title className="font-syne text-lg font-bold text-[#181512] dark:text-[#F5F5F4] md:font-serif md:text-[22px] md:font-normal md:tracking-[-0.015em] md:dark:text-[#EFECE4]">
                          End this room?
                        </BaseDialog.Title>
                        <BaseDialog.Description className="text-xs text-[#5C564E] dark:text-[#A1A1AA] md:text-[#6E675E] md:dark:text-[#9E978E] mt-1 leading-relaxed">
                          Everyone in the room will be disconnected.
                        </BaseDialog.Description>
                      </div>
                      <BaseDialog.Close
                        render={
                          <button
                            type="button"
                            aria-label="Close modal"
                            className="nocturne-pressable min-h-[40px] min-w-[40px] p-1 rounded-lg md:rounded-[4px] text-[#5C564E] dark:text-[#A1A1AA] md:text-[#6E675E] md:dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#F5F5F4] md:hover:text-[#EFECE4] inline-flex items-center justify-center shrink-0"
                          />
                        }
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </BaseDialog.Close>
                    </div>

                    <TearButton
                      onConfirm={executeEndRoom}
                      disabled={isEndingSession}
                    />

                    <div className="flex justify-end pt-1">
                      <BaseDialog.Close
                        render={
                          <button
                            type="button"
                            className="btn-nocturne-glass nocturne-pressable min-h-[40px] h-[40px] px-4 rounded-xl md:rounded-[4px] md:bg-transparent md:border-[var(--kissa-hairline)] text-xs font-medium"
                          />
                        }
                      >
                        Cancel
                      </BaseDialog.Close>
                    </div>
                  </BaseDialog.Popup>
                </BaseDialog.Viewport>
              </BaseDialog.Portal>
            </BaseDialog.Root>
          )}

          {/* ============================================================== */}
          {/* 2. 2-ZONE MAIN WORKSPACE (Desktop 2-Column / Mobile 3-Zone)    */}
          {/* ============================================================== */}
          <div className="flex-1 min-h-0 w-full max-w-[1920px] mx-auto flex flex-col lg:flex-row overflow-hidden lg:h-[calc(100dvh-52px)]">
            {/* Top / Left Zone — Mobile PRE_7C + Desktop Un-Boxed Vinyl Stage + Playback Deck */}
            <section
              className={`w-full lg:flex-1 min-w-0 flex flex-col justify-start lg:justify-between relative overflow-hidden bg-[var(--bg-canvas)] md:bg-[var(--kissa-canvas)] ${
                activeMobileSheet === 'chat' || activeMobileSheet === 'queue'
                  ? 'max-md:shrink-0 md:shrink-0 lg:shrink'
                  : 'max-md:flex-1 md:shrink-0 lg:shrink'
              }`}
            >
              <VinylStage
                activeMood={activeMood}
                onMoodChange={(mood) => {
                  userOverrodeMoodRef.current = true;
                  setActiveMood(mood);
                }}
                isFocusChatHidden={isFocusChatHidden}
                onToggleFocusChat={() => setIsFocusChatHidden((h) => !h)}
                isRainOn={isRainOn}
                onToggleRain={handleToggleRainAmbience}
                viewMode={mobileStageMode}
                onViewModeChange={setMobileStageMode}
                isMobileSheetOpen={activeMobileSheet === 'chat' || activeMobileSheet === 'queue'}
              />
            </section>

            {/* Mobile (< md): Anchored Bottom Sheet Handle Dock + Non-Modal Split-View Drawer */}
            {(() => {
              const currentIdx = queue.findIndex((t) => t.id === currentTrack?.id);
              const upcomingCount = currentIdx >= 0 ? queue.slice(currentIdx + 1).length : queue.length;
              const isSplitSheetOpen = activeMobileSheet === 'chat' || activeMobileSheet === 'queue';

              return (
                <>
                  {activeMobileSheet === 'none' && !isSearchOpen && (
                    <div className="md:hidden shrink-0 rounded-t-[24px] bg-[#FAF8F3] dark:bg-[#0E0E10] border-t border-black/[0.11] dark:border-[#3F3F46] px-3 pt-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] z-30 shadow-[0_-8px_28px_rgba(0,0,0,0.08)] dark:shadow-[0_-10px_30px_rgba(0,0,0,0.6)]">
                      <div aria-hidden="true" className="w-9 h-1 rounded-full bg-black/15 dark:bg-white/25 mx-auto mb-2" />
                      <div className="grid grid-cols-3 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openMobileSheet('queue')}
                          className="min-h-[44px] px-2 rounded-full flex items-center justify-center gap-1.5 text-xs font-medium text-[#181512] dark:text-[#F5F5F4] active:scale-95 transition-transform"
                        >
                          <ListMusic className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                          <span className="truncate">Up Next · {upcomingCount}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openMobileSheet('chat')}
                          className="min-h-[44px] px-2 rounded-full flex items-center justify-center gap-1.5 text-xs font-medium text-[#181512] dark:text-[#F5F5F4] active:scale-95 transition-transform"
                        >
                          <MessageSquare className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
                          <span>Chat</span>
                          {hasUnreadChat && (
                            <span
                              aria-label="Unread messages"
                              className="w-2 h-2 rounded-full bg-[#B53024] dark:bg-[#E55343] shrink-0"
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            openMobileSheet('none');
                            setIsSearchOpen(true);
                          }}
                          className="min-h-[44px] px-2 rounded-full flex items-center justify-center gap-1.5 text-xs font-medium text-[#5C564E] dark:text-[#A1A1AA] active:text-[#141312] dark:active:text-[#F5F5F4] active:scale-95 transition-transform"
                        >
                          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Add Song</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <Drawer.Root
                    open={isSplitSheetOpen}
                    modal={false}
                    disablePointerDismissal
                    swipeDirection="down"
                    snapPoints={mobileStageMode === 'video' ? [0.58, 0.88] : [0.8]}
                    snapPoint={splitSnapPoint}
                    onSnapPointChange={setSplitSnapPoint}
                    onOpenChange={(open) => {
                      if (!open) openMobileSheet('none');
                    }}
                  >
                    <Drawer.VirtualKeyboardProvider>
                      <Drawer.Portal>
                        <Drawer.Viewport className="fixed inset-0 z-40 flex items-end justify-center pointer-events-none md:hidden">
                          <Drawer.Popup
                            aria-label={mobileTab === 'queue' ? 'Up Next queue' : 'Room chat'}
                            className={`nocturne-drawer-snap-popup pointer-events-auto w-full flex flex-col rounded-t-[28px] border-t border-black/[0.12] dark:border-[#3F3F46] bg-[#FCFBF8] dark:bg-[#0B0B0C] shadow-[0_-12px_40px_rgba(0,0,0,0.22)] dark:shadow-[0_-12px_40px_rgba(0,0,0,0.65)] overflow-hidden outline-none ${
                              mobileStageMode === 'video' ? 'h-[88dvh]' : 'h-[80dvh]'
                            }`}
                            style={{
                              paddingBottom:
                                'calc(var(--drawer-snap-point-offset, 0px) + var(--drawer-keyboard-inset, 0px))',
                            }}
                          >
                            {/* Drag grabber inside 48px vertical touch hit zone */}
                            <div className="shrink-0 pt-2 flex flex-col">
                              <div className="h-6 flex items-center justify-center">
                                <span aria-hidden="true" className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/25" />
                              </div>

                              {/* Split-View Header: Curved Pill Switcher [ Chat | Up Next ] + Close */}
                              <div className="px-4 pb-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                                <div
                                  role="tablist"
                                  aria-label="Room panel"
                                  data-base-ui-swipe-ignore
                                  className="inline-grid grid-cols-2 h-[38px] p-1 rounded-full bg-[#EAE5DC] dark:bg-[#141416] border border-black/[0.10] dark:border-[#27272A]"
                                >
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeMobileSheet === 'chat'}
                                    onClick={() => openMobileSheet('chat')}
                                    className={`px-3.5 rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                                      activeMobileSheet === 'chat'
                                        ? 'bg-[#FCFBF8] dark:bg-[#27272A] text-[#141312] dark:text-[#F5F5F4] font-semibold shadow-sm'
                                        : 'text-[#5C564E] dark:text-[#8E8E93]'
                                    }`}
                                  >
                                    <span>Chat</span>
                                    {hasUnreadChat && activeMobileSheet !== 'chat' && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343]" aria-hidden="true" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeMobileSheet === 'queue'}
                                    onClick={() => openMobileSheet('queue')}
                                    className={`px-3.5 rounded-full text-xs font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                                      activeMobileSheet === 'queue'
                                        ? 'bg-[#FCFBF8] dark:bg-[#27272A] text-[#141312] dark:text-[#F5F5F4] font-semibold shadow-sm'
                                        : 'text-[#5C564E] dark:text-[#8E8E93]'
                                    }`}
                                  >
                                    <span>Up Next · {upcomingCount}</span>
                                  </button>
                                </div>

                                <Drawer.Close
                                  render={
                                    <button
                                      type="button"
                                      aria-label="Close panel"
                                      className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-full bg-[#F5F2EB] dark:bg-[#18181B] border border-[rgba(20,19,18,0.14)] dark:border-[#27272A] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] shrink-0"
                                    />
                                  }
                                >
                                  <X className="w-4 h-4" aria-hidden="true" />
                                </Drawer.Close>
                              </div>
                            </div>

                            <Drawer.Content className="flex-1 min-h-0 flex flex-col overflow-hidden">
                              {activeMobileSheet === 'queue' ? (
                                <QueueDock embeddedMobileTab />
                              ) : isFocusChatHidden ? (
                                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-panel)]">
                                  <p className="text-xs font-mono font-medium text-emerald-700 dark:text-emerald-400">Focus mode</p>
                                  <p className="text-xs text-[var(--text-muted)] mt-1.5 max-w-[220px]">
                                    Room chat is tucked away while you study.
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setIsFocusChatHidden(false)}
                                    className="btn-nocturne-glass mt-4 px-4 py-1.5 rounded-full text-xs font-medium"
                                  >
                                    Show Chat
                                  </button>
                                </div>
                              ) : (
                                <SocialDock insideDrawer />
                              )}
                            </Drawer.Content>
                          </Drawer.Popup>
                        </Drawer.Viewport>
                      </Drawer.Portal>
                    </Drawer.VirtualKeyboardProvider>
                  </Drawer.Root>
                </>
              );
            })()}

            {/* Tablet Zone (md to lg): Segmented 3-Tab Sheet (Queue | Chat | People) Preserved */}
            {(() => {
              const currentIdx = queue.findIndex((t) => t.id === currentTrack?.id);
              const upcomingCount = currentIdx >= 0 ? queue.slice(currentIdx + 1).length : queue.length;

              return (
                <section className="hidden md:flex lg:hidden flex-1 min-h-0 flex-col bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] overflow-hidden">
                  {/* 3-Tab Bar: Queue (N) | Chat (unread dot) | People (N) with theme-safe sliding indicator */}
                  <div className="px-2.5 py-1.5 border-b border-[var(--border-subtle)] bg-[#EAE5DC] dark:bg-[#0A0A0B] shrink-0">
                    <div className="relative grid grid-cols-3 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] p-1 rounded-xl items-center">
                      <span
                        aria-hidden="true"
                        className={`nocturne-segment-pill pointer-events-none absolute top-1 bottom-1 left-1 z-0 w-[calc((100%-8px)/3)] rounded-lg transform-gpu ${
                          mobileTab === 'queue'
                            ? 'translate-x-0'
                            : mobileTab === 'chat'
                            ? 'translate-x-full'
                            : 'translate-x-[200%]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setMobileTab('queue')}
                        className={`relative z-10 min-h-[40px] h-10 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.97] [-webkit-tap-highlight-color:transparent] select-none outline-none focus:outline-none focus-visible:outline-none ${
                          mobileTab === 'queue'
                            ? 'nocturne-segment-tab-active'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <ListMusic className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />
                        <span className={`truncate inline-block ${queueBadgePop ? 'nocturne-badge-pop' : ''}`}>Queue ({upcomingCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileTab('chat')}
                        className={`relative z-10 min-h-[40px] h-10 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.97] [-webkit-tap-highlight-color:transparent] select-none outline-none focus:outline-none focus-visible:outline-none ${
                          mobileTab === 'chat'
                            ? 'nocturne-segment-tab-active'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
                        <span>Chat</span>
                        {hasUnreadChat && mobileTab !== 'chat' && (
                          <span
                            aria-label="Unread messages"
                            className="w-2 h-2 rounded-full bg-[#F43F5E] animate-pulse shrink-0"
                          />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileTab('people')}
                        className={`relative z-10 min-h-[40px] h-10 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.97] [-webkit-tap-highlight-color:transparent] select-none outline-none focus:outline-none focus-visible:outline-none ${
                          mobileTab === 'people'
                            ? 'nocturne-segment-tab-active'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">People ({allParticipants.length})</span>
                      </button>
                    </div>
                  </div>

                  {/* Active Mobile Tab Content */}
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                    {mobileTab === 'queue' ? (
                      <QueueDock embeddedMobileTab />
                    ) : mobileTab === 'people' ? (
                      <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden bg-[var(--bg-panel)]">
                        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2">
                          {allParticipants.map((p, idx) => {
                            const isSelf =
                              (Boolean(authUid) && p.id === authUid) ||
                              p.id === clientId;
                            const userIsHost = p.role === 'host' || p.id === currentRoom.host?.id;
                            const userIsAdmin = !userIsHost && (p.role === 'cohost' || p.role === 'admin');

                            return (
                              <div
                                key={p.id}
                                style={{ '--stagger-i': idx } as React.CSSProperties}
                                className="nocturne-stagger-item flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#EAE5DC] dark:bg-[#0A0A0B] border border-[var(--border-subtle)]"
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  {renderRosterAvatar(p.name, userIsHost, userIsAdmin, 'md')}
                                  {isSelf && isEditingName ? (
                                    <form onSubmit={handleSaveName} className="flex items-center gap-1.5 flex-1 min-w-0">
                                      <input
                                        type="text"
                                        value={newNameInput}
                                        onChange={(e) => setNewNameInput(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Escape') {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setIsEditingName(false);
                                          }
                                        }}
                                        maxLength={30}
                                        placeholder="Your nickname..."
                                        aria-label="Edit your display name"
                                        className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-[var(--bg-panel)] border border-[#F43F5E]/60 text-base sm:text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#F43F5E]/25"
                                        autoFocus
                                      />
                                      <button
                                        type="submit"
                                        className="btn-nocturne-primary min-h-[36px] min-w-[36px] w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0"
                                        aria-label="Save display name"
                                      >
                                        <Check className="w-4 h-4" />
                                      </button>
                                    </form>
                                  ) : (
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                          {p.name}
                                        </span>
                                        {isSelf && (
                                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                            (You)
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5 mt-0.5">
                                        {renderRoleBadge(userIsHost, userIsAdmin) || (
                                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                            Listener
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {(!isSelf || !isEditingName) && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {isHost && !userIsHost && !isSelf && (
                                      <button
                                        type="button"
                                        onClick={() => handlePromoteAdmin(p.id, p.name, userIsAdmin)}
                                        disabled={Boolean(promotingId)}
                                        className="btn-nocturne-glass h-8 px-2.5 rounded-lg text-[11px] font-medium active:scale-95 transition-transform disabled:opacity-50"
                                      >
                                        {promotingId === p.id ? 'Saving...' : userIsAdmin ? 'Demote' : 'Make Admin'}
                                      </button>
                                    )}
                                    {isSelf && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setNewNameInput(clientName);
                                          setIsEditingName(true);
                                        }}
                                        className="min-h-[34px] min-w-[34px] w-[34px] h-[34px] rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[#F43F5E] hover:bg-[var(--bg-panel)] transition-colors"
                                        aria-label="Edit display name"
                                        title="Edit display name"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        <div className="shrink-0 p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
                          {allParticipants.length <= 1 && (
                            <p className="text-[11px] font-mono text-[var(--text-muted)] text-center leading-snug">
                              You&apos;re listening solo — invite friends to listen in sync
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleNativeShare()}
                            className="btn-nocturne-primary min-h-[44px] w-full rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                          >
                            <Share2 className="w-4 h-4" />
                            <span>{isCopied ? 'Copied ✓' : 'Invite Friends'}</span>
                          </button>
                        </div>
                      </div>
                    ) : isFocusChatHidden ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-panel)]">
                        <p className="text-xs font-mono font-medium text-emerald-700 dark:text-emerald-400">Focus mode</p>
                        <p className="text-xs text-[var(--text-muted)] mt-1.5 max-w-[220px]">
                          Room chat is tucked away while you study.
                        </p>
                        <button
                          type="button"
                          onClick={() => setIsFocusChatHidden(false)}
                          className="btn-nocturne-glass mt-4 px-4 py-1.5 rounded-full text-xs font-medium"
                        >
                          Show Chat
                        </button>
                      </div>
                    ) : (
                      <SocialDock />
                    )}
                  </div>
                </section>
              );
            })()}

            {/* Right Desktop Column (>= lg): Responsive Studio Rail (360–420px) with Plane 1 stepped surface */}
            <aside className="nocturne-plane-rail hidden lg:flex w-[360px] xl:w-[390px] 2xl:w-[420px] h-full shrink-0 border-l flex-col overflow-hidden relative">
              <QueueDock />
              {isFocusChatHidden ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[var(--kissa-canvas)]">
                  <p className="text-xs font-mono font-medium text-emerald-700 dark:text-emerald-400">Focus mode</p>
                  <p className="text-xs text-[var(--kissa-muted)] mt-1.5 max-w-[220px]">
                    Room chat is tucked away while you study.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsFocusChatHidden(false)}
                    className="nocturne-pressable mt-4 px-4 py-1.5 rounded-[4px] border border-[var(--kissa-hairline)] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.045] text-xs font-medium text-[var(--kissa-ink)]"
                  >
                    Show Chat
                  </button>
                </div>
              ) : (
                <SocialDock />
              )}
            </aside>
          </div>
        </div>
      )}

      <SharePassModal
        isOpen={isSharePassOpen}
        onClose={() => setIsSharePassOpen(false)}
        finalFocus={passBtnRef}
        roomTitle={currentRoom.title || 'NOCTURNE Room'}
        roomSlug={currentRoom.slug || (typeof id === 'string' ? id : '')}
        hostName={currentRoom.host?.name || 'Host'}
        listenerCount={allParticipants.length}
        vibeTag={currentRoom.vibeTag}
        trackTitle={currentTrack?.title}
        trackCoverUrl={currentTrack?.albumArt || currentRoom.artworkUrl || null}
      />

      <KeyboardShortcutsModal
        open={isShortcutsOpen}
        onOpenChange={setIsShortcutsOpen}
        finalFocus={shortcutsBtnRef}
      />

      <ActiveRoomGuardModal
        open={Boolean(blockedTargetSlug && currentRoom?.id && currentRoom?.slug)}
        activeRoomTitle={currentRoom?.title || currentRoom?.slug || 'your current room'}
        isHost={isHost}
        busyAction={guardBusyAction}
        onReturn={() => {
          setBlockedTargetSlug(null);
          if (currentRoom?.slug) {
            void router.replace(`/room/${encodeURIComponent(currentRoom.slug)}`);
          }
        }}
        onLeave={async () => {
          if (guardBusyAction || !blockedTargetSlug) return;
          setGuardBusyAction('leave');
          const nextSlug = blockedTargetSlug;
          try {
            await leaveRoom();
            setBlockedTargetSlug(null);
            setIsLookupTimedOut(false);
            void resolveAndSetRoom(nextSlug);
          } finally {
            setGuardBusyAction(null);
          }
        }}
        onEnd={
          isHost
            ? async () => {
                if (guardBusyAction || !blockedTargetSlug) return;
                setGuardBusyAction('end');
                const nextSlug = blockedTargetSlug;
                try {
                  const ended = await endRoom();
                  if (ended) {
                    setBlockedTargetSlug(null);
                    setIsLookupTimedOut(false);
                    void resolveAndSetRoom(nextSlug);
                  }
                } finally {
                  setGuardBusyAction(null);
                }
              }
            : undefined
        }
        onClose={() => {
          setBlockedTargetSlug(null);
          if (currentRoom?.slug) {
            void router.replace(`/room/${encodeURIComponent(currentRoom.slug)}`);
          }
        }}
      />

      <SessionRecapModal
        isOpen={Boolean(recapModalData?.open)}
        finalFocus={!recapModalData?.afterEnd ? recapBtnRef : undefined}
        onClose={() => {
          const wasAfterEnd = recapModalData?.afterEnd;
          if (wasAfterEnd) {
            isLeavingRef.current = true;
            setIsLeaving(true);
            setIsClosingSessionFlow(true);
          }
          setRecapModalData(null);
          if (wasAfterEnd) void router.replace('/rooms');
        }}
        roomTitle={recapModalData?.roomTitle || 'NOCTURNE Session'}
        roomSlug={recapModalData?.roomSlug || (typeof id === 'string' ? id : '')}
        hostName={recapModalData?.hostName || 'Host'}
        listenerCount={recapModalData?.listenerCount ?? 1}
        sessionDurationLabel={recapModalData?.durationLabel || '0m 00s'}
        tracks={recapModalData?.tracks || []}
        fullQueueTracks={recapModalData?.fullQueueTracks}
        currentTrackId={!recapModalData?.afterEnd ? (currentTrack?.id || currentTrack?.youtubeId) : undefined}
        canSave={Boolean(authUid || clientId)}
        onSaveSetlist={(selectedTracks, scope) => {
          const baseTitle = recapModalData?.roomTitle || 'NOCTURNE Session';
          const setlistName = scope === 'played' ? `${baseTitle} (Played)` : baseTitle;
          return saveCurrentQueueAsPlaylist(
            setlistName,
            undefined,
            selectedTracks,
            recapModalData?.roomId
          );
        }}
      />
    </>
  );
}
