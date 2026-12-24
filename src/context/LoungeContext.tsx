import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { flushSync } from 'react-dom';
import Router from 'next/router';
import { Room, Track, UserProfile, ChatMessage, ReactionBurst, GraphicsQuality, TrackSourceType } from '@/types';
import { EXPRESSIVE_REACTIONS } from '@/components/ui/ExpressiveEmoji';
import { FEATURED_ROOMS, INITIAL_TRACKS } from '@/lib/mockData';
import { initAnonymousAuth, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { runThemeTransition } from '@/lib/themeTransition';
import { validateAudioBuffer } from '@/lib/audioValidation';
import { STARTER_TAPES, StarterTape, sampleFreshRoomQueue } from '@/data/starterTapes';
import {
  SavedRoomEntry,
  loadSavedRooms,
  upsertSavedRoom,
  removeSavedRoom,
  updateSavedRoomVisibility,
  mergeServerAndLocalSavedRooms,
  getOrCreateListenerPass,
  setListenerPass as persistListenerPass,
  isValidListenerPass,
  normalizeListenerPass,
} from '@/lib/savedRooms';
import {
  SavedPlaylistEntry,
  SavedPlaylistSourceProvider,
  QueuePlaylistStatus,
  loadSavedPlaylists,
  removeSavedPlaylist,
  mergeSavedPlaylists,
  deriveQueuePlaylistState,
  saveQueueToPlaylists,
  isTrackLikedInPlaylists,
  toggleTrackInLikedSongsPlaylist,
} from '@/lib/savedPlaylists';
import {
  InFlightSeek,
  PlaybackTimelineAnchor,
  SeekSignal,
  computeAccumulatedSeekTarget,
  computeExpectedPosition,
  shouldAcceptIncomingPlaybackPacket,
} from '@/lib/playbackSync';
import {
  EndAdvanceStamp,
  computeNextSequentialPosition,
  reconcileIncomingQueueSnapshot,
  shouldIgnoreDuplicateEndAdvance,
} from '@/lib/queueReconciliation';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'muted' | 'paused' | 'unavailable';

export type VideoQualityOption = 'default' | 'hd1080' | 'hd720' | 'large' | 'medium';

export interface VideoSlotRegistration {
  element: HTMLElement | null;
  borderRadius?: string;
  isFullscreen?: boolean;
}

export interface PersistentMediaUiState {
  isTrackLoading: boolean;
  ytErrorNotice: string | null;
  showTapToUnmute: boolean;
  isAutoplayMutedFallback: boolean;
  bufferedPercent: number;
  activeQualityLabel: string;
  availablePlaybackRates: number[];
  isSyncingDrift: boolean;
}

export interface HostMediaControlActions {
  unmuteAndSync: () => void;
  notifyProgrammaticSeek: (targetSeconds: number) => void;
  localTogglePlayPause: () => void;
  enterFullscreen?: () => void;
  exitFullscreen?: () => void;
}

interface LoungeContextType {
  currentRoom: Room;
  roomLoadState: 'ready' | 'loading' | 'not-found' | 'error' | 'ended';
  rooms: Room[];
  isDirectoryLoading: boolean;
  refreshDirectoryRooms: () => Promise<void>;
  queue: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  playbackStatus: PlaybackStatus;
  setPlaybackStatus: (status: PlaybackStatus) => void;
  isPlaybackAdvancing: boolean;
  setIsPlaybackAdvancing: (advancing: boolean) => void;
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
  playbackAnchor: PlaybackTimelineAnchor;
  lastSeekSignal: SeekSignal | null;
  progressSeconds: number;
  durationSeconds: number;
  volume: number;
  isMuted: boolean;
  quality: GraphicsQuality;
  members: UserProfile[];
  chatMessages: ChatMessage[];
  reactions: ReactionBurst[];
  isSearchOpen: boolean;
  isCreateRoomOpen: boolean;
  lastVisitedRoom: { id: string; slug: string; title: string; artworkUrl?: string | null } | null;
  clientId: string;
  authUid: string | null;
  clientName: string;
  sessionNameMap: Record<string, string>;
  setClientName: (name: string) => void;
  theme: 'dark' | 'light';
  setTheme: (t: 'dark' | 'light') => void;
  toggleTheme: (trigger?: HTMLElement | null | { x: number; y: number }) => void;
  // Dual audio engine state
  hasPhysicalAudio: boolean;
  isYouTubeActive: boolean;
  youtubePlaybackBlocked: boolean;
  setYouTubePlaybackBlocked: (blocked: boolean) => void;
  audioPlaybackBlocked: boolean;
  audioError: string | null;
  loadLocalAudioFiles: (files: FileList | File[]) => Promise<void>;
  shareLocalAudioFile: (trackId: string) => Promise<void>;
  sharingTrackId: string | null;
  registerYouTubePlayer: (player: any) => void;
  registerYouTubeDuration: (duration: number) => void;
  syncYouTubePlaybackState: (isPlaying: boolean) => void;
  videoSlot: VideoSlotRegistration;
  videoSlotSyncTick: number;
  requestVideoSlotSync: () => void;
  isFullscreen: boolean;
  setIsFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  enterFullscreen: () => void;
  exitFullscreen: () => void;
  registerVideoSlot: (
    element: HTMLElement | null,
    options?: { borderRadius?: string; isFullscreen?: boolean }
  ) => void;
  mediaUiState: PersistentMediaUiState;
  setMediaUiState: React.Dispatch<React.SetStateAction<PersistentMediaUiState>>;
  preferredQuality: VideoQualityOption;
  setPreferredVideoQuality: (q: VideoQualityOption) => void;
  registerHostControlActions: (actions: HostMediaControlActions) => void;
  unmuteAndSyncYouTube: () => void;
  notifyHostProgrammaticSeek: (targetSeconds: number) => void;
  localTogglePersistentPlayer: () => void;
  // Actions
  setQuality: (q: GraphicsQuality) => void;
  togglePlay: (broadcast?: boolean) => void;
  seekTo: (seconds: number, broadcast?: boolean) => void;
  seekByDelta: (deltaSeconds: number) => void;
  skipTrack: (broadcast?: boolean, options?: { fromEnded?: boolean }) => void;
  previousTrack: (broadcast?: boolean) => void;
  selectTrack: (trackId: string, broadcast?: boolean) => void;
  isQueueFinished: boolean;
  restartQueue: () => void;
  shuffleUpcomingQueue: () => Promise<void>;
  playTrackNext: (trackId: string) => Promise<void>;
  moveQueueTrack: (trackId: string, direction: 'up' | 'down') => Promise<void>;
  reorderUpcomingTrack: (trackId: string, toUpcomingIndex: number) => Promise<void>;
  clearUpcomingQueue: () => Promise<void>;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  voteSkip: (trackId: string) => void;
  addTrackToQueue: (track: Partial<Track>) => Promise<boolean>;
  addTracksBatch: (tracks: Array<Partial<Track>>, options?: { silent?: boolean }) => Promise<number>;
  setPlaylistImporting: (importing: boolean) => void;
  emitPlaylistImportNotice: (importedCount: number, playlistName: string) => Promise<void>;
  removeTrack: (trackId: string) => void;
  sendChatMessage: (text: string, options?: { replaceId?: string; isSystem?: boolean }) => Promise<boolean>;
  retryChatMessage: (messageId: string) => Promise<boolean>;
  triggerReaction: (emoji: string, label?: string) => void;
  activeVibePill: { id: string; emoji: string; userName: string; label: string } | null;
  sleeveStickers: Array<{ id: string; badgeId: 'certified' | 'latenight' | 'repeat' | 'noskips'; userName: string }>;
  sendSleeveSticker: (badgeId: 'certified' | 'latenight' | 'repeat' | 'noskips') => void;
  clearSleeveStickers: () => void;
  switchRoom: (roomId: string) => void;
  isCreatingRoom: boolean;
  createRoom: (data: Partial<Room>) => Promise<Room>;
  launchStarterTape: (tape: StarterTape) => Promise<Room>;
  resolveAndSetRoom: (slugOrId: string) => Promise<void>;
  setIsSearchOpen: (open: boolean) => void;
  setIsCreateRoomOpen: (open: boolean) => void;
  leaveRoom: () => Promise<void>;
  endRoom: () => Promise<boolean>;
  isHost: boolean;
  isAdmin: boolean;
  canControlPlayback: boolean;
  promoteToHost: (targetUserId: string, targetUserName?: string) => Promise<{ success: boolean; error?: string }>;
  promoteToAdmin: (targetUserId: string, targetUserName?: string, demote?: boolean) => Promise<{ success: boolean; error?: string; role?: string }>;
  getExpectedPlaybackTime: () => number;
  getAuthoritativeIsPlaying: () => boolean;
  // Persistent Saved Rooms & Passwordless Listener Pass Identity
  listenerPass: string;
  savedRooms: SavedRoomEntry[];
  isRoomSaved: (roomIdOrSlug?: string) => boolean;
  toggleSaveRoom: (room?: Room) => boolean;
  unsaveRoom: (roomIdOrSlug: string) => void;
  toggleRoomVisibility: (roomId?: string, nextIsPublic?: boolean) => Promise<{ success: boolean; isPublic?: boolean; error?: string }>;
  adoptListenerPass: (code: string) => Promise<{ ok: boolean; error?: string; syncedCount?: number }>;
  refreshSavedRooms: (passOverride?: string) => Promise<number>;
  // Persistent Reusable Saved Playlists & Smart Change-Tracking
  savedPlaylists: SavedPlaylistEntry[];
  linkedPlaylistId: string | null;
  linkedPlaylist: SavedPlaylistEntry | null;
  queuePlaylistStatus: QueuePlaylistStatus;
  queueFingerprint: string;
  lastImportedPlaylistName: string | null;
  saveCurrentQueueAsPlaylist: (
    name?: string,
    sourceProvider?: SavedPlaylistSourceProvider,
    overrideTracks?: Track[],
    overrideRoomId?: string
  ) => SavedPlaylistEntry | null;
  deleteSavedPlaylist: (id: string) => void;
  loadSavedPlaylistIntoQueue: (id: string) => Promise<number>;
  launchSavedPlaylistRoom: (playlistOrId: string | SavedPlaylistEntry) => Promise<Room | null>;
  isCurrentTrackLiked: boolean;
  toggleLikeCurrentTrack: () => boolean;
  // Lightweight Realtime Typing Indicator
  typingUsers: Array<{ clientId: string; name: string }>;
  notifyTyping: (isTyping?: boolean) => void;
}

const LoungeContext = createContext<LoungeContextType | undefined>(undefined);

const isBrowserLocalTrack = (track?: Track) => Boolean(
  track && (track.isLocalFile || track.sourceType === 'local' || track.audioUrl?.startsWith('blob:'))
);

const getTrackYoutubeId = (track?: Track | null): string | undefined =>
  track ? (track.youtubeId || ((track as any).videoId as string | undefined)) : undefined;

const matchesTrackIdentity = (
  track?: Track | null,
  refId?: string | null,
  ytId?: string | null
): boolean => {
  if (!track) return false;
  if (refId && track.id === refId) return true;
  const trackYt = getTrackYoutubeId(track);
  if (ytId && trackYt && trackYt === ytId) return true;
  if (refId && trackYt && trackYt === refId) return true;
  return false;
};

const mergeRoomQueueWithBrowserLocalTracks = (
  remoteQueue: Track[],
  localQueue: Track[],
  activeTrackId?: string,
  activeYoutubeId?: string
) => {
  const merged = [
    ...localQueue.filter(isBrowserLocalTrack),
    ...remoteQueue.filter((track) => !isBrowserLocalTrack(track)),
  ];
  let activeIndex = -1;
  if (activeTrackId || activeYoutubeId) {
    activeIndex = activeTrackId ? merged.findIndex((track) => track.id === activeTrackId) : -1;
    if (activeIndex < 0 && (activeYoutubeId || activeTrackId)) {
      activeIndex = merged.findIndex((track) =>
        matchesTrackIdentity(track, activeTrackId, activeYoutubeId)
      );
    }
  }
  return { queue: merged, activeIndex };
};

const EMPTY_ROOM: Room = {
  id: '',
  slug: '',
  title: '',
  vibeTag: '',
  description: '',
  host: { id: '', name: '', role: 'listener', isListening: false, joinedAt: '' },
  listenerCount: 0,
  isPrivate: false,
  mode: 'collaborative',
  currentTrackId: '',
  artworkId: 'noc-01',
  ambientColor: '#101514',
  accentColor: '#A0B7A8',
};

export const LoungeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Persistent anonymous client identity for room participation (deterministic SSR defaults)
  const [clientId, setClientId] = useState<string>('usr-guest');
  const [clientName, setClientName] = useState<string>('Guest 101');
  const [isIdentityHydrated, setIsIdentityHydrated] = useState<boolean>(false);
  const clientNameRef = useRef<string>(clientName);
  clientNameRef.current = clientName;
  const [sessionNameMap, setSessionNameMap] = useState<Record<string, string>>({});
  const sessionNameMapRef = useRef<Record<string, string>>({});
  sessionNameMapRef.current = sessionNameMap;
  const [lastVisitedRoom, setLastVisitedRoom] = useState<{
    id: string;
    slug: string;
    title: string;
    artworkUrl?: string | null;
  } | null>(null);

  const clearLastVisitedRoom = useCallback(() => {
    setLastVisitedRoom(null);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem('nocturne_last_room');
        sessionStorage.removeItem('nocturne_active_room');
        localStorage.removeItem('nocturne_last_room');
        localStorage.removeItem('nocturne_active_room');
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      let id = localStorage.getItem('nocturne_client_id') || sessionStorage.getItem('nocturne_client_id');
      if (!id) {
        id = 'usr-' + Math.random().toString(36).substring(2, 9);
      }
      localStorage.setItem('nocturne_client_id', id);
      sessionStorage.setItem('nocturne_client_id', id);
      setClientId(id);

      let name = localStorage.getItem('nocturne_client_name') || sessionStorage.getItem('nocturne_client_name');
      if (!name) {
        name = `Guest ${100 + Math.floor(Math.random() * 900)}`;
      }
      localStorage.setItem('nocturne_client_name', name);
      sessionStorage.setItem('nocturne_client_name', name);
      setClientName(name);
      clientNameRef.current = name;

      const storedRoom = sessionStorage.getItem('nocturne_last_room');
      if (storedRoom) {
        const parsed = JSON.parse(storedRoom);
        if (parsed && parsed.slug && parsed.title) {
          setLastVisitedRoom(parsed);
        } else {
          sessionStorage.removeItem('nocturne_last_room');
        }
      }
    } catch (e) {}
  }, []);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [isDirectoryLoading, setIsDirectoryLoading] = useState<boolean>(true);
  const inFlightDirectoryPromiseRef = useRef<Promise<void> | null>(null);

  const refreshDirectoryRooms = useCallback(async (): Promise<void> => {
    if (inFlightDirectoryPromiseRef.current) {
      return inFlightDirectoryPromiseRef.current;
    }
    const promise = (async () => {
      try {
        const res = await fetch('/api/rooms');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.rooms)) {
            setRooms(data.rooms);
          }
        }
      } catch {
        // retain previous directory state on transient error
      } finally {
        setIsDirectoryLoading(false);
        inFlightDirectoryPromiseRef.current = null;
      }
    })();
    inFlightDirectoryPromiseRef.current = promise;
    return promise;
  }, []);

  // Periodic active rooms directory refresh (single shared in-flight request)
  useEffect(() => {
    void refreshDirectoryRooms();
    const interval = setInterval(() => {
      void refreshDirectoryRooms();
    }, 15000);
    return () => {
      clearInterval(interval);
    };
  }, [refreshDirectoryRooms]);

  // User identity state for Supabase silent anonymous authentication + Listener Pass (deterministic SSR defaults)
  const [authUid, setAuthUid] = useState<string | null>(null);
  const authUidRef = useRef<string | null>(authUid);
  authUidRef.current = authUid;
  const [listenerPass, setListenerPassState] = useState<string>('NCT-0000-0000');
  const listenerPassRef = useRef<string>(listenerPass);
  listenerPassRef.current = listenerPass;
  const [savedRooms, setSavedRooms] = useState<SavedRoomEntry[]>([]);
  const [savedPlaylists, setSavedPlaylists] = useState<SavedPlaylistEntry[]>([]);
  const savedPlaylistsRef = useRef<SavedPlaylistEntry[]>(savedPlaylists);
  savedPlaylistsRef.current = savedPlaylists;
  const [linkedPlaylistId, setLinkedPlaylistId] = useState<string | null>(null);
  const linkedPlaylistIdRef = useRef<string | null>(linkedPlaylistId);
  linkedPlaylistIdRef.current = linkedPlaylistId;
  const [lastImportedPlaylistName, setLastImportedPlaylistName] = useState<string | null>(null);
  const lastImportedPlaylistNameRef = useRef<string | null>(null);
  const didHealMetadataRef = useRef(false);

  const healBloatedUserMetadataIfNeeded = useCallback((user: any) => {
    if (!isSupabaseConfigured() || didHealMetadataRef.current) return;
    const meta = user?.user_metadata;
    if (!meta || typeof meta !== 'object') return;
    const hasBloatedKeys =
      meta.saved_playlists != null ||
      meta.saved_rooms != null ||
      meta.nocturne_saved_playlists != null ||
      meta.nocturne_saved_rooms != null;
    if (!hasBloatedKeys) return;

    didHealMetadataRef.current = true;
    const legacyPlaylists = meta.nocturne_saved_playlists ?? meta.saved_playlists;
    if (Array.isArray(legacyPlaylists) && legacyPlaylists.length > 0) {
      setSavedPlaylists(mergeSavedPlaylists(legacyPlaylists, loadSavedPlaylists()));
    }
    void supabase.auth
      .updateUser({
        data: {
          saved_playlists: null,
          saved_rooms: null,
          nocturne_saved_playlists: null,
          nocturne_saved_rooms: null,
        },
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const pass = getOrCreateListenerPass();
    setListenerPassState(pass);
    listenerPassRef.current = pass;
    setSavedRooms(loadSavedRooms());
    setSavedPlaylists(loadSavedPlaylists());
    try {
      const stored = sessionStorage.getItem('nocturne_auth_uid');
      if (stored) setAuthUid(stored);
    } catch (e) {}
    setIsIdentityHydrated(true);
  }, []);

  // Silent Supabase anonymous session boot (never surfaces error popups)
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let isCancelled = false;
    initAnonymousAuth()
      .then(({ user }) => {
        if (isCancelled || !user?.id) return;
        setAuthUid(user.id);
        healBloatedUserMetadataIfNeeded(user);
        try {
          sessionStorage.setItem('nocturne_auth_uid', user.id);
        } catch (e) {}
      })
      .catch(() => {});

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.id) {
        setAuthUid(session.user.id);
        healBloatedUserMetadataIfNeeded(session.user);
        try {
          sessionStorage.setItem('nocturne_auth_uid', session.user.id);
        } catch (e) {}
      }
    });

    return () => {
      isCancelled = true;
      subscription?.subscription?.unsubscribe();
    };
  }, [healBloatedUserMetadataIfNeeded]);

  const inFlightSavedRoomsRef = useRef<{ key: string; promise: Promise<number> } | null>(null);

  const refreshSavedRooms = useCallback(async (passOverride?: string): Promise<number> => {
    if (typeof window === 'undefined') return 0;
    const activePass = passOverride || listenerPassRef.current;
    const isRealClient = Boolean(clientId && clientId !== 'usr-guest');
    const isRealPass = Boolean(activePass && isValidListenerPass(activePass) && activePass !== 'NCT-0000-0000');
    if (!passOverride && !isRealClient && !isRealPass) {
      return loadSavedRooms().length;
    }

    const requestKey = `${clientId}|${authUidRef.current || ''}|${activePass}`;
    if (inFlightSavedRoomsRef.current && inFlightSavedRoomsRef.current.key === requestKey) {
      return inFlightSavedRoomsRef.current.promise;
    }

    const local = loadSavedRooms();
    const promise = (async () => {
      try {
        const headers: Record<string, string> = {};
        if (isRealClient) {
          headers['x-nocturne-client-id'] = clientId;
        }
        if (isRealPass) {
          headers['x-nocturne-listener-pass'] = activePass;
        }
        if (isSupabaseConfigured()) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            headers['Authorization'] = `Bearer ${session.access_token}`;
          }
        }
        const query = isRealPass
          ? `?pass=${encodeURIComponent(activePass)}`
          : '';
        const res = await fetch(`/api/rooms/my${query}`, { headers });
        if (!res.ok) {
          setSavedRooms(local);
          return local.length;
        }
        const data = await res.json().catch(() => ({}));
        const serverList: SavedRoomEntry[] = Array.isArray(data?.rooms)
          ? data.rooms.map((r: Room) => {
              const isCuratedMix = STARTER_TAPES.some(
                (t) =>
                  t.id === r.slug ||
                  t.title.trim().toLowerCase() === (r.title || '').trim().toLowerCase()
              );
              const activeUserId = authUidRef.current || clientId;
              const matchesPass = Boolean(
                isRealPass &&
                  r.listenerPass &&
                  r.listenerPass === activePass
              );
              const isCreator =
                !isCuratedMix &&
                (Boolean(
                  activeUserId &&
                    (r.host?.id === activeUserId || r.ownerUserId === activeUserId)
                ) ||
                  matchesPass);
              return {
                id: r.id,
                slug: r.slug,
                title: r.title,
                mood: r.mood || r.vibeTag,
                vibeTag: r.vibeTag,
                isPublic: r.isPublic !== false && !r.isPrivate,
                trackCount: typeof r.trackCount === 'number' ? r.trackCount : 0,
                updatedAt: r.updatedAt || new Date().toISOString(),
                coverUrl: r.artworkUrl,
                isOwned: isCreator,
                createdByMe: isCreator,
                hostId: r.host?.id,
                hostName: isCuratedMix ? 'Nocturne Curated' : r.host?.name,
                isCurated: isCuratedMix,
              };
            })
          : [];
        const merged = mergeServerAndLocalSavedRooms(serverList, local);
        setSavedRooms(merged);
        return serverList.length;
      } catch {
        setSavedRooms(local);
        return local.length;
      } finally {
        if (inFlightSavedRoomsRef.current?.key === requestKey) {
          inFlightSavedRoomsRef.current = null;
        }
      }
    })();

    inFlightSavedRoomsRef.current = { key: requestKey, promise };
    return promise;
  }, [clientId]);

  useEffect(() => {
    if (!isIdentityHydrated) return;
    void refreshSavedRooms();
  }, [isIdentityHydrated, refreshSavedRooms, authUid, listenerPass]);

  const [currentRoom, setCurrentRoom] = useState<Room>(EMPTY_ROOM);
  const [roomLoadState, setRoomLoadState] = useState<'ready' | 'loading' | 'not-found' | 'error' | 'ended'>('ready');
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState<number>(1);
  const playbackRateRef = useRef<number>(1);
  playbackRateRef.current = playbackRate;
  const [progressSeconds, setProgressSeconds] = useState(0);
  const [physicalDuration, setPhysicalDuration] = useState<number | null>(null);
  const [volume, setVolumeState] = useState<number>(82);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const [quality, setQualityState] = useState<GraphicsQuality>('high');
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [reactions, setReactions] = useState<ReactionBurst[]>([]);
  const [activeVibePill, setActiveVibePill] = useState<{ id: string; emoji: string; userName: string; label: string } | null>(null);
  const [sleeveStickers, setSleeveStickers] = useState<Array<{ id: string; badgeId: 'certified' | 'latenight' | 'repeat' | 'noskips'; userName: string }>>([]);
  const vibePillTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCreateRoomOpen, setIsCreateRoomOpen] = useState(false);

  // Deterministic server default for SSR hydration parity
  const [theme, setThemeState] = useState<'dark' | 'light'>('dark');

  // Hydrate client preferences safely after mount to prevent SSR mismatch
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedVolume = localStorage.getItem('nocturne_volume');
      if (savedVolume !== null) {
        const parsed = Number(savedVolume);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 100) {
          setVolumeState(parsed);
        }
      }
      const savedMuted = localStorage.getItem('nocturne_muted');
      if (savedMuted !== null) {
        setIsMuted(savedMuted === 'true');
      }
      const savedTheme = localStorage.getItem('nocturne_theme');
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setThemeState(savedTheme);
      } else if (window.matchMedia('(prefers-color-scheme: light)').matches) {
        setThemeState('light');
      }
    } catch (e) {}
  }, []);

  // Synchronize DOM attributes with active theme
  useEffect(() => {
    if (typeof window !== 'undefined') {
      document.documentElement.classList.remove('dark', 'light');
      document.documentElement.classList.add(theme);
      document.documentElement.setAttribute('data-theme', theme);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute('content', theme);
      const themeMeta = document.getElementById('theme-color-meta');
      if (themeMeta) themeMeta.setAttribute('content', theme === 'light' ? '#F5F2EB' : '#000000');
    }
  }, [theme]);

  const setTheme = useCallback((t: 'dark' | 'light') => {
    setThemeState(t);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('nocturne_theme', t);
      } catch (e) {}
      document.documentElement.classList.remove('dark', 'light');
      document.documentElement.classList.add(t);
      document.documentElement.setAttribute('data-theme', t);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute('content', t);
      const themeMeta = document.getElementById('theme-color-meta');
      if (themeMeta) themeMeta.setAttribute('content', t === 'light' ? '#F5F2EB' : '#000000');
    }
  }, []);

  const toggleTheme = useCallback(
    (trigger?: HTMLElement | null | { x: number; y: number }) => {
      const nextTheme: 'dark' | 'light' = theme === 'dark' ? 'light' : 'dark';
      const applyThemeSync = () => setTheme(nextTheme);

      if (typeof HTMLElement !== 'undefined' && trigger instanceof HTMLElement) {
        runThemeTransition(trigger, applyThemeSync);
        return;
      }

      if (trigger === null || trigger === undefined) {
        runThemeTransition(null, applyThemeSync);
        return;
      }

      const coords = trigger && typeof trigger === 'object' && 'x' in trigger ? trigger : undefined;
      if (
        typeof window === 'undefined' ||
        typeof document === 'undefined' ||
        typeof (document as any).startViewTransition !== 'function' ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        applyThemeSync();
        return;
      }

      const x =
        typeof coords?.x === 'number' && Number.isFinite(coords.x)
          ? coords.x
          : window.innerWidth / 2;
      const y =
        typeof coords?.y === 'number' && Number.isFinite(coords.y)
          ? coords.y
          : 28;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      try {
        document.documentElement.classList.add('theme-switching');
        const transition = (document as any).startViewTransition(() => {
          flushSync(applyThemeSync);
        });

        Promise.resolve(transition?.ready)
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 400,
                easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          })
          .catch(() => {});

        Promise.resolve(transition?.finished)
          .catch(() => {})
          .finally(() => {
            document.documentElement.classList.remove('theme-switching');
          });
      } catch {
        document.documentElement.classList.remove('theme-switching');
        applyThemeSync();
      }
    },
    [theme, setTheme]
  );
  // Dual audio engine state
  const [hasPhysicalAudio, setHasPhysicalAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [youtubePlaybackBlocked, setYouTubePlaybackBlocked] = useState(false);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const [sharingTrackId, setSharingTrackId] = useState<string | null>(null);
  const [videoSlot, setVideoSlot] = useState<VideoSlotRegistration>({ element: null });
  const [videoSlotSyncTick, setVideoSlotSyncTick] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [preferredQuality, setPreferredQuality] = useState<VideoQualityOption>('default');
  const [mediaUiState, setMediaUiState] = useState<PersistentMediaUiState>({
    isTrackLoading: false,
    ytErrorNotice: null,
    showTapToUnmute: false,
    isAutoplayMutedFallback: false,
    bufferedPercent: 0,
    activeQualityLabel: '',
    availablePlaybackRates: [0.5, 0.75, 1, 1.25, 1.5, 2],
    isSyncingDrift: false,
  });
  const hostControlActionsRef = useRef<HostMediaControlActions>({
    unmuteAndSync: () => {},
    notifyProgrammaticSeek: () => {},
    localTogglePlayPause: () => {},
  });

  const registerVideoSlot = useCallback(
    (element: HTMLElement | null, options?: { borderRadius?: string; isFullscreen?: boolean }) => {
      setVideoSlot((prev) => {
        if (
          prev.element === element &&
          prev.borderRadius === options?.borderRadius &&
          prev.isFullscreen === options?.isFullscreen
        ) {
          return prev;
        }
        return {
          element,
          borderRadius: options?.borderRadius,
          isFullscreen: options?.isFullscreen,
        };
      });
    },
    []
  );

  const requestVideoSlotSync = useCallback(() => {
    setVideoSlotSyncTick((prev) => prev + 1);
  }, []);

  const enterFullscreen = useCallback(() => {
    hostControlActionsRef.current.enterFullscreen?.();
  }, []);

  const exitFullscreen = useCallback(() => {
    hostControlActionsRef.current.exitFullscreen?.();
  }, []);

  const registerHostControlActions = useCallback((actions: HostMediaControlActions) => {
    hostControlActionsRef.current = actions;
  }, []);

  const unmuteAndSyncYouTube = useCallback(() => {
    hostControlActionsRef.current.unmuteAndSync();
  }, []);

  const notifyHostProgrammaticSeek = useCallback((targetSeconds: number) => {
    hostControlActionsRef.current.notifyProgrammaticSeek(targetSeconds);
  }, []);

  const localTogglePersistentPlayer = useCallback(() => {
    hostControlActionsRef.current.localTogglePlayPause();
  }, []);

  // Player references
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const lastLoadedYouTubeIdRef = useRef<string | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const localFilesRef = useRef<Map<string, File>>(new Map());
  const pendingSharedSeekRef = useRef<number | null>(null);
  const reportedYouTubeDurationsRef = useRef<Set<string>>(new Set());
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const tabActionsRef = useRef<{
    seekTo: (seconds: number, broadcast?: boolean) => void;
    selectTrack: (trackId: string, broadcast?: boolean) => void;
    skipTrack: (broadcast?: boolean, options?: { fromEnded?: boolean }) => void;
  }>({ seekTo: () => {}, selectTrack: () => {}, skipTrack: () => {} });
  const roomLoadRequestRef = useRef(0);
  const roomLoadAbortRef = useRef<AbortController | null>(null);
  const inFlightRoomLoadSlugRef = useRef<string | null>(null);

  // Realtime Broadcast & Presence state
  const realtimeChannelRef = useRef<any>(null);
  const playbackRevisionRef = useRef(0);
  const lastReceivedRevisionRef = useRef(0);
  const lastReceivedTimestampRef = useRef(0);
  const lastSeekTimestampRef = useRef<number | null>(null);
  const lastRemoteDriftSeekAtRef = useRef<number>(0);
  const lastLocalSeekAtRef = useRef<number>(0);
  const lastLocalSeekTargetRef = useRef<number>(0);
  const playbackSeqRef = useRef<number>(0);
  const lastAppliedSeqRef = useRef<number>(0);
  const inFlightSeekRef = useRef<InFlightSeek | null>(null);
  const playbackAnchorRef = useRef<PlaybackTimelineAnchor>({
    anchorPosition: 0,
    anchorTimestamp: Date.now(),
    isPlaying: false,
    playbackRate: 1,
    seq: 0,
  });
  const [playbackAnchor, setPlaybackAnchor] = useState<PlaybackTimelineAnchor>(playbackAnchorRef.current);
  const [lastSeekSignal, setLastSeekSignal] = useState<SeekSignal | null>(null);
  const [typingUsersState, setTypingUsersState] = useState<Array<{ clientId: string; name: string; expiresAt: number }>>([]);
  const lastTypingSentAtRef = useRef<number>(0);
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const isUploadingRef = useRef(false);

  // Local intent lock: prevents stale echoes from reverting a recent host play/pause/seek action
  const lastLocalIntentRef = useRef<{ isPlaying: boolean; timestamp: number; revision: number } | null>(null);
  const localRevisionCounterRef = useRef(0);
  const pendingPlayStateRef = useRef<{ target: boolean; expiresAt: number } | null>(null);
  const pendingTrackTransitionRef = useRef<{ trackId: string; youtubeId?: string; expiresAt: number } | null>(null);
  const pendingQueueMutationRef = useRef<number>(0);
  const isImportingPlaylistRef = useRef<boolean>(false);
  const queueMutationVersionRef = useRef<number>(0);
  const pendingImportedTrackIdsRef = useRef<Map<string, number>>(new Map());
  const lastEndAdvanceRef = useRef<EndAdvanceStamp | null>(null);
  const promotedRolesRef = useRef<Map<string, 'cohost' | 'admin'>>(new Map());
  const suppressPlaybackBroadcastRef = useRef<boolean>(false);
  const hostAbsenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUserFirstJoinedAtRef = useRef<number | null>(null);
  const pendingDeltaTargetRef = useRef<{ target: number; expiresAt: number } | null>(null);
  const deltaDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playbackSyncChainRef = useRef<Promise<void>>(Promise.resolve());
  const previousPresenceUsersRef = useRef<Map<string, string> | null>(null);
  const recentPresenceNoticeRef = useRef<Map<string, number>>(new Map());
  const isCreatingRoomRef = useRef<boolean>(false);
  const inFlightCreateRoomPromiseRef = useRef<Promise<Room> | null>(null);
  const createRoomUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isQueueFinished, setIsQueueFinished] = useState(false);
  const isQueueFinishedRef = useRef(isQueueFinished);
  isQueueFinishedRef.current = isQueueFinished;
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const [isPlaybackAdvancing, setIsPlaybackAdvancing] = useState(false);

  const releaseRoomCreationLock = useCallback(() => {
    isCreatingRoomRef.current = false;
    inFlightCreateRoomPromiseRef.current = null;
    if (createRoomUnlockTimerRef.current) {
      clearTimeout(createRoomUnlockTimerRef.current);
      createRoomUnlockTimerRef.current = null;
    }
    setIsCreatingRoom(false);
  }, []);

  const armRoomCreationLock = useCallback(() => {
    isCreatingRoomRef.current = true;
    setIsCreatingRoom(true);
    if (createRoomUnlockTimerRef.current) {
      clearTimeout(createRoomUnlockTimerRef.current);
    }
    // Safety fallback if navigation doesn't occur within 8s
    createRoomUnlockTimerRef.current = setTimeout(() => {
      releaseRoomCreationLock();
    }, 8000);
  }, [releaseRoomCreationLock]);

  useEffect(() => {
    if (typeof window === 'undefined' || !Router?.events) return;
    const handleRouteSettled = () => {
      releaseRoomCreationLock();
    };
    Router.events.on('routeChangeComplete', handleRouteSettled);
    Router.events.on('routeChangeError', handleRouteSettled);
    return () => {
      Router.events.off('routeChangeComplete', handleRouteSettled);
      Router.events.off('routeChangeError', handleRouteSettled);
      if (createRoomUnlockTimerRef.current) {
        clearTimeout(createRoomUnlockTimerRef.current);
      }
    };
  }, [releaseRoomCreationLock]);

  // Refs for stable access in SSE and Realtime event handlers
  const currentTrackIndexRef = useRef(currentTrackIndex);
  currentTrackIndexRef.current = currentTrackIndex;
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const progressSecondsRef = useRef(progressSeconds);
  progressSecondsRef.current = progressSeconds;
  const currentRoomRef = useRef(currentRoom);
  currentRoomRef.current = currentRoom;
  const membersRef = useRef(members);
  membersRef.current = members;
  const chatMessagesRef = useRef(chatMessages);
  chatMessagesRef.current = chatMessages;

  const getActivePendingImportedIds = (): string[] => {
    const now = Date.now();
    const active: string[] = [];
    const expired: string[] = [];
    pendingImportedTrackIdsRef.current.forEach((expiresAt, trackId) => {
      if (expiresAt > now) {
        active.push(trackId);
      } else {
        expired.push(trackId);
      }
    });
    expired.forEach((id) => pendingImportedTrackIdsRef.current.delete(id));
    return active;
  };

  const markTracksPendingImport = (trackIds: string[], ttlMs = 120_000) => {
    const expiresAt = Date.now() + ttlMs;
    for (const id of trackIds) {
      if (id) pendingImportedTrackIdsRef.current.set(id, expiresAt);
    }
  };

  const setPlaylistImporting = useCallback((importing: boolean) => {
    isImportingPlaylistRef.current = importing;
    queueMutationVersionRef.current += 1;
    pendingQueueMutationRef.current = Math.max(
      pendingQueueMutationRef.current,
      Date.now() + (importing ? 15_000 : 3_000)
    );
  }, []);

  const mergeAndSortChatMessages = useCallback((base: ChatMessage[], extra: ChatMessage[] = []): ChatMessage[] => {
    const byId = new Map<string, ChatMessage>();
    const combined = [...base, ...extra];
    for (const msg of combined) {
      if (!msg?.id) continue;
      const existing = byId.get(msg.id);
      // Prefer persisted / non-failed message over a failed local placeholder with the same id
      if (!existing || (existing.failed && !msg.failed)) {
        byId.set(msg.id, msg);
      }
    }

    const nowMs = Date.now();
    const CHAT_TTL_MS = 15 * 60 * 1000;
    const firstJoinedCutoff = currentUserFirstJoinedAtRef.current;

    const withOrder = Array.from(byId.values())
      .map((msg, idx) => {
        const raw = msg.createdAt || msg.timestamp;
        const parsed = raw ? new Date(raw).getTime() : NaN;
        const ts = Number.isFinite(parsed) ? parsed : nowMs;
        return { msg, idx, ts };
      })
      .filter((entry) => {
        if (nowMs - entry.ts > CHAT_TTL_MS) return false;
        if (firstJoinedCutoff !== null && entry.ts < firstJoinedCutoff - 2000) return false;
        return true;
      });
    withOrder.sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.idx - b.idx));

    // Deduplicate identical system notices (e.g. "Aman is now a Listener" from DB + local) within 15s
    const deduped: ChatMessage[] = [];
    for (const entry of withOrder) {
      const m = entry.msg;
      if (m.isSystem) {
        const dup = deduped.some((prev) => {
          if (!prev.isSystem || prev.text !== m.text) return false;
          const prevTs = new Date(prev.createdAt || prev.timestamp || 0).getTime();
          return Number.isFinite(prevTs) && Math.abs(entry.ts - prevTs) < 15000;
        });
        if (dup) continue;
      }
      deduped.push(m);
    }
    return deduped;
  }, []);

  const activePendingTransition =
    pendingTrackTransitionRef.current && Date.now() < pendingTrackTransitionRef.current.expiresAt
      ? pendingTrackTransitionRef.current
      : null;
  const currentTrack =
    (activePendingTransition
      ? queue.find((t) =>
          matchesTrackIdentity(t, activePendingTransition.trackId, activePendingTransition.youtubeId)
        )
      : null) ||
    queue[currentTrackIndex] ||
    queue[0] ||
    null;
  const currentTrackRef = useRef<Track | null>(currentTrack);
  currentTrackRef.current = currentTrack;
  const durationSeconds = physicalDuration ?? (currentTrack ? currentTrack.durationSeconds : 0);
  const durationSecondsRef = useRef<number>(durationSeconds);
  durationSecondsRef.current = durationSeconds;

  useEffect(() => {
    setYouTubePlaybackBlocked(false);
  }, [currentRoom.id, currentTrack?.id]);

  // Active source detection
  const isYouTubeActive = Boolean(
    currentTrack?.sourceType === 'youtube' || (!currentTrack?.audioUrl && currentTrack?.youtubeId)
  );
  const isLocalAudioActive = Boolean(
    currentTrack?.sourceType === 'local' || currentTrack?.sourceType === 'fixture' || currentTrack?.audioUrl
  );

  const isYouTubeActiveRef = useRef(isYouTubeActive);
  isYouTubeActiveRef.current = isYouTubeActive;
  const isLocalAudioActiveRef = useRef(isLocalAudioActive);
  isLocalAudioActiveRef.current = isLocalAudioActive;

  // Dispatch realtime action to server
  const dispatchServerAction = useCallback(
    async (action: any) => {
      if (isSupabaseConfigured()) return false;
      try {
        const roomId = currentRoomRef.current?.id;
        if (!roomId) return;
        const response = await fetch(`/api/rooms/${roomId}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        });
        return response.ok;
      } catch (err) {
        // network failure or offline
        return false;
      }
    },
    []
  );

  // Broadcast same-device tab sync message
  const broadcastTabSync = useCallback(
    (data: {
      type: 'PLAY' | 'PAUSE' | 'SEEK' | 'SELECT_TRACK';
      trackId?: string;
      progressSeconds?: number;
    }) => {
      if (broadcastChannelRef.current) {
        try {
          broadcastChannelRef.current.postMessage({
            ...data,
            roomId: currentRoom.id,
            timestamp: Date.now(),
          });
        } catch {
          // ignore
        }
      }
    },
    [currentRoom.id]
  );

  // Initialize same-device BroadcastChannel
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;

    const channel = new BroadcastChannel('nocturne_same_device_tab_sync');
    broadcastChannelRef.current = channel;

    channel.onmessage = (event) => {
      const data = event.data;
      if (!data || data.roomId !== currentRoom.id) return;

      if (data.type === 'PLAY') {
        setIsPlaying(true);
      } else if (data.type === 'PAUSE') {
        setIsPlaying(false);
      } else if (data.type === 'SEEK' && typeof data.progressSeconds === 'number') {
        tabActionsRef.current.seekTo(data.progressSeconds, false);
      } else if (data.type === 'SELECT_TRACK' && data.trackId) {
        tabActionsRef.current.selectTrack(data.trackId, false);
      }
    };

    return () => {
      channel.close();
      broadcastChannelRef.current = null;
    };
  }, [currentRoom.id]);

  // Handle incoming Realtime playback events with self-filtering, ordering, and drift correction
  const handleRealtimePlayback = useCallback(
    (payload: any) => {
      if (!payload || typeof payload !== 'object') return;

      const isSupabase = isSupabaseConfigured();
      const currentUserId = isSupabase ? authUidRef.current : (authUidRef.current || clientId);
      if (!currentUserId) return;

      // 1. Self-event filtering: clients must ignore their own broadcast events
      if (payload.senderId === currentUserId) return;

      // 2. Duplicate rejection: ignore events already seen
      if (payload.eventId && seenEventIdsRef.current.has(payload.eventId)) return;
      if (payload.eventId) {
        seenEventIdsRef.current.add(payload.eventId);
        if (seenEventIdsRef.current.size > 1000) {
          const arr = Array.from(seenEventIdsRef.current);
          seenEventIdsRef.current = new Set(arr.slice(arr.length - 500));
        }
      }

      // 3. Permissions check: in host-curated mode, allow the host or promoted co-host/admin to broadcast playback events
      const room = currentRoomRef.current;
      const senderIsHostOrAdmin = Boolean(
        (room?.host?.id && payload.senderId === room.host.id) ||
          (payload.senderId && promotedRolesRef.current.has(payload.senderId)) ||
          membersRef.current.some(
            (m) =>
              m.id === payload.senderId &&
              (m.role === 'host' || m.role === 'cohost' || m.role === 'admin')
          )
      );
      if (room && (room.mode as string) === 'host-curated' && !senderIsHostOrAdmin) {
        console.warn('[NOCTURNE Realtime] Ignored unauthorized non-host playback broadcast in curated mode');
        return;
      }

      // 4. Stale and out-of-order rejection (monotonic seq + revision + timestamp)
      const packetCheck = shouldAcceptIncomingPlaybackPacket({
        incomingSeq: payload.seq,
        lastAppliedSeq: lastAppliedSeqRef.current,
        incomingRevision: payload.revision,
        lastReceivedRevision: lastReceivedRevisionRef.current,
        incomingTimestamp: payload.timestamp,
        lastLocalSeekAt: lastLocalSeekAtRef.current,
        packetType: payload.type,
        intentKind: payload.intentKind,
      });
      if (!packetCheck.acceptPacket) {
        return;
      }
      lastAppliedSeqRef.current = packetCheck.nextSeq;

      const hasRevision = typeof payload.revision === 'number' && payload.revision > 0;
      if (hasRevision) {
        lastReceivedRevisionRef.current = Math.max(lastReceivedRevisionRef.current, payload.revision);
        playbackRevisionRef.current = Math.max(playbackRevisionRef.current, payload.revision);
        if (typeof payload.timestamp === 'number') {
          lastReceivedTimestampRef.current = Math.max(lastReceivedTimestampRef.current, payload.timestamp);
        }
      } else if (typeof payload.timestamp === 'number') {
        if (payload.timestamp < lastReceivedTimestampRef.current && !payload.seq) {
          return;
        }
        lastReceivedTimestampRef.current = Math.max(lastReceivedTimestampRef.current, payload.timestamp);
      }

      // 5. Apply track change (guarded against reverting an active local track transition)
      const pendingTrack = pendingTrackTransitionRef.current;
      const isTrackLocked = Boolean(
        pendingTrack &&
        Date.now() < pendingTrack.expiresAt &&
        payload.trackId !== pendingTrack.trackId
      );
      const activeTrackForSync = queueRef.current[currentTrackIndexRef.current] || currentTrackRef.current;
      let trackChanged = false;
      if (!isTrackLocked && payload.trackId && !matchesTrackIdentity(activeTrackForSync, payload.trackId)) {
        const idx = queueRef.current.findIndex((t) => matchesTrackIdentity(t, payload.trackId));
        if (idx !== -1) {
          trackChanged = true;
          setIsQueueFinished(false);
          isQueueFinishedRef.current = false;
          setCurrentTrackIndex(idx);
          currentTrackIndexRef.current = idx;
          currentTrackRef.current = queueRef.current[idx];
          const startProgress = typeof payload.progressSeconds === 'number' ? payload.progressSeconds : 0;
          setProgressSeconds(startProgress);
          progressSecondsRef.current = startProgress;
        }
      }

      // 6. Apply play/pause — remote PAUSE is NEVER blocked so hosts/admins always stop members immediately
      const isRemotePause = payload.type === 'PAUSE' || payload.isPlaying === false;
      const prevPlaying = isPlayingRef.current;
      if (isRemotePause) {
        pendingPlayStateRef.current = null;
        lastLocalIntentRef.current = null;
        if (isPlayingRef.current) {
          isPlayingRef.current = false;
          setIsPlaying(false);
        }
        if (isYouTubeActiveRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
          try { ytPlayerRef.current.pauseVideo(); } catch (err) {}
        }
        if (audioRef.current) {
          try { audioRef.current.pause(); } catch (err) {}
        }
      } else if (typeof payload.isPlaying === 'boolean' && payload.isPlaying !== isPlayingRef.current) {
        const pendingPlay = pendingPlayStateRef.current;
        const isPlayStateLocked = Boolean(
          pendingPlay && Date.now() < pendingPlay.expiresAt && payload.isPlaying !== pendingPlay.target
        );
        // If the local user (Host) just toggled play/pause within the last 1500ms,
        // ignore any incoming isPlaying that contradicts the local intent (stale echo suppression)
        const localIntent = lastLocalIntentRef.current;
        if (
          isPlayStateLocked ||
          (localIntent && Date.now() - localIntent.timestamp < 1500 && payload.isPlaying !== localIntent.isPlaying)
        ) {
          // Stale echo: the remote packet predates our local toggle — ignore it
        } else {
          if (payload.isPlaying) {
            setIsQueueFinished(false);
            isQueueFinishedRef.current = false;
          }
          isPlayingRef.current = payload.isPlaying;
          setIsPlaying(payload.isPlaying);
          if (isYouTubeActiveRef.current && ytPlayerRef.current) {
            try {
              if (payload.isPlaying && typeof ytPlayerRef.current.playVideo === 'function') {
                ytPlayerRef.current.playVideo();
              } else if (!payload.isPlaying && typeof ytPlayerRef.current.pauseVideo === 'function') {
                ytPlayerRef.current.pauseVideo();
              }
            } catch (err) {}
          } else if (isLocalAudioActiveRef.current && audioRef.current) {
            try {
              if (payload.isPlaying) {
                audioRef.current.play().catch(() => {});
              } else {
                audioRef.current.pause();
              }
            } catch (err) {}
          }
        }
      }

      // 6b. Apply synced playbackRate if present
      const allowedRates = [0.5, 0.75, 1, 1.25, 1.5, 2];
      const prevRate = playbackRateRef.current;
      const incomingRate = typeof payload.playbackRate === 'number' && allowedRates.includes(payload.playbackRate)
        ? payload.playbackRate
        : playbackRateRef.current;
      if (incomingRate !== playbackRateRef.current) {
        playbackRateRef.current = incomingRate;
        setPlaybackRateState(incomingRate);
        try { ytPlayerRef.current?.setPlaybackRate?.(Number(incomingRate)); } catch (err) {}
        if (audioRef.current) {
          try {
            audioRef.current.preservesPitch = true;
            (audioRef.current as any).webkitPreservesPitch = true;
            audioRef.current.defaultPlaybackRate = Number(incomingRate);
            audioRef.current.playbackRate = Number(incomingRate);
          } catch (err) {}
        }
      }

      // 7. Apply seek / drift correction with stabilized timeline anchor & transit delay compensation
      const rawAnchorPos =
        typeof payload.anchorPosition === 'number'
          ? payload.anchorPosition
          : typeof payload.progressSeconds === 'number'
            ? payload.progressSeconds
            : progressSecondsRef.current;
      const rawAnchorTs =
        typeof payload.anchorTimestamp === 'number'
          ? payload.anchorTimestamp
          : typeof payload.timestamp === 'number'
            ? payload.timestamp
            : Date.now();
      const resolvedNextPlaying = isRemotePause
        ? false
        : typeof payload.isPlaying === 'boolean'
          ? payload.isPlaying
          : isPlayingRef.current;
      const nextAnchor: PlaybackTimelineAnchor = {
        anchorPosition: rawAnchorPos,
        anchorTimestamp: rawAnchorTs,
        isPlaying: resolvedNextPlaying,
        playbackRate: incomingRate,
        seq: packetCheck.nextSeq,
      };
      const isExplicitSeekOrSwitch =
        payload.type === 'SEEK' ||
        payload.intentKind === 'SEEK' ||
        payload.type === 'SELECT_TRACK';
      const isPassiveHeartbeat = payload.intentKind === 'HEARTBEAT';
      const anchorDelta = Math.abs(
        computeExpectedPosition(nextAnchor) - computeExpectedPosition(playbackAnchorRef.current)
      );
      const isUnchangedPassiveJitter =
        isPassiveHeartbeat &&
        !trackChanged &&
        resolvedNextPlaying === prevPlaying &&
        incomingRate === prevRate &&
        anchorDelta < 2.5;

      if (packetCheck.acceptPosition && (!isUnchangedPassiveJitter || isRemotePause || isExplicitSeekOrSwitch)) {
        playbackAnchorRef.current = nextAnchor;
        setPlaybackAnchor(nextAnchor);
      }

      if (typeof payload.progressSeconds === 'number') {
        const withinLocalSeekWindow = !packetCheck.acceptPosition || Date.now() - lastLocalSeekAtRef.current < 1500;
        const isNewerSeekAfterLocal =
          (payload.type === 'SEEK' || payload.intentKind === 'SEEK') &&
          typeof payload.timestamp === 'number' &&
          payload.timestamp > lastLocalSeekAtRef.current;

        if (withinLocalSeekWindow && !isNewerSeekAfterLocal && !isRemotePause) {
          // Ignore stale pre-seek packet / heartbeat so timer never flashes backward
        } else {
          const transitDelaySec = (typeof payload.timestamp === 'number' && resolvedNextPlaying)
            ? Math.max(0, Math.min(5, (Date.now() - payload.timestamp) / 1000))
            : 0;
          const expectedPos = typeof payload.anchorPosition === 'number'
            ? computeExpectedPosition(nextAnchor)
            : payload.progressSeconds + transitDelaySec * incomingRate;
          const localCurrentTime = isYouTubeActiveRef.current && ytPlayerRef.current?.getCurrentTime
            ? (ytPlayerRef.current.getCurrentTime() || 0)
            : (audioRef.current && isFinite(audioRef.current.currentTime) ? audioRef.current.currentTime : progressSecondsRef.current);
          const expectedDrift = Math.abs(localCurrentTime - expectedPos);

          const applyAnchorSeek = (effectiveTarget: number, markDriftCooldown = false) => {
            const nowMs = Date.now();
            lastSeekTimestampRef.current = nowMs;
            if (markDriftCooldown) {
              lastRemoteDriftSeekAtRef.current = nowMs;
            }
            inFlightSeekRef.current = { target: effectiveTarget, issuedAt: nowMs };
            setLastSeekSignal({ target: effectiveTarget, issuedAt: nowMs, seq: packetCheck.nextSeq });
            setProgressSeconds(Math.floor(effectiveTarget));
            progressSecondsRef.current = effectiveTarget;
            if (isYouTubeActiveRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
              try {
                ytPlayerRef.current.seekTo(effectiveTarget, true);
              } catch (err) {}
            } else if (isLocalAudioActiveRef.current && audioRef.current && isFinite(audioRef.current.duration)) {
              try {
                audioRef.current.currentTime = effectiveTarget;
              } catch (err) {}
            }
          };

          if (isExplicitSeekOrSwitch) {
            applyAnchorSeek(expectedPos, false);
          } else if (isRemotePause && Math.abs(localCurrentTime - rawAnchorPos) > 1.0) {
            // Pause aligns accurately to the paused timestamp without spinning
            setProgressSeconds(Math.floor(rawAnchorPos));
            progressSecondsRef.current = rawAnchorPos;
            if (isYouTubeActiveRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
              try { ytPlayerRef.current.seekTo(rawAnchorPos, true); } catch (err) {}
            }
          } else if (
            !isYouTubeActiveRef.current &&
            expectedDrift > 4.5 &&
            Date.now() - lastRemoteDriftSeekAtRef.current >= 8000
          ) {
            // For HTML5 audio fallback (> 4.5s), enforce 8000ms cooldown; YouTube uses VinylStage's unified 1.5s soft/hard drift engine
            applyAnchorSeek(expectedPos, true);
          }
        }
      }

      // Local volume independence: remote playback events never touch volume or mute state
    },
    [clientId]
  );

  // Broadcast playback state via Supabase Realtime (or fallback to SSE action)
  const broadcastPlayback = useCallback(
    async (action: {
      type: 'PLAY' | 'PAUSE' | 'SEEK' | 'SELECT_TRACK';
      trackId?: string;
      progressSeconds?: number;
      isPlaying?: boolean;
      playbackRate?: number;
      intentKind?: 'PLAY' | 'PAUSE' | 'SEEK' | 'RATE_CHANGE' | 'HEARTBEAT' | 'SELECT_TRACK';
    }) => {
      const room = currentRoomRef.current;
      const track = currentTrackRef.current;
      if (!room || !track || isBrowserLocalTrack(track)) return;

      const isSupabase = isSupabaseConfigured();
      const activeUserId = isSupabase ? authUidRef.current : (authUidRef.current || clientId);
      if (isSupabase && !activeUserId) {
        console.warn('[NOCTURNE Playback] Cannot broadcast playback: authenticated session required.');
        return;
      }
      const isCurated = (room.mode as string) === 'host-curated';
      const isHost = Boolean(room.host?.id && room.host.id === activeUserId);
      const isAdminOrHost = Boolean(
        isHost ||
          membersRef.current.some(
            (m) =>
              (m.id === activeUserId || m.id === clientId) &&
              (m.role === 'cohost' || m.role === 'admin')
          ) ||
          (activeUserId && promotedRolesRef.current.has(activeUserId)) ||
          (clientId && promotedRolesRef.current.has(clientId))
      );

      // In host-curated mode, only the host or promoted co-host/admin may broadcast playback events
      if (isCurated && !isAdminOrHost) {
        return;
      }

      const nextPlaying = action.isPlaying ?? isPlayingRef.current;
      const nextProgress = action.progressSeconds ?? progressSecondsRef.current;
      const nextTrackId = action.trackId ?? track.id;
      const nextRate = action.playbackRate ?? playbackRateRef.current;
      const nextSeq = ++playbackSeqRef.current;
      const anchorNow = Date.now();
      const nextAnchor: PlaybackTimelineAnchor = {
        anchorPosition: nextProgress,
        anchorTimestamp: anchorNow,
        isPlaying: nextPlaying,
        playbackRate: nextRate,
        seq: nextSeq,
      };
      playbackAnchorRef.current = nextAnchor;
      setPlaybackAnchor(nextAnchor);

      if (isSupabase) {
        const eventId =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `evt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const timestamp = Date.now();
        seenEventIdsRef.current.add(eventId);
        lastReceivedTimestampRef.current = timestamp;

        // 1. Same-device BroadcastChannel tab sync immediately
        broadcastTabSync({
          type: action.type,
          trackId: nextTrackId,
          progressSeconds: nextProgress,
        });

        // 2. Immediate Realtime broadcast to peers (never delayed or dropped by DB RPC round-trip)
        const expectedRev = playbackRevisionRef.current;
        if (realtimeChannelRef.current) {
          realtimeChannelRef.current
            .send({
              type: 'broadcast',
              event: 'playback',
              payload: {
                type: action.type,
                intentKind: action.intentKind || action.type,
                eventId,
                senderId: activeUserId,
                timestamp,
                trackId: nextTrackId,
                isPlaying: nextPlaying,
                progressSeconds: Math.round(nextProgress),
                anchorPosition: nextProgress,
                anchorTimestamp: anchorNow,
                playbackRate: nextRate,
                seq: nextSeq,
                revision: expectedRev > 0 ? expectedRev : undefined,
              },
            })
            .catch((err: any) => {
              console.warn('[NOCTURNE Realtime] Playback broadcast notice:', err);
            });
        }

        // 3. Authoritative PostgreSQL persistence alongside live broadcast (serialized so rapid toggles never race revisions)
        playbackSyncChainRef.current = playbackSyncChainRef.current
          .catch(() => {})
          .then(async () => {
            if (!currentRoomRef.current?.id || currentRoomRef.current.id !== room.id) return;
            const seqRev = playbackRevisionRef.current;
            const latestTrackId = currentTrackRef.current?.id ?? nextTrackId;
            const latestPlaying = isPlayingRef.current;
            const latestProgress = Math.max(0, Math.round(computeExpectedPosition(playbackAnchorRef.current)));

            try {
              const { data, error } = await supabase.rpc('sync_room_playback', {
                p_room_id: room.id,
                p_track_id: latestTrackId,
                p_is_playing: latestPlaying,
                p_progress_seconds: latestProgress,
                p_source_type: isYouTubeActiveRef.current ? 'youtube' : 'fixture',
                p_expected_revision: seqRev > 0 ? seqRev : null,
              });

              if (error) {
                console.warn('[NOCTURNE Playback] Database playback sync error:', error.message);
                return;
              }

              if (data?.conflict) {
                const currentRev = typeof data.currentRevision === 'number' ? data.currentRevision : seqRev;
                playbackRevisionRef.current = currentRev;
                lastReceivedRevisionRef.current = currentRev;

                const retryRes = await supabase.rpc('sync_room_playback', {
                  p_room_id: room.id,
                  p_track_id: currentTrackRef.current?.id ?? latestTrackId,
                  p_is_playing: isPlayingRef.current,
                  p_progress_seconds: Math.max(0, Math.round(computeExpectedPosition(playbackAnchorRef.current))),
                  p_source_type: isYouTubeActiveRef.current ? 'youtube' : 'fixture',
                  p_expected_revision: currentRev > 0 ? currentRev : null,
                });
                if (!retryRes.error && !retryRes.data?.conflict) {
                  const retryRev =
                    typeof retryRes.data?.currentRevision === 'number'
                      ? retryRes.data.currentRevision
                      : currentRev + 1;
                  playbackRevisionRef.current = retryRev;
                  lastReceivedRevisionRef.current = retryRev;
                } else if (typeof retryRes.data?.currentRevision === 'number') {
                  playbackRevisionRef.current = retryRes.data.currentRevision;
                }
                return;
              }

              const authoritativeRev =
                typeof data?.currentRevision === 'number' ? data.currentRevision : seqRev + 1;
              playbackRevisionRef.current = authoritativeRev;
              lastReceivedRevisionRef.current = authoritativeRev;
            } catch (e: any) {
              console.warn('[NOCTURNE Playback] Sync error:', e?.message);
            }
          });
        return;
      }

      // Local development mode fallback (SSE + in-memory store)
      playbackRevisionRef.current += 1;
      const revision = playbackRevisionRef.current;
      const eventId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `evt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const timestamp = Date.now();

      seenEventIdsRef.current.add(eventId);
      lastReceivedRevisionRef.current = revision;
      lastReceivedTimestampRef.current = timestamp;

      broadcastTabSync({
        type: action.type,
        trackId: nextTrackId,
        progressSeconds: nextProgress,
      });

      dispatchServerAction({
        type: action.type,
        progressSeconds: nextProgress,
        trackId: nextTrackId,
        sourceType: isYouTubeActiveRef.current ? 'youtube' : 'fixture',
      });
    },
    [broadcastTabSync, clientId, dispatchServerAction]
  );

  // Connect to live room updates (Supabase Realtime when configured, SSE fallback otherwise)
  useEffect(() => {
    if (typeof window === 'undefined' || !currentRoom?.id) return;

    const roomId = currentRoom.id;
    let isCancelled = false;
    let activeChannel: any = null;
    let eventSource: EventSource | null = null;
    let heartbeatTimer: NodeJS.Timeout | null = null;
    previousPresenceUsersRef.current = null;

    if (isSupabaseConfigured()) {
      // -------------------------------------------------------------
      // Supabase Realtime (Presence & Broadcast) Migration Boundary
      // -------------------------------------------------------------
      (async () => {
        let currentUserId = authUidRef.current;
        if (!currentUserId) {
          try {
            const { user } = await initAnonymousAuth();
            if (user?.id) {
              currentUserId = user.id;
              setAuthUid(user.id);
              try {
                sessionStorage.setItem('nocturne_auth_uid', user.id);
              } catch (e) {}
            }
          } catch (e) {}
        }
        if (isCancelled) return;

        // In Supabase mode, an authenticated session is strictly required
        if (!currentUserId) {
          console.warn('[NOCTURNE Realtime] Cannot subscribe to room channel: valid authenticated session required.');
          return;
        }

        const effectiveUid = currentUserId;
        const channelName = `nocturne:room:${roomId}`;
        const isHost = currentRoomRef.current?.host?.id === effectiveUid;

        // Guarantee any prior room presence channel is cleanly untracked & removed
        // before subscribing to the new room channel.
        const staleChannel = realtimeChannelRef.current;
        if (staleChannel && staleChannel.topic !== `realtime:${channelName}`) {
          realtimeChannelRef.current = null;
          try {
            await Promise.resolve(staleChannel.untrack()).catch(() => {});
          } catch {}
          try {
            await Promise.resolve(supabase.removeChannel(staleChannel)).catch(() => {});
          } catch {}
          if (isCancelled) return;
        }

        const channel = supabase.channel(channelName, {
          config: {
            private: true,
            presence: { key: `${effectiveUid}:${clientId}` },
            broadcast: { ack: false, self: false },
          },
        });

        activeChannel = channel;
        realtimeChannelRef.current = channel;

        const refreshPersistedRoomState = async (syncPlayback = false) => {
          try {
            const requestQueueVersion = queueMutationVersionRef.current;
            const { data: { session } } = await supabase.auth.getSession();
            const headers: Record<string, string> = {};
            if (session?.access_token) {
              headers.Authorization = `Bearer ${session.access_token}`;
            }
            if (listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000') {
              headers['x-nocturne-listener-pass'] = listenerPassRef.current;
            }
            const response = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/state`, {
              cache: 'no-store',
              headers,
            });
            if (!response.ok || isCancelled) return;
            const state = await response.json();
            let resolvedQueue = queueRef.current;
            if (Array.isArray(state.queue)) {
              const preserveLocalOrder =
                isImportingPlaylistRef.current ||
                queueMutationVersionRef.current !== requestQueueVersion ||
                Date.now() < pendingQueueMutationRef.current;
              const pendingTrack =
                pendingTrackTransitionRef.current && Date.now() < pendingTrackTransitionRef.current.expiresAt
                  ? pendingTrackTransitionRef.current
                  : null;
              const activeTrack = queueRef.current[currentTrackIndexRef.current] || currentTrackRef.current;
              const activeId = pendingTrack?.trackId || activeTrack?.id;
              const activeYt = pendingTrack?.youtubeId || getTrackYoutubeId(activeTrack);
              const merged = reconcileIncomingQueueSnapshot({
                remoteQueue: state.queue,
                localQueue: queueRef.current,
                pendingImportedTrackIds: getActivePendingImportedIds(),
                preserveLocalOrder,
                activeTrackId: activeId,
                activeYoutubeId: activeYt,
              });
              if (!preserveLocalOrder) {
                merged.confirmedImportedIds.forEach((confirmedId) => {
                  pendingImportedTrackIdsRef.current.delete(confirmedId);
                });
              }
              resolvedQueue = merged.queue;
              if (!preserveLocalOrder || queueRef.current.length === 0) {
                setQueue(merged.queue);
                queueRef.current = merged.queue;
                if (merged.activeIndex >= 0) {
                  setCurrentTrackIndex(merged.activeIndex);
                  currentTrackIndexRef.current = merged.activeIndex;
                  currentTrackRef.current = merged.queue[merged.activeIndex];
                } else if (merged.queue.length === 0) {
                  setCurrentTrackIndex(0);
                  currentTrackIndexRef.current = 0;
                  currentTrackRef.current = null;
                } else {
                  const clamped = Math.min(Math.max(0, currentTrackIndexRef.current), merged.queue.length - 1);
                  setCurrentTrackIndex(clamped);
                  currentTrackIndexRef.current = clamped;
                  currentTrackRef.current = merged.queue[clamped] || null;
                }
              }
            }
            if (syncPlayback && state.playback) {
              const pb = state.playback;
              if (typeof pb.revision === 'number' && pb.revision > playbackRevisionRef.current) {
                playbackRevisionRef.current = pb.revision;
                lastReceivedRevisionRef.current = Math.max(lastReceivedRevisionRef.current, pb.revision);
              }
              const pendingTrack = pendingTrackTransitionRef.current;
              const trackLocked = Boolean(
                pendingTrack && Date.now() < pendingTrack.expiresAt && pb.currentTrackId !== pendingTrack.trackId
              );
              const currentActive = resolvedQueue[currentTrackIndexRef.current] || currentTrackRef.current;
              let pbTrackChanged = false;
              if (!trackLocked && pb.currentTrackId && !matchesTrackIdentity(currentActive, pb.currentTrackId)) {
                const idx = resolvedQueue.findIndex((t) => matchesTrackIdentity(t, pb.currentTrackId));
                if (idx !== -1) {
                  pbTrackChanged = true;
                  setCurrentTrackIndex(idx);
                  currentTrackIndexRef.current = idx;
                  currentTrackRef.current = resolvedQueue[idx];
                }
              }

              const prevPlaying = isPlayingRef.current;
              const nextIsPlaying = typeof pb.isPlaying === 'boolean' ? pb.isPlaying : prevPlaying;
              const pendingPlay = pendingPlayStateRef.current;
              const playLocked = Boolean(
                nextIsPlaying !== false &&
                pendingPlay &&
                Date.now() < pendingPlay.expiresAt &&
                nextIsPlaying !== pendingPlay.target
              );
              if (!playLocked && nextIsPlaying !== isPlayingRef.current) {
                isPlayingRef.current = nextIsPlaying;
                setIsPlaying(nextIsPlaying);
                if (isYouTubeActiveRef.current && ytPlayerRef.current) {
                  try {
                    if (nextIsPlaying) ytPlayerRef.current.playVideo?.();
                    else ytPlayerRef.current.pauseVideo?.();
                  } catch (e) {}
                } else if (audioRef.current) {
                  try {
                    if (nextIsPlaying) audioRef.current.play().catch(() => {});
                    else audioRef.current.pause();
                  } catch (e) {}
                }
              }

              const nextRate = typeof pb.playbackRate === 'number' ? pb.playbackRate : playbackRateRef.current;
              if (nextRate !== playbackRateRef.current) {
                playbackRateRef.current = nextRate;
                setPlaybackRateState(nextRate);
              }
              const pbUpdatedTs = pb.lastUpdatedTimestamp || (pb.updatedAt ? new Date(pb.updatedAt).getTime() : Date.now());
              const rawPos = Number.isFinite(pb.progressSeconds) ? Math.max(0, pb.progressSeconds) : progressSecondsRef.current;
              const nextAnchor: PlaybackTimelineAnchor = {
                anchorPosition: rawPos,
                anchorTimestamp: pbUpdatedTs,
                isPlaying: nextIsPlaying,
                playbackRate: nextRate,
                seq: lastAppliedSeqRef.current,
              };
              const expectedFromSnapshot = computeExpectedPosition(nextAnchor);
              const anchorJitter = Math.abs(expectedFromSnapshot - computeExpectedPosition(playbackAnchorRef.current));
              if (pbTrackChanged || nextIsPlaying !== prevPlaying || nextRate !== playbackRateRef.current || anchorJitter >= 2.5) {
                playbackAnchorRef.current = nextAnchor;
                setPlaybackAnchor(nextAnchor);
                const livePos = isYouTubeActiveRef.current && ytPlayerRef.current?.getCurrentTime
                  ? (ytPlayerRef.current.getCurrentTime() || 0)
                  : progressSecondsRef.current;
                if (
                  Date.now() - lastLocalSeekAtRef.current >= 1500 &&
                  (pbTrackChanged ||
                    (!nextIsPlaying && Math.abs(livePos - rawPos) > 1.5) ||
                    (Math.abs(livePos - expectedFromSnapshot) > 4.5 && Date.now() - lastRemoteDriftSeekAtRef.current >= 8000))
                ) {
                  lastRemoteDriftSeekAtRef.current = Date.now();
                  setProgressSeconds(Math.floor(expectedFromSnapshot));
                  progressSecondsRef.current = expectedFromSnapshot;
                  try { ytPlayerRef.current?.seekTo?.(expectedFromSnapshot, true); } catch (e) {}
                }
              }
            }
            if (Array.isArray(state.chatMessages)) {
              setChatMessages((prev) => {
                const persisted = state.chatMessages as ChatMessage[];
                const persistedIds = new Set(persisted.map((m) => m.id));
                const nowMs = Date.now();
                // Preserve any recently sent/received or failed local messages not yet in persisted snapshot
                const recentUnpersisted = prev.filter((m) => {
                  if (persistedIds.has(m.id)) return false;
                  if (m.failed) return true;
                  const ts = new Date(m.createdAt || m.timestamp || 0).getTime();
                  return Number.isFinite(ts) && nowMs - ts < 15000;
                });
                return mergeAndSortChatMessages(persisted, recentUnpersisted);
              });
            }
            if (state.room && state.room.id) {
              setCurrentRoom((prev) => ({
                ...prev,
                ...state.room,
                host: state.room.host || prev.host,
              }));
              currentRoomRef.current = {
                ...currentRoomRef.current,
                ...state.room,
                host: state.room.host || currentRoomRef.current.host,
              };
            }
            if (Array.isArray(state.participants)) {
              setMembers(
                state.participants.map((p: any) => {
                  const candidateIds = [p.id, p.userId, p.authUid, p.clientId].filter(Boolean) as string[];
                  const isHostMember = Boolean(
                    p.isHost || p.role === 'host' || (currentRoomRef.current?.host?.id && candidateIds.includes(currentRoomRef.current.host.id))
                  );
                  let resolvedRole: UserProfile['role'] = isHostMember
                    ? 'host'
                    : p.role === 'cohost' || p.role === 'admin'
                      ? p.role
                      : 'listener';
                  if (!isHostMember) {
                    if (resolvedRole === 'cohost' || resolvedRole === 'admin') {
                      candidateIds.forEach((cid) => promotedRolesRef.current.set(cid, resolvedRole as 'cohost' | 'admin'));
                    } else {
                      for (const cid of candidateIds) {
                        const sticky = promotedRolesRef.current.get(cid);
                        if (sticky) {
                          resolvedRole = sticky;
                          break;
                        }
                      }
                    }
                  }
                  return {
                    id: p.id,
                    name: p.name,
                    role: resolvedRole,
                    isListening: true,
                    joinedAt: p.joinedAt ? new Date(p.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now',
                    avatar: p.avatar,
                  };
                })
              );
            }
          } catch (error) {
            console.warn('[NOCTURNE Realtime] Could not refresh persisted room state.');
          }
        };

        const syncPresence = () => {
          if (isCancelled) return;
          try {
            const state = channel.presenceState();
            const existingRoleMap = new Map<string, UserProfile['role']>();
            for (const [k, r] of Array.from(promotedRolesRef.current.entries())) {
              existingRoleMap.set(k, r);
            }
            for (const existing of membersRef.current) {
              if (existing?.id && (existing.role === 'cohost' || existing.role === 'admin')) {
                existingRoleMap.set(existing.id, existing.role);
              }
            }
            const uniqueUsers = new Map<string, UserProfile>();

            for (const [key, presences] of Object.entries(state)) {
              if (Array.isArray(presences)) {
                for (const p of presences as any[]) {
                  // Ensure presence metadata cannot claim an identity different from the verified key
                  const keyUserId = key.includes(':') ? key.split(':')[0] : key;
                  const uid = p.userId === keyUserId ? p.userId : keyUserId;
                  if (!uid) continue;
                  const extraIds = [uid, p.userId, p.authUid, p.clientId].filter(Boolean) as string[];
                  const preservedRole =
                    extraIds.map((cid) => existingRoleMap.get(cid)).find((r) => r === 'cohost' || r === 'admin');
                  const presenceRole = p.role === 'cohost' || p.role === 'admin' ? p.role : undefined;
                  if (presenceRole) {
                    extraIds.forEach((cid) => promotedRolesRef.current.set(cid, presenceRole));
                  }
                  if (!uniqueUsers.has(uid)) {
                    uniqueUsers.set(uid, {
                      id: uid,
                      name: p.name || 'Anonymous Listener',
                      role:
                        uid === currentRoomRef.current?.host?.id
                          ? 'host'
                          : presenceRole || preservedRole || 'listener',
                      isListening: Boolean(p.isListening),
                      joinedAt: p.joinedAt || 'Just now',
                      avatar: p.avatar,
                    });
                  }
                }
              }
            }

            const membersList = Array.from(uniqueUsers.values());
            const prevUsers = previousPresenceUsersRef.current;
            const nextUsers = new Map<string, string>();
            membersList.forEach((m) => {
              if (m.id) nextUsers.set(m.id, m.name || 'Listener');
            });
            if (prevUsers !== null) {
              const nowMs = Date.now();
              const activityEvents: ChatMessage[] = [];
              for (const [uid, uname] of Array.from(nextUsers.entries())) {
                if (uid !== effectiveUid && !prevUsers.has(uid)) {
                  const key = `join:${uid}`;
                  const lastTs = recentPresenceNoticeRef.current.get(key) || 0;
                  if (nowMs - lastTs > 8000) {
                    recentPresenceNoticeRef.current.set(key, nowMs);
                    activityEvents.push({
                      id: `sys-join-${uid}-${nowMs}`,
                      user: { id: 'system', name: 'NOCTURNE', role: 'listener', isListening: false, joinedAt: 'Just now' },
                      text: `${uname} joined`,
                      timestamp: new Date(nowMs).toISOString(),
                      createdAt: new Date(nowMs).toISOString(),
                      isSystem: true,
                    });
                  }
                }
              }
              for (const [uid, prevName] of Array.from(prevUsers.entries())) {
                if (uid !== effectiveUid && !nextUsers.has(uid)) {
                  const key = `leave:${uid}`;
                  const lastTs = recentPresenceNoticeRef.current.get(key) || 0;
                  if (nowMs - lastTs > 8000) {
                    recentPresenceNoticeRef.current.set(key, nowMs);
                    activityEvents.push({
                      id: `sys-leave-${uid}-${nowMs}`,
                      user: { id: 'system', name: 'NOCTURNE', role: 'listener', isListening: false, joinedAt: 'Just now' },
                      text: `${prevName} left`,
                      timestamp: new Date(nowMs).toISOString(),
                      createdAt: new Date(nowMs).toISOString(),
                      isSystem: true,
                    });
                  }
                }
              }
              if (activityEvents.length > 0) {
                setChatMessages((prev) => mergeAndSortChatMessages(prev, activityEvents));
              }
            }
            previousPresenceUsersRef.current = nextUsers;

            setMembers(membersList);
            membersRef.current = membersList;
            setSessionNameMap((prev) => {
              let changed = false;
              const next = { ...prev };
              for (const m of membersList) {
                if (m.id && m.name && next[m.id] !== m.name) {
                  next[m.id] = m.name;
                  changed = true;
                }
              }
              return changed ? next : prev;
            });
            setCurrentRoom((prev) => ({
              ...prev,
              listenerCount: membersList.length,
            }));

            // Transfer Host cleanly if the Host left/disconnected while active listeners remain
            const activeHostId = currentRoomRef.current?.host?.id;
            const isFeaturedRoom = Boolean(currentRoomRef.current?.isFeatured);
            if (activeHostId && !isFeaturedRoom && membersList.length > 0 && !nextUsers.has(activeHostId)) {
              if (!hostAbsenceTimerRef.current) {
                hostAbsenceTimerRef.current = setTimeout(() => {
                  hostAbsenceTimerRef.current = null;
                  if (isCancelled) return;
                  const liveMembers = membersRef.current;
                  const roomNow = currentRoomRef.current;
                  if (!roomNow?.id || roomNow.isFeatured || !roomNow.host?.id || liveMembers.length === 0) return;
                  if (liveMembers.some((m) => m.id === roomNow.host.id)) return;

                  const successor =
                    liveMembers.find((m) => m.role === 'cohost' || m.role === 'admin') || liveMembers[0];
                  if (!successor?.id) return;

                  const oldHostId = roomNow.host.id;
                  const nextHostUser: UserProfile = {
                    ...successor,
                    role: 'host',
                    isListening: true,
                  };
                  const applyLocalTransfer = (newHostId: string, newHostName: string) => {
                    setCurrentRoom((prev) =>
                      prev.host?.id === oldHostId
                        ? { ...prev, host: { id: newHostId, name: newHostName, role: 'host', isListening: true, joinedAt: 'Just now' } }
                        : prev
                    );
                    if (currentRoomRef.current?.host?.id === oldHostId) {
                      currentRoomRef.current = {
                        ...currentRoomRef.current,
                        host: { id: newHostId, name: newHostName, role: 'host', isListening: true, joinedAt: 'Just now' },
                      };
                    }
                    setMembers((prev) => {
                      const updated = prev
                        .filter((m) => m.id !== oldHostId)
                        .map((m) => (m.id === newHostId ? { ...m, role: 'host' as const } : m));
                      membersRef.current = updated;
                      return updated;
                    });
                  };

                  applyLocalTransfer(nextHostUser.id, nextHostUser.name);

                  if (successor.id === effectiveUid || successor.id === clientId) {
                    void (async () => {
                      try {
                        const { data: claimData } = await supabase.rpc('claim_abandoned_host', {
                          p_room_id: roomId,
                        });
                        if (claimData?.transferred && claimData.newHostId) {
                          const resolvedId = String(claimData.newHostId);
                          const resolvedName = String(claimData.newHostName || successor.name || 'Host');
                          applyLocalTransfer(resolvedId, resolvedName);
                          if (realtimeChannelRef.current) {
                            await realtimeChannelRef.current.send({
                              type: 'broadcast',
                              event: 'host_transferred',
                              payload: {
                                newHostId: resolvedId,
                                newHostName: resolvedName,
                              },
                            });
                          }
                        }
                      } catch {}
                    })();
                  }
                }, 5000);
              }
            } else if (hostAbsenceTimerRef.current) {
              clearTimeout(hostAbsenceTimerRef.current);
              hostAbsenceTimerRef.current = null;
            }
          } catch (e) {
            console.warn('[NOCTURNE Realtime] Presence sync notice:', e);
          }
        };

        channel
          .on('presence', { event: 'sync' }, syncPresence)
          .on('presence', { event: 'join' }, syncPresence)
          .on('presence', { event: 'leave' }, syncPresence)
          .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'chat_messages',
            filter: `room_id=eq.${roomId}`,
          }, () => {
            if (!isCancelled) void refreshPersistedRoomState();
          })
          .on('postgres_changes', {
            event: 'INSERT',
            schema: 'public',
            table: 'tracks',
            filter: `room_id=eq.${roomId}`,
          }, () => {
            if (!isCancelled) void refreshPersistedRoomState();
          })
          .on('broadcast', { event: 'playback' }, ({ payload }) => {
            if (isCancelled) return;
            handleRealtimePlayback(payload);
          })
          .on('broadcast', { event: 'reaction' }, ({ payload }) => {
            if (isCancelled || !payload?.reaction) return;
            if (payload.senderId === effectiveUid) return;
            setReactions((prev) => [...prev.slice(-15), payload.reaction]);
            const r = payload.reaction;
            const matched = EXPRESSIVE_REACTIONS.find((item) => item.emoji === r.emoji);
            showVibePill(r.emoji, r.userName || 'Listener', payload.label || matched?.label || 'Reacted');
          })
          .on('broadcast', { event: 'sleeve_sticker' }, ({ payload }) => {
            if (isCancelled || !payload) return;
            if (payload.senderId === effectiveUid) return;
            if (payload.action === 'clear') {
              setSleeveStickers([]);
            } else if (payload.sticker?.id && payload.sticker?.badgeId) {
              setSleeveStickers((prev) => {
                const filtered = prev.filter((s) => s.id !== payload.sticker.id);
                return [...filtered.slice(-2), payload.sticker];
              });
            }
          })
          .on('broadcast', { event: 'chat_message' }, ({ payload }) => {
            if (isCancelled || typeof payload?.senderId !== 'string' || !payload?.message?.id) return;
            if (payload.senderId === effectiveUid) return;
            setTypingUsersState((prev) =>
              prev.filter((u) => u.clientId !== payload.senderId && u.clientId !== payload.message?.user?.id)
            );
            if (payload.message) {
              setChatMessages((prev) => mergeAndSortChatMessages(prev, [payload.message]));
            }
            void refreshPersistedRoomState();
          })
          .on('broadcast', { event: 'typing' }, ({ payload }) => {
            if (isCancelled || !payload?.clientId) return;
            if (payload.senderId === effectiveUid || payload.clientId === clientId) return;
            const typerId = String(payload.clientId);
            if (payload.active === false) {
              setTypingUsersState((prev) => prev.filter((u) => u.clientId !== typerId));
              return;
            }
            const typerName = typeof payload.name === 'string' && payload.name.trim()
              ? payload.name.trim()
              : 'Listener';
            const expiresAt = Date.now() + 2600;
            setTypingUsersState((prev) => {
              const filtered = prev.filter((u) => u.clientId !== typerId && u.expiresAt > Date.now());
              return [...filtered, { clientId: typerId, name: typerName, expiresAt }];
            });
          })
          .on('broadcast', { event: 'queue_update' }, ({ payload }) => {
            if (isCancelled || typeof payload?.senderId !== 'string') return;
            if (payload.senderId === effectiveUid) return;
            if (Array.isArray(payload.queue)) {
              const preserveLocalOrder =
                isImportingPlaylistRef.current || Date.now() < pendingQueueMutationRef.current;
              const pendingTrack =
                pendingTrackTransitionRef.current && Date.now() < pendingTrackTransitionRef.current.expiresAt
                  ? pendingTrackTransitionRef.current
                  : null;
              const activeTrack = queueRef.current[currentTrackIndexRef.current] || currentTrackRef.current;
              const merged = reconcileIncomingQueueSnapshot({
                remoteQueue: payload.queue,
                localQueue: queueRef.current,
                pendingImportedTrackIds: getActivePendingImportedIds(),
                preserveLocalOrder,
                activeTrackId: pendingTrack?.trackId || activeTrack?.id,
                activeYoutubeId: pendingTrack?.youtubeId || getTrackYoutubeId(activeTrack),
              });
              if (!preserveLocalOrder || queueRef.current.length === 0) {
                setQueue(merged.queue);
                queueRef.current = merged.queue;
                if (merged.activeIndex >= 0) {
                  setCurrentTrackIndex(merged.activeIndex);
                  currentTrackIndexRef.current = merged.activeIndex;
                  currentTrackRef.current = merged.queue[merged.activeIndex];
                }
              }
            }
            void refreshPersistedRoomState();
          })
          .on('broadcast', { event: 'host_promoted' }, ({ payload }) => {
            if (isCancelled || !payload?.newHostId) return;
            const newHostName = payload.newHostName || 'Listener';
            setCurrentRoom((prev) => ({
              ...prev,
              host: {
                ...prev.host,
                id: payload.newHostId,
                name: newHostName,
                role: 'host',
              },
            }));
            currentRoomRef.current = {
              ...currentRoomRef.current,
              host: {
                ...currentRoomRef.current.host,
                id: payload.newHostId,
                name: newHostName,
                role: 'host',
              },
            };
            setMembers((prev) =>
              prev.map((m) => {
                if (m.id === payload.newHostId) return { ...m, role: 'host' };
                if (m.role === 'host') return { ...m, role: 'listener' };
                return m;
              })
            );
            void refreshPersistedRoomState();
          })
          .on('broadcast', { event: 'member_role_updated' }, ({ payload }) => {
            if (isCancelled || !payload?.targetUserId) return;
            const targetId = String(payload.targetUserId);
            const nextRole: 'cohost' | 'listener' = payload.role === 'cohost' || payload.role === 'admin' ? 'cohost' : 'listener';
            const matchesSelf =
              targetId === effectiveUid ||
              targetId === clientId;
            if (nextRole === 'cohost') {
              promotedRolesRef.current.set(targetId, 'cohost');
              if (matchesSelf) {
                if (effectiveUid) promotedRolesRef.current.set(effectiveUid, 'cohost');
                if (clientId) promotedRolesRef.current.set(clientId, 'cohost');
              }
            } else {
              promotedRolesRef.current.delete(targetId);
              if (matchesSelf) {
                if (effectiveUid) promotedRolesRef.current.delete(effectiveUid);
                if (clientId) promotedRolesRef.current.delete(clientId);
              }
            }
            setMembers((prev) => {
              const updated = prev.map((m) =>
                m.id === targetId || (matchesSelf && (m.id === effectiveUid || m.id === clientId))
                  ? { ...m, role: nextRole }
                  : m
              );
              membersRef.current = updated;
              return updated;
            });
            if (matchesSelf && realtimeChannelRef.current) {
              void realtimeChannelRef.current.track({
                userId: effectiveUid,
                authUid: authUidRef.current || undefined,
                clientId,
                name: clientNameRef.current || 'Anonymous Listener',
                role: currentRoomRef.current?.host?.id === effectiveUid ? 'host' : nextRole,
                isListening: true,
                joinedAt: 'Just now',
              });
            }
            void refreshPersistedRoomState();
          })
          .on('broadcast', { event: 'member_renamed' }, ({ payload }) => {
            if (isCancelled || !payload?.userId || typeof payload?.displayName !== 'string') return;
            const renamedId = payload.userId;
            const newName = payload.displayName.trim();
            if (!newName) return;

            setSessionNameMap((prev) => ({ ...prev, [renamedId]: newName }));
            setMembers((prev) => prev.map((m) => (m.id === renamedId ? { ...m, name: newName } : m)));
            setCurrentRoom((prev) =>
              prev.host?.id === renamedId ? { ...prev, host: { ...prev.host, name: newName } } : prev
            );
            if (currentRoomRef.current?.host?.id === renamedId) {
              currentRoomRef.current = {
                ...currentRoomRef.current,
                host: { ...currentRoomRef.current.host, name: newName },
              };
            }
            setChatMessages((prev) =>
              prev.map((m) =>
                m.user?.id === renamedId && !m.isSystem
                  ? { ...m, user: { ...m.user, name: newName } }
                  : m
              )
            );
            setQueue((prev) =>
              prev.map((t) =>
                t.addedBy?.id === renamedId
                  ? { ...t, addedBy: { ...t.addedBy, name: newName } }
                  : t
              )
            );
          })
          .on('broadcast', { event: 'room_ended' }, () => {
            if (isCancelled) return;
            if (audioRef.current) {
              audioRef.current.pause();
              audioRef.current.removeAttribute('src');
            }
            try { ytPlayerRef.current?.pauseVideo?.(); } catch (e) {}
            setIsPlaying(false);
            isPlayingRef.current = false;
            setProgressSeconds(0);
            progressSecondsRef.current = 0;
            setPhysicalDuration(null);
            setQueue([]);
            queueRef.current = [];
            setCurrentTrackIndex(-1);
            currentTrackIndexRef.current = -1;
            setCurrentRoom(EMPTY_ROOM);
            currentRoomRef.current = EMPTY_ROOM;
            setMembers([]);
            setRoomLoadState('ended');
            clearLastVisitedRoom();
          });

        let channelHeartbeatTimer: NodeJS.Timeout | null = null;
        let hasSubscribedOnce = false;
        let wasDisconnected = false;

        channel.subscribe(async (status) => {
          if (isCancelled) return;
          if (status === 'SUBSCRIBED') {
            if (hasSubscribedOnce || wasDisconnected) {
              void refreshPersistedRoomState(true);
            }
            hasSubscribedOnce = true;
            wasDisconnected = false;

            try {
              const existingSelf = membersRef.current.find((m) => m.id === effectiveUid || m.id === clientId);
              const stickySelfRole =
                promotedRolesRef.current.get(effectiveUid) ||
                promotedRolesRef.current.get(clientId) ||
                (existingSelf && (existingSelf.role === 'cohost' || existingSelf.role === 'admin') ? existingSelf.role : undefined);
              const initialSelfRole: UserProfile['role'] = isHost ? 'host' : stickySelfRole || 'listener';

              await channel.track({
                userId: effectiveUid,
                authUid: authUidRef.current || undefined,
                clientId,
                name: clientName || 'Anonymous Listener',
                role: initialSelfRole,
                isListening: true,
                joinedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                avatar: undefined,
              });
            } catch (e) {
              console.warn('[NOCTURNE Realtime] Presence track notice:', e);
            }

            // Register active membership in database
            try {
              const existingSelfDb = membersRef.current.find((m) => m.id === effectiveUid || m.id === clientId);
              const stickyDbRole =
                promotedRolesRef.current.get(effectiveUid) ||
                promotedRolesRef.current.get(clientId) ||
                (existingSelfDb && (existingSelfDb.role === 'cohost' || existingSelfDb.role === 'admin') ? existingSelfDb.role : undefined);
              await supabase.rpc('touch_room_membership', {
                p_room_id: roomId,
                p_user_id: effectiveUid,
                p_display_name: clientName || 'Anonymous Listener',
                p_role: isHost ? 'host' : stickyDbRole || 'listener',
                p_is_active: true,
              });
            } catch (e) {}

            // Periodic heartbeat every 15s while active (keeps membership & auth session alive in multi-hour sessions)
            if (!channelHeartbeatTimer) {
              channelHeartbeatTimer = setInterval(async () => {
                if (isCancelled) return;
                try {
                  const { data: { session } } = await supabase.auth.getSession();
                  if (session?.expires_at && session.expires_at * 1000 - Date.now() < 5 * 60 * 1000) {
                    await supabase.auth.refreshSession();
                  }
                  const isHeartbeatHost = currentRoomRef.current?.host?.id === effectiveUid;
                  const heartbeatSticky =
                    promotedRolesRef.current.get(effectiveUid) ||
                    promotedRolesRef.current.get(clientId) ||
                    (membersRef.current.find((m) => m.id === effectiveUid || m.id === clientId)?.role as 'cohost' | 'admin' | undefined);
                  const heartbeatRole: UserProfile['role'] = isHeartbeatHost
                    ? 'host'
                    : heartbeatSticky === 'cohost' || heartbeatSticky === 'admin'
                      ? heartbeatSticky
                      : 'listener';
                  await supabase.rpc('touch_room_membership', {
                    p_room_id: roomId,
                    p_user_id: effectiveUid,
                    p_display_name: clientNameRef.current || 'Anonymous Listener',
                    p_role: heartbeatRole,
                    p_is_active: true,
                  });
                } catch (e) {}
              }, 15000);
            }
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            wasDisconnected = true;
            console.warn(`[NOCTURNE Realtime] Channel subscription status: ${status} on ${channelName}`);
          }
        });

        // Re-sync room state after network recovery or returning from background/sleep
        const handleReconnectSync = () => {
          if (!isCancelled) {
            void refreshPersistedRoomState(true);
          }
        };
        const handleVisibilityResync = () => {
          if (!isCancelled && document.visibilityState === 'visible') {
            void refreshPersistedRoomState(true);
          }
        };
        window.addEventListener('online', handleReconnectSync);
        document.addEventListener('visibilitychange', handleVisibilityResync);

        // Tab/window closing beacon/handler
        const handleBeforeUnload = () => {
          try {
            Promise.resolve(
              supabase.rpc('leave_room_membership', {
                p_room_id: roomId,
                p_user_id: effectiveUid,
              })
            ).catch(() => {});
          } catch (e) {}
        };
        window.addEventListener('beforeunload', handleBeforeUnload);

        // Store unmount cleanup
        return () => {
          if (channelHeartbeatTimer) clearInterval(channelHeartbeatTimer);
          window.removeEventListener('online', handleReconnectSync);
          document.removeEventListener('visibilitychange', handleVisibilityResync);
          window.removeEventListener('beforeunload', handleBeforeUnload);
          try {
            Promise.resolve(
              supabase.rpc('leave_room_membership', {
                p_room_id: roomId,
                p_user_id: effectiveUid,
              })
            ).catch(() => {});
          } catch (e) {}
        };
      })();

      return () => {
        isCancelled = true;
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        if (hostAbsenceTimerRef.current) {
          clearTimeout(hostAbsenceTimerRef.current);
          hostAbsenceTimerRef.current = null;
        }
        if (activeChannel) {
          try {
            Promise.resolve(activeChannel.untrack()).catch(() => {});
          } catch (e) {}
          try {
            Promise.resolve(supabase.removeChannel(activeChannel)).catch(() => {});
          } catch (e) {}
        }
        if (realtimeChannelRef.current === activeChannel) {
          realtimeChannelRef.current = null;
        }
      };
    }

    // -------------------------------------------------------------
    // Legacy SSE Fallback (Active when !isSupabaseConfigured())
    // -------------------------------------------------------------
    const url = `/api/rooms/${roomId}/events?userId=${clientId}&userName=${encodeURIComponent(clientName)}`;

    try {
      eventSource = new EventSource(url);

      eventSource.onmessage = (e) => {
        try {
          const payload = JSON.parse(e.data);
          if (!payload) return;

          if (payload.type === 'SNAPSHOT') {
            if (Array.isArray(payload.queue)) {
              const preserveLocalOrder =
                isImportingPlaylistRef.current || Date.now() < pendingQueueMutationRef.current;
              const pendingTrack =
                pendingTrackTransitionRef.current && Date.now() < pendingTrackTransitionRef.current.expiresAt
                  ? pendingTrackTransitionRef.current
                  : null;
              const activeTrack = queueRef.current[currentTrackIndexRef.current] || currentTrackRef.current;
              const merged = reconcileIncomingQueueSnapshot({
                remoteQueue: payload.queue,
                localQueue: queueRef.current,
                pendingImportedTrackIds: getActivePendingImportedIds(),
                preserveLocalOrder,
                activeTrackId: pendingTrack?.trackId || activeTrack?.id,
                activeYoutubeId: pendingTrack?.youtubeId || getTrackYoutubeId(activeTrack),
              });
              if (!preserveLocalOrder || queueRef.current.length === 0) {
                setQueue(merged.queue);
                queueRef.current = merged.queue;
                if (merged.activeIndex >= 0) {
                  setCurrentTrackIndex(merged.activeIndex);
                  currentTrackIndexRef.current = merged.activeIndex;
                  currentTrackRef.current = merged.queue[merged.activeIndex];
                } else if (merged.queue.length === 0) {
                  setCurrentTrackIndex(0);
                  currentTrackIndexRef.current = 0;
                  currentTrackRef.current = null;
                } else {
                  const clamped = Math.min(Math.max(0, currentTrackIndexRef.current), merged.queue.length - 1);
                  setCurrentTrackIndex(clamped);
                  currentTrackIndexRef.current = clamped;
                  currentTrackRef.current = merged.queue[clamped] || null;
                }
              }
            }
            if (payload.room && typeof payload.room.listenerCount === 'number') {
              setCurrentRoom((prev) => ({ ...prev, listenerCount: payload.room.listenerCount }));
            }
            if (Array.isArray(payload.participants)) {
              const nextMap = new Map<string, string>();
              payload.participants.forEach((p: any) => {
                if (p?.id) nextMap.set(p.id, p.name || 'Listener');
              });
              previousPresenceUsersRef.current = nextMap;
              setMembers(
                payload.participants.map((p: any) => {
                  const candidateIds = [p.id, p.userId, p.authUid, p.clientId].filter(Boolean) as string[];
                  const isHostMember = Boolean(
                    p.isHost || p.role === 'host' || (currentRoomRef.current?.host?.id && candidateIds.includes(currentRoomRef.current.host.id))
                  );
                  let resolvedRole: UserProfile['role'] = isHostMember
                    ? 'host'
                    : p.role === 'cohost' || p.role === 'admin'
                      ? p.role
                      : 'listener';
                  if (!isHostMember) {
                    if (resolvedRole === 'cohost' || resolvedRole === 'admin') {
                      candidateIds.forEach((cid) => promotedRolesRef.current.set(cid, resolvedRole as 'cohost' | 'admin'));
                    } else {
                      for (const cid of candidateIds) {
                        const sticky = promotedRolesRef.current.get(cid);
                        if (sticky) {
                          resolvedRole = sticky;
                          break;
                        }
                      }
                    }
                  }
                  return {
                    id: p.id,
                    name: p.name,
                    role: resolvedRole,
                    isListening: true,
                    joinedAt: p.joinedAt || 'Just now',
                    avatar: p.avatar,
                  };
                })
              );
            }
            if (payload.playback) {
              const pb = payload.playback;
              const pendingTrack = pendingTrackTransitionRef.current;
              const trackLocked = Boolean(
                pendingTrack && Date.now() < pendingTrack.expiresAt && pb.currentTrackId !== pendingTrack.trackId
              );
              if (pb.sourceType === 'shared-audio' && Number.isFinite(pb.progressSeconds)) {
                pendingSharedSeekRef.current = Math.max(0, pb.progressSeconds);
              }
              if (!trackLocked && pb.currentTrackId) {
                const idx = (payload.queue || queueRef.current).findIndex((t: Track) =>
                  matchesTrackIdentity(t, pb.currentTrackId)
                );
                if (idx !== -1 && idx !== currentTrackIndexRef.current) {
                  setCurrentTrackIndex(idx);
                  currentTrackIndexRef.current = idx;
                  currentTrackRef.current = (payload.queue || queueRef.current)[idx] || null;
                }
              }
              const pendingPlay = pendingPlayStateRef.current;
              const playLocked = Boolean(
                pendingPlay && Date.now() < pendingPlay.expiresAt && pb.isPlaying !== pendingPlay.target
              );
              if (!playLocked && typeof pb.isPlaying === 'boolean' && pb.isPlaying !== isPlayingRef.current) {
                isPlayingRef.current = pb.isPlaying;
                setIsPlaying(pb.isPlaying);
              }
              if (typeof pb.progressSeconds === 'number' && Date.now() - lastLocalSeekAtRef.current >= 1500) {
                setProgressSeconds(pb.progressSeconds);
                progressSecondsRef.current = pb.progressSeconds;
                if (isYouTubeActiveRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
                  try { ytPlayerRef.current.seekTo(pb.progressSeconds, true); } catch (err) {}
                } else if (isLocalAudioActiveRef.current && audioRef.current && isFinite(audioRef.current.duration)) {
                  try {
                    audioRef.current.currentTime = pb.progressSeconds;
                    if (pb.sourceType === 'shared-audio') pendingSharedSeekRef.current = null;
                  } catch (err) {}
                }
              }
            }
            if (Array.isArray(payload.chatMessages)) {
              setChatMessages(payload.chatMessages);
            }
          } else if (payload.type === 'PLAYBACK_UPDATE' && payload.playback) {
            const pb = payload.playback;
            const pendingTrack = pendingTrackTransitionRef.current;
            const trackLocked = Boolean(
              pendingTrack && Date.now() < pendingTrack.expiresAt && pb.currentTrackId !== pendingTrack.trackId
            );
            const activeTrack = queueRef.current[currentTrackIndexRef.current] || currentTrackRef.current;
            if (pb.sourceType === 'shared-audio' && Number.isFinite(pb.progressSeconds)) {
              pendingSharedSeekRef.current = Math.max(0, pb.progressSeconds);
            }
            if (!trackLocked && pb.currentTrackId && !matchesTrackIdentity(activeTrack, pb.currentTrackId)) {
              const idx = queueRef.current.findIndex((t) => matchesTrackIdentity(t, pb.currentTrackId));
              if (idx !== -1) {
                setCurrentTrackIndex(idx);
                currentTrackIndexRef.current = idx;
                currentTrackRef.current = queueRef.current[idx];
              }
            }
            const pendingPlay = pendingPlayStateRef.current;
            const playLocked = Boolean(
              pendingPlay && Date.now() < pendingPlay.expiresAt && pb.isPlaying !== pendingPlay.target
            );
            if (!playLocked && typeof pb.isPlaying === 'boolean' && pb.isPlaying !== isPlayingRef.current) {
              isPlayingRef.current = pb.isPlaying;
              setIsPlaying(pb.isPlaying);
              if (isYouTubeActiveRef.current && ytPlayerRef.current) {
                try {
                  if (pb.isPlaying && typeof ytPlayerRef.current.playVideo === 'function') {
                    ytPlayerRef.current.playVideo();
                  } else if (!pb.isPlaying && typeof ytPlayerRef.current.pauseVideo === 'function') {
                    ytPlayerRef.current.pauseVideo();
                  }
                } catch (err) {}
              }
            }
            if (typeof pb.progressSeconds === 'number' && Date.now() - lastLocalSeekAtRef.current >= 1500) {
              const drift = Math.abs(progressSecondsRef.current - pb.progressSeconds);
              if (drift > 2) {
                setProgressSeconds(pb.progressSeconds);
                progressSecondsRef.current = pb.progressSeconds;
                if (isYouTubeActiveRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
                  try { ytPlayerRef.current.seekTo(pb.progressSeconds, true); } catch (err) {}
                } else if (isLocalAudioActiveRef.current && audioRef.current && isFinite(audioRef.current.duration)) {
                  try {
                    audioRef.current.currentTime = pb.progressSeconds;
                    if (pb.sourceType === 'shared-audio') pendingSharedSeekRef.current = null;
                  } catch (err) {}
                }
              }
            }
          } else if (payload.type === 'QUEUE_UPDATE' && Array.isArray(payload.queue)) {
            const preserveLocalOrder =
              isImportingPlaylistRef.current || Date.now() < pendingQueueMutationRef.current;
            const pendingTrack =
              pendingTrackTransitionRef.current && Date.now() < pendingTrackTransitionRef.current.expiresAt
                ? pendingTrackTransitionRef.current
                : null;
            const activeTrack = queueRef.current[currentTrackIndexRef.current] || currentTrackRef.current;
            const merged = reconcileIncomingQueueSnapshot({
              remoteQueue: payload.queue,
              localQueue: queueRef.current,
              pendingImportedTrackIds: getActivePendingImportedIds(),
              preserveLocalOrder,
              activeTrackId: pendingTrack?.trackId || activeTrack?.id,
              activeYoutubeId: pendingTrack?.youtubeId || getTrackYoutubeId(activeTrack),
            });
            if (!preserveLocalOrder || queueRef.current.length === 0) {
              setQueue(merged.queue);
              queueRef.current = merged.queue;
              if (merged.activeIndex >= 0) {
                setCurrentTrackIndex(merged.activeIndex);
                currentTrackIndexRef.current = merged.activeIndex;
                currentTrackRef.current = merged.queue[merged.activeIndex];
              } else if (merged.queue.length === 0) {
                setCurrentTrackIndex(0);
                currentTrackIndexRef.current = 0;
                currentTrackRef.current = null;
              } else {
                const clamped = Math.min(Math.max(0, currentTrackIndexRef.current), merged.queue.length - 1);
                setCurrentTrackIndex(clamped);
                currentTrackIndexRef.current = clamped;
                currentTrackRef.current = merged.queue[clamped] || null;
              }
            }
          } else if (payload.type === 'PARTICIPANTS_UPDATE') {
            if (Array.isArray(payload.participants)) {
              const prevUsers = previousPresenceUsersRef.current;
              const nextUsers = new Map<string, string>();
              payload.participants.forEach((p: any) => {
                if (p?.id) nextUsers.set(p.id, p.name || 'Listener');
              });
              if (prevUsers !== null) {
                const nowMs = Date.now();
                const events: ChatMessage[] = [];
                for (const [uid, uname] of Array.from(nextUsers.entries())) {
                  if (uid !== clientId && !prevUsers.has(uid)) {
                    events.push({
                      id: `sys-join-${uid}-${nowMs}`,
                      user: { id: 'system', name: 'NOCTURNE', role: 'listener', isListening: false, joinedAt: 'Just now' },
                      text: `${uname} joined`,
                      timestamp: new Date(nowMs).toISOString(),
                      createdAt: new Date(nowMs).toISOString(),
                      isSystem: true,
                    });
                  }
                }
                for (const [uid, prevName] of Array.from(prevUsers.entries())) {
                  if (uid !== clientId && !nextUsers.has(uid)) {
                    events.push({
                      id: `sys-leave-${uid}-${nowMs}`,
                      user: { id: 'system', name: 'NOCTURNE', role: 'listener', isListening: false, joinedAt: 'Just now' },
                      text: `${prevName} left`,
                      timestamp: new Date(nowMs).toISOString(),
                      createdAt: new Date(nowMs).toISOString(),
                      isSystem: true,
                    });
                  }
                }
                if (events.length > 0) {
                  setChatMessages((prev) => [...prev, ...events]);
                }
              }
              previousPresenceUsersRef.current = nextUsers;
              setMembers(
                payload.participants.map((p: any) => {
                  const candidateIds = [p.id, p.userId, p.authUid, p.clientId].filter(Boolean) as string[];
                  const isHostMember = Boolean(
                    p.isHost || p.role === 'host' || (currentRoomRef.current?.host?.id && candidateIds.includes(currentRoomRef.current.host.id))
                  );
                  let resolvedRole: UserProfile['role'] = isHostMember
                    ? 'host'
                    : p.role === 'cohost' || p.role === 'admin'
                      ? p.role
                      : 'listener';
                  if (!isHostMember) {
                    if (resolvedRole === 'cohost' || resolvedRole === 'admin') {
                      candidateIds.forEach((cid) => promotedRolesRef.current.set(cid, resolvedRole as 'cohost' | 'admin'));
                    } else {
                      for (const cid of candidateIds) {
                        const sticky = promotedRolesRef.current.get(cid);
                        if (sticky) {
                          resolvedRole = sticky;
                          break;
                        }
                      }
                    }
                  }
                  return {
                    id: p.id,
                    name: p.name,
                    role: resolvedRole,
                    isListening: true,
                    joinedAt: p.joinedAt || 'Just now',
                    avatar: p.avatar,
                  };
                })
              );
            }
            if (typeof payload.listenerCount === 'number') {
              setCurrentRoom((prev) => ({ ...prev, listenerCount: payload.listenerCount }));
            }
          } else if (payload.type === 'CHAT_MESSAGE' && payload.message) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === payload.message.id)) return prev;
              return [...prev, payload.message];
            });
          } else if (payload.type === 'REACTION' && payload.reaction) {
            setReactions((prev) => [...prev.slice(-15), payload.reaction]);
          }
        } catch (err) {}
      };

      eventSource.onerror = () => {
        // SSE error, will auto-reconnect
      };

      // Periodic heartbeat every 10 seconds
      heartbeatTimer = setInterval(() => {
        fetch(`/api/rooms/${roomId}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'HEARTBEAT', userId: clientId }),
        }).catch(() => {});
      }, 10000);
    } catch (e) {}

    return () => {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (eventSource) eventSource.close();
      // Inform server of leave
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([JSON.stringify({ type: 'LEAVE', userId: clientId })], {
            type: 'application/json',
          });
          navigator.sendBeacon(`/api/rooms/${roomId}/action`, blob);
        } else {
          fetch(`/api/rooms/${roomId}/action`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'LEAVE', userId: clientId }),
            keepalive: true,
          }).catch(() => {});
        }
      } catch (err) {}
    };
  }, [currentRoom?.id, clientId, clientName, broadcastPlayback, handleRealtimePlayback]);

  // Clean up object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch (e) {}
      });
      urls.clear();
      localFilesRef.current.clear();
    };
  }, []);

  // Initialize physical HTMLAudioElement for local/test-tone audio
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = volume / 100;
    audio.muted = isMuted;
    audio.preservesPitch = true;
    (audio as any).webkitPreservesPitch = true;
    audio.defaultPlaybackRate = playbackRateRef.current;
    audio.playbackRate = playbackRateRef.current;
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      if (pendingSharedSeekRef.current === null && audioRef.current && isFinite(audioRef.current.currentTime)) {
        setProgressSeconds(Math.floor(audioRef.current.currentTime));
      }
    };

    const handleLoadedMetadata = () => {
      if (audioRef.current && isFinite(audioRef.current.duration) && audioRef.current.duration > 0) {
        setPhysicalDuration(Math.round(audioRef.current.duration));
        const pendingSeek = pendingSharedSeekRef.current;
        if (currentTrackRef.current?.sourceType === 'shared-audio' && pendingSeek !== null) {
          const target = Math.min(pendingSeek, Math.max(0, audioRef.current.duration - 0.25));
          try {
            audioRef.current.currentTime = target;
            setProgressSeconds(target);
          } catch (e) {}
          pendingSharedSeekRef.current = null;
        }
      }
    };

    const handleEnded = () => {
      tabActionsRef.current.skipTrack(true, { fromEnded: true });
    };

    const handlePlay = () => {
      // STRICT SIMULTANEOUS-SOURCE PREVENTION:
      // If local audio plays, ensure YouTube is paused!
      if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch (e) {}
      }
      setIsPlaying(true);
      setAudioPlaybackBlocked(false);
    };

    const handlePause = () => {
      if (!isYouTubeActiveRef.current) {
        setIsPlaying(false);
      }
    };

    const handleError = async () => {
      const currentTrack = currentTrackIndexRef.current >= 0 ? queueRef.current[currentTrackIndexRef.current] : null;
      // If current track has a storagePath and Supabase is configured, attempt signed URL refresh without duplicating queue entries
      if (currentTrack && currentTrack.storagePath && isSupabaseConfigured()) {
        try {
          const res = await fetch(`/api/rooms/${encodeURIComponent(currentRoomRef.current.id)}/media/${encodeURIComponent(currentTrack.id)}?refresh=1`);
          if (res.ok) {
            const data = await res.json();
            if (data.signedUrl && data.signedUrl !== audio.src) {
              setQueue((prev) =>
                prev.map((t) => (t.id === currentTrack.id ? { ...t, audioUrl: data.signedUrl } : t))
              );
              audio.src = data.signedUrl;
              if (isPlayingRef.current) {
                audio.play().catch(() => {});
              }
              return;
            }
          }
        } catch (e) {
          console.warn('[NOCTURNE Playback] Signed URL refresh attempt notice:', e);
        }
      }

      if (audio.error) {
        setAudioError(`Audio error (${audio.error.code}): Unable to decode audio stream.`);
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
    };
  }, []);

  // Register YouTube Player instance from VinylStage (STABLE: empty deps)
  const registerYouTubePlayer = useCallback((player: any) => {
    ytPlayerRef.current = player;
    if (player && typeof player.setVolume === 'function') {
      try {
        player.setVolume(volumeRef.current);
        if (isMutedRef.current) {
          player.mute();
        } else {
          player.unMute();
        }
      } catch (e) {}
    }
  }, []);

  const registerYouTubeDuration = useCallback((duration: number) => {
    if (!duration || duration <= 0) return;
    const rounded = Math.round(duration);
    setPhysicalDuration(rounded);

    const track = currentTrackRef.current;
    if (track && track.durationSeconds !== rounded) {
      track.durationSeconds = rounded;
      if (isSupabaseConfigured() && track.id) {
        void supabase
          .from('tracks')
          .update({ duration_seconds: rounded })
          .eq('id', track.id);
      }
    }
  }, []);

  const syncYouTubePlaybackState = useCallback(
    (nextPlaying: boolean) => {
      if (suppressPlaybackBroadcastRef.current) return;
      if (!currentRoomRef.current?.id) return;
      if (!isYouTubeActiveRef.current || !currentTrackRef.current || !(currentTrackRef.current.sourceType === 'youtube' || (!currentTrackRef.current.audioUrl && currentTrackRef.current.youtubeId))) return;

      // Optimistic local intent shield: never let a buffering/stale YouTube event reverse a 1-click Pause/Play
      const pendingPlay = pendingPlayStateRef.current;
      if (pendingPlay && Date.now() < pendingPlay.expiresAt && pendingPlay.target !== nextPlaying) {
        if (!pendingPlay.target && nextPlaying && ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
          try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
        }
        return;
      }

      if (nextPlaying) {
        setYouTubePlaybackBlocked(false);
        setIsQueueFinished(false);
        isQueueFinishedRef.current = false;
      }

      const activeUid = authUidRef.current || clientId;
      const isHost = currentRoomRef.current?.host?.id === activeUid;
      const isCoHost =
        membersRef.current.some(
          (m) => (m.id === activeUid || m.id === clientId) && (m.role === 'cohost' || m.role === 'admin')
        ) ||
        (activeUid ? promotedRolesRef.current.has(activeUid) : false) ||
        (clientId ? promotedRolesRef.current.has(clientId) : false);
      if (!isHost && !isCoHost) return;

      if (isPlayingRef.current === nextPlaying) return;
      isPlayingRef.current = nextPlaying;
      setIsPlaying(nextPlaying);

      const actionType = nextPlaying ? 'PLAY' : 'PAUSE';
      broadcastPlayback({
        type: actionType,
        isPlaying: nextPlaying,
        progressSeconds: progressSecondsRef.current,
        trackId: currentTrackRef.current.id,
      });
    },
    [broadcastPlayback, clientId]
  );

  // Synchronize currentTrack with active engine
  useEffect(() => {
    const audio = audioRef.current;
    const yt = ytPlayerRef.current;

    if (isYouTubeActive) {
      // PREVENT SIMULTANEOUS: PAUSE PHYSICAL AUDIO IMMEDIATELY!
      if (audio && !audio.paused) {
        audio.pause();
      }
      setHasPhysicalAudio(false);
      setAudioError(null);

      if (yt && currentTrack?.youtubeId) {
        if (lastLoadedYouTubeIdRef.current !== currentTrack.youtubeId) {
          lastLoadedYouTubeIdRef.current = currentTrack.youtubeId;
          const startSec = Math.floor(progressSecondsRef.current || 0);
          try {
            if (isPlaying && typeof yt.loadVideoById === 'function') {
              yt.loadVideoById({ videoId: currentTrack.youtubeId, startSeconds: startSec });
            } else if (typeof yt.cueVideoById === 'function') {
              yt.cueVideoById({ videoId: currentTrack.youtubeId, startSeconds: startSec });
            }
          } catch (e) {}
        } else {
          // Track is already loaded: only toggle play/pause; do NOT reload video
          try {
            if (isPlaying && typeof yt.playVideo === 'function') {
              yt.playVideo();
            } else if (!isPlaying && typeof yt.pauseVideo === 'function') {
              yt.pauseVideo();
            }
          } catch (e) {}
        }
      }
    } else if (isLocalAudioActive && currentTrack?.audioUrl) {
      // PREVENT SIMULTANEOUS: PAUSE YOUTUBE IMMEDIATELY!
      if (yt && typeof yt.pauseVideo === 'function') {
        try {
          yt.pauseVideo();
        } catch (e) {}
      }
      setHasPhysicalAudio(true);
      setAudioError(null);

      if (audio) {
        const targetUrl = new URL(currentTrack.audioUrl, window.location.href).href;
        if (audio.src !== targetUrl) {
          audio.src = currentTrack.audioUrl;
          audio.currentTime = 0;
          setProgressSeconds(0);
        }
        if (isPlaying) {
          audio.play().catch((err) => {
            console.warn('Autoplay prevented by browser:', err);
            setIsPlaying(false);
          });
        }
      }
    } else {
      // Specimen without audio stream: pause both
      setHasPhysicalAudio(false);
      setPhysicalDuration(null);
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
      }
      if (yt && typeof yt.pauseVideo === 'function') {
        try {
          yt.pauseVideo();
        } catch (e) {}
      }
    }
  }, [currentTrack?.id, currentTrack?.audioUrl, currentTrack?.youtubeId, isYouTubeActive, isLocalAudioActive]);

  // Synchronize isPlaying with active source
  useEffect(() => {
    const audio = audioRef.current;
    const yt = ytPlayerRef.current;

    if (isPlaying) {
      if (isYouTubeActive) {
        if (audio && !audio.paused) audio.pause();
        if (yt && typeof yt.playVideo === 'function') {
          try {
            yt.playVideo();
          } catch (e) {}
        }
      } else if (isLocalAudioActive && currentTrack?.audioUrl) {
        if (yt && typeof yt.pauseVideo === 'function') {
          try {
            yt.pauseVideo();
          } catch (e) {}
        }
        if (audio && audio.paused) {
          audio.play().catch((err) => {
            console.warn('Play prevented:', err);
            setAudioPlaybackBlocked(true);
            setAudioError('Playback in this tab needs a tap. Press play to join the room.');
          });
        }
      }
    } else {
      if (isYouTubeActive) {
        if (yt && typeof yt.pauseVideo === 'function') {
          try {
            yt.pauseVideo();
          } catch (e) {}
        }
      } else {
        if (audio && !audio.paused) {
          audio.pause();
        }
      }
    }
  }, [isPlaying, isYouTubeActive, isLocalAudioActive, currentTrack?.audioUrl]);

  // Read real YouTube duration and playhead from the official player.
  useEffect(() => {
    if (!isYouTubeActive) return;

    const interval = setInterval(() => {
      const yt = ytPlayerRef.current;
      if (yt) {
        // Prevent stale asynchronous YouTube buffer time right after a seek from overriding progress
        if (lastSeekTimestampRef.current && Date.now() - lastSeekTimestampRef.current < 1500) {
          return;
        }

        if (typeof yt.getCurrentTime === 'function') {
          try {
            const curTime = yt.getCurrentTime();
            const playerState = typeof yt.getPlayerState === 'function' ? yt.getPlayerState() : -1;
            if (isPlayingRef.current && typeof curTime === 'number' && isFinite(curTime)) {
              const withinSeekSettle =
                Date.now() - lastLocalSeekAtRef.current < 1500 &&
                Math.abs(curTime - lastLocalSeekTargetRef.current) > 2.0;
              if (!withinSeekSettle && (curTime > 0 || playerState === window.YT?.PlayerState?.PLAYING)) {
                const floored = Math.floor(curTime);
                setProgressSeconds(floored);
                progressSecondsRef.current = floored;
              }
            }
          } catch (e) {}
        }
        if (typeof yt.getDuration === 'function') {
          try {
            const dur = yt.getDuration();
            if (typeof dur === 'number' && isFinite(dur) && dur > 0) {
              const durationSeconds = Math.round(dur);
              setPhysicalDuration(durationSeconds);
              const track = currentTrackRef.current;
              const reportKey = track ? `${track.id}:${durationSeconds}` : '';
              if (track?.youtubeId && track.durationSeconds !== durationSeconds && reportKey && !reportedYouTubeDurationsRef.current.has(reportKey)) {
                reportedYouTubeDurationsRef.current.add(reportKey);
                void dispatchServerAction({ type: 'TRACK_DURATION', trackId: track.id, durationSeconds }).then((ok) => {
                  if (!ok) reportedYouTubeDurationsRef.current.delete(reportKey);
                });
              }
            }
          } catch (e) {}
        }
      }
    }, 500);

    return () => clearInterval(interval);
  }, [isYouTubeActive, dispatchServerAction]);

  // Room host periodically publishes the actual playhead for room sync.
  useEffect(() => {
    if (!isPlaying || !currentTrack || isBrowserLocalTrack(currentTrack)) return;

    const isHost = currentRoomRef.current?.host?.id === (authUidRef.current || clientId);
    if (!isHost) return;

    const interval = setInterval(() => {
      if (!isPlayingRef.current) return;
      if (isYouTubeActive && ytPlayerRef.current?.getPlayerState?.() !== 1) return;
      if (!isYouTubeActive && audioRef.current?.paused) return;
      const time = isYouTubeActive
        ? ytPlayerRef.current?.getCurrentTime?.()
        : audioRef.current?.currentTime;
      if (typeof time !== 'number' || !isFinite(time)) return;
      const currentSecs = Math.max(0, Math.floor(time));
      const capturedSeq = playbackSeqRef.current;

      if (isSupabaseConfigured() && currentRoomRef.current?.id) {
        void supabase
          .rpc('sync_room_playback', {
            p_room_id: currentRoomRef.current.id,
            p_track_id: currentTrack.id,
            p_is_playing: true,
            p_progress_seconds: currentSecs,
            p_source_type: isYouTubeActiveRef.current ? 'youtube' : 'fixture',
            p_expected_revision: null,
          })
          .then(({ data }) => {
            // Abort stale heartbeat broadcast if host paused or seeked while RPC was in flight
            if (
              !isPlayingRef.current ||
              playbackSeqRef.current !== capturedSeq ||
              Date.now() - lastLocalSeekAtRef.current < 1500
            ) {
              return;
            }
            // Authoritative DB sync confirmed; broadcast playhead to all listening room members
            if (realtimeChannelRef.current) {
              const currentRev =
                typeof data?.currentRevision === 'number'
                  ? data.currentRevision
                  : playbackRevisionRef.current;
              realtimeChannelRef.current
                .send({
                  type: 'broadcast',
                  event: 'playback',
                  payload: {
                    type: 'PLAY',
                    intentKind: 'HEARTBEAT',
                    eventId: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    senderId: authUidRef.current || clientId,
                    timestamp: Date.now(),
                    trackId: currentTrack.id,
                    isPlaying: true,
                    progressSeconds: currentSecs,
                    anchorPosition: time,
                    anchorTimestamp: Date.now(),
                    playbackRate: playbackRateRef.current,
                    seq: ++playbackSeqRef.current,
                    revision: currentRev,
                  },
                })
                .catch(() => {});
            }
          });
      } else {
        dispatchServerAction({
          type: 'SYNC_PROGRESS',
          trackId: currentTrack.id,
          progressSeconds: currentSecs,
        });
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [isPlaying, currentTrack?.id, isYouTubeActive, dispatchServerAction, clientId]);

  // Listener continuous 1000ms drift check against authoritative timeline anchor
  useEffect(() => {
    if (!isPlaying || !currentTrack || isBrowserLocalTrack(currentTrack)) return;

    const myId = authUidRef.current || clientId;
    const isRoomHost = Boolean(
      currentRoomRef.current?.host?.id &&
      currentRoomRef.current.host.id === myId
    );
    if (isRoomHost) return;

    const interval = setInterval(() => {
      if (Date.now() - lastLocalSeekAtRef.current < 1500) return;
      // YouTube drift compensation (1.2s-4.5s soft rate catch-up, >4.5s/8000ms cooldown) is handled exclusively by VinylStage
      if (isYouTubeActiveRef.current) return;
      const anchor = playbackAnchorRef.current;
      if (!anchor.isPlaying) return;

      const expectedPos = computeExpectedPosition(anchor);
      const playerTime = audioRef.current && isFinite(audioRef.current.currentTime)
        ? audioRef.current.currentTime
        : null;
      if (typeof playerTime !== 'number' || !isFinite(playerTime)) return;

      if (Math.abs(playerTime - expectedPos) > 4.5 && Date.now() - lastRemoteDriftSeekAtRef.current >= 8000) {
        const nowMs = Date.now();
        lastSeekTimestampRef.current = nowMs;
        lastRemoteDriftSeekAtRef.current = nowMs;
        inFlightSeekRef.current = { target: expectedPos, issuedAt: nowMs };
        setLastSeekSignal({ target: expectedPos, issuedAt: nowMs, seq: anchor.seq });
        setProgressSeconds(Math.floor(expectedPos));
        progressSecondsRef.current = expectedPos;

        if (isLocalAudioActiveRef.current && audioRef.current && isFinite(audioRef.current.duration)) {
          try {
            audioRef.current.currentTime = expectedPos;
          } catch {}
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isPlaying, currentTrack?.id, clientId]);

  // Sync quality to document attribute for CSS switches
  const setQuality = (q: GraphicsQuality) => {
    setQualityState(q);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-quality', q);
    }
  };

  // Host/solo-controlled synced playback rate (0.5x - 2x)
  const setPlaybackRate = useCallback(
    (rate: number) => {
      const nextRate = Number(rate);
      const allowed = [0.5, 0.75, 1, 1.25, 1.5, 2];
      if (!allowed.includes(nextRate)) return;
      const room = currentRoomRef.current;
      const effectiveMyId = authUidRef.current || clientId;
      const listenerTotal = Math.max(membersRef.current.length, room?.listenerCount ?? 1);
      const callerCanControl = Boolean(
        listenerTotal <= 1 ||
        (room?.host?.id && room.host.id === effectiveMyId) ||
        membersRef.current.some(
          (m) =>
            (m.id === effectiveMyId || m.id === clientId) &&
            (m.role === 'cohost' || m.role === 'admin')
        )
      );
      if (!callerCanControl) return;

      const track = currentTrackRef.current;
      const liveTime =
        isYouTubeActiveRef.current && ytPlayerRef.current?.getCurrentTime
          ? ytPlayerRef.current.getCurrentTime() || progressSecondsRef.current
          : progressSecondsRef.current;

      playbackRateRef.current = nextRate;
      setPlaybackRateState(nextRate);
      playbackAnchorRef.current = {
        anchorPosition: Math.max(0, liveTime),
        anchorTimestamp: Date.now(),
        isPlaying: isPlayingRef.current,
        playbackRate: nextRate,
        seq: playbackSeqRef.current,
      };

      try {
        ytPlayerRef.current?.setPlaybackRate?.(Number(nextRate));
      } catch (e) {}
      if (audioRef.current) {
        try {
          audioRef.current.preservesPitch = true;
          (audioRef.current as any).webkitPreservesPitch = true;
          audioRef.current.defaultPlaybackRate = Number(nextRate);
          audioRef.current.playbackRate = Number(nextRate);
        } catch (e) {}
      }

      if (track && !isBrowserLocalTrack(track)) {
        void broadcastPlayback({
          type: isPlayingRef.current ? 'PLAY' : 'PAUSE',
          intentKind: 'RATE_CHANGE',
          isPlaying: isPlayingRef.current,
          progressSeconds: liveTime,
          trackId: track.id,
          playbackRate: nextRate,
        });
      }
    },
    [broadcastPlayback, clientId]
  );

  const togglePlay = (broadcast = true) => {
    if (isYouTubeActive && isPlayingRef.current && youtubePlaybackBlocked) {
      setAudioError(null);
      setYouTubePlaybackBlocked(false);
      try {
        ytPlayerRef.current?.playVideo?.();
      } catch {
        setAudioError('Playback in this tab needs a tap. Try again to join the room.');
      }
      return;
    }

    if (isLocalAudioActive && isPlayingRef.current && audioPlaybackBlocked) {
      setAudioError(null);
      setAudioPlaybackBlocked(false);
      audioRef.current?.play().catch(() => {
        setAudioPlaybackBlocked(true);
        setAudioError('Playback in this tab needs a tap. Press play to join the room.');
      });
      return;
    }

    if (!currentTrack || (!isYouTubeActive && !isLocalAudioActive)) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      setAudioError(currentTrack
        ? 'This queue item has no playable audio source.'
        : 'Queue a YouTube video or choose a local audio file to start playback.');
      return;
    }

    if (!isPlayingRef.current && isQueueFinishedRef.current && queueRef.current.length > 0) {
      restartQueue();
      return;
    }

    setAudioError(null);
    const next = !isPlayingRef.current;
    isPlayingRef.current = next;
    setIsPlaying(next);
    pendingPlayStateRef.current = { target: next, expiresAt: Date.now() + 1500 };
    if (next) {
      setIsQueueFinished(false);
      isQueueFinishedRef.current = false;
    }

    // Record local intent to suppress stale echo-reversals from Realtime
    localRevisionCounterRef.current += 1;
    lastLocalIntentRef.current = { isPlaying: next, timestamp: Date.now(), revision: localRevisionCounterRef.current };

    if (next) {
      if (isYouTubeActive) {
        if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
        if (ytPlayerRef.current && typeof ytPlayerRef.current.playVideo === 'function') {
          try { ytPlayerRef.current.playVideo(); } catch (e) {}
        }
      } else if (isLocalAudioActive && currentTrack.audioUrl) {
        if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
          try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
        }
        if (audioRef.current) {
          audioRef.current.play().catch(() => {
            setAudioError('This browser could not play the selected audio file. Try another format.');
            isPlayingRef.current = false;
            setIsPlaying(false);
          });
        }
      }
    } else {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
        try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
      }
      if (audioRef.current) {
        try { audioRef.current.pause(); } catch (e) {}
      }
    }

    // Authoritative read of exact real-time playback position at the moment of toggle
    let realTime = progressSecondsRef.current;
    if (isYouTubeActive && ytPlayerRef.current && typeof ytPlayerRef.current.getCurrentTime === 'function') {
      try {
        const t = ytPlayerRef.current.getCurrentTime();
        if (typeof t === 'number' && isFinite(t)) {
          realTime = t;
        }
      } catch {}
    } else if (isLocalAudioActive && audioRef.current && isFinite(audioRef.current.currentTime)) {
      realTime = audioRef.current.currentTime;
    }
    progressSecondsRef.current = realTime;
    setProgressSeconds(Math.floor(realTime));

    if (broadcast && !isBrowserLocalTrack(currentTrack)) {
      broadcastPlayback({
        type: next ? 'PLAY' : 'PAUSE',
        isPlaying: next,
        progressSeconds: realTime,
        trackId: currentTrack.id,
      });
    }
  };

  const seekTo = (seconds: number, broadcast = true) => {
    if (!currentTrack) return;
    const maxDur = durationSecondsRef.current > 0 ? durationSecondsRef.current : Infinity;
    const clamped = Math.max(0, Math.min(seconds, maxDur));
    const now = Date.now();
    const nextSeq = ++playbackSeqRef.current;

    lastSeekTimestampRef.current = now;
    lastLocalSeekAtRef.current = now;
    lastLocalSeekTargetRef.current = clamped;
    inFlightSeekRef.current = { target: clamped, issuedAt: now };

    const nextAnchor: PlaybackTimelineAnchor = {
      anchorPosition: clamped,
      anchorTimestamp: now,
      isPlaying: isPlayingRef.current,
      playbackRate: playbackRateRef.current,
      seq: nextSeq,
    };
    playbackAnchorRef.current = nextAnchor;
    setPlaybackAnchor(nextAnchor);
    setLastSeekSignal({ target: clamped, issuedAt: now, seq: nextSeq });
    setProgressSeconds(Math.floor(clamped));
    progressSecondsRef.current = clamped;

    if (isYouTubeActive) {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
        try {
          ytPlayerRef.current.seekTo(clamped, true);
        } catch (e) {}
      }
    } else if (isLocalAudioActive) {
      const audio = audioRef.current;
      if (audio && currentTrack?.audioUrl && isFinite(audio.duration)) {
        audio.currentTime = clamped;
      }
    }

    if (broadcast && !isBrowserLocalTrack(currentTrack)) {
      broadcastPlayback({
        type: 'SEEK',
        intentKind: 'SEEK',
        progressSeconds: clamped,
        trackId: currentTrack?.id,
      });
    }
  };

  const seekToRef = useRef(seekTo);
  seekToRef.current = seekTo;

  const seekByDelta = useCallback(
    (deltaSeconds: number) => {
      if (!currentTrackRef.current) return;
      const now = Date.now();
      const maxDur = durationSecondsRef.current > 0 ? durationSecondsRef.current : Infinity;
      const ytPlayer = ytPlayerRef.current;
      const ytState = isYouTubeActiveRef.current && ytPlayer?.getPlayerState ? ytPlayer.getPlayerState() : -1;
      const rawYtTime = isYouTubeActiveRef.current && ytPlayer?.getCurrentTime ? ytPlayer.getCurrentTime() : undefined;
      const liveTime =
        isYouTubeActiveRef.current
          ? typeof rawYtTime === 'number' && isFinite(rawYtTime) && (rawYtTime > 0 || ytState === 1 || ytState === 2)
            ? rawYtTime
            : progressSecondsRef.current
          : isLocalAudioActiveRef.current && audioRef.current && isFinite(audioRef.current.currentTime)
            ? audioRef.current.currentTime
            : progressSecondsRef.current;

      const activePending =
        pendingDeltaTargetRef.current && now < pendingDeltaTargetRef.current.expiresAt
          ? pendingDeltaTargetRef.current
          : null;

      let target: number;
      if (activePending) {
        target = Math.max(0, Math.min(activePending.target + deltaSeconds, maxDur));
        inFlightSeekRef.current = { target, issuedAt: now };
      } else {
        const computed = computeAccumulatedSeekTarget({
          deltaSeconds,
          playerCurrentTime: liveTime,
          progressSeconds: progressSecondsRef.current,
          durationSeconds: durationSecondsRef.current,
          inFlightSeek: inFlightSeekRef.current,
          now,
        });
        target = computed.target;
        inFlightSeekRef.current = computed.nextInFlightSeek;
      }

      pendingDeltaTargetRef.current = { target, expiresAt: now + 1200 };
      lastSeekTimestampRef.current = now;
      lastLocalSeekAtRef.current = now;
      lastLocalSeekTargetRef.current = target;
      setProgressSeconds(Math.floor(target));
      progressSecondsRef.current = target;
      playbackAnchorRef.current = {
        ...playbackAnchorRef.current,
        anchorPosition: target,
        anchorTimestamp: now,
      };

      if (deltaDebounceTimerRef.current) {
        clearTimeout(deltaDebounceTimerRef.current);
      }
      deltaDebounceTimerRef.current = setTimeout(() => {
        deltaDebounceTimerRef.current = null;
        const settledTarget = pendingDeltaTargetRef.current?.target ?? target;
        pendingDeltaTargetRef.current = null;
        seekToRef.current(settledTarget, true);
      }, 220);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [broadcastPlayback]
  );

  const resolveCurrentQueueIndex = (list: Track[]) => {
    if (list.length === 0) return -1;
    const active = currentTrackRef.current;
    if (active) {
      const found = list.findIndex((t) => matchesTrackIdentity(t, active.id, getTrackYoutubeId(active)));
      if (found >= 0) return found;
    }
    const idx = currentTrackIndexRef.current;
    if (idx >= 0 && idx < list.length) return idx;
    return 0;
  };

  const skipTrack = (broadcast = true, options?: { fromEnded?: boolean }) => {
    const list = queueRef.current.length > 0 ? queueRef.current : queue;
    if (list.length === 0) return;

    const activeIdx = resolveCurrentQueueIndex(list);
    const activeTrack = list[activeIdx];
    if (options?.fromEnded) {
      const trackKey = activeTrack ? `${activeTrack.id}:${getTrackYoutubeId(activeTrack) || ''}` : '';
      const nowMs = Date.now();
      if (shouldIgnoreDuplicateEndAdvance(lastEndAdvanceRef.current, trackKey, nowMs, 2000)) {
        return;
      }
      lastEndAdvanceRef.current = trackKey ? { trackKey, at: nowMs } : null;
    }

    if (options?.fromEnded && activeIdx >= list.length - 1) {
      if (audioRef.current) audioRef.current.pause();
      if (ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
        try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
      }
      pendingPlayStateRef.current = { target: false, expiresAt: Date.now() + 1500 };
      isPlayingRef.current = false;
      setIsPlaying(false);
      isQueueFinishedRef.current = true;
      setIsQueueFinished(true);
      const endedTrack = list[activeIdx];
      if (broadcast && endedTrack && !isBrowserLocalTrack(endedTrack)) {
        broadcastPlayback({
          type: 'PAUSE',
          isPlaying: false,
          progressSeconds: durationSecondsRef.current || progressSecondsRef.current,
          trackId: endedTrack.id,
        });
      }
      return;
    }

    const nextIdx = (activeIdx + 1) % list.length;
    const nextTrack = list[nextIdx];
    if (nextTrack) {
      selectTrack(nextTrack.id, broadcast, { preservePlayState: !options?.fromEnded });
    }
  };

  const previousTrack = (broadcast = true) => {
    const list = queueRef.current.length > 0 ? queueRef.current : queue;
    if (list.length === 0) return;
    if (progressSecondsRef.current > 4) {
      seekTo(0, broadcast);
    } else {
      const activeIdx = resolveCurrentQueueIndex(list);
      const prevIdx = (activeIdx - 1 + list.length) % list.length;
      const prevTrack = list[prevIdx];
      if (prevTrack) {
        selectTrack(prevTrack.id, broadcast, { preservePlayState: true });
      }
    }
  };

  const restartQueue = () => {
    const list = queueRef.current.length > 0 ? queueRef.current : queue;
    lastEndAdvanceRef.current = null;
    setIsQueueFinished(false);
    isQueueFinishedRef.current = false;
    if (list.length === 0) return;
    selectTrack(list[0].id, true);
  };

  const selectTrack = (trackId: string, broadcast = true, options?: { preservePlayState?: boolean }) => {
    const list = queueRef.current.length > 0 ? queueRef.current : queue;
    const idx = list.findIndex((track) => matchesTrackIdentity(track, trackId, trackId));
    if (idx < 0) return;

    const targetTrack = list[idx];
    const hasPlayableSource = Boolean(targetTrack.youtubeId || targetTrack.audioUrl);
    const wasPlaying = isPlayingRef.current;
    const shouldPlay = Boolean(hasPlayableSource && (options?.preservePlayState ? wasPlaying : true));
    const now = Date.now();
    const nextSeq = ++playbackSeqRef.current;

    setIsQueueFinished(false);
    isQueueFinishedRef.current = false;
    pendingTrackTransitionRef.current = {
      trackId: targetTrack.id,
      youtubeId: getTrackYoutubeId(targetTrack),
      expiresAt: now + 1500,
    };
    pendingPlayStateRef.current = { target: shouldPlay, expiresAt: now + 1500 };
    lastLocalIntentRef.current = {
      isPlaying: shouldPlay,
      timestamp: now,
      revision: ++localRevisionCounterRef.current,
    };
    lastSeekTimestampRef.current = now;
    lastLocalSeekAtRef.current = now;
    lastLocalSeekTargetRef.current = 0;

    setCurrentTrackIndex(idx);
    currentTrackIndexRef.current = idx;
    currentTrackRef.current = targetTrack;
    setProgressSeconds(0);
    progressSecondsRef.current = 0;
    setPhysicalDuration(targetTrack.durationSeconds || null);
    setIsPlaying(shouldPlay);
    isPlayingRef.current = shouldPlay;
    setIsPlaybackAdvancing(false);
    setPlaybackStatus(hasPlayableSource ? (shouldPlay ? 'loading' : 'paused') : 'idle');
    setAudioError(hasPlayableSource ? null : 'This queue item has no playable audio source.');

    const nextAnchor: PlaybackTimelineAnchor = {
      anchorPosition: 0,
      anchorTimestamp: now,
      isPlaying: shouldPlay,
      playbackRate: playbackRateRef.current,
      seq: nextSeq,
    };
    playbackAnchorRef.current = nextAnchor;
    setPlaybackAnchor(nextAnchor);

    if (audioRef.current) audioRef.current.pause();
    if (!shouldPlay && ytPlayerRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
      try { ytPlayerRef.current.pauseVideo(); } catch (e) {}
    }

    const targetIsYouTube = Boolean(targetTrack.youtubeId && (targetTrack.sourceType === 'youtube' || !targetTrack.audioUrl));
    if (targetIsYouTube) {
      setHasPhysicalAudio(false);
      if (ytPlayerRef.current) {
        try {
          if (shouldPlay && typeof ytPlayerRef.current.loadVideoById === 'function') {
            ytPlayerRef.current.loadVideoById({ videoId: targetTrack.youtubeId, startSeconds: 0 });
          } else if (!shouldPlay && typeof ytPlayerRef.current.cueVideoById === 'function') {
            ytPlayerRef.current.cueVideoById({ videoId: targetTrack.youtubeId, startSeconds: 0 });
          } else if (typeof ytPlayerRef.current.loadVideoById === 'function') {
            ytPlayerRef.current.loadVideoById({ videoId: targetTrack.youtubeId, startSeconds: 0 });
          }
        } catch (e) {}
      }
    } else if (targetTrack.audioUrl) {
      setHasPhysicalAudio(true);
      if (audioRef.current) {
        audioRef.current.src = targetTrack.audioUrl;
        audioRef.current.currentTime = 0;
        audioRef.current.preservesPitch = true;
        (audioRef.current as any).webkitPreservesPitch = true;
        audioRef.current.defaultPlaybackRate = Number(playbackRateRef.current);
        audioRef.current.playbackRate = Number(playbackRateRef.current);
        if (shouldPlay) {
          audioRef.current.play().catch(() => {
            setAudioPlaybackBlocked(true);
            setAudioError('Playback in this tab needs a tap. Press play to join the room.');
            setIsPlaying(false);
            isPlayingRef.current = false;
          });
        }
      }
    } else {
      setHasPhysicalAudio(false);
    }

    if (broadcast && !isBrowserLocalTrack(targetTrack)) {
      broadcastPlayback({
        type: 'SELECT_TRACK',
        trackId: targetTrack.id,
        progressSeconds: 0,
        isPlaying: shouldPlay,
      });
    }
  };

  tabActionsRef.current = { seekTo, selectTrack, skipTrack };

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(v)));
    setVolumeState(clamped);
    volumeRef.current = clamped;
    try {
      localStorage.setItem('nocturne_volume', String(clamped));
    } catch (e) {}

    if (clamped > 0 && isMutedRef.current) {
      setIsMuted(false);
      isMutedRef.current = false;
      try {
        localStorage.setItem('nocturne_muted', 'false');
      } catch (e) {}
    }

    if (audioRef.current) {
      audioRef.current.volume = clamped / 100;
      audioRef.current.muted = clamped === 0;
    }

    const yt = typeof window !== 'undefined' ? ((window as any).__nocturneYtPlayer || ytPlayerRef.current) : ytPlayerRef.current;
    if (yt && typeof yt.setVolume === 'function') {
      try {
        if (clamped === 0) {
          if (typeof yt.mute === 'function') yt.mute();
        } else {
          if (typeof yt.isMuted === 'function' && yt.isMuted()) {
            if (typeof yt.unMute === 'function') yt.unMute();
          } else if (typeof yt.unMute === 'function') {
            yt.unMute();
          }
          yt.setVolume(clamped);
        }
      } catch (e) {}
    }
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    setIsMuted(nextMuted);
    isMutedRef.current = nextMuted;
    try {
      localStorage.setItem('nocturne_muted', String(nextMuted));
    } catch (e) {}

    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }

    const yt = typeof window !== 'undefined' ? ((window as any).__nocturneYtPlayer || ytPlayerRef.current) : ytPlayerRef.current;
    if (yt) {
      try {
        if (nextMuted) {
          if (typeof yt.mute === 'function') yt.mute();
        } else {
          if (typeof yt.unMute === 'function') yt.unMute();
          if (typeof yt.setVolume === 'function') {
            yt.setVolume(volumeRef.current || 50);
          }
        }
      } catch (e) {}
    }
  }, []);

  const voteSkip = async (trackId: string) => {
    const track = queueRef.current.find((t) => t.id === trackId);
    if (!track) return;
    const already = Boolean(track.userVotedSkip);

    if (isSupabaseConfigured() && !isBrowserLocalTrack(track)) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.id) {
          if (already) {
            await supabase
              .from('track_votes')
              .delete()
              .eq('track_id', trackId)
              .eq('room_id', currentRoomRef.current.id)
              .eq('user_id', session.user.id)
              .eq('vote_type', 'skip');
          } else {
            await supabase
              .from('track_votes')
              .insert({
                track_id: trackId,
                room_id: currentRoomRef.current.id,
                user_id: session.user.id,
                vote_type: 'skip',
              });
          }
        }
      } catch (e) {
        console.warn('[NOCTURNE Votes] Vote persistence notice:', e);
      }
    }

    setQueue((prev) =>
      prev.map((t) => {
        if (t.id === trackId) {
          return {
            ...t,
            userVotedSkip: !already,
            skipVotes: already ? Math.max(0, t.skipVotes - 1) : t.skipVotes + 1,
          };
        }
        return t;
      })
    );
    dispatchServerAction({ type: 'QUEUE_VOTE', trackId });
  };

  const addTrackToQueue = async (trackPartial: Partial<Track>) => {
    const artworkId =
      trackPartial.artworkId || (currentRoom.artworkId as 'noc-01' | 'noc-02' | 'noc-03') || 'noc-01';

    const inferredSource: TrackSourceType =
      trackPartial.sourceType ||
      (trackPartial.audioUrl
        ? trackPartial.isTestFixture
          ? 'fixture'
          : 'local'
        : trackPartial.youtubeId
        ? 'youtube'
        : 'specimen');

    const isBrowserLocal = Boolean(trackPartial.isLocalFile || trackPartial.audioUrl?.startsWith('blob:'));

    if (inferredSource === 'youtube' && !trackPartial.youtubeId?.trim()) {
      setAudioError('Please select a YouTube search result or paste a valid YouTube URL.');
      return false;
    }

    if (isSupabaseConfigured() && !isBrowserLocal) {
      const activeUserId = authUidRef.current;
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id || !activeUserId) {
        setAudioError('You must have an active session to add tracks to the shared queue.');
        return false;
      }

      const newTrackId = trackPartial.id || `tr-${Date.now()}`;
      const title = (trackPartial.title || 'Untitled Track').trim().slice(0, 120);
      const artist = (trackPartial.artist || (inferredSource === 'youtube' ? 'YouTube Broadcast' : 'Curated Artist')).trim().slice(0, 120);
      const duration = trackPartial.durationSeconds ?? 0;
      const nextPosition = computeNextSequentialPosition(queueRef.current);

      queueMutationVersionRef.current += 1;
      pendingQueueMutationRef.current = Math.max(pendingQueueMutationRef.current, Date.now() + 4500);
      markTracksPendingImport([newTrackId]);

      // STRICT PERSISTENCE: Write track to PostgreSQL before mutating local queue
      const { error: insertError } = await supabase.from('tracks').insert({
        id: newTrackId,
        room_id: currentRoomRef.current.id,
        source_type: inferredSource === 'youtube' ? 'youtube' : (inferredSource === 'shared-audio' || trackPartial.storagePath ? 'shared-audio' : 'specimen'),
        youtube_id: trackPartial.youtubeId || null,
        title,
        artist,
        album_art: trackPartial.albumArt || `/artwork/${artworkId}.svg`,
        artwork_id: artworkId,
        duration_seconds: duration,
        storage_path: trackPartial.storagePath || null,
        file_name: trackPartial.fileName || null,
        added_by_id: session.user.id,
        added_by_name: clientName,
        position: nextPosition,
      });

      if (insertError) {
        pendingImportedTrackIdsRef.current.delete(newTrackId);
        console.warn('[NOCTURNE Queue] Failed to queue track in database:', insertError.message);
        setAudioError('Failed to queue track: ' + insertError.message);
        return false;
      }

      const newTrack: Track = {
        id: newTrackId,
        sourceType: inferredSource,
        youtubeId: trackPartial.youtubeId,
        title,
        artist,
        albumArt: trackPartial.albumArt || `/artwork/${artworkId}.svg`,
        artworkId,
        durationSeconds: duration,
        audioUrl: trackPartial.audioUrl,
        storagePath: trackPartial.storagePath,
        fileName: trackPartial.fileName,
        isLocalFile: false,
        isTestFixture: false,
        addedBy: {
          id: session.user.id,
          name: clientName,
        },
        addedAt: 'Just now',
        position: nextPosition,
        upvotes: 1,
        skipVotes: 0,
      };

      const wasQueueFinished = isQueueFinishedRef.current;
      setIsQueueFinished(false);
      isQueueFinishedRef.current = false;
      const updatedQueue = [...queueRef.current, newTrack];
      queueRef.current = updatedQueue;
      setQueue(updatedQueue);
      sendChatMessage(`Queued ${inferredSource === 'youtube' ? 'YouTube stream' : 'track'}: "${newTrack.title}"`, { isSystem: true });

      // If queue was empty, finished, or nothing playing, immediately play the new track
      if (!currentTrackRef.current || queueRef.current.length === 1 || wasQueueFinished) {
        selectTrack(newTrack.id, true);
      }

      if (realtimeChannelRef.current) {
        realtimeChannelRef.current
          .send({
            type: 'broadcast',
            event: 'queue_update',
            payload: {
              queue: updatedQueue,
              eventId: `evt-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: session.user.id,
            },
          })
          .catch(() => {});
      }
      return true;
    }

    const newTrack: Track = {
      id: trackPartial.id || `tr-${Date.now()}`,
      sourceType: inferredSource,
      youtubeId: trackPartial.youtubeId,
      title: trackPartial.title || 'Untitled Track',
      artist: trackPartial.artist || (inferredSource === 'youtube' ? 'YouTube Broadcast' : 'Curated Artist'),
      albumArt: trackPartial.albumArt || `/artwork/${artworkId}.svg`,
      artworkId,
      durationSeconds: trackPartial.durationSeconds ?? 0,
      audioUrl: trackPartial.audioUrl,
      isLocalFile: trackPartial.isLocalFile,
      isTestFixture: trackPartial.isTestFixture,
      fileName: trackPartial.fileName,
      fileSize: trackPartial.fileSize,
      addedBy: {
        id: clientId,
        name: clientName,
      },
      addedAt: 'Just now',
      upvotes: 1,
      skipVotes: 0,
    };

    const wasQueueFinished = isQueueFinishedRef.current;
    setIsQueueFinished(false);
    isQueueFinishedRef.current = false;
    const updatedQueue = [...queueRef.current, newTrack];
    queueRef.current = updatedQueue;
    setQueue(updatedQueue);
    if (!currentTrackRef.current || queueRef.current.length === 1 || wasQueueFinished) {
      selectTrack(newTrack.id, true);
    }
    if (newTrack.isLocalFile || newTrack.audioUrl?.startsWith('blob:')) {
      // Browser-local audio stays in this tab and is never sent to room chat or APIs.
      return true;
    }
    sendChatMessage(`Queued ${inferredSource === 'youtube' ? 'YouTube stream' : 'track'}: "${newTrack.title}"`, { isSystem: true });
    dispatchServerAction({ type: 'QUEUE_ADD', track: newTrack });
    return true;
  };

  const addTracksBatch = async (
    trackPartials: Array<Partial<Track>>,
    options?: { silent?: boolean }
  ): Promise<number> => {
    if (!Array.isArray(trackPartials) || trackPartials.length === 0) return 0;

    const remainingSlots = Math.max(0, 250 - queueRef.current.length);
    if (remainingSlots === 0) {
      setAudioError('Room queue capacity reached (maximum 250 tracks).');
      return 0;
    }

    const boundedPartials = trackPartials.slice(0, remainingSlots);
    const defaultArtwork =
      (currentRoom.artworkId as 'noc-01' | 'noc-02' | 'noc-03') || 'noc-01';
    const basePos = computeNextSequentialPosition(queueRef.current);
    const nowMs = Date.now();

    const prepared = boundedPartials
      .filter((t) => Boolean(t.youtubeId || t.audioUrl || t.title))
      .map((t, idx) => {
        const artworkId = t.artworkId || defaultArtwork;
        const inferredSource: TrackSourceType =
          t.sourceType ||
          (t.audioUrl ? (t.isTestFixture ? 'fixture' : 'local') : t.youtubeId ? 'youtube' : 'specimen');
        const newTrackId =
          t.id || `tr-${nowMs}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
        const title = (t.title || 'Untitled Track').trim().slice(0, 120);
        const artist = (
          t.artist || (inferredSource === 'youtube' ? 'YouTube Broadcast' : 'Curated Artist')
        )
          .trim()
          .slice(0, 120);
        const durationSeconds = t.durationSeconds ?? 0;
        const albumArt =
          t.albumArt ||
          (t.youtubeId ? `https://i.ytimg.com/vi/${t.youtubeId}/hqdefault.jpg` : `/artwork/${artworkId}.svg`);

        return {
          newTrackId,
          inferredSource,
          artworkId,
          title,
          artist,
          durationSeconds,
          albumArt,
          partial: t,
          position: basePos + idx,
        };
      });

    if (prepared.length === 0) return 0;

    if (isSupabaseConfigured()) {
      let { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) {
        try {
          const { user } = await initAnonymousAuth();
          if (user?.id) {
            setAuthUid(user.id);
            authUidRef.current = user.id;
            const refreshed = await supabase.auth.getSession();
            session = refreshed.data.session;
          }
        } catch {}
      }
      const senderId = session?.user?.id || authUidRef.current;
      if (!senderId) {
        setAudioError('You must have an active session to import tracks.');
        return 0;
      }

      queueMutationVersionRef.current += 1;
      pendingQueueMutationRef.current = Math.max(pendingQueueMutationRef.current, Date.now() + 8000);
      markTracksPendingImport(prepared.map((item) => item.newTrackId));

      const dbRows = prepared.map((item) => ({
        id: item.newTrackId,
        room_id: currentRoomRef.current.id,
        source_type:
          item.inferredSource === 'youtube'
            ? 'youtube'
            : item.inferredSource === 'shared-audio' || item.partial.storagePath
              ? 'shared-audio'
              : 'specimen',
        youtube_id: item.partial.youtubeId || null,
        title: item.title,
        artist: item.artist,
        album_art: item.albumArt,
        artwork_id: item.artworkId,
        duration_seconds: item.durationSeconds,
        storage_path: item.partial.storagePath || null,
        file_name: item.partial.fileName || null,
        added_by_id: senderId,
        added_by_name: clientNameRef.current || clientName,
        position: item.position,
      }));

      const { error: insertError } = await supabase.from('tracks').insert(dbRows);
      if (insertError) {
        prepared.forEach((item) => pendingImportedTrackIdsRef.current.delete(item.newTrackId));
        console.warn('[NOCTURNE Queue] Batch queue insert failed:', insertError.message);
        setAudioError('Failed to import tracks: ' + insertError.message);
        return 0;
      }

      const newTracks: Track[] = prepared.map((item) => ({
        id: item.newTrackId,
        sourceType: item.inferredSource,
        youtubeId: item.partial.youtubeId,
        title: item.title,
        artist: item.artist,
        albumArt: item.albumArt,
        artworkId: item.artworkId,
        durationSeconds: item.durationSeconds,
        audioUrl: item.partial.audioUrl,
        storagePath: item.partial.storagePath,
        fileName: item.partial.fileName,
        isLocalFile: false,
        isTestFixture: false,
        addedBy: {
          id: senderId,
          name: clientNameRef.current || clientName,
        },
        addedAt: 'Just now',
        position: item.position,
        upvotes: 1,
        skipVotes: 0,
      }));

      const wasQueueFinished = isQueueFinishedRef.current;
      const prevLen = queueRef.current.length;
      setIsQueueFinished(false);
      isQueueFinishedRef.current = false;
      const updatedQueue = [...queueRef.current, ...newTracks];
      queueRef.current = updatedQueue;
      setQueue(updatedQueue);

      if (!currentTrackRef.current || prevLen === 0 || wasQueueFinished) {
        selectTrack(newTracks[0].id, true);
      }

      if (!options?.silent) {
        await sendChatMessage(
          `${clientNameRef.current || clientName} imported ${newTracks.length} ${newTracks.length === 1 ? 'track' : 'tracks'}`
        );
      }

      if (realtimeChannelRef.current) {
        realtimeChannelRef.current
          .send({
            type: 'broadcast',
            event: 'queue_update',
            payload: {
              queue: updatedQueue,
              eventId: `evt-qb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId,
            },
          })
          .catch(() => {});
      }
      return newTracks.length;
    }

    // Local development mode fallback
    const localTracks: Track[] = prepared.map((item) => ({
      id: item.newTrackId,
      sourceType: item.inferredSource,
      youtubeId: item.partial.youtubeId,
      title: item.title,
      artist: item.artist,
      albumArt: item.albumArt,
      artworkId: item.artworkId,
      durationSeconds: item.durationSeconds,
      audioUrl: item.partial.audioUrl,
      isLocalFile: item.partial.isLocalFile,
      isTestFixture: item.partial.isTestFixture,
      fileName: item.partial.fileName,
      fileSize: item.partial.fileSize,
      addedBy: {
        id: clientId,
        name: clientNameRef.current || clientName,
      },
      addedAt: 'Just now',
      upvotes: 1,
      skipVotes: 0,
    }));

    const wasQueueFinished = isQueueFinishedRef.current;
    const prevLen = queueRef.current.length;
    setIsQueueFinished(false);
    isQueueFinishedRef.current = false;
    const updatedQueue = [...queueRef.current, ...localTracks];
    queueRef.current = updatedQueue;
    setQueue(updatedQueue);
    if (!currentTrackRef.current || prevLen === 0 || wasQueueFinished) {
      selectTrack(localTracks[0].id, true);
    }
    if (!options?.silent) {
      await sendChatMessage(
        `${clientNameRef.current || clientName} imported ${localTracks.length} ${localTracks.length === 1 ? 'track' : 'tracks'}`
      );
    }
    return localTracks.length;
  };

  const emitPlaylistImportNotice = async (importedCount: number, playlistName: string) => {
    if (importedCount <= 0) return;
    const cleanName = (playlistName || 'Playlist').trim().slice(0, 80);
    lastImportedPlaylistNameRef.current = cleanName;
    setLastImportedPlaylistName(cleanName);
    const senderName = (clientNameRef.current || clientName || 'Listener').trim();
    await sendChatMessage(
      `${senderName} imported ${importedCount} ${importedCount === 1 ? 'track' : 'tracks'} from ${cleanName}`
    );
  };

  const loadLocalAudioFiles = async (files: FileList | File[]) => {
    const allFiles = Array.from(files);
    const oversized = allFiles.filter((f) => f.size > 25 * 1024 * 1024);
    if (oversized.length > 0) {
      setAudioError(
        `"${oversized[0].name}" exceeds the 25 MB limit (${(oversized[0].size / (1024 * 1024)).toFixed(1)} MB). It can play locally on this device, but cannot be shared to the room.`
      );
    }

    const fileArray = allFiles.filter(
      (f) =>
        f.type.startsWith('audio/') ||
        /\.(mp3|wav|flac|ogg|m4a|aac|webm)$/i.test(f.name)
    );

    if (fileArray.length === 0) {
      setAudioError('Unsupported format. Please select valid audio files (.mp3, .wav, .flac, .ogg, .m4a, .webm).');
      return;
    }

    const newTracks: Track[] = [];
    const artworkCycle: Array<'noc-01' | 'noc-02' | 'noc-03'> = ['noc-01', 'noc-02', 'noc-03'];

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      const objectUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(objectUrl);

      const baseName = file.name.replace(/\.[^/.]+$/, '');
      let artist = 'Local Master';
      let title = baseName;
      if (baseName.includes(' - ')) {
        const parts = baseName.split(' - ');
        artist = parts[0].trim();
        title = parts.slice(1).join(' - ').trim();
      }

      const duration = await new Promise<number>((resolve) => {
        const tmp = new Audio();
        tmp.preload = 'metadata';
        tmp.src = objectUrl;
        tmp.onloadedmetadata = () => {
          if (isFinite(tmp.duration) && tmp.duration > 0) {
            resolve(Math.round(tmp.duration));
          } else {
            resolve(180);
          }
        };
        tmp.onerror = () => resolve(180);
        setTimeout(() => resolve(180), 2000);
      });

      const chosenArtwork =
        currentRoom.artworkId || artworkCycle[(queue.length + i) % artworkCycle.length];

      const localTrackId = `tr-local-${Date.now()}-${i}`;
      localFilesRef.current.set(localTrackId, file);
      const track: Track = {
        id: localTrackId,
        sourceType: 'local',
        title,
        artist,
        albumArt: `/artwork/${chosenArtwork}.svg`,
        artworkId: chosenArtwork,
        durationSeconds: duration,
        audioUrl: objectUrl,
        isLocalFile: true,
        fileName: file.name,
        fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
        addedBy: {
          id: clientId,
          name: clientName,
        },
        addedAt: 'Just now',
        upvotes: 1,
        skipVotes: 0,
      };

      newTracks.push(track);
    }

    setQueue((prev) => [...newTracks, ...prev]);
    setCurrentTrackIndex(0);
    setProgressSeconds(0);
    setIsPlaying(true);
    setAudioError(null);
    // Keep filenames, file sizes, blob URLs, and local playback state in this browser only.
  };

  const shareLocalAudioFile = async (trackId: string) => {
    if (isUploadingRef.current) return;
    isUploadingRef.current = true;

    const localTrack = queueRef.current.find((track) => track.id === trackId && isBrowserLocalTrack(track));
    const file = localFilesRef.current.get(trackId);
    if (!localTrack || !file) {
      setAudioError('This local file is no longer available. Choose it again before sharing.');
      isUploadingRef.current = false;
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setAudioError('Room audio uploads are limited to 25 MB. The file still plays locally.');
      isUploadingRef.current = false;
      return;
    }

    setSharingTrackId(trackId);
    setAudioError(null);
    try {
      // Preliminary client-side validation (read first 128 bytes)
      const headerSlice = await file.slice(0, 128).arrayBuffer();
      const preliminary = validateAudioBuffer(new Uint8Array(headerSlice));
      if (!preliminary.valid) {
        throw new Error(preliminary.error || 'Unsupported audio format. Supported formats: MP3, WAV, FLAC, OGG, M4A, WebM.');
      }

      let sharedTrack: Track;

      if (isSupabaseConfigured()) {
        // =========================================================================
        // DIRECT-TO-SUPABASE STORAGE UPLOAD FLOW (Preserves 25 MB on Vercel)
        // =========================================================================
        let sessionToken: string | undefined;
        try {
          const { data: { session } } = await supabase.auth.getSession();
          sessionToken = session?.access_token;
        } catch (e) {}

        if (!sessionToken) {
          throw new Error('Authentication required to share audio files with this room.');
        }

        const roomEndpointId = encodeURIComponent(currentRoomRef.current.id);

        // Step 1: Request signed upload authorization from lightweight backend route (< 1 KB)
        const initRes = await fetch(`/api/rooms/${roomEndpointId}/media/upload-url`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            fileName: file.name,
            fileSize: file.size,
            format: preliminary.format,
            title: localTrack.title,
            artist: localTrack.artist,
            durationSeconds: localTrack.durationSeconds,
            addedBy: { id: clientId, name: clientName },
          }),
        });

        const initData = await initRes.json().catch(() => ({}));
        if (!initRes.ok || !initData.uploadId || !initData.token || !initData.storagePath) {
          throw new Error(initData.error || 'Failed to authorize audio upload for this room.');
        }

        // Step 2: Direct-to-Supabase Storage upload via uploadToSignedUrl
        const { error: uploadError } = await supabase.storage
          .from('nocturne-audio')
          .uploadToSignedUrl(initData.storagePath, initData.token, file, {
            contentType: preliminary.mimeType || file.type || 'audio/mpeg',
            upsert: false,
          });

        if (uploadError) {
          throw new Error('Upload to storage failed: ' + uploadError.message);
        }

        // Step 3: Call confirmation endpoint for independent server-side validation & DB persistence
        const confirmRes = await fetch(`/api/rooms/${roomEndpointId}/media/confirm`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            uploadId: initData.uploadId,
            addedByName: clientName,
          }),
        });

        const confirmData = await confirmRes.json().catch(() => ({}));
        if (!confirmRes.ok || !confirmData.track) {
          throw new Error(confirmData.error || 'Failed to confirm uploaded track metadata.');
        }

        sharedTrack = confirmData.track as Track;
      } else {
        // =========================================================================
        // LOCAL DEVELOPMENT FALLBACK MODE (When Supabase is not configured)
        // =========================================================================
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('Could not read the selected audio file.'));
          reader.onload = () => {
            const result = String(reader.result || '');
            const separator = result.indexOf(',');
            if (separator < 0) reject(new Error('Could not prepare this audio file for upload.'));
            else resolve(result.slice(separator + 1));
          };
          reader.readAsDataURL(file);
        });

        const response = await fetch('/api/rooms/' + encodeURIComponent(currentRoomRef.current.id) + '/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            base64,
            title: localTrack.title,
            artist: localTrack.artist,
            durationSeconds: localTrack.durationSeconds,
            addedBy: { id: clientId, name: clientName },
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.track) throw new Error(result.error || 'The file could not be shared with this room.');
        sharedTrack = result.track as Track;
      }

      const nextQueue = queueRef.current.filter((track) => track.id !== trackId && track.id !== sharedTrack.id);
      const oldIndex = queueRef.current.findIndex((track) => track.id === trackId);
      nextQueue.splice(Math.max(0, Math.min(oldIndex, nextQueue.length)), 0, sharedTrack);
      setQueue(nextQueue);
      const sharedIndex = nextQueue.findIndex((track) => track.id === sharedTrack.id);
      setCurrentTrackIndex(sharedIndex);
      currentTrackIndexRef.current = sharedIndex;
      setProgressSeconds(0);
      setPhysicalDuration(sharedTrack.durationSeconds || null);
      setIsPlaying(true);
      setHasPhysicalAudio(true);
      const objectUrl = localTrack.audioUrl;
      if (objectUrl && objectUrlsRef.current.has(objectUrl)) {
        URL.revokeObjectURL(objectUrl);
        objectUrlsRef.current.delete(objectUrl);
      }
      localFilesRef.current.delete(trackId);
      broadcastTabSync({ type: 'SELECT_TRACK', trackId: sharedTrack.id });

      if (isSupabaseConfigured() && realtimeChannelRef.current) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const activeUid = session?.user?.id || authUidRef.current;
          if (activeUid) {
            realtimeChannelRef.current
              .send({
                type: 'broadcast',
                event: 'queue_update',
                payload: {
                  queue: nextQueue,
                  eventId: `evt-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  senderId: activeUid,
                },
              })
              .catch(() => {});
            broadcastPlayback({ type: 'SELECT_TRACK', trackId: sharedTrack.id });
          }
        } catch (e) {}
      } else {
        await dispatchServerAction({ type: 'SELECT_TRACK', trackId: sharedTrack.id });
      }

      sendChatMessage('Shared audio with the room: "' + sharedTrack.title + '"');
    } catch (error: any) {
      if (error?.name === 'AbortError' || error?.message?.includes('Failed to fetch') || error?.message?.includes('NetworkError')) {
        setAudioError('Network connection interrupted. Upload could not complete; the file remains playable on this device.');
      } else {
        setAudioError(error?.message || 'The audio file could not be shared with this room.');
      }
    } finally {
      isUploadingRef.current = false;
      setSharingTrackId(null);
    }
  };

  const removeTrack = async (trackId: string) => {
    const toRemove = queueRef.current.find((track) => track.id === trackId);
    if (!toRemove) return;

    queueMutationVersionRef.current += 1;
    pendingQueueMutationRef.current = Math.max(pendingQueueMutationRef.current, Date.now() + 4500);
    pendingImportedTrackIdsRef.current.delete(trackId);

    if (isSupabaseConfigured() && !isBrowserLocalTrack(toRemove)) {
      const activeUserId = authUidRef.current;
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id || !activeUserId) {
        return;
      }

      // STRICT PERSISTENCE: Delete from PostgreSQL before updating local queue
      const { error: deleteError } = await supabase
        .from('tracks')
        .delete()
        .eq('id', trackId)
        .eq('room_id', currentRoomRef.current.id);

      if (deleteError) {
        console.warn('[NOCTURNE Queue] Failed to remove track from database:', deleteError.message);
        setAudioError('Failed to remove track: ' + deleteError.message);
        return;
      }

      // Clean up Supabase storage object if present
      if (toRemove.storagePath) {
        supabase.storage
          .from('nocturne-audio')
          .remove([toRemove.storagePath])
          .catch((err) => console.warn('[NOCTURNE Storage] Cleanup notice:', err));
      }

      const updatedQueue = queueRef.current.filter((t) => t.id !== trackId);
      queueRef.current = updatedQueue;
      setQueue(updatedQueue);

      if (toRemove.id === currentTrackRef.current?.id) {
        if (updatedQueue.length === 0) {
          setCurrentTrackIndex(0);
          currentTrackIndexRef.current = 0;
          currentTrackRef.current = null;
          setIsPlaying(false);
          isPlayingRef.current = false;
          setProgressSeconds(0);
        } else {
          const nextIdx = currentTrackIndexRef.current >= updatedQueue.length ? 0 : currentTrackIndexRef.current;
          setCurrentTrackIndex(nextIdx);
          currentTrackIndexRef.current = nextIdx;
          selectTrack(updatedQueue[nextIdx].id, true);
        }
      }

      if (realtimeChannelRef.current) {
        realtimeChannelRef.current
          .send({
            type: 'broadcast',
            event: 'queue_update',
            payload: {
              queue: updatedQueue,
              eventId: `evt-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: session.user.id,
            },
          })
          .catch(() => {});
      }
      return;
    }

    // Local development mode / browser-local track removal
    setQueue((prev) => {
      localFilesRef.current.delete(trackId);
      if (toRemove?.audioUrl && objectUrlsRef.current.has(toRemove.audioUrl)) {
        try {
          URL.revokeObjectURL(toRemove.audioUrl);
          objectUrlsRef.current.delete(toRemove.audioUrl);
        } catch (e) {}
      }
      const nextQ = prev.filter((t) => t.id !== trackId);
      queueRef.current = nextQ;
      if (toRemove?.id === currentTrackRef.current?.id) {
        if (nextQ.length === 0) {
          setCurrentTrackIndex(0);
          currentTrackIndexRef.current = 0;
          currentTrackRef.current = null;
          setIsPlaying(false);
          isPlayingRef.current = false;
        } else {
          const nextIdx = currentTrackIndexRef.current >= nextQ.length ? 0 : currentTrackIndexRef.current;
          setCurrentTrackIndex(nextIdx);
          currentTrackIndexRef.current = nextIdx;
          selectTrack(nextQ[nextIdx].id, true);
        }
      }
      return nextQ;
    });
    if (!isBrowserLocalTrack(toRemove)) {
      dispatchServerAction({ type: 'QUEUE_REMOVE', trackId });
    }
  };

  const hasQueueControlPermission = () => {
    const activeUid = authUidRef.current || clientId;
    const hostCheck = Boolean(
      currentRoomRef.current?.host?.id &&
      (currentRoomRef.current.host.id === activeUid ||
        currentRoomRef.current.host.id === clientId ||
        (currentRoomRef.current.listenerPass &&
          listenerPassRef.current !== 'NCT-0000-0000' &&
          currentRoomRef.current.listenerPass === listenerPassRef.current))
    );
    const adminCheck = membersRef.current.some(
      (m) =>
        (m.id === activeUid || m.id === clientId) &&
        (m.role === 'cohost' || m.role === 'admin')
    );
    return hostCheck || adminCheck;
  };

  const persistReorderedQueue = async (nextQueue: Track[]) => {
    const nextQueueWithPositions = nextQueue.map((track, idx) => ({
      ...track,
      position: idx,
    }));
    const activeTrack = currentTrackRef.current;
    const newActiveIdx = activeTrack
      ? nextQueueWithPositions.findIndex((t) => matchesTrackIdentity(t, activeTrack.id, getTrackYoutubeId(activeTrack)))
      : -1;
    const resolvedIdx = newActiveIdx >= 0 ? newActiveIdx : 0;

    queueMutationVersionRef.current += 1;
    pendingQueueMutationRef.current = Math.max(pendingQueueMutationRef.current, Date.now() + 5000);
    queueRef.current = nextQueueWithPositions;
    setQueue(nextQueueWithPositions);
    if (nextQueueWithPositions.length > 0) {
      setCurrentTrackIndex(resolvedIdx);
      currentTrackIndexRef.current = resolvedIdx;
      currentTrackRef.current = nextQueueWithPositions[resolvedIdx] || null;
    }

    if (isSupabaseConfigured()) {
      const { data: { session } } = await supabase.auth.getSession();
      const nonLocalIds = nextQueueWithPositions.filter((t) => !isBrowserLocalTrack(t)).map((t) => t.id);
      if (session?.access_token && nonLocalIds.length > 0 && currentRoomRef.current?.id) {
        const reorderRes = await fetch(`/api/rooms/${encodeURIComponent(currentRoomRef.current.id)}/queue`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
            ...(listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000'
              ? { 'x-nocturne-listener-pass': listenerPassRef.current }
              : {}),
          },
          body: JSON.stringify({
            action: 'reorder',
            trackIds: nonLocalIds,
            listenerPass: listenerPassRef.current,
          }),
        }).catch(() => null);
        if (reorderRes && !reorderRes.ok) {
          console.warn('[NOCTURNE Queue] Failed to persist reordered queue positions:', reorderRes.status);
        }
        pendingQueueMutationRef.current = Math.max(pendingQueueMutationRef.current, Date.now() + 2000);
      }
      if (session?.user?.id && realtimeChannelRef.current) {
        realtimeChannelRef.current
          .send({
            type: 'broadcast',
            event: 'queue_update',
            payload: {
              queue: nextQueueWithPositions,
              eventId: `evt-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: session.user.id,
            },
          })
          .catch(() => {});
      }
    } else {
      await dispatchServerAction({
        type: 'QUEUE_REORDER',
        trackIds: nextQueueWithPositions.filter((t) => !isBrowserLocalTrack(t)).map((t) => t.id),
      });
    }
  };

  const shuffleUpcomingQueue = async () => {
    if (!hasQueueControlPermission()) return;
    const list = [...queueRef.current];
    if (list.length < 2) return;
    const activeIdx = resolveCurrentQueueIndex(list);
    const head = list.slice(0, activeIdx + 1);
    const upcoming = list.slice(activeIdx + 1);
    if (upcoming.length <= 1) return;

    for (let i = upcoming.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [upcoming[i], upcoming[j]] = [upcoming[j], upcoming[i]];
    }
    await persistReorderedQueue([...head, ...upcoming]);
  };

  const playTrackNext = async (trackId: string) => {
    if (!hasQueueControlPermission()) return;
    const list = [...queueRef.current];
    const activeIdx = resolveCurrentQueueIndex(list);
    const targetIdx = list.findIndex((t) => t.id === trackId);
    if (targetIdx <= activeIdx + 1) return;

    const [item] = list.splice(targetIdx, 1);
    list.splice(activeIdx + 1, 0, item);
    await persistReorderedQueue(list);
  };

  const moveQueueTrack = async (trackId: string, direction: 'up' | 'down') => {
    if (!hasQueueControlPermission()) return;
    const list = [...queueRef.current];
    const activeIdx = resolveCurrentQueueIndex(list);
    const targetIdx = list.findIndex((t) => t.id === trackId);
    if (targetIdx <= activeIdx) return;

    const swapIdx = direction === 'up' ? targetIdx - 1 : targetIdx + 1;
    if (swapIdx <= activeIdx || swapIdx >= list.length) return;

    [list[targetIdx], list[swapIdx]] = [list[swapIdx], list[targetIdx]];
    await persistReorderedQueue(list);
  };

  const reorderUpcomingTrack = async (trackId: string, toUpcomingIndex: number) => {
    if (!hasQueueControlPermission()) return;
    const list = [...queueRef.current];
    const activeIdx = resolveCurrentQueueIndex(list);
    const upcomingStart = activeIdx + 1;
    const targetIdx = list.findIndex((t) => t.id === trackId);
    if (targetIdx < upcomingStart || upcomingStart >= list.length) return;

    const upcoming = list.slice(upcomingStart);
    const currentUpcomingIdx = targetIdx - upcomingStart;
    const clampedTargetUpcomingIdx = Math.max(0, Math.min(upcoming.length - 1, Math.round(toUpcomingIndex)));
    if (currentUpcomingIdx === clampedTargetUpcomingIdx) return;

    const [moved] = upcoming.splice(currentUpcomingIdx, 1);
    upcoming.splice(clampedTargetUpcomingIdx, 0, moved);
    await persistReorderedQueue([...list.slice(0, upcomingStart), ...upcoming]);
  };

  const clearUpcomingQueue = async () => {
    if (!hasQueueControlPermission()) return;
    const list = [...queueRef.current];
    const activeIdx = resolveCurrentQueueIndex(list);
    const kept = list.slice(0, activeIdx + 1);
    const removed = list.slice(activeIdx + 1);
    if (removed.length === 0) return;

    removed.forEach((t) => {
      pendingImportedTrackIdsRef.current.delete(t.id);
      localFilesRef.current.delete(t.id);
      if (t.audioUrl && objectUrlsRef.current.has(t.audioUrl)) {
        try {
          URL.revokeObjectURL(t.audioUrl);
          objectUrlsRef.current.delete(t.audioUrl);
        } catch (e) {}
      }
    });

    queueMutationVersionRef.current += 1;
    pendingQueueMutationRef.current = Math.max(pendingQueueMutationRef.current, Date.now() + 4500);
    queueRef.current = kept;
    setQueue(kept);

    if (isSupabaseConfigured()) {
      const { data: { session } } = await supabase.auth.getSession();
      const nonLocalIds = removed.filter((t) => !isBrowserLocalTrack(t)).map((t) => t.id);
      if (session?.access_token && nonLocalIds.length > 0 && currentRoomRef.current?.id) {
        await fetch(`/api/rooms/${encodeURIComponent(currentRoomRef.current.id)}/queue`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
            ...(listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000'
              ? { 'x-nocturne-listener-pass': listenerPassRef.current }
              : {}),
          },
          body: JSON.stringify({
            action: 'clear_upcoming',
            removeTrackIds: nonLocalIds,
            listenerPass: listenerPassRef.current,
          }),
        }).catch(() => {});
      }
      if (session?.user?.id && realtimeChannelRef.current) {
        realtimeChannelRef.current
          .send({
            type: 'broadcast',
            event: 'queue_update',
            payload: {
              queue: kept,
              eventId: `evt-q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              senderId: session.user.id,
            },
          })
          .catch(() => {});
      }
    } else {
      await dispatchServerAction({
        type: 'QUEUE_CLEAR_UPCOMING',
        currentTrackId: currentTrackRef.current?.id,
      });
    }
  };

  const sendChatMessage = async (text: string, options?: { replaceId?: string; isSystem?: boolean }): Promise<boolean> => {
    const trimmedText = text.trim();
    if (!trimmedText) return false;

    if (isSupabaseConfigured()) {
      let { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) {
        try {
          const { user } = await initAnonymousAuth();
          if (user?.id) {
            setAuthUid(user.id);
            authUidRef.current = user.id;
            const refreshed = await supabase.auth.getSession();
            session = refreshed.data.session;
          }
        } catch {}
      }
      const senderUid = session?.user?.id || authUidRef.current;
      if (!senderUid) {
        console.error('[NOCTURNE Chat] Message delivery failed: no active auth session.');
        setAudioError('You must have an active session to send chat messages.');
        return false;
      }
      if (!authUidRef.current) {
        authUidRef.current = senderUid;
      }

      const newMsgId = `c-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const isHostSender = currentRoomRef.current.host?.id === senderUid;
      const stickyRole =
        promotedRolesRef.current.get(senderUid) || promotedRolesRef.current.get(clientId);
      const memberRole = membersRef.current.find(
        (m) => m.id === senderUid || m.id === clientId
      )?.role;
      const isAdminSender = !isHostSender && (
        stickyRole === 'cohost' || stickyRole === 'admin' || memberRole === 'cohost' || memberRole === 'admin'
      );
      const senderRole: UserProfile['role'] = isHostSender ? 'host' : isAdminSender ? 'cohost' : 'listener';
      const nowIso = new Date().toISOString();

      const newMsg: ChatMessage = {
        id: newMsgId,
        user: {
          id: senderUid,
          name: clientNameRef.current || clientName,
          role: senderRole,
          isListening: true,
          joinedAt: 'Just now',
        },
        text: trimmedText,
        timestamp: nowIso,
        createdAt: nowIso,
        isSystem: Boolean(options?.isSystem),
      };

      // STRICT PERSISTENCE: Write to PostgreSQL before treating as sent (retry once if session/membership expired)
      // Return server created_at & user_role so Realtime peer broadcasts share Postgres clock ordering (zero NTP skew)
      const insertPayload = {
        id: newMsgId,
        room_id: currentRoomRef.current.id,
        user_id: senderUid,
        user_name: clientNameRef.current || clientName,
        text: trimmedText,
      };
      const initialInsert = await supabase
        .from('chat_messages')
        .insert(insertPayload)
        .select('created_at, user_role')
        .maybeSingle();
      let insertError = initialInsert.error;
      let persistedMeta: { created_at?: string; user_role?: UserProfile['role'] } | null = initialInsert.data as any;

      if (insertError) {
        try {
          await supabase.auth.refreshSession();
          await supabase.rpc('touch_room_membership', {
            p_room_id: currentRoomRef.current.id,
            p_user_id: senderUid,
            p_display_name: clientNameRef.current || clientName || 'Anonymous Listener',
            p_role: senderRole,
            p_is_active: true,
          });
          const retryRes = await supabase
            .from('chat_messages')
            .insert(insertPayload)
            .select('created_at, user_role')
            .maybeSingle();
          insertError = retryRes.error;
          if (!retryRes.error && retryRes.data) {
            persistedMeta = retryRes.data as any;
          }
        } catch (e) {}
      }

      if (insertError) {
        console.error('[NOCTURNE Chat] Message delivery failed:', insertError.message, insertError);
        setAudioError('Failed to send message: ' + insertError.message);
        const failedMsg: ChatMessage = {
          ...newMsg,
          text: `${trimmedText} (failed to send)`,
          failed: true,
          retryText: trimmedText,
          errorMessage: insertError.message,
        };
        setChatMessages((prev) =>
          mergeAndSortChatMessages(
            options?.replaceId ? prev.filter((m) => m.id !== options.replaceId) : prev,
            [failedMsg]
          )
        );
        return false;
      }

      const confirmedMsg: ChatMessage = {
        ...newMsg,
        timestamp: persistedMeta?.created_at || newMsg.timestamp,
        createdAt: persistedMeta?.created_at || newMsg.createdAt,
        user: {
          ...newMsg.user,
          role: persistedMeta?.user_role || newMsg.user.role,
        },
      };

      // Append to local state in chronological order after successful database insert
      setChatMessages((prev) =>
        mergeAndSortChatMessages(
          options?.replaceId ? prev.filter((m) => m.id !== options.replaceId) : prev,
          [confirmedMsg]
        )
      );

      // Broadcast notification to peers
      lastTypingSentAtRef.current = 0;
      if (realtimeChannelRef.current) {
        realtimeChannelRef.current
          .send({
            type: 'broadcast',
            event: 'typing',
            payload: {
              type: 'typing',
              senderId: senderUid,
              clientId,
              name: clientNameRef.current || clientName,
              active: false,
            },
          })
          .catch(() => {});
        realtimeChannelRef.current
          .send({
            type: 'broadcast',
            event: 'chat_message',
            payload: { message: confirmedMsg, eventId: confirmedMsg.id, senderId: senderUid },
          })
          .catch(() => {});
      }
      return true;
    } else {
      // Local development mode fallback
      const nowIso = new Date().toISOString();
      const newMsg: ChatMessage = {
        id: `c-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        user: {
          id: clientId,
          name: clientName,
          role: currentRoom.host?.id === clientId ? 'host' : 'listener',
          isListening: true,
          joinedAt: 'Just now',
        },
        text: trimmedText,
        timestamp: nowIso,
        createdAt: nowIso,
        isSystem: Boolean(options?.isSystem),
      };
      setChatMessages((prev) =>
        mergeAndSortChatMessages(
          options?.replaceId ? prev.filter((m) => m.id !== options.replaceId) : prev,
          [newMsg]
        )
      );
      dispatchServerAction({ type: 'CHAT_MESSAGE', message: newMsg });
      return true;
    }
  };

  const retryChatMessage = async (messageId: string): Promise<boolean> => {
    const target = chatMessagesRef.current.find((m) => m.id === messageId);
    if (!target) return false;
    const rawText = (target.retryText || target.text.replace(/\s*\(failed to send\)$/i, '')).trim();
    if (!rawText) return false;
    return sendChatMessage(rawText, { replaceId: messageId });
  };

  const showVibePill = useCallback((emoji: string, userName: string, label: string) => {
    if (vibePillTimerRef.current) {
      clearTimeout(vibePillTimerRef.current);
      vibePillTimerRef.current = null;
    }
    const id = `vp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setActiveVibePill({ id, emoji, userName, label });
    vibePillTimerRef.current = setTimeout(() => {
      vibePillTimerRef.current = null;
      setActiveVibePill((curr) => (curr?.id === id ? null : curr));
    }, 2800);
  }, []);

  const triggerReaction = (emoji: string, customLabel?: string) => {
    const isSupabase = isSupabaseConfigured();
    const activeUserId = isSupabase ? authUidRef.current : (authUidRef.current || clientId);
    if (isSupabase && !activeUserId) return;

    const matched = EXPRESSIVE_REACTIONS.find((item) => item.emoji === emoji);
    const label = customLabel || matched?.label || 'Reacted';

    const burst: ReactionBurst = {
      id: `r-${Date.now()}-${Math.random()}`,
      emoji,
      userName: clientName,
      x: Math.floor(Math.random() * 80) + 10,
    };
    setReactions((prev) => [...prev.slice(-15), burst]);
    showVibePill(emoji, clientName, label);

    if (isSupabase && realtimeChannelRef.current) {
      realtimeChannelRef.current
        .send({
          type: 'broadcast',
          event: 'reaction',
          payload: { reaction: burst, label, eventId: burst.id, senderId: activeUserId },
        })
        .catch(() => {});
    } else {
      dispatchServerAction({ type: 'REACTION', reaction: burst });
    }

    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== burst.id));
    }, 2500);
  };

  const sendSleeveSticker = (badgeId: 'certified' | 'latenight' | 'repeat' | 'noskips') => {
    const isSupabase = isSupabaseConfigured();
    const activeUserId = isSupabase ? authUidRef.current : (authUidRef.current || clientId);
    const sticker = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      badgeId,
      userName: clientName || 'Listener',
    };
    setSleeveStickers((prev) => [...prev.slice(-2), sticker]);
    if (isSupabase && realtimeChannelRef.current && activeUserId) {
      realtimeChannelRef.current
        .send({
          type: 'broadcast',
          event: 'sleeve_sticker',
          payload: { action: 'add', sticker, senderId: activeUserId },
        })
        .catch(() => {});
    }
  };

  const clearSleeveStickers = () => {
    setSleeveStickers([]);
    const isSupabase = isSupabaseConfigured();
    const activeUserId = isSupabase ? authUidRef.current : (authUidRef.current || clientId);
    if (isSupabase && realtimeChannelRef.current && activeUserId) {
      realtimeChannelRef.current
        .send({
          type: 'broadcast',
          event: 'sleeve_sticker',
          payload: { action: 'clear', senderId: activeUserId },
        })
        .catch(() => {});
    }
  };

  const deactivateOrphanedHostRooms = useCallback((activeRoomId: string) => {
    if (!activeRoomId) return;
    const uid = authUidRef.current;
    const activeIds = new Set([uid, clientId].filter(Boolean) as string[]);

    setRooms((prev) =>
      prev.filter(
        (r) => r.id === activeRoomId || r.isFeatured || !r.host?.id || !activeIds.has(r.host.id)
      )
    );

    if (uid && isSupabaseConfigured()) {
      const nowIso = new Date().toISOString();
      try {
        Promise.resolve(
          supabase
            .from('rooms')
            .update({ is_active: false, ended_at: nowIso, updated_at: nowIso })
            .eq('host_id', uid)
            .eq('is_active', true)
            .eq('is_featured', false)
            .neq('id', activeRoomId)
        ).catch(() => {});
      } catch {}
      try {
        Promise.resolve(
          supabase
            .from('room_memberships')
            .update({ is_active: false, last_seen: nowIso })
            .eq('user_id', uid)
            .eq('is_active', true)
            .neq('room_id', activeRoomId)
        ).catch(() => {});
      } catch {}
    }
  }, [clientId]);

  const cleanupPreviousRoomBeforeSwitch = useCallback((nextSlugOrId?: string) => {
    const prevRoom = currentRoomRef.current;
    if (!prevRoom?.id) return;
    if (
      nextSlugOrId &&
      (prevRoom.id === nextSlugOrId ||
        prevRoom.slug === nextSlugOrId ||
        prevRoom.id === `room-${nextSlugOrId}`)
    ) {
      return;
    }

    const activeChannel = realtimeChannelRef.current;
    suppressPlaybackBroadcastRef.current = true;
    hostControlActionsRef.current.exitFullscreen?.();
    if (hostAbsenceTimerRef.current) {
      clearTimeout(hostAbsenceTimerRef.current);
      hostAbsenceTimerRef.current = null;
    }
    if (activeChannel) {
      realtimeChannelRef.current = null;
      try {
        Promise.resolve(activeChannel.untrack()).catch(() => {});
      } catch {}
      try {
        Promise.resolve(supabase.removeChannel(activeChannel)).catch(() => {});
      } catch {}
    }

    if (authUidRef.current && isSupabaseConfigured()) {
      try {
        Promise.resolve(
          supabase.rpc('leave_room_membership', {
            p_room_id: prevRoom.id,
            p_user_id: authUidRef.current,
          })
        ).catch(() => {});
      } catch {}
    }
  }, []);

  const resolveAndSetRoom = useCallback(
    async (slugOrId: string) => {
      if (!slugOrId) return;
      // Avoid aborting and re-firing when the exact same room lookup is already in-flight
      if (inFlightRoomLoadSlugRef.current === slugOrId && roomLoadAbortRef.current) {
        return;
      }
      const requestId = ++roomLoadRequestRef.current;
      roomLoadAbortRef.current?.abort();
      const controller = new AbortController();
      roomLoadAbortRef.current = controller;
      inFlightRoomLoadSlugRef.current = slugOrId;

      // Check if this room is already the active room (e.g. immediately after createRoom)
      const isAlreadyActive = Boolean(
        currentRoomRef.current &&
        currentRoomRef.current.id &&
        (currentRoomRef.current.slug === slugOrId ||
         currentRoomRef.current.id === slugOrId ||
         currentRoomRef.current.id === `room-${slugOrId}`)
      );

      // Only wipe room state if navigating to a completely different room
      if (!isAlreadyActive) {
        cleanupPreviousRoomBeforeSwitch(slugOrId);
        promotedRolesRef.current.clear();
        currentUserFirstJoinedAtRef.current = null;
        if (deltaDebounceTimerRef.current) {
          clearTimeout(deltaDebounceTimerRef.current);
          deltaDebounceTimerRef.current = null;
        }
        pendingDeltaTargetRef.current = null;
        setRoomLoadState('loading');
        currentTrackRef.current = null;
        currentRoomRef.current = EMPTY_ROOM;
        queueRef.current = [];
        currentTrackIndexRef.current = 0;
        isPlayingRef.current = false;
        pendingSharedSeekRef.current = null;
        setCurrentRoom(EMPTY_ROOM);
        setLinkedPlaylistId(null);
        linkedPlaylistIdRef.current = null;
        setQueue([]);
        setCurrentTrackIndex(0);
        setIsPlaying(false);
        setProgressSeconds(0);
        setPhysicalDuration(null);
        setMembers([]);
        setChatMessages([]);
        setReactions([]);
        setActiveVibePill(null);
        setSleeveStickers([]);
        setAudioError(null);
        setAudioPlaybackBlocked(false);
        setYouTubePlaybackBlocked(false);
        setSharingTrackId(null);
        playbackRevisionRef.current = 0;
        lastReceivedRevisionRef.current = 0;
        lastReceivedTimestampRef.current = 0;
        playbackSeqRef.current = 0;
        lastAppliedSeqRef.current = 0;
        inFlightSeekRef.current = null;
        seenEventIdsRef.current.clear();
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
          audioRef.current.load();
        }
        try { ytPlayerRef.current?.pauseVideo?.(); } catch (e) {}
        localFilesRef.current.clear();
        objectUrlsRef.current.forEach((url) => {
          try { URL.revokeObjectURL(url); } catch (e) {}
        });
        objectUrlsRef.current.clear();
      }

      const timeoutId = setTimeout(() => controller.abort(), 8000);
      try {
        const requestHeaders: Record<string, string> = {};
        if (listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000') {
          requestHeaders['x-nocturne-listener-pass'] = listenerPassRef.current;
        }
        if (isSupabaseConfigured()) {
          try {
            let { data: { session } } = await supabase.auth.getSession();
            if (!session) {
              await initAnonymousAuth();
              ({ data: { session } } = await supabase.auth.getSession());
            }
            if (session && session.access_token) requestHeaders.Authorization = 'Bearer ' + session.access_token;
          } catch (authError) {
            console.warn('[NOCTURNE Auth] Room access session unavailable:', authError);
          }
        }
        const response = await fetch(`/api/rooms/${encodeURIComponent(slugOrId)}/state`, {
          headers: requestHeaders,
          signal: controller.signal,
        });
        if (requestId !== roomLoadRequestRef.current) return;
        if (response.status === 410) {
          setRoomLoadState('ended');
          clearLastVisitedRoom();
          return;
        }
        if (response.status === 404) {
          setRoomLoadState('not-found');
          clearLastVisitedRoom();
          return;
        }
        if (!response.ok) throw new Error(`Room request failed (${response.status}).`);
        const data = await response.json();
        if (requestId !== roomLoadRequestRef.current) return;
        if (data?.status === 'closed') {
          setRoomLoadState('ended');
          clearLastVisitedRoom();
          return;
        }
        if (!data?.room?.id || !Array.isArray(data.queue) || !data.playback) {
          throw new Error('The room response was incomplete.');
        }

        const remoteNonLocalQueue = data.queue.filter((track: Track) => !isBrowserLocalTrack(track));
        const nextQueue =
          isAlreadyActive && remoteNonLocalQueue.length === 0 && queueRef.current.length > 0
            ? queueRef.current
            : remoteNonLocalQueue;
        const pendingTrack =
          pendingTrackTransitionRef.current && Date.now() < pendingTrackTransitionRef.current.expiresAt
            ? pendingTrackTransitionRef.current
            : null;
        const targetTrackId = pendingTrack?.trackId || data.playback.currentTrackId;
        const targetYtId = pendingTrack?.youtubeId;
        const nextIndex = nextQueue.findIndex((track: Track) =>
          matchesTrackIdentity(track, targetTrackId, targetYtId)
        );
        setCurrentRoom(data.room as Room);
        currentRoomRef.current = data.room as Room;
        setQueue(nextQueue);
        queueRef.current = nextQueue;
        const selectedIndex = nextIndex >= 0 ? nextIndex : 0;
        setCurrentTrackIndex(selectedIndex);
        currentTrackIndexRef.current = selectedIndex;
        currentTrackRef.current = nextQueue[selectedIndex] || null;
        const pendingPlay =
          pendingPlayStateRef.current && Date.now() < pendingPlayStateRef.current.expiresAt
            ? pendingPlayStateRef.current
            : null;
        const isPlayingNow = pendingPlay
          ? Boolean(pendingPlay.target && nextQueue.length > 0)
          : Boolean(data.playback.isPlaying && nextQueue.length > 0);
        setIsPlaying(isPlayingNow);
        isPlayingRef.current = isPlayingNow;

        let initialProgress = nextIndex >= 0 && Number.isFinite(data.playback.progressSeconds) ? Math.max(0, data.playback.progressSeconds) : 0;
        const initialRate = typeof data.playback.playbackRate === 'number' && [0.5, 0.75, 1, 1.25, 1.5, 2].includes(data.playback.playbackRate)
          ? data.playback.playbackRate
          : 1;
        playbackRateRef.current = initialRate;
        setPlaybackRateState(initialRate);
        const lastTimestamp = data.playback.lastUpdatedTimestamp || (data.playback.updatedAt ? new Date(data.playback.updatedAt).getTime() : 0);
        if (isPlayingNow && lastTimestamp > 0) {
          const elapsed = Math.max(0, (Date.now() - lastTimestamp) / 1000);
          initialProgress = initialProgress + elapsed * initialRate;
        }
        setProgressSeconds(Math.floor(initialProgress));
        progressSecondsRef.current = initialProgress;
        if (!isAlreadyActive && isYouTubeActiveRef.current && ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
          try {
            ytPlayerRef.current.seekTo(initialProgress, true);
          } catch (e) {}
        }
        const initialRevision = typeof data.playback.revision === 'number' ? data.playback.revision : 0;
        playbackRevisionRef.current = initialRevision;
        lastReceivedRevisionRef.current = initialRevision;
        lastReceivedTimestampRef.current = data.playback.updatedAt ? new Date(data.playback.updatedAt).getTime() : Date.now();
        const loadedAnchor: PlaybackTimelineAnchor = {
          anchorPosition: initialProgress,
          anchorTimestamp: Date.now(),
          isPlaying: isPlayingNow,
          playbackRate: initialRate,
          seq: 0,
        };
        playbackAnchorRef.current = loadedAnchor;
        setPlaybackAnchor(loadedAnchor);
        const loadedParticipants = Array.isArray(data.participants) ? data.participants.map((p: any) => {
          const candidateIds = [p.id, p.userId, p.authUid, p.clientId].filter(Boolean) as string[];
          const isHostMember = Boolean(
            p.isHost || p.role === 'host' || (data.room?.host?.id && candidateIds.includes(data.room.host.id))
          );
          let resolvedRole: UserProfile['role'] = isHostMember
            ? 'host'
            : p.role === 'cohost' || p.role === 'admin'
              ? p.role
              : 'listener';
          if (!isHostMember) {
            if (resolvedRole === 'cohost' || resolvedRole === 'admin') {
              candidateIds.forEach((cid) => promotedRolesRef.current.set(cid, resolvedRole as 'cohost' | 'admin'));
            } else {
              for (const cid of candidateIds) {
                const sticky = promotedRolesRef.current.get(cid);
                if (sticky) {
                  resolvedRole = sticky;
                  break;
                }
              }
            }
          }
          return {
            id: p.id,
            name: p.name,
            role: resolvedRole,
            isListening: true,
            joinedAt: p.joinedAt || 'Just now',
            avatar: p.avatar,
          };
        }) : [];
        setMembers(loadedParticipants);
        setSessionNameMap((prev) => {
          const next = { ...prev };
          for (const p of loadedParticipants) {
            if (p.id && p.name) next[p.id] = p.name;
          }
          if (data.room?.host?.id && data.room?.host?.name) {
            next[data.room.host.id] = data.room.host.name;
          }
          return next;
        });
        if (typeof data.firstJoinedAt === 'string') {
          const parsedFirst = new Date(data.firstJoinedAt).getTime();
          if (Number.isFinite(parsedFirst)) {
            currentUserFirstJoinedAtRef.current = parsedFirst;
          }
        } else if (currentUserFirstJoinedAtRef.current === null) {
          currentUserFirstJoinedAtRef.current = Date.now();
        }
        setChatMessages((prev) =>
          mergeAndSortChatMessages(
            Array.isArray(data.chatMessages) ? data.chatMessages : [],
            isAlreadyActive ? prev : []
          )
        );

        // Ensure every guest listener upserts their room_memberships row immediately on room join
        if (isSupabaseConfigured() && authUidRef.current && data.room?.id) {
          const uid = authUidRef.current;
          const isJoiningAsHost = data.room.host?.id === uid;
          if (isJoiningAsHost) {
            deactivateOrphanedHostRooms(data.room.id);
          }
          Promise.resolve(
            supabase.rpc('touch_room_membership', {
              p_room_id: data.room.id,
              p_user_id: uid,
              p_display_name: clientNameRef.current || 'Anonymous Listener',
              p_role: isJoiningAsHost ? 'host' : 'listener',
              p_is_active: true,
            })
          ).catch(() => {});
        }
        setRooms((prev) => prev.some((room) => room.id === data.room.id) ? prev : [...prev, data.room]);
        if (data.playback.sourceType === 'shared-audio' && Number.isFinite(data.playback.progressSeconds)) {
          pendingSharedSeekRef.current = Math.max(0, data.playback.progressSeconds);
        }
        setRoomLoadState('ready');
        suppressPlaybackBroadcastRef.current = false;
        if (data.room?.id && data.room?.slug && data.room?.title) {
          const visited = {
            id: data.room.id,
            slug: data.room.slug,
            title: data.room.title,
            artworkUrl: data.room.artworkUrl || null,
          };
          setLastVisitedRoom(visited);
          try {
            sessionStorage.setItem('nocturne_last_room', JSON.stringify(visited));
          } catch (e) {}
        }
      } catch (error) {
        if (requestId !== roomLoadRequestRef.current) return;
        console.error('Unable to load listening room:', error);
        if (isAlreadyActive && currentRoomRef.current?.id) {
          setRoomLoadState('ready');
        } else {
          setRoomLoadState('error');
        }
      } finally {
        clearTimeout(timeoutId);
        if (requestId === roomLoadRequestRef.current) {
          roomLoadAbortRef.current = null;
          inFlightRoomLoadSlugRef.current = null;
        }
      }
    },
    []
  );

  const switchRoom = (roomId: string) => {
    resolveAndSetRoom(roomId);
  };

  const createRoomInternal = async (data: Partial<Room>): Promise<Room> => {
    const rawTitle = data.title?.trim() || 'Untitled Room';
    const slug =
      rawTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || `lounge-${Date.now()}`;

    const artworkCycle: Array<'noc-01' | 'noc-02' | 'noc-03'> = ['noc-01', 'noc-02', 'noc-03'];
    const chosenArtwork = data.artworkId || artworkCycle[rooms.length % artworkCycle.length];
    const accentPalette: Record<'noc-01' | 'noc-02' | 'noc-03', string> = {
      'noc-01': '#A0B7A8',
      'noc-02': '#E8E4D9',
      'noc-03': '#A65D45',
    };

    const hostUser: UserProfile = {
      id: clientId,
      name: clientName,
      role: 'host',
      isListening: true,
      joinedAt: 'Just now',
    };

    // Generate a cryptographically random recovery token and store it only in this tab.
    let recoveryKeyHash: string | null = null;
    try {
      if (typeof window !== 'undefined' && window.crypto?.getRandomValues && window.crypto?.subtle) {
        const randomBytes = window.crypto.getRandomValues(new Uint8Array(32));
        const recoveryKey = 'noc-key-' + Array.from(randomBytes).map((byte) => byte.toString(16).padStart(2, '0')).join('');
        sessionStorage.setItem('nocturne_recovery_' + slug, recoveryKey);
        const encoder = new TextEncoder();
        const dataBuf = encoder.encode(recoveryKey);
        const hashBuf = await window.crypto.subtle.digest('SHA-256', dataBuf);
        recoveryKeyHash = Array.from(new Uint8Array(hashBuf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      }
    } catch (e) {}

    const activePass = listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000'
      ? listenerPassRef.current
      : getOrCreateListenerPass();

    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-nocturne-client-id': clientId,
      'x-nocturne-listener-pass': activePass,
    };
    if (isSupabaseConfigured()) {
      try {
        let { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          await initAnonymousAuth();
          ({ data: { session } } = await supabase.auth.getSession());
        }
        if (session?.access_token) {
          reqHeaders['Authorization'] = `Bearer ${session.access_token}`;
        }
      } catch (e) {}
    }

    const requestedRoom: Room = {
      id: `room-${slug}`,
      slug,
      title: rawTitle,
      vibeTag: data.vibeTag?.trim() || 'Ambient & Modular',
      mood: data.mood?.trim() || data.vibeTag?.trim() || undefined,
      description: data.description?.trim() || 'Curated intimate listening session on NOCTURNE.',
      host: hostUser,
      listenerCount: 0,
      isPrivate: typeof data.isPublic === 'boolean' ? !data.isPublic : Boolean(data.isPrivate),
      isPublic: typeof data.isPublic === 'boolean' ? data.isPublic : !Boolean(data.isPrivate),
      mode: data.mode || 'collaborative',
      currentTrackId: queue[0]?.id || '',
      artworkId: chosenArtwork,
      ambientColor: accentPalette[chosenArtwork],
      accentColor: accentPalette[chosenArtwork],
    };

    const response = await fetch('/api/rooms', {
      method: 'POST',
      headers: reqHeaders,
      body: JSON.stringify({
        slug: requestedRoom.slug,
        name: requestedRoom.title,
        description: requestedRoom.description,
        vibeTag: requestedRoom.vibeTag,
        mood: requestedRoom.mood,
        mode: requestedRoom.mode,
        artworkId: requestedRoom.artworkId,
        isPrivate: requestedRoom.isPrivate,
        isPublic: requestedRoom.isPublic,
        listenerPass: activePass,
        host: hostUser,
        recoveryKeyHash,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.room) {
      const errorMessage =
        response.status === 494
          ? 'Session cookie header was too large and has been cleaned up. Please try launching again.'
          : result.error || 'Could not create this room. Check your connection and try again.';
      throw new Error(errorMessage);
    }
    const newRoom = result.room as Room;
    cleanupPreviousRoomBeforeSwitch(newRoom.id);
    deactivateOrphanedHostRooms(newRoom.id);

    // Immediately register ownership of newly created rooms in My Rooms (removable anytime via Unsave/Remove).
    const isCuratedCreate = STARTER_TAPES.some(
      (t) =>
        t.id === newRoom.slug ||
        t.title.trim().toLowerCase() === (newRoom.title || '').trim().toLowerCase()
    );
    if (!isCuratedCreate) {
      const nextSaved = upsertSavedRoom({
        id: newRoom.id,
        slug: newRoom.slug,
        title: newRoom.title,
        mood: newRoom.mood || newRoom.vibeTag,
        vibeTag: newRoom.vibeTag,
        isPublic: newRoom.isPublic !== false && !newRoom.isPrivate,
        trackCount: 0,
        updatedAt: newRoom.updatedAt || new Date().toISOString(),
        coverUrl: newRoom.artworkUrl,
        isOwned: true,
        createdByMe: true,
        hostId: hostUser.id,
        hostName: hostUser.name,
        isCurated: false,
      });
      setSavedRooms(nextSaved);
    }

    setRooms((prev) => {
      const filtered = prev.filter((r) => r.slug !== newRoom.slug);
      const shouldListPublic = newRoom.isPublic !== false && !newRoom.isPrivate;
      const updated = shouldListPublic ? [...filtered, newRoom] : filtered;
      if (typeof window !== 'undefined') {
        try {
          const customOnly = updated.filter((r) => !FEATURED_ROOMS.some((fr) => fr.slug === r.slug));
          sessionStorage.setItem('nocturne_custom_rooms', JSON.stringify(customOnly));
        } catch {
          // ignore
        }
      }
      return updated;
    });

    setCurrentRoom(newRoom);
    currentRoomRef.current = newRoom;
    currentUserFirstJoinedAtRef.current = Date.now();
    setLinkedPlaylistId(null);
    linkedPlaylistIdRef.current = null;
    setRoomLoadState('ready');
    suppressPlaybackBroadcastRef.current = false;
    setQueue([]);
    queueRef.current = [];
    currentTrackRef.current = null;
    setCurrentTrackIndex(0);
    currentTrackIndexRef.current = 0;
    setIsPlaying(false);
    isPlayingRef.current = false;
    setIsPlaybackAdvancing(false);
    setPlaybackStatus('idle');
    setIsQueueFinished(false);
    isQueueFinishedRef.current = false;
    pendingPlayStateRef.current = null;
    pendingTrackTransitionRef.current = null;
    pendingImportedTrackIdsRef.current.clear();
    isImportingPlaylistRef.current = false;
    lastEndAdvanceRef.current = null;
    queueMutationVersionRef.current += 1;
    previousPresenceUsersRef.current = null;
    setPhysicalDuration(null);
    const visited = {
      id: newRoom.id,
      slug: newRoom.slug,
      title: newRoom.title,
      artworkUrl: newRoom.artworkUrl || null,
    };
    setLastVisitedRoom(visited);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem('nocturne_last_room', JSON.stringify(visited));
      } catch {}
    }
    setProgressSeconds(0);
    progressSecondsRef.current = 0;
    return newRoom;
  };

  const createRoom = async (data: Partial<Room>): Promise<Room> => {
    if (isCreatingRoomRef.current) {
      return (
        inFlightCreateRoomPromiseRef.current ??
        Promise.reject(new Error('Room launch already in progress.'))
      );
    }
    armRoomCreationLock();
    const promise = createRoomInternal(data);
    inFlightCreateRoomPromiseRef.current = promise;
    try {
      return await promise;
    } catch (error) {
      releaseRoomCreationLock();
      throw error;
    }
  };

  const launchStarterTape = async (tape: StarterTape): Promise<Room> => {
    // If an active live room with this title or slug already exists, return it immediately
    const existing = rooms.find(
      (r) =>
        !r.isFeatured &&
        r.id &&
        (r.title.trim().toLowerCase() === tape.title.trim().toLowerCase() ||
          r.slug.trim().toLowerCase() === tape.id.trim().toLowerCase())
    );
    if (existing && existing.slug) {
      return existing;
    }

    if (isCreatingRoomRef.current) {
      return (
        inFlightCreateRoomPromiseRef.current ??
        Promise.reject(new Error('Room launch already in progress.'))
      );
    }

    armRoomCreationLock();
    const promise = (async (): Promise<Room> => {
      const artworkId =
        tape.mood === 'Party' || tape.mood === 'English'
          ? 'noc-03'
          : tape.mood === 'Romantic'
            ? 'noc-01'
            : 'noc-02';
      const newRoom = await createRoomInternal({
        title: tape.title,
        vibeTag: tape.mood,
        description: tape.subtitle,
        artworkId,
      });
      newRoom.isCurated = true;
      setCurrentRoom((prev) => (prev.id === newRoom.id ? { ...prev, isCurated: true } : prev));
      if (currentRoomRef.current.id === newRoom.id) {
        currentRoomRef.current = { ...currentRoomRef.current, isCurated: true };
      }

      // Dynamically sample and shuffle 12 tracks from the mood vault (~45-60 mins)
      const sampledTracks = sampleFreshRoomQueue(tape.id || tape.mood, 12);
      if (sampledTracks.length > 0) {
        void (async () => {
          for (const track of sampledTracks) {
            try {
              await addTrackToQueue({
                title: track.title,
                artist: track.artist,
                youtubeId: track.youtubeId,
                durationSeconds: track.durationSeconds,
                albumArt: track.thumbnailUrl,
                artworkId,
                sourceType: 'youtube',
              });
            } catch (e) {
              console.warn('[NOCTURNE] Failed to seed starter track:', e);
            }
          }
        })();
      }

      return newRoom;
    })();

    inFlightCreateRoomPromiseRef.current = promise;
    try {
      return await promise;
    } catch (error) {
      releaseRoomCreationLock();
      throw error;
    }
  };

  const endRoom = useCallback(async (): Promise<boolean> => {
    const room = currentRoomRef.current;
    if (!room || !room.id || room.isFeatured) return false;
    const activeUserId = authUidRef.current || clientId;
    const isHost = Boolean(
      room.host?.id &&
        (room.host.id === activeUserId ||
          (room.listenerPass &&
            listenerPassRef.current !== 'NCT-0000-0000' &&
            room.listenerPass === listenerPassRef.current))
    );
    if (!isHost) return false;
    hostControlActionsRef.current.exitFullscreen?.();

    const roomIsSaved = savedRooms.some(
      (entry) => entry.slug === room.slug || entry.id === room.id
    );

    // If room is Saved, refresh its snapshot track count & artwork before clearing local queue
    if (roomIsSaved) {
      const isCuratedMix = Boolean(
        room.isCurated ||
          STARTER_TAPES.some(
            (t) =>
              t.id === room.slug ||
              t.title.trim().toLowerCase() === (room.title || '').trim().toLowerCase()
          )
      );
      const isCreatedByMe = !isCuratedMix && Boolean(room.host?.id === activeUserId);
      const snapshotList = upsertSavedRoom({
        id: room.id,
        slug: room.slug,
        title: room.title,
        mood: room.mood || room.vibeTag,
        vibeTag: room.vibeTag,
        isPublic: room.isPublic !== false && !room.isPrivate,
        trackCount: queueRef.current.length,
        updatedAt: new Date().toISOString(),
        coverUrl: queueRef.current[0]?.albumArt || room.artworkUrl,
        isOwned: isCreatedByMe,
        createdByMe: isCreatedByMe,
        hostId: room.host?.id,
        hostName: isCuratedMix ? 'Nocturne Curated' : room.host?.name,
        isCurated: isCuratedMix,
      });
      setSavedRooms(snapshotList);
    }

    // 1. Broadcast room_ended event to peers
    if (realtimeChannelRef.current) {
      try {
        await realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'room_ended',
          payload: { roomId: room.id, senderId: activeUserId },
        });
      } catch (e) {}
    }

    // 2. Mark room dormant (is_active = false) instead of hard-deleting so Saved Rooms remain relaunchable
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000') {
        headers['x-nocturne-listener-pass'] = listenerPassRef.current;
      }
      if (isSupabaseConfigured()) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          headers['Authorization'] = `Bearer ${session.access_token}`;
        }
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 1500) : null;
      try {
        await fetch(`/api/rooms/${encodeURIComponent(room.id)}/end`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ isSaved: roomIsSaved }),
          keepalive: true,
          signal: controller?.signal,
        });
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (e) {}

    // 3. Remove from live All Rooms list while keeping Saved Rooms intact
    setRooms((prev) => prev.filter((r) => r.id !== room.id && r.slug !== room.slug));

    // 4. Stop local playback and fully clear room-scoped state
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    try { ytPlayerRef.current?.pauseVideo?.(); } catch (e) {}
    setIsPlaying(false);
    isPlayingRef.current = false;
    setIsPlaybackAdvancing(false);
    setPlaybackStatus('idle');
    setProgressSeconds(0);
    progressSecondsRef.current = 0;
    setPhysicalDuration(null);
    setQueue([]);
    queueRef.current = [];
    setCurrentTrackIndex(-1);
    currentTrackIndexRef.current = -1;
    setCurrentRoom(EMPTY_ROOM);
    currentRoomRef.current = EMPTY_ROOM;
    setLinkedPlaylistId(null);
    linkedPlaylistIdRef.current = null;
    setLastImportedPlaylistName(null);
    lastImportedPlaylistNameRef.current = null;
    setMembers([]);
    promotedRolesRef.current.clear();
    pendingImportedTrackIdsRef.current.clear();
    isImportingPlaylistRef.current = false;
    lastEndAdvanceRef.current = null;
    queueMutationVersionRef.current += 1;
    if (deltaDebounceTimerRef.current) {
      clearTimeout(deltaDebounceTimerRef.current);
      deltaDebounceTimerRef.current = null;
    }
    pendingDeltaTargetRef.current = null;
    setChatMessages([]);
    setRoomLoadState('ended');
    clearLastVisitedRoom();
    return true;
  }, [clientId, savedRooms]);

  const promoteToHost = useCallback(
    async (targetUserId: string, targetUserName?: string): Promise<{ success: boolean; error?: string }> => {
      const room = currentRoomRef.current;
      if (!room || !room.id) {
        return { success: false, error: 'No active room' };
      }
      const effectiveMyId = authUidRef.current || clientId;
      const callerIsHost = room.host?.id === effectiveMyId || (Boolean(clientId) && room.host?.id === clientId);

      if (!callerIsHost) {
        return { success: false, error: 'Only the current room host can promote someone else.' };
      }

      if (targetUserId === room.host?.id) {
        return { success: false, error: 'User is already the room host.' };
      }

      try {
        const requestHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (isSupabaseConfigured()) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            requestHeaders.Authorization = `Bearer ${session.access_token}`;
          }
        } else {
          requestHeaders['x-user-id'] = effectiveMyId;
        }

        const targetRoomSlug = room.slug || room.id;
        const res = await fetch(`/api/rooms/${encodeURIComponent(targetRoomSlug)}/promote`, {
          method: 'POST',
          headers: requestHeaders,
          body: JSON.stringify({
            requesterId: effectiveMyId,
            targetUserId,
            targetUserName,
            action: 'transfer',
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.success) {
          return { success: false, error: data.error || 'Failed to promote host' };
        }

        const newHostName = data.newHostName || targetUserName || 'Listener';

        // Broadcast to all peers in the room
        if (realtimeChannelRef.current) {
          try {
            await realtimeChannelRef.current.send({
              type: 'broadcast',
              event: 'host_promoted',
              payload: {
                newHostId: targetUserId,
                newHostName,
                senderId: effectiveMyId,
              },
            });
          } catch (e) {}
        }

        // Update local state immediately
        setCurrentRoom((prev) => ({
          ...prev,
          host: {
            ...prev.host,
            id: targetUserId,
            name: newHostName,
            role: 'host',
          },
        }));
        currentRoomRef.current = {
          ...currentRoomRef.current,
          host: {
            ...currentRoomRef.current.host,
            id: targetUserId,
            name: newHostName,
            role: 'host',
          },
        };

        setMembers((prev) =>
          prev.map((m) => {
            if (m.id === targetUserId) return { ...m, role: 'host' };
            if (m.id === effectiveMyId || m.role === 'host') return { ...m, role: 'listener' };
            return m;
          })
        );

        const sysMsg: ChatMessage = {
          id: `msg-${Date.now()}`,
          user: {
            id: targetUserId,
            name: 'NOCTURNE',
            role: 'host',
            isListening: true,
            joinedAt: '',
          },
          text: `${newHostName} is now the host`,
          timestamp: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          isSystem: true,
        };
        setChatMessages((prev) => mergeAndSortChatMessages(prev, [sysMsg]));

        return { success: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Network error while promoting host' };
      }
    },
    [clientId, clientName]
  );

  const promoteToAdmin = useCallback(
    async (
      targetUserId: string,
      targetUserName?: string,
      demote = false
    ): Promise<{ success: boolean; error?: string; role?: string }> => {
      const room = currentRoomRef.current;
      if (!room || !room.id) {
        return { success: false, error: 'No active room' };
      }
      const effectiveMyId = authUidRef.current || clientId;
      const callerIsHost =
        room.host?.id === effectiveMyId ||
        (Boolean(clientId) && room.host?.id === clientId) ||
        Boolean(
          room.listenerPass &&
            listenerPassRef.current !== 'NCT-0000-0000' &&
            room.listenerPass === listenerPassRef.current
        );

      if (!callerIsHost) {
        return { success: false, error: 'Only the room host can manage admin roles.' };
      }

      if (targetUserId === room.host?.id) {
        return { success: false, error: 'Room host already has full permissions.' };
      }

      try {
        const requestHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (isSupabaseConfigured()) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            requestHeaders.Authorization = `Bearer ${session.access_token}`;
          }
        } else {
          requestHeaders['x-user-id'] = effectiveMyId;
        }

        const targetRoomSlug = room.slug || room.id;
        const res = await fetch(`/api/rooms/${encodeURIComponent(targetRoomSlug)}/promote`, {
          method: 'POST',
          headers: requestHeaders,
          body: JSON.stringify({
            requesterId: effectiveMyId,
            targetUserId,
            targetUserName,
            action: demote ? 'demote' : 'admin',
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          return { success: false, error: data.error || 'Failed to update admin role' };
        }

        const nextRole: 'cohost' | 'listener' = data.role === 'cohost' ? 'cohost' : 'listener';
        const resolvedName = data.targetUserName || targetUserName || 'Listener';

        if (realtimeChannelRef.current) {
          try {
            await realtimeChannelRef.current.send({
              type: 'broadcast',
              event: 'member_role_updated',
              payload: {
                targetUserId,
                targetUserName: resolvedName,
                role: nextRole,
                senderId: effectiveMyId,
              },
            });
          } catch {}
        }

        if (nextRole === 'cohost') {
          promotedRolesRef.current.set(targetUserId, 'cohost');
        } else {
          promotedRolesRef.current.delete(targetUserId);
        }

        setMembers((prev) => {
          const updated = prev.map((m) => (m.id === targetUserId ? { ...m, role: nextRole } : m));
          membersRef.current = updated;
          return updated;
        });

        const sysMsg: ChatMessage = {
          id: `msg-${Date.now()}`,
          user: {
            id: targetUserId,
            name: 'NOCTURNE',
            role: 'host',
            isListening: true,
            joinedAt: '',
          },
          text:
            nextRole === 'cohost'
              ? `${resolvedName} was promoted to Admin`
              : `${resolvedName} is now a Listener`,
          timestamp: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          isSystem: true,
        };
        setChatMessages((prev) => mergeAndSortChatMessages(prev, [sysMsg]));

        return { success: true, role: nextRole };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Network error while updating role' };
      }
    },
    [clientId, clientName]
  );

  const updateClientName = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setClientName(trimmed);
    clientNameRef.current = trimmed;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('nocturne_client_name', trimmed);
        sessionStorage.setItem('nocturne_client_name', trimmed);
      } catch (e) {}
    }

    const effectiveUid = authUidRef.current || clientId;
    const matchingIds = new Set([effectiveUid, clientId].filter(Boolean));

    // 1. Update live sessionNameMap and propagate instantaneously to members, host, chat, and queue
    setSessionNameMap((prev) => {
      const next = { ...prev };
      matchingIds.forEach((id) => {
        next[id] = trimmed;
      });
      return next;
    });
    setMembers((prev) => prev.map((m) => (matchingIds.has(m.id) ? { ...m, name: trimmed } : m)));
    setCurrentRoom((prev) =>
      prev.host?.id && matchingIds.has(prev.host.id)
        ? { ...prev, host: { ...prev.host, name: trimmed } }
        : prev
    );
    if (currentRoomRef.current?.host?.id && matchingIds.has(currentRoomRef.current.host.id)) {
      currentRoomRef.current = {
        ...currentRoomRef.current,
        host: { ...currentRoomRef.current.host, name: trimmed },
      };
    }
    setChatMessages((prev) =>
      prev.map((m) =>
        m.user?.id && matchingIds.has(m.user.id) && !m.isSystem
          ? { ...m, user: { ...m.user, name: trimmed } }
          : m
      )
    );
    setQueue((prev) =>
      prev.map((t) =>
        t.addedBy?.id && matchingIds.has(t.addedBy.id)
          ? { ...t, addedBy: { ...t.addedBy, name: trimmed } }
          : t
      )
    );

    const room = currentRoomRef.current;
    if (!room?.id) return;

    // 2. Re-track Realtime Presence & broadcast live rename to room peers
    if (realtimeChannelRef.current) {
      const isRoomHost = Boolean(room.host?.id && matchingIds.has(room.host.id));
      try {
        Promise.resolve(
          realtimeChannelRef.current.track({
            userId: effectiveUid,
            name: trimmed,
            role: isRoomHost ? 'host' : 'listener',
            isListening: true,
            joinedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            avatar: undefined,
          })
        ).catch(() => {});
        Promise.resolve(
          realtimeChannelRef.current.send({
            type: 'broadcast',
            event: 'member_renamed',
            payload: {
              userId: effectiveUid,
              displayName: trimmed,
              senderId: effectiveUid,
            },
          })
        ).catch(() => {});
      } catch (e) {}
    }

    // 3. Persist rename to database (room_memberships, chat_messages, tracks, rooms)
    const roomSlug = room.slug || room.id;
    (async () => {
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (isSupabaseConfigured()) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            headers.Authorization = `Bearer ${session.access_token}`;
          }
        }
        await fetch(`/api/rooms/${encodeURIComponent(roomSlug)}/rename`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ displayName: trimmed, userId: effectiveUid }),
        });
      } catch (e) {}
    })();
  }, [clientId]);

  // Prune expired remote typing indicators every 900ms
  useEffect(() => {
    if (typingUsersState.length === 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setTypingUsersState((prev) => prev.filter((u) => u.expiresAt > now));
    }, 900);
    return () => clearInterval(timer);
  }, [typingUsersState.length]);

  // Clear typing users when switching rooms
  useEffect(() => {
    setTypingUsersState([]);
  }, [currentRoom?.id]);

  const notifyTyping = useCallback((isTyping = true) => {
    if (!currentRoomRef.current?.id) return;
    const now = Date.now();
    if (isTyping) {
      if (now - lastTypingSentAtRef.current < 1500) return;
      lastTypingSentAtRef.current = now;
    } else {
      lastTypingSentAtRef.current = 0;
    }

    const activeUid = authUidRef.current || clientId;
    if (realtimeChannelRef.current) {
      realtimeChannelRef.current
        .send({
          type: 'broadcast',
          event: 'typing',
          payload: {
            type: 'typing',
            senderId: activeUid,
            clientId,
            name: clientNameRef.current || clientName,
            active: isTyping,
          },
        })
        .catch(() => {});
    }
  }, [clientId, clientName]);

  const typingUsers = useMemo(
    () =>
      typingUsersState
        .filter((u) => u.clientId !== clientId)
        .map(({ clientId: id, name }) => ({ clientId: id, name })),
    [typingUsersState, clientId]
  );

  // Mobile Lock-Screen & Headset Controls via navigator.mediaSession
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const mediaSession = navigator.mediaSession;
    const track = currentTrack;
    const room = currentRoom;
    const controlAllowed = Boolean(
      canControlPlayback ||
      (room?.host?.id &&
        (room.host.id === (authUidRef.current || clientId) ||
          (room.listenerPass &&
            listenerPass !== 'NCT-0000-0000' &&
            room.listenerPass === listenerPass)))
    );

    if (!room?.id || !track) {
      try {
        mediaSession.playbackState = 'none';
        mediaSession.metadata = null;
        mediaSession.setActionHandler('play', null);
        mediaSession.setActionHandler('pause', null);
        mediaSession.setActionHandler('seekbackward', null);
        mediaSession.setActionHandler('seekforward', null);
        mediaSession.setActionHandler('previoustrack', null);
        mediaSession.setActionHandler('nexttrack', null);
      } catch {}
      return;
    }

    try {
      const thumbHq = track.youtubeId
        ? `https://i.ytimg.com/vi/${track.youtubeId}/hqdefault.jpg`
        : track.albumArt || '/artwork/noc-01.svg';
      const thumbMq = track.youtubeId
        ? `https://i.ytimg.com/vi/${track.youtubeId}/mqdefault.jpg`
        : thumbHq;

      if (typeof MediaMetadata !== 'undefined') {
        mediaSession.metadata = new MediaMetadata({
          title: track.title || 'NOCTURNE Track',
          artist:
            track.artist ||
            (track.addedBy?.name ? `Added by ${track.addedBy.name}` : 'NOCTURNE Selection'),
          album: 'NOCTURNE',
          artwork: thumbHq
            ? [
                { src: thumbMq, sizes: '320x180', type: 'image/jpeg' },
                { src: thumbHq, sizes: '480x360', type: 'image/jpeg' },
                { src: thumbHq, sizes: '512x512', type: 'image/jpeg' },
              ]
            : [],
        });
      }
      mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {}

    const safeSetHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        mediaSession.setActionHandler(action, handler);
      } catch {}
    };

    safeSetHandler('play', () => {
      if (controlAllowed) {
        if (!isPlayingRef.current) togglePlay(true);
      } else {
        try { ytPlayerRef.current?.playVideo?.(); } catch {}
        try { void audioRef.current?.play?.(); } catch {}
      }
    });

    safeSetHandler('pause', () => {
      if (controlAllowed) {
        if (isPlayingRef.current) togglePlay(true);
      } else {
        try { ytPlayerRef.current?.pauseVideo?.(); } catch {}
        try { audioRef.current?.pause?.(); } catch {}
      }
    });

    safeSetHandler(
      'seekbackward',
      controlAllowed
        ? (details) => {
            const offset =
              typeof details?.seekOffset === 'number' && details.seekOffset > 0 ? details.seekOffset : 10;
            seekByDelta(-offset);
          }
        : null
    );
    safeSetHandler(
      'seekforward',
      controlAllowed
        ? (details) => {
            const offset =
              typeof details?.seekOffset === 'number' && details.seekOffset > 0 ? details.seekOffset : 10;
            seekByDelta(offset);
          }
        : null
    );
    safeSetHandler('previoustrack', controlAllowed ? () => previousTrack(true) : null);
    safeSetHandler('nexttrack', controlAllowed ? () => skipTrack(true) : null);

    return () => {
      safeSetHandler('play', null);
      safeSetHandler('pause', null);
      safeSetHandler('seekbackward', null);
      safeSetHandler('seekforward', null);
      safeSetHandler('previoustrack', null);
      safeSetHandler('nexttrack', null);
    };
  }, [
    currentRoom?.id,
    currentRoom?.title,
    currentRoom?.host?.id,
    currentRoom?.host?.name,
    currentRoom?.listenerPass,
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.artist,
    currentTrack?.youtubeId,
    currentTrack?.albumArt,
    isPlaying,
    clientId,
    clientName,
    listenerPass,
  ]);

  const leaveRoom = useCallback(async (): Promise<void> => {
    const room = currentRoomRef.current;
    // Suppress playback broadcasts and clear room/playing refs BEFORE pausing local players
    // so leaving the room never broadcasts a PAUSE to remaining listeners.
    suppressPlaybackBroadcastRef.current = true;
    hostControlActionsRef.current.exitFullscreen?.();
    if (hostAbsenceTimerRef.current) {
      clearTimeout(hostAbsenceTimerRef.current);
      hostAbsenceTimerRef.current = null;
    }
    setIsPlaying(false);
    isPlayingRef.current = false;
    setIsPlaybackAdvancing(false);
    setPlaybackStatus('idle');
    setCurrentRoom(EMPTY_ROOM);
    currentRoomRef.current = EMPTY_ROOM;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
    }
    try { ytPlayerRef.current?.pauseVideo?.(); } catch (e) {}
    setProgressSeconds(0);
    progressSecondsRef.current = 0;
    setPhysicalDuration(null);
    setQueue([]);
    queueRef.current = [];
    setCurrentTrackIndex(-1);
    currentTrackIndexRef.current = -1;
    setLinkedPlaylistId(null);
    linkedPlaylistIdRef.current = null;
    setLastImportedPlaylistName(null);
    lastImportedPlaylistNameRef.current = null;
    setMembers([]);
    promotedRolesRef.current.clear();
    pendingImportedTrackIdsRef.current.clear();
    isImportingPlaylistRef.current = false;
    lastEndAdvanceRef.current = null;
    queueMutationVersionRef.current += 1;
    if (deltaDebounceTimerRef.current) {
      clearTimeout(deltaDebounceTimerRef.current);
      deltaDebounceTimerRef.current = null;
    }
    pendingDeltaTargetRef.current = null;
    setChatMessages([]);
    setActiveVibePill(null);
    setSleeveStickers([]);
    currentUserFirstJoinedAtRef.current = null;
    setRoomLoadState('ready');
    clearLastVisitedRoom();

    const cleanupTasks: Promise<unknown>[] = [];
    const activeChannel = realtimeChannelRef.current;
    if (activeChannel) {
      realtimeChannelRef.current = null;
      cleanupTasks.push(
        Promise.resolve(activeChannel.untrack())
          .catch(() => {})
          .then(() => Promise.resolve(supabase.removeChannel(activeChannel)).catch(() => {}))
      );
    }

    if (room?.id && authUidRef.current && isSupabaseConfigured()) {
      cleanupTasks.push(
        Promise.resolve(
          supabase.rpc('leave_room_membership', {
            p_room_id: room.id,
            p_user_id: authUidRef.current,
          })
        ).catch(() => {})
      );
    }

    if (cleanupTasks.length > 0) {
      await Promise.race([
        Promise.allSettled(cleanupTasks),
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    }
  }, []);

  // Prune expired (>15m) ephemeral chat messages every 15s in real time
  useEffect(() => {
    if (!currentRoom.id) return;
    const timer = setInterval(() => {
      setChatMessages((prev) => {
        const pruned = mergeAndSortChatMessages(prev, []);
        return pruned.length === prev.length ? prev : pruned;
      });
    }, 15_000);
    return () => clearInterval(timer);
  }, [currentRoom.id, mergeAndSortChatMessages]);

  // Global Media Keyboard Controls (Space, Left/Right, Up/Down, M)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInteractive = activeEl instanceof HTMLElement && Boolean(
        activeEl.closest('input, textarea, select, button, a, [role="button"], [role="slider"], [contenteditable="true"]')
      );
      if (isInteractive) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay(true);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume(Math.min(100, volume + 5));
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume(Math.max(0, volume - 5));
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, seekTo, progressSeconds, durationSeconds, setVolume, volume, toggleMute]);

  const isHost = Boolean(
    currentRoom?.host?.id &&
    (currentRoom.host.id === (authUid || clientId) ||
      (Boolean(authUid) && currentRoom.host.id === authUid) ||
      (Boolean(clientId) && currentRoom.host.id === clientId) ||
      (currentRoom.listenerPass &&
        listenerPass !== 'NCT-0000-0000' &&
        currentRoom.listenerPass === listenerPass))
  );

  const effectiveIdentity = authUid || clientId;
  const selfParticipant = members.find(
    (m) =>
      m.id === effectiveIdentity ||
      (authUid && m.id === authUid) ||
      (clientId && m.id === clientId)
  );
  const selfStickyRole =
    (authUid ? promotedRolesRef.current.get(authUid) : undefined) ||
    (clientId ? promotedRolesRef.current.get(clientId) : undefined);
  const isAdmin = Boolean(
    !isHost &&
      ((selfParticipant && (selfParticipant.role === 'cohost' || selfParticipant.role === 'admin')) ||
        selfStickyRole === 'cohost' ||
        selfStickyRole === 'admin')
  );
  const canControlPlayback = Boolean(isHost || isAdmin);

  const getExpectedPlaybackTime = useCallback(() => {
    return computeExpectedPosition(playbackAnchorRef.current);
  }, []);

  const getAuthoritativeIsPlaying = useCallback(() => {
    return isPlayingRef.current;
  }, []);

  const isRoomSavedCheck = useCallback(
    (roomIdOrSlug?: string) => {
      const target = (roomIdOrSlug || currentRoom?.slug || currentRoom?.id || '').trim().toLowerCase();
      if (!target) return false;
      return savedRooms.some(
        (entry) => entry.slug.toLowerCase() === target || entry.id.toLowerCase() === target
      );
    },
    [savedRooms, currentRoom?.slug, currentRoom?.id]
  );

  const persistRoomSaveFlagBestEffort = useCallback(async (roomIdOrSlug: string, saved: boolean) => {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000') {
        headers['x-nocturne-listener-pass'] = listenerPassRef.current;
      }
      if (isSupabaseConfigured()) {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.access_token) {
          headers['Authorization'] = `Bearer ${session.access_token}`;
        }
      }
      await fetch(`/api/rooms/${encodeURIComponent(roomIdOrSlug)}/save`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ saved }),
      });
    } catch {
      // ignore offline save sync error
    }
  }, []);

  const unsaveRoom = useCallback(
    (roomIdOrSlug: string) => {
      if (!roomIdOrSlug) return;
      const next = removeSavedRoom(roomIdOrSlug);
      setSavedRooms(next);
      void persistRoomSaveFlagBestEffort(roomIdOrSlug, false);
    },
    [persistRoomSaveFlagBestEffort]
  );

  const toggleSaveRoom = useCallback(
    (roomArg?: Room): boolean => {
      const targetRoom = roomArg || currentRoom;
      if (!targetRoom?.slug) return false;
      const already = savedRooms.some(
        (entry) => entry.slug === targetRoom.slug || entry.id === targetRoom.id
      );
      if (already) {
        unsaveRoom(targetRoom.slug);
        return false;
      }
      const isCuratedMix = Boolean(
        targetRoom.isCurated ||
          STARTER_TAPES.some(
            (t) =>
              t.id === targetRoom.slug ||
              t.title.trim().toLowerCase() === (targetRoom.title || '').trim().toLowerCase()
          )
      );
      const currentUid = authUidRef.current || clientId;
      const isCreatedByMe =
        !isCuratedMix &&
        Boolean(
          (targetRoom.host?.id && targetRoom.host.id === currentUid) ||
            (targetRoom.ownerUserId && targetRoom.ownerUserId === currentUid) ||
            (targetRoom.listenerPass &&
              listenerPassRef.current !== 'NCT-0000-0000' &&
              targetRoom.listenerPass === listenerPassRef.current)
        );
      const next = upsertSavedRoom({
        id: targetRoom.id,
        slug: targetRoom.slug,
        title: targetRoom.title,
        mood: targetRoom.mood || targetRoom.vibeTag,
        vibeTag: targetRoom.vibeTag,
        isPublic: targetRoom.isPublic !== false && !targetRoom.isPrivate,
        trackCount: targetRoom.id === currentRoom?.id ? queue.length : (targetRoom.trackCount ?? 0),
        updatedAt: new Date().toISOString(),
        coverUrl: queue[0]?.albumArt || targetRoom.artworkUrl,
        isOwned: isCreatedByMe,
        createdByMe: isCreatedByMe,
        hostId: targetRoom.host?.id,
        hostName: isCuratedMix ? 'Nocturne Curated' : targetRoom.host?.name,
        isCurated: isCuratedMix,
      });
      setSavedRooms(next);
      void persistRoomSaveFlagBestEffort(targetRoom.id || targetRoom.slug, true);
      return true;
    },
    [
      currentRoom,
      savedRooms,
      queue,
      clientId,
      unsaveRoom,
      persistRoomSaveFlagBestEffort,
    ]
  );

  useEffect(() => {
    const roomId = currentRoom?.id || null;
    if (!roomId) {
      if (linkedPlaylistIdRef.current !== null) {
        setLinkedPlaylistId(null);
        linkedPlaylistIdRef.current = null;
      }
      return;
    }

    if (linkedPlaylistIdRef.current) {
      const stillExists = savedPlaylists.some((p) => p.id === linkedPlaylistIdRef.current);
      if (!stillExists) {
        setLinkedPlaylistId(null);
        linkedPlaylistIdRef.current = null;
      }
      return;
    }

    const roomLinked = savedPlaylists.find(
      (p) => Boolean(p.sourceRoomId) && p.sourceRoomId === roomId
    );
    if (roomLinked) {
      setLinkedPlaylistId(roomLinked.id);
      linkedPlaylistIdRef.current = roomLinked.id;
    }
  }, [currentRoom?.id, savedPlaylists]);

  const {
    fingerprint: queueFingerprint,
    linkedPlaylist,
    status: queuePlaylistStatus,
  } = useMemo(
    () =>
      deriveQueuePlaylistState({
        queue,
        savedPlaylists,
        linkedPlaylistId,
        activeRoomId: currentRoom?.id || null,
      }),
    [queue, savedPlaylists, linkedPlaylistId, currentRoom?.id]
  );

  const saveCurrentQueueAsPlaylist = useCallback(
    (
      nameArg?: string,
      sourceProviderArg?: SavedPlaylistSourceProvider,
      overrideTracks?: Track[],
      overrideRoomId?: string
    ): SavedPlaylistEntry | null => {
      const currentQ = overrideTracks && overrideTracks.length > 0 ? overrideTracks : queueRef.current;
      if (!currentQ || currentQ.length === 0) return null;
      const activeRoomId = overrideRoomId || currentRoomRef.current?.id || undefined;
      const existing = loadSavedPlaylists();
      const baseList = existing.length > 0 ? existing : savedPlaylistsRef.current;
      const currentLinked = linkedPlaylistIdRef.current
        ? baseList.find((p) => p.id === linkedPlaylistIdRef.current) || null
        : activeRoomId
        ? baseList.find((p) => p.sourceRoomId === activeRoomId) || null
        : null;
      const defaultName =
        (nameArg || '').trim() ||
        currentLinked?.name ||
        lastImportedPlaylistNameRef.current ||
        currentRoomRef.current?.title ||
        'Nocturne Mix';

      const { playlists: next, savedEntry } = saveQueueToPlaylists({
        queue: currentQ,
        existingPlaylists: baseList,
        linkedPlaylistId: linkedPlaylistIdRef.current,
        activeRoomId,
        name: defaultName,
        sourceProvider: sourceProviderArg,
      });

      if (!savedEntry) return null;
      setSavedPlaylists(next);
      savedPlaylistsRef.current = next;
      setLinkedPlaylistId(savedEntry.id);
      linkedPlaylistIdRef.current = savedEntry.id;
      return savedEntry;
    },
    []
  );

  const deleteSavedPlaylist = useCallback(
    (id: string) => {
      const next = removeSavedPlaylist(id);
      setSavedPlaylists(next);
      savedPlaylistsRef.current = next;
      if (linkedPlaylistIdRef.current === id) {
        setLinkedPlaylistId(null);
        linkedPlaylistIdRef.current = null;
      }
    },
    []
  );

  const loadSavedPlaylistIntoQueue = useCallback(
    async (id: string): Promise<number> => {
      const target = savedPlaylistsRef.current.find((p) => p.id === id);
      if (!target || !Array.isArray(target.tracks) || target.tracks.length === 0) return 0;
      const remainingSlots = Math.max(0, 250 - queueRef.current.length);
      if (remainingSlots === 0) {
        setAudioError('Room queue capacity reached (maximum 250 tracks).');
        return 0;
      }
      const batch = target.tracks.slice(0, remainingSlots).map((t) => ({
        title: t.title,
        artist: t.artist,
        youtubeId: t.youtubeId,
        durationSeconds: t.durationSeconds,
        albumArt: t.albumArt,
        artworkId: t.artworkId,
        sourceType: t.sourceType || (t.youtubeId ? 'youtube' : 'specimen'),
      }));
      setLinkedPlaylistId(target.id);
      linkedPlaylistIdRef.current = target.id;
      const added = await addTracksBatch(batch, { silent: true });
      if (added > 0) {
        await emitPlaylistImportNotice(added, target.name);
      }
      return added;
    },
    []
  );

  const launchSavedPlaylistRoom = useCallback(
    async (playlistOrId: string | SavedPlaylistEntry): Promise<Room | null> => {
      if (isCreatingRoomRef.current) return null;
      const target =
        typeof playlistOrId === 'string'
          ? savedPlaylistsRef.current.find((p) => p.id === playlistOrId)
          : playlistOrId;
      if (!target || !Array.isArray(target.tracks) || target.tracks.length === 0) return null;

      armRoomCreationLock();
      const promise = (async (): Promise<Room> => {
        const newRoom = await createRoomInternal({
          title: target.name,
          vibeTag: 'Saved Setlist',
          description: `Launched from saved setlist (${target.tracks.length} ${target.tracks.length === 1 ? 'track' : 'tracks'})`,
        });

        setLinkedPlaylistId(target.id);
        linkedPlaylistIdRef.current = target.id;

        const batch = target.tracks.slice(0, 250).map((t) => ({
          title: t.title,
          artist: t.artist,
          youtubeId: t.youtubeId,
          durationSeconds: t.durationSeconds,
          albumArt: t.albumArt,
          artworkId: t.artworkId,
          sourceType: t.sourceType || (t.youtubeId ? 'youtube' : 'specimen'),
        }));

        if (batch.length > 0) {
          await addTracksBatch(batch.slice(0, 1), { silent: true });
          if (batch.length > 1) {
            void addTracksBatch(batch.slice(1), { silent: true });
          }
        }
        return newRoom;
      })();

      inFlightCreateRoomPromiseRef.current = promise;
      try {
        return await promise;
      } catch (err) {
        releaseRoomCreationLock();
        throw err;
      }
    },
    [armRoomCreationLock, releaseRoomCreationLock]
  );

  const toggleRoomVisibility = useCallback(
    async (
      roomIdArg?: string,
      nextIsPublicArg?: boolean
    ): Promise<{ success: boolean; isPublic?: boolean; error?: string }> => {
      const targetId = roomIdArg || currentRoom?.id || currentRoom?.slug;
      if (!targetId) {
        return { success: false, error: 'Room not loaded yet.' };
      }
      const currentlyPublic = currentRoom.isPublic !== false && !currentRoom.isPrivate;
      const nextIsPublic = typeof nextIsPublicArg === 'boolean' ? nextIsPublicArg : !currentlyPublic;

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (clientId) headers['x-nocturne-client-id'] = clientId;
        if (listenerPassRef.current && listenerPassRef.current !== 'NCT-0000-0000') {
          headers['x-nocturne-listener-pass'] = listenerPassRef.current;
        }
        if (isSupabaseConfigured()) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session?.access_token) {
            headers['Authorization'] = `Bearer ${session.access_token}`;
          }
        }

        const res = await fetch(`/api/rooms/${encodeURIComponent(targetId)}/visibility`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            isPublic: nextIsPublic,
            actorId: authUid || clientId,
            listenerPass: listenerPassRef.current,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { success: false, error: data?.error || 'Could not update visibility.' };
        }

        setCurrentRoom((prev) => ({
          ...prev,
          isPrivate: !nextIsPublic,
          isPublic: nextIsPublic,
        }));
        setRooms((prev) => {
          if (!nextIsPublic) {
            return prev.filter((r) => r.id !== targetId && r.slug !== targetId);
          }
          if (data?.room) {
            const exists = prev.some((r) => r.id === data.room.id || r.slug === data.room.slug);
            return exists
              ? prev.map((r) => (r.id === data.room.id ? { ...r, isPrivate: false, isPublic: true } : r))
              : [...prev, data.room];
          }
          return prev;
        });

        setSavedRooms(updateSavedRoomVisibility(targetId, nextIsPublic));
        return { success: true, isPublic: nextIsPublic };
      } catch {
        return { success: false, error: 'Network error while updating room visibility.' };
      }
    },
    [currentRoom, authUid, clientId]
  );

  const adoptListenerPass = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string; syncedCount?: number }> => {
      const normalized = normalizeListenerPass(code);
      if (!isValidListenerPass(normalized)) {
        return {
          ok: false,
          error: 'Enter a valid Listener Pass code (for example NCT-A7K2-9M4P).',
        };
      }
      const saved = persistListenerPass(normalized);
      if (!saved) {
        return { ok: false, error: 'Could not save Listener Pass on this device.' };
      }
      setListenerPassState(saved);
      listenerPassRef.current = saved;
      const syncedCount = await refreshSavedRooms(saved);
      return { ok: true, syncedCount };
    },
    [refreshSavedRooms]
  );

  const isCurrentTrackLiked = useMemo(
    () => isTrackLikedInPlaylists(savedPlaylists, currentTrack),
    [savedPlaylists, currentTrack]
  );

  const toggleLikeCurrentTrack = useCallback((): boolean => {
    const active = currentTrackRef.current;
    if (!active) return false;
    const existing = loadSavedPlaylists();
    const baseList = existing.length > 0 ? existing : savedPlaylistsRef.current;
    const { playlists: next, liked } = toggleTrackInLikedSongsPlaylist(baseList, active);
    setSavedPlaylists(next);
    savedPlaylistsRef.current = next;
    return liked;
  }, []);

  return (
    <LoungeContext.Provider
      value={{
        currentRoom,
        roomLoadState,
        rooms,
        isDirectoryLoading,
        refreshDirectoryRooms,
        queue,
        currentTrack,
        isPlaying,
        playbackStatus,
        setPlaybackStatus,
        isPlaybackAdvancing,
        setIsPlaybackAdvancing,
        playbackRate,
        setPlaybackRate,
        playbackAnchor,
        lastSeekSignal,
        progressSeconds,
        durationSeconds,
        volume,
        isMuted,
        quality,
        members,
        chatMessages,
        reactions,
        isSearchOpen,
        isCreateRoomOpen,
        lastVisitedRoom,
        clientId,
        authUid,
        clientName,
        sessionNameMap,
        setClientName: updateClientName,
        theme,
        setTheme,
        toggleTheme,
        hasPhysicalAudio,
        isYouTubeActive,
        youtubePlaybackBlocked,
        setYouTubePlaybackBlocked,
        audioPlaybackBlocked,
        audioError,
        loadLocalAudioFiles,
        shareLocalAudioFile,
        sharingTrackId,
        registerYouTubePlayer,
        registerYouTubeDuration,
        syncYouTubePlaybackState,
        videoSlot,
        videoSlotSyncTick,
        requestVideoSlotSync,
        isFullscreen,
        setIsFullscreen,
        enterFullscreen,
        exitFullscreen,
        registerVideoSlot,
        mediaUiState,
        setMediaUiState,
        preferredQuality,
        setPreferredVideoQuality: setPreferredQuality,
        registerHostControlActions,
        unmuteAndSyncYouTube,
        notifyHostProgrammaticSeek,
        localTogglePersistentPlayer,
        setQuality,
        togglePlay,
        seekTo,
        seekByDelta,
        skipTrack,
        previousTrack,
        selectTrack,
        isQueueFinished,
        restartQueue,
        shuffleUpcomingQueue,
        playTrackNext,
        moveQueueTrack,
        reorderUpcomingTrack,
        clearUpcomingQueue,
        setVolume,
        toggleMute,
        voteSkip,
        addTrackToQueue,
        addTracksBatch,
        setPlaylistImporting,
        emitPlaylistImportNotice,
        removeTrack,
        sendChatMessage,
        retryChatMessage,
        triggerReaction,
        activeVibePill,
        sleeveStickers,
        sendSleeveSticker,
        clearSleeveStickers,
        switchRoom,
        isCreatingRoom,
        createRoom,
        launchStarterTape,
        resolveAndSetRoom,
        setIsSearchOpen,
        setIsCreateRoomOpen,
        leaveRoom,
        endRoom,
        isHost,
        isAdmin,
        canControlPlayback,
        promoteToHost,
        promoteToAdmin,
        getExpectedPlaybackTime,
        getAuthoritativeIsPlaying,
        listenerPass,
        savedRooms,
        isRoomSaved: isRoomSavedCheck,
        toggleSaveRoom,
        unsaveRoom,
        toggleRoomVisibility,
        adoptListenerPass,
        refreshSavedRooms,
        savedPlaylists,
        linkedPlaylistId,
        linkedPlaylist,
        queuePlaylistStatus,
        queueFingerprint,
        lastImportedPlaylistName,
        saveCurrentQueueAsPlaylist,
        deleteSavedPlaylist,
        loadSavedPlaylistIntoQueue,
        launchSavedPlaylistRoom,
        isCurrentTrackLiked,
        toggleLikeCurrentTrack,
        typingUsers,
        notifyTyping,
      }}
    >
      {children}
    </LoungeContext.Provider>
  );
};

export const useLounge = () => {
  const context = useContext(LoungeContext);
  if (!context) {
    throw new Error('useLounge must be used within a LoungeProvider');
  }
  return context;
};
