import React, { useState, useEffect, useRef } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { VinylStage } from '@/components/lounge/VinylStage';
import { QueueDock } from '@/components/lounge/QueueDock';
import { SocialDock } from '@/components/lounge/SocialDock';
import { SharePassModal } from '@/components/lounge/SharePassModal';
import { SessionRecapModal } from '@/components/lounge/SessionRecapModal';
import type { Track } from '@/types';
import { MoodAtmosphereId, VALID_MOOD_IDS, createRainAmbienceController, resolveMoodAtmosphere } from '@/lib/moodAtmospheres';
import {
  ChevronLeft,
  ChevronDown,
  Link as LinkIcon,
  Check,
  MessageSquare,
  Users,
  Edit2,
  X,
  Radio,
  Globe,
  Lock,
  Bookmark,
  BookmarkCheck,
  Loader2,
  MoreHorizontal,
  CloudRain,
  Sparkles,
  ListMusic,
  Eye,
  EyeOff,
  LogOut,
  Power,
  Share2,
  Receipt,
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
    clientId,
    authUid,
    clientName,
    setClientName,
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
  } = useLounge();

  const [isMounted, setIsMounted] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isLeaveMenuOpen, setIsLeaveMenuOpen] = useState(false);
  const [isEndModalOpen, setIsEndModalOpen] = useState(false);
  const [saveQueueOnEnd, setSaveQueueOnEnd] = useState(true);
  const [endPlaylistNameDraft, setEndPlaylistNameDraft] = useState('');
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isTogglingVisibility, setIsTogglingVisibility] = useState(false);
  const [visibilityNotice, setVisibilityNotice] = useState<string | null>(null);
  const [isAvatarPopoverOpen, setIsAvatarPopoverOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [newNameInput, setNewNameInput] = useState('');
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [confirmingPromoteId, setConfirmingPromoteId] = useState<string | null>(null);
  const [promoteNotice, setPromoteNotice] = useState<string | null>(null);
  const [activeMood, setActiveMood] = useState<MoodAtmosphereId | null>(null);
  const [isFocusChatHidden, setIsFocusChatHidden] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSharePassOpen, setIsSharePassOpen] = useState(false);
  const [playedHistory, setPlayedHistory] = useState<Track[]>([]);
  const [totalListenedSeconds, setTotalListenedSeconds] = useState(0);
  const activeTrackTimerRef = useRef<{ key: string; seconds: number; track: Track } | null>(null);
  const prevTrackedTrackRef = useRef<{ key: string; track: Track; playedSeconds: number } | null>(null);
  const isPlayingLiveRef = useRef<boolean>(isPlaying);
  isPlayingLiveRef.current = isPlaying;
  const [recapModalData, setRecapModalData] = useState<{
    open: boolean;
    afterEnd: boolean;
    tracks: Track[];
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
  const prevChatCountRef = useRef<number>(chatMessages.length);
  const [isRainOn, setIsRainOn] = useState(false);
  const rainControllerRef = useRef<ReturnType<typeof createRainAmbienceController> | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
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
    if (mobileTab === 'chat') {
      setHasUnreadChat(false);
      prevChatCountRef.current = chatMessages.length;
      return;
    }
    if (chatMessages.length > prevChatCountRef.current) {
      setHasUnreadChat(true);
    }
    prevChatCountRef.current = chatMessages.length;
  }, [chatMessages.length, mobileTab]);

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
    setPlayedHistory([]);
    setTotalListenedSeconds(0);
    activeTrackTimerRef.current = null;
    prevTrackedTrackRef.current = null;
  }, [id]);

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
    if (!currentTrack || !isPlaying) return;
    const timer = setInterval(() => {
      if (!isPlayingLiveRef.current) return;
      setTotalListenedSeconds((s) => s + 1);
      const curr = activeTrackTimerRef.current;
      if (!curr) return;
      curr.seconds += 1;
      prevTrackedTrackRef.current = {
        key: curr.key,
        track: curr.track,
        playedSeconds: curr.seconds,
      };
      if (curr.seconds >= 10) {
        setPlayedHistory((list) => {
          const last = list[list.length - 1];
          if (last && (last.youtubeId || last.id) === curr.key) return list;
          if (list.some((t) => (t.youtubeId || t.id) === curr.key)) return list;
          return [...list, curr.track];
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [currentTrack, isPlaying]);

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
    if (router.isReady && typeof id === 'string') {
      setIsLookupTimedOut(false);
      void resolveAndSetRoom(id);
    }
  }, [router.isReady, id, resolveAndSetRoom]);

  useEffect(() => {
    if (roomLoadState === 'ready' && currentRoom?.id) {
      setIsLookupTimedOut(false);
      return;
    }
    if (roomLoadState !== 'loading' && isMounted && currentRoom?.id) {
      return;
    }
    const timer = window.setTimeout(() => {
      setIsLookupTimedOut(true);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [roomLoadState, isMounted, currentRoom?.id, id]);

  // Close participant popover on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsAvatarPopoverOpen(false);
        setIsEditingName(false);
        setConfirmingPromoteId(null);
      }
    };
    if (isAvatarPopoverOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isAvatarPopoverOpen]);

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
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/room/${currentRoom.slug || id}`;
    try {
      await navigator.clipboard.writeText(url);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Fallback
      setIsCopied(true);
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
    setIsLeaveMenuOpen(false);
    setIsMobileMenuOpen(false);
    setIsLeaving(true);
    try {
      await leaveRoom();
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

  const openMidSessionRecap = () => {
    const tracks =
      playedHistory.length > 0
        ? playedHistory
        : currentTrack
        ? [currentTrack]
        : [];
    setIsMobileMenuOpen(false);
    setRecapModalData({
      open: true,
      afterEnd: false,
      tracks,
      roomTitle: currentRoom?.title || 'NOCTURNE Session',
      roomSlug: currentRoom?.slug || (typeof id === 'string' ? id : ''),
      hostName: currentRoom?.host?.name || clientName || 'Host',
      listenerCount: Math.max(1, allParticipants.length),
      durationLabel: formatListeningDuration(totalListenedSeconds),
      roomId: currentRoom?.id,
    });
  };

  const executeEndRoom = async (saveMode: 'none' | 'save' | 'update' = 'none') => {
    if (isEndingSession) return;
    setIsEndingSession(true);
    if (saveMode === 'update' && queue.length > 0) {
      saveCurrentQueueAsPlaylist(linkedPlaylist?.name);
    } else if (saveMode === 'save' && queue.length > 0) {
      saveCurrentQueueAsPlaylist(
        endPlaylistNameDraft.trim() ||
          lastImportedPlaylistName ||
          currentRoom?.title ||
          'Nocturne Session'
      );
    }
    const capturedTracks =
      playedHistory.length > 0
        ? playedHistory
        : currentTrack && (activeTrackTimerRef.current?.seconds || 0) >= 3
        ? [currentTrack]
        : [];
    const capturedSnapshot =
      capturedTracks.length > 0
        ? {
            open: true,
            afterEnd: true,
            tracks: capturedTracks,
            roomTitle: currentRoom?.title || 'NOCTURNE Session',
            roomSlug: currentRoom?.slug || (typeof id === 'string' ? id : ''),
            hostName: currentRoom?.host?.name || clientName || 'Host',
            listenerCount: Math.max(1, allParticipants.length),
            durationLabel: formatListeningDuration(totalListenedSeconds),
            roomId: currentRoom?.id,
          }
        : null;

    setIsLeaveMenuOpen(false);
    setIsMobileMenuOpen(false);
    setIsEndModalOpen(false);
    setIsLeaving(true);
    try {
      await endRoom();
    } catch (e) {
      console.warn('[NOCTURNE] End room error:', e);
    } finally {
      setIsEndingSession(false);
      if (capturedSnapshot) {
        setIsLeaving(false);
        setRecapModalData(capturedSnapshot);
      } else {
        void router.replace('/rooms');
      }
    }
  };

  const handleSmartEndRoomTrigger = async () => {
    setIsLeaveMenuOpen(false);
    setIsMobileMenuOpen(false);
    // Synced or empty queues end immediately without any confirmation modal
    if (queuePlaylistStatus === 'synced' || queuePlaylistStatus === 'empty') {
      await executeEndRoom('none');
      return;
    }
    setEndPlaylistNameDraft(
      linkedPlaylist?.name || lastImportedPlaylistName || currentRoom?.title || 'Nocturne Session'
    );
    setIsEndModalOpen(true);
  };

  const roomName = (currentRoom as any)?.name || currentRoom?.title;
  const pageTitle = roomName ? `${roomName} — NOCTURNE` : 'Room — NOCTURNE';

  // Build full participant list with unique IDs
  const allParticipants = React.useMemo(() => {
    const list = [...members];
    const selfIds = new Set([authUid, clientId].filter(Boolean));
    // Ensure current user is in participants list
    if (!list.some((m) => (m.id && selfIds.has(m.id)) || (clientName && m.name === clientName))) {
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

  return (
    <>
      <Head>
        <title>{pageTitle}</title>
        <meta
          name="description"
          content={
            roomLoadState === 'ready'
              ? `Collaborative listening room: ${currentRoom.title}. ${currentRoom.description}`
              : 'NOCTURNE shared listening room.'
          }
        />
      </Head>

      {isLeaving ? (
        <main className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4">
          <div className="flex flex-col items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-[#8B5CF6] inline-block animate-ping" />
            <p className="text-xs font-mono text-[var(--text-muted)]">Leaving room...</p>
          </div>
        </main>
      ) : !isMounted || roomLoadState !== 'ready' || !currentRoom?.id ? (
        <main className="min-h-[calc(100dvh-52px)] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center px-4 py-12">
          <section
            className="w-full max-w-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-8 text-center rounded-2xl shadow-xl transition-colors"
            aria-live="polite"
          >
            {roomLoadState === 'loading' && !isLookupTimedOut ? (
              <div role="status">
                <span className="w-3 h-3 rounded-full bg-[#8B5CF6] inline-block animate-ping mb-3" />
                <p className="text-xs font-mono font-semibold text-[#8B5CF6] uppercase tracking-wider">
                  NOCTURNE
                </p>
                <h1 className="mt-2 font-syne text-2xl font-bold text-[var(--text-primary)]">
                  Finding the room
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  Checking room coordinates and connecting to live broadcast...
                </p>
              </div>
            ) : isLookupTimedOut ? (
              <div role="alert">
                <p className="text-xs font-mono font-semibold text-[#F43F5E] uppercase tracking-wider">
                  Connection timed out
                </p>
                <h1 className="mt-2 font-syne text-2xl font-bold text-[var(--text-primary)]">
                  Couldn&apos;t reach this room
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  The room lookup took too long. Check your connection and try again.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsLookupTimedOut(false);
                      if (typeof id === 'string') void resolveAndSetRoom(id);
                    }}
                    className="btn-nocturne-primary rounded-xl px-5 py-2.5 text-sm font-semibold"
                  >
                    Retry Connection
                  </button>
                  <Link
                    href="/rooms"
                    className="btn-nocturne-glass rounded-xl px-5 py-2.5 text-sm font-medium"
                  >
                    Back to Rooms
                  </Link>
                </div>
              </div>
            ) : roomLoadState === 'ended' ? (
              <div>
                <p className="text-xs font-mono font-semibold text-[#F43F5E] uppercase tracking-wider">
                  Session ended
                </p>
                <h1 className="mt-3 font-syne text-2xl font-bold text-[var(--text-primary)]">
                  This room has been closed
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  The host has wrapped up this listening session.
                </p>
                <Link
                  href="/rooms"
                  className="btn-nocturne-primary mt-6 inline-flex rounded-xl px-6 py-2.5 text-sm font-semibold"
                >
                  Browse other rooms
                </Link>
              </div>
            ) : roomLoadState === 'not-found' ? (
              <div>
                <h1 className="mt-3 font-syne text-2xl font-bold text-[var(--text-primary)]">
                  Room not found
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  This room has ended or the link is invalid.
                </p>
                <Link
                  href="/rooms"
                  className="btn-nocturne-primary mt-6 inline-flex rounded-xl px-6 py-2.5 text-sm font-semibold"
                >
                  Back to Rooms
                </Link>
              </div>
            ) : (
              <div>
                <h1 className="mt-3 font-syne text-2xl font-bold text-[var(--text-primary)]">
                  Room not found
                </h1>
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  This room has ended or the link is invalid.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => typeof id === 'string' && void resolveAndSetRoom(id)}
                    className="btn-nocturne-primary rounded-xl px-6 py-2.5 text-sm font-semibold"
                  >
                    Try again
                  </button>
                  <Link
                    href="/rooms"
                    className="btn-nocturne-glass rounded-xl px-6 py-2.5 text-sm font-medium"
                  >
                    Back to Rooms
                  </Link>
                </div>
              </div>
            )}
          </section>
        </main>
      ) : (
        <div className="flex flex-col w-full max-w-full h-[100dvh] max-h-[100dvh] overflow-hidden overscroll-none max-lg:fixed max-lg:inset-0 max-lg:z-30 lg:static lg:h-[100dvh] lg:max-h-[100dvh] lg:overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none">
          {/* ============================================================== */}
          {/* 1. DEDICATED ROOM TOP BAR (48px mobile / 52px desktop)         */}
          {/* ============================================================== */}
          <header className="h-[48px] lg:h-[52px] w-full bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)] px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-1.5 sm:gap-3.5 shrink-0 z-30">
            {/* Left Zone: Back Link + Divider + Room Title + Live Capsule */}
            <div className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-3">
              <Link
                href="/rooms"
                className="min-h-[38px] min-w-[38px] sm:min-h-0 sm:min-w-0 justify-center sm:justify-start text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center gap-1 transition-colors shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Rooms</span>
              </Link>

              <span className="h-3.5 w-[1px] bg-[var(--border-subtle)] shrink-0" />

              <h1 className="font-syne text-xs sm:text-sm lg:text-base font-bold text-[var(--text-primary)] tracking-[-0.02em] truncate min-w-0 sm:max-w-[220px] lg:max-w-[320px]">
                {currentRoom.title}
              </h1>

              {/* Compact Single-Word Mood Pill */}
              {resolvedMobileMood && (
                <span className="hidden min-[380px]:inline-flex items-center px-2 py-0.5 rounded-full bg-white/[0.06] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                  {resolvedMobileMood}
                </span>
              )}

              {/* Live Indicator Capsule */}
              <span className="inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 text-[10px] sm:text-xs font-mono shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </span>
            </div>

            {/* Right Zone: Avatar Stack / Popover + Invite Ticket/Button + Exit Action */}
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0 relative" ref={popoverRef}>
              {/* Participant Avatar Stack & Popover Trigger (Desktop lg+ only; mobile uses People tab) */}
              <div className="relative hidden lg:flex items-center">
                <button
                  type="button"
                  onClick={() => setIsAvatarPopoverOpen(!isAvatarPopoverOpen)}
                  className="flex items-center hover:opacity-90 transition-opacity"
                  title="View active listeners"
                >
                  <div className="flex -space-x-1.5 overflow-hidden items-center">
                    {allParticipants.slice(0, 3).map((p, idx) => (
                      <span
                        key={p.id || idx}
                        className={`inline-block w-[22px] h-[22px] sm:w-[26px] sm:h-[26px] rounded-full ring-2 ring-[var(--bg-canvas)] text-[9px] sm:text-[10px] font-mono font-medium flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-[#181324] border border-amber-400/40 text-amber-300'
                            : idx === 1
                            ? 'bg-[#1E1B2E] border border-violet-500/40 text-violet-300'
                            : 'bg-[#291B22] border border-rose-500/40 text-rose-300'
                        }`}
                      >
                        {getInitials(p.name)}
                      </span>
                    ))}
                    {allParticipants.length > 3 && (
                      <span className="inline-block w-[22px] h-[22px] sm:w-[26px] sm:h-[26px] rounded-full ring-2 ring-[var(--bg-canvas)] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[9px] font-mono font-semibold text-[var(--text-muted)] flex items-center justify-center shrink-0">
                        +{allParticipants.length - 3}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] sm:text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] ml-1.5 sm:ml-2 transition-colors">
                    {allParticipants.length} <span className="hidden sm:inline">listening </span>▾
                  </span>
                </button>

                {/* Participant Popover */}
                {isAvatarPopoverOpen && (
                  <div className="nocturne-popover-tr fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-72 rounded-xl bg-[var(--bg-panel)] border border-[var(--border-subtle)] p-3 shadow-2xl z-50">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-subtle)]">
                      <span className="text-xs font-mono font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#8B5CF6]" />
                        <span>Connected Listeners ({allParticipants.length})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAvatarPopoverOpen(false);
                          setConfirmingPromoteId(null);
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {promoteNotice && (
                      <div className="mb-2 p-2 rounded-md bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[11px] font-mono text-[#8B5CF6] text-center whitespace-normal break-words leading-snug">
                        {promoteNotice}
                      </div>
                    )}

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {allParticipants.map((p) => {
                        const isSelf =
                          (Boolean(authUid) && p.id === authUid) ||
                          p.id === clientId ||
                          (Boolean(clientName) && p.name === clientName);
                        const userIsHost = p.role === 'host' || p.id === currentRoom.host?.id;
                        const userIsAdmin = !userIsHost && (p.role === 'cohost' || p.role === 'admin');

                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between p-1.5 rounded-lg hover:bg-[var(--bg-recessed)] text-xs gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-6 h-6 rounded-full bg-[#181324] text-[10px] font-mono font-medium flex items-center justify-center text-zinc-300 shrink-0">
                                {getInitials(p.name)}
                              </span>
                              <div className="min-w-0 flex items-center gap-1.5 truncate">
                                <span className="font-medium text-[var(--text-primary)] truncate">
                                  {p.name}
                                </span>
                                {isSelf && (
                                  <span className="text-[10px] text-[var(--text-muted)] font-mono">
                                    (You)
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {userIsHost && (
                                <span className="px-1.5 py-0.5 rounded-[4px] bg-amber-500/15 text-amber-400 font-mono text-[9px] font-semibold tracking-wide">
                                  HOST
                                </span>
                              )}
                              {userIsAdmin && (
                                <span className="px-1.5 py-0.5 rounded-[4px] bg-[#8B5CF6]/20 text-[#A78BFA] font-mono text-[9px] font-semibold tracking-wide">
                                  ADMIN
                                </span>
                              )}
                              {isHost && !userIsHost && !isSelf && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handlePromoteAdmin(p.id, p.name, userIsAdmin)}
                                    disabled={Boolean(promotingId)}
                                    className="btn-nocturne-glass h-6 px-2 rounded text-[10px] font-medium flex items-center gap-1 disabled:opacity-50"
                                    title={userIsAdmin ? `Demote ${p.name} to listener` : `Grant ${p.name} playback & queue control`}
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
                                </>
                              )}
                              {isSelf && !isEditingName && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNewNameInput(clientName);
                                    setIsEditingName(true);
                                  }}
                                  className="text-[10px] font-mono text-[#8B5CF6] hover:underline"
                                >
                                  Edit
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Inline Pseudonym Editor */}
                    {isEditingName && (
                      <form onSubmit={handleSaveName} className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newNameInput}
                          onChange={(e) => setNewNameInput(e.target.value)}
                          maxLength={30}
                          placeholder="Your pseudonym..."
                          className="flex-1 px-2 py-1 text-xs rounded-md bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus:outline-none focus:border-[#8B5CF6]"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="btn-nocturne-primary px-2.5 py-1 text-xs font-semibold rounded-md"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingName(false)}
                          className="btn-nocturne-ghost px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs rounded-md"
                        >
                          Cancel
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>

              {/* Setlist Recap Receipt Trigger (>= md header when track active or played) */}
              {(playedHistory.length > 0 || Boolean(currentTrack)) && (
                <button
                  type="button"
                  onClick={openMidSessionRecap}
                  className="hidden md:inline-flex btn-nocturne-ghost min-h-[38px] md:min-h-0 h-8 px-2.5 rounded-lg text-xs font-medium items-center gap-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                  title="Tonight's Setlist Receipt"
                >
                  <Receipt className="w-3.5 h-3.5 text-[#F43F5E]" />
                  <span>Recap</span>
                </button>
              )}

              {/* Single Consolidated Listening Pass Button (Desktop & Tablet >= md) */}
              <button
                type="button"
                onClick={() => setIsSharePassOpen(true)}
                className="hidden md:inline-flex btn-nocturne-glass h-8 px-3 rounded-lg text-xs font-medium items-center gap-1.5 shrink-0"
                title="Open NOCTURNE Listening Pass"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Pass</span>
              </button>

              {/* Compact Icon-Only Bookmark Toggle (>= md inline) */}
              {currentRoom?.slug && (
                <button
                  type="button"
                  onClick={() => toggleSaveRoom(currentRoom)}
                  className="hidden md:inline-flex btn-nocturne-glass w-8 h-8 rounded-lg items-center justify-center shrink-0"
                  title={isRoomSaved(currentRoom.slug) ? 'Saved in My Rooms' : 'Save room'}
                  aria-label="Save Room"
                >
                  {isRoomSaved(currentRoom.slug) ? (
                    <BookmarkCheck className="w-4 h-4 text-[#FB7185] fill-[#FB7185]/25" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                </button>
              )}

              {/* Host Public / Private Visibility Toggle (non-featured rooms, >= md inline) */}
              {isHost && currentRoom?.id && !currentRoom?.isFeatured && (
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
                  className="hidden md:inline-flex btn-nocturne-glass h-8 px-2.5 rounded-lg text-xs font-medium items-center gap-1.5 shrink-0 disabled:opacity-50"
                  title={
                    currentRoom.isPublic !== false && !currentRoom.isPrivate
                      ? 'Public · Listed in Lobby when live — click to switch to Private'
                      : 'Private · Link-only access — click to switch to Public'
                  }
                  aria-label="Toggle Room Visibility"
                >
                  {isTogglingVisibility ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : currentRoom.isPublic !== false && !currentRoom.isPrivate ? (
                    <>
                      <Globe className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Public</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      <span>Private</span>
                    </>
                  )}
                </button>
              )}

              {visibilityNotice && (
                <span className="hidden lg:inline-block text-[11px] font-mono text-rose-400 max-w-[200px] truncate">
                  {visibilityNotice}
                </span>
              )}

              {/* Mobile One-Tap Pass Button (< md) */}
              <button
                type="button"
                onClick={() => setIsSharePassOpen(true)}
                className="flex md:hidden btn-nocturne-glass min-h-[44px] min-w-[44px] w-10 h-10 rounded-xl items-center justify-center active:scale-95 transition-transform shrink-0"
                title="Open Listening Pass"
                aria-label="Open Listening Pass"
              >
                {isCopied ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
              </button>

              {/* Mobile "⋯" Room Options Trigger (< md) */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(true)}
                className="flex md:hidden btn-nocturne-glass min-h-[44px] min-w-[44px] w-10 h-10 rounded-xl items-center justify-center active:scale-95 transition-transform shrink-0"
                title="Room Options"
                aria-label="Room Options"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {/* Unified Single Leave Button (Host opens Leave Room / End Room dropdown; Listener leaves directly) */}
              <div ref={leaveMenuRef} className="relative shrink-0">
                <button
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
                  className="btn-nocturne-glass min-h-[38px] h-[38px] md:min-h-0 md:h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 shrink-0"
                >
                  <span>Leave</span>
                  {isHost && <ChevronDown className={`w-3 h-3 transition-transform duration-150 ${isLeaveMenuOpen ? 'rotate-180' : ''}`} />}
                </button>

                {isHost && isLeaveMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Host exit options"
                    className="nocturne-popover-tr absolute right-0 top-full mt-2 w-48 rounded-xl dark:bg-[#13131A]/95 bg-white/95 backdrop-blur-xl border border-black/10 dark:border-white/15 shadow-2xl py-1.5 z-50"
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
                      className="w-full px-3 py-2 text-left text-xs text-rose-500 dark:text-rose-400 hover:bg-rose-500/15 flex items-center gap-2 transition-colors font-medium"
                    >
                      <Power className="w-3.5 h-3.5 shrink-0" />
                      <span>End Room</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* ============================================================== */}
          {/* MOBILE "⋯" ROOM OPTIONS SHEET (< md)                           */}
          {/* ============================================================== */}
          {isMobileMenuOpen && (
            <div className="fixed inset-0 z-50 md:hidden">
              <div
                className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
                onClick={() => setIsMobileMenuOpen(false)}
              />
              <div
                role="dialog"
                aria-label="Room Options"
                className="nocturne-popover-br fixed inset-x-0 bottom-0 rounded-t-2xl bg-white/95 dark:bg-[#13131A]/95 backdrop-blur-2xl border-t border-black/10 dark:border-white/12 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3.5 shadow-2xl z-10 max-h-[85dvh] overflow-y-auto"
              >
                <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto" />
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                  <div className="min-w-0">
                    <p className="text-xs font-mono font-semibold text-[var(--text-primary)] truncate">
                      {currentRoom.title}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">Room Options</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    aria-label="Close Room Options"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Mood & Rain Controls */}
                <div className="p-3 rounded-xl bg-[var(--bg-recessed)] border border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#8B5CF6]" />
                      Room Atmosphere
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      {resolvedMobileMood || 'Auto'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {VALID_MOOD_IDS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setActiveMood(m)}
                        className={`h-7 px-2.5 rounded-full text-[11px] font-medium border transition-colors ${
                          resolvedMobileMood === m
                            ? 'bg-[#F43F5E]/15 border-[#F43F5E]/50 text-[var(--text-primary)] font-semibold'
                            : 'bg-[var(--bg-panel)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  {resolvedMobileMood === 'Sad' && (
                    <button
                      type="button"
                      onClick={handleToggleRainAmbience}
                      className="btn-nocturne-glass w-full h-9 px-3 rounded-lg text-xs font-medium flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2">
                        <CloudRain className="w-3.5 h-3.5 text-indigo-400" />
                        Rain Ambience
                      </span>
                      <span className="font-mono text-[11px]">{isRainOn ? 'On' : 'Off'}</span>
                    </button>
                  )}
                  {resolvedMobileMood === 'Study' && (
                    <button
                      type="button"
                      onClick={() => setIsFocusChatHidden((h) => !h)}
                      className="btn-nocturne-glass w-full h-9 px-3 rounded-lg text-xs font-medium flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2">
                        {isFocusChatHidden ? <Eye className="w-3.5 h-3.5 text-emerald-400" /> : <EyeOff className="w-3.5 h-3.5 text-emerald-400" />}
                        DND Focus Mode
                      </span>
                      <span className="font-mono text-[11px]">{isFocusChatHidden ? 'On' : 'Off'}</span>
                    </button>
                  )}
                </div>

                {/* Mid-Session Setlist Recap (Mobile Menu) */}
                {(playedHistory.length > 0 || Boolean(currentTrack)) && (
                  <button
                    type="button"
                    onClick={openMidSessionRecap}
                    className="btn-nocturne-glass w-full h-10 px-3.5 rounded-xl text-xs font-medium flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Receipt className="w-3.5 h-3.5 text-[#F43F5E]" />
                      <span>Tonight&apos;s Setlist Receipt</span>
                    </span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {playedHistory.length > 0 ? playedHistory.length : 1}{' '}
                      {(playedHistory.length > 0 ? playedHistory.length : 1) === 1 ? 'track' : 'tracks'}
                    </span>
                  </button>
                )}

                {/* Copy Invite Link */}
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="btn-nocturne-glass w-full h-10 px-3.5 rounded-xl text-xs font-medium flex items-center justify-between"
                >
                  <span className="flex items-center gap-2 truncate">
                    <LinkIcon className="w-3.5 h-3.5 text-[#8B5CF6]" />
                    <span className="truncate">nocturne.fm/{currentRoom.slug || id}</span>
                  </span>
                  <span className={isCopied ? 'text-emerald-400 font-semibold' : ''}>
                    {isCopied ? '✓ Copied!' : 'Copy Invite'}
                  </span>
                </button>

                {/* Save Room Toggle */}
                {currentRoom?.slug && (
                  <button
                    type="button"
                    onClick={() => toggleSaveRoom(currentRoom)}
                    className="btn-nocturne-glass w-full h-10 px-3.5 rounded-xl text-xs font-medium flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      {isRoomSaved(currentRoom.slug) ? (
                        <BookmarkCheck className="w-3.5 h-3.5 text-[#8B5CF6]" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" />
                      )}
                      <span>{isRoomSaved(currentRoom.slug) ? 'Saved in My Rooms' : 'Save Room to My Rooms'}</span>
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      {isRoomSaved(currentRoom.slug) ? 'Saved' : 'Save'}
                    </span>
                  </button>
                )}

                {/* Host Public / Private Visibility Toggle */}
                {isHost && currentRoom?.id && !currentRoom?.isFeatured && (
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
                      }
                    }}
                    className="btn-nocturne-glass w-full h-10 px-3.5 rounded-xl text-xs font-medium flex items-center justify-between disabled:opacity-50"
                  >
                    <span className="flex items-center gap-2">
                      {currentRoom.isPublic !== false && !currentRoom.isPrivate ? (
                        <Globe className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>Room Visibility</span>
                    </span>
                    <span className="font-mono text-[11px]">
                      {isTogglingVisibility
                        ? 'Updating…'
                        : currentRoom.isPublic !== false && !currentRoom.isPrivate
                        ? 'Public · Listed in Lobby when live'
                        : 'Private · Link-only access'}
                    </span>
                  </button>
                )}

                {visibilityNotice && (
                  <p className="text-[11px] font-mono text-rose-400 text-center">{visibilityNotice}</p>
                )}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* SMART HOST "END ROOM" CONFIRMATION MODAL (Only when modified/unsaved) */}
          {/* ============================================================== */}
          {isEndModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
                onClick={() => setIsEndModalOpen(false)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-label="End Room Confirmation"
                className="relative w-full max-w-md rounded-2xl dark:bg-[#13131A]/95 bg-white/95 backdrop-blur-2xl border border-black/10 dark:border-white/12 p-5 shadow-[0_24px_64px_rgba(0,0,0,0.75)] space-y-4 z-10 animate-in zoom-in-95 fade-in duration-150"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-syne text-lg font-bold text-[var(--text-primary)]">
                      End this room?
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                      Everyone in the room will be disconnected.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEndModalOpen(false)}
                    className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    aria-label="Close modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {queue.length > 0 && (
                  <div className="space-y-2.5">
                    <label className="rounded-xl border border-[#E7E3ED] dark:border-white/10 bg-[var(--bg-recessed)]/70 p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-black/15 dark:hover:border-white/20 transition-colors">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)]">
                          Save queue as playlist
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                          {queuePlaylistStatus === 'modified'
                            ? `Update "${linkedPlaylist?.name || 'Playlist'}" (${queue.length} ${queue.length === 1 ? 'track' : 'tracks'})`
                            : `Keep these ${queue.length} ${queue.length === 1 ? 'track' : 'tracks'} in My Rooms`}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={saveQueueOnEnd}
                        onChange={(e) => setSaveQueueOnEnd(e.target.checked)}
                        className="sr-only peer"
                      />
                      <span
                        aria-hidden="true"
                        className={`relative w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                          saveQueueOnEnd
                            ? 'bg-[#F43F5E]'
                            : 'bg-zinc-300 dark:bg-white/15'
                        }`}
                      >
                        <span
                          className={`nocturne-switch-thumb w-5 h-5 rounded-full bg-white shadow-sm transform-gpu ${
                            saveQueueOnEnd ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </label>

                    {saveQueueOnEnd && queuePlaylistStatus === 'unsaved' && (
                      <div>
                        <label className="block text-[11px] font-mono text-[var(--text-muted)] mb-1">
                          Playlist Name
                        </label>
                        <input
                          type="text"
                          value={endPlaylistNameDraft}
                          onChange={(e) => setEndPlaylistNameDraft(e.target.value)}
                          maxLength={80}
                          placeholder="Playlist name..."
                          className="w-full h-9 px-3 rounded-xl bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-[#F43F5E]/55 focus:outline-none text-xs text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEndModalOpen(false)}
                    className="btn-nocturne-glass h-10 rounded-xl text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isEndingSession}
                    onClick={() =>
                      void executeEndRoom(
                        queue.length > 0 && saveQueueOnEnd
                          ? queuePlaylistStatus === 'modified'
                            ? 'update'
                            : 'save'
                          : 'none'
                      )
                    }
                    className="btn-nocturne-danger h-10 rounded-xl text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                  >
                    {isEndingSession ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Ending…</span>
                      </>
                    ) : (
                      <span>End Room</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 2. 2-ZONE MAIN WORKSPACE (Desktop 2-Column / Mobile 2-Zone Tabs) */}
          {/* ============================================================== */}
          <main className="flex-1 min-h-0 w-full max-w-[1600px] mx-auto flex flex-col lg:flex-row overflow-hidden lg:h-[calc(100dvh-52px)]">
            {/* Top / Left Zone — Vinyl Stage + Playback Deck */}
            <section className="w-full lg:flex-1 shrink-0 lg:shrink min-w-0 flex flex-col justify-start lg:justify-between relative overflow-hidden bg-[var(--bg-canvas)]">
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
              />
            </section>

            {/* Bottom Mobile/Tablet Zone (< lg): Segmented 3-Tab Sheet (Queue | Chat | People) */}
            {(() => {
              const currentIdx = queue.findIndex((t) => t.id === currentTrack?.id);
              const upcomingCount = currentIdx >= 0 ? queue.slice(currentIdx + 1).length : queue.length;

              return (
                <section className="lg:hidden flex-1 min-h-0 flex flex-col bg-[var(--bg-panel)] border-t border-[var(--border-subtle)] overflow-hidden">
                  {/* 3-Tab Bar: Queue (N) | Chat (unread dot) | People (N) with theme-safe sliding indicator */}
                  <div className="px-2.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-recessed)]/60 shrink-0">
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
                        className={`relative z-10 h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.97] [-webkit-tap-highlight-color:transparent] select-none outline-none focus:outline-none focus-visible:outline-none ${
                          mobileTab === 'queue'
                            ? 'nocturne-segment-tab-active'
                            : 'btn-nocturne-ghost text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <ListMusic className="w-3.5 h-3.5 text-[#FB7185] shrink-0" />
                        <span className="truncate">Queue ({upcomingCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMobileTab('chat')}
                        className={`relative z-10 h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.97] [-webkit-tap-highlight-color:transparent] select-none outline-none focus:outline-none focus-visible:outline-none ${
                          mobileTab === 'chat'
                            ? 'nocturne-segment-tab-active'
                            : 'btn-nocturne-ghost text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
                        className={`relative z-10 h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.97] [-webkit-tap-highlight-color:transparent] select-none outline-none focus:outline-none focus-visible:outline-none ${
                          mobileTab === 'people'
                            ? 'nocturne-segment-tab-active'
                            : 'btn-nocturne-ghost text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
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
                          {allParticipants.map((p) => {
                            const isSelf =
                              (Boolean(authUid) && p.id === authUid) ||
                              p.id === clientId ||
                              (Boolean(clientName) && p.name === clientName);
                            const userIsHost = p.role === 'host' || p.id === currentRoom.host?.id;
                            const userIsAdmin = !userIsHost && (p.role === 'cohost' || p.role === 'admin');

                            return (
                              <div
                                key={p.id}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-recessed)]/70 border border-[var(--border-subtle)]"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="relative shrink-0">
                                    <span className="w-8 h-8 rounded-full bg-[#181324] border border-white/10 text-[11px] font-mono font-semibold flex items-center justify-center text-zinc-200">
                                      {getInitials(p.name)}
                                    </span>
                                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[var(--bg-panel)]" />
                                  </div>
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
                                      {userIsHost ? (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 font-mono text-[9px] font-semibold">
                                          HOST
                                        </span>
                                      ) : userIsAdmin ? (
                                        <span className="px-1.5 py-0.5 rounded bg-[#8B5CF6]/20 text-[#A78BFA] font-mono text-[9px] font-semibold">
                                          ADMIN
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-mono text-emerald-400">
                                          Listening
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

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
                                        setIsAvatarPopoverOpen(true);
                                      }}
                                      className="text-[11px] font-mono text-[#8B5CF6] hover:underline px-2 py-1"
                                    >
                                      Edit name
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="shrink-0 p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                          <button
                            type="button"
                            onClick={() => void handleNativeShare()}
                            className="btn-nocturne-primary min-h-[44px] w-full rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                          >
                            <Share2 className="w-4 h-4" />
                            <span>{isCopied ? 'Invite Link Copied!' : 'Invite Friends'}</span>
                          </button>
                        </div>
                      </div>
                    ) : isFocusChatHidden ? (
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-panel)]">
                        <p className="text-xs font-mono text-emerald-400 uppercase tracking-wider">DND · Focus Mode</p>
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

            {/* Right Desktop Column (>= lg): Fixed 370px QueueDock + SocialDock Unchanged */}
            <aside className="hidden lg:flex w-[370px] h-full shrink-0 bg-[var(--bg-panel)] border-l border-[var(--border-subtle)] flex-col overflow-hidden relative">
              <QueueDock />
              {isFocusChatHidden ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-panel)]">
                  <p className="text-xs font-mono text-emerald-400 uppercase tracking-wider">DND · Focus Mode</p>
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
            </aside>
          </main>
        </div>
      )}

      <SharePassModal
        isOpen={isSharePassOpen}
        onClose={() => setIsSharePassOpen(false)}
        roomTitle={currentRoom.title || 'NOCTURNE Room'}
        roomSlug={currentRoom.slug || (typeof id === 'string' ? id : '')}
        hostName={currentRoom.host?.name || 'Host'}
        listenerCount={allParticipants.length}
        vibeTag={currentRoom.vibeTag}
        trackTitle={currentTrack?.title}
        trackCoverUrl={currentTrack?.albumArt || currentRoom.artworkUrl || null}
      />

      {recapModalData && (
        <SessionRecapModal
          isOpen={recapModalData.open}
          onClose={() => {
            const wasAfterEnd = recapModalData.afterEnd;
            setRecapModalData(null);
            if (wasAfterEnd) void router.replace('/rooms');
          }}
          onDone={() => {
            const wasAfterEnd = recapModalData.afterEnd;
            setRecapModalData(null);
            if (wasAfterEnd) void router.replace('/rooms');
          }}
          doneLabel={recapModalData.afterEnd ? 'Back to Rooms' : 'Done'}
          roomTitle={recapModalData.roomTitle}
          roomSlug={recapModalData.roomSlug}
          hostName={recapModalData.hostName}
          listenerCount={recapModalData.listenerCount}
          sessionDurationLabel={recapModalData.durationLabel}
          tracks={recapModalData.tracks}
          canSave={Boolean(authUid || clientId)}
          onSaveSetlist={() =>
            saveCurrentQueueAsPlaylist(
              recapModalData.roomTitle,
              undefined,
              recapModalData.tracks,
              recapModalData.roomId
            )
          }
          isLaunchingRoom={isCreatingRoom}
          onStartRoomWithSetlist={async (savedEntry) => {
            const launched = await launchSavedPlaylistRoom(savedEntry);
            if (launched?.slug) {
              setRecapModalData(null);
              void router.push(`/room/${launched.slug}`);
            }
          }}
          onViewInRooms={() => {
            setRecapModalData(null);
            void router.push('/rooms?tab=my-rooms');
          }}
        />
      )}
    </>
  );
}
