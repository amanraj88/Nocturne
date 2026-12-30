import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/router';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Radio } from '@base-ui/react/radio';
import { Switch } from '@base-ui/react/switch';
import { toast } from 'sonner';
import { LayoutGroup, motion } from 'framer-motion';
import { NOCTURNE_SPRING_TAB } from '@/lib/motion';
import { useLounge } from '@/context/LoungeContext';
import type { MoodAtmosphereId } from '@/lib/moodAtmospheres';
import { extractRoomCode } from '@/lib/roomCode';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { X, Loader2, Globe, Lock, Check } from 'lucide-react';

const MOOD_OPTIONS: readonly MoodAtmosphereId[] = ['Romantic', 'Sad', 'Party', 'Study', 'English'];
const TITLE_HINTS = ['Raat Bhar Padhai', 'Hostel Chai & Ghazals', 'Midnight Lofi'] as const;

interface StarterPreview {
  videoId: string;
  title: string;
  artist: string;
  thumbnail: string;
  durationSeconds: number;
}

function extractYoutubeVideoId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host !== 'youtube.com' && host !== 'm.youtube.com' && host !== 'music.youtube.com' && host !== 'youtu.be') {
      return null;
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    const vParam = parsed.searchParams.get('v');
    if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) return vParam;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && /^[A-Za-z0-9_-]{11}$/.test(parts[1] || '')) {
      return parts[1];
    }
  } catch {
    return null;
  }
  return null;
}

function toRoomSlugPreview(rawTitle: string): string {
  const clean = rawTitle
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return clean || 'room-slug';
}

function useMediaQuery(query: string): { mounted: boolean; matches: boolean } {
  const [state, setState] = useState({ mounted: false, matches: true });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      setState({ mounted: true, matches: true });
      return;
    }
    const mql = window.matchMedia(query);
    setState({ mounted: true, matches: mql.matches });
    const onChange = (e: MediaQueryListEvent) => {
      setState({ mounted: true, matches: e.matches });
    };
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return state;
}

interface CreateRoomModalProps {
  initialTab?: 'create' | 'join';
}

interface MatchedRoomPreview {
  slug: string;
  title: string;
  listenerCount: number;
  isLive: boolean;
  trackTitle: string;
  youtubeId?: string | null;
  albumArt?: string | null;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ initialTab = 'create' }) => {
  const router = useRouter();
  const { isCreateRoomOpen, setIsCreateRoomOpen, createRoom, addTrackToQueue, isCreatingRoom } = useLounge();
  const { mounted, matches: isDesktop } = useMediaQuery('(min-width: 768px)');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const [activeTab, setActiveTab] = useState<'create' | 'join'>(initialTab);
  const [title, setTitle] = useState('');
  const [hintIndex, setHintIndex] = useState(0);
  const [selectedMood, setSelectedMood] = useState<MoodAtmosphereId>('Romantic');
  const [isPublic, setIsPublic] = useState(true);
  const [starterYoutubeUrl, setStarterYoutubeUrl] = useState('');
  const [starterPreview, setStarterPreview] = useState<StarterPreview | null>(null);
  const [pasteNotice, setPasteNotice] = useState<'idle' | 'pasted' | 'denied'>('idle');
  const [creating, setCreating] = useState(false);
  const [createDone, setCreateDone] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  // Join by Code tab state
  const [joinInput, setJoinInput] = useState('');
  const [joinPasteNotice, setJoinPasteNotice] = useState<'idle' | 'pasted' | 'denied'>('idle');
  const [joinLookupStatus, setJoinLookupStatus] = useState<'idle' | 'loading' | 'found' | 'not-found' | 'closed' | 'error'>('idle');
  const [matchedRoom, setMatchedRoom] = useState<MatchedRoomPreview | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const triggerRef = useRef<HTMLElement | null>(null);
  const starterInputRef = useRef<HTMLInputElement | null>(null);
  const joinInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pasteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const joinPasteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isCreateRoomOpen && !wasOpenRef.current) {
      if (typeof document !== 'undefined') {
        const active = document.activeElement;
        triggerRef.current = active instanceof HTMLElement ? active : null;
      }
      setActiveTab(initialTab);
      setCreateError(null);
      setJoinError(null);
    }
    wasOpenRef.current = isCreateRoomOpen;
  }, [isCreateRoomOpen, initialTab]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (pasteTimerRef.current) clearTimeout(pasteTimerRef.current);
      if (joinPasteTimerRef.current) clearTimeout(joinPasteTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isCreateRoomOpen || title.length > 0 || prefersReducedMotion) return;
    const interval = setInterval(() => {
      setHintIndex((prev) => (prev + 1) % TITLE_HINTS.length);
    }, 3200);
    return () => clearInterval(interval);
  }, [isCreateRoomOpen, title.length, prefersReducedMotion]);

  const trimmedStarterUrl = starterYoutubeUrl.trim();
  const parsedVideoId = useMemo(
    () => (trimmedStarterUrl ? extractYoutubeVideoId(trimmedStarterUrl) : null),
    [trimmedStarterUrl]
  );
  const isStarterUrlInvalid = Boolean(trimmedStarterUrl) && !parsedVideoId;

  useEffect(() => {
    if (!parsedVideoId) {
      setStarterPreview(null);
      return;
    }

    const fallbackPreview: StarterPreview = {
      videoId: parsedVideoId,
      title: 'Starter YouTube Track',
      artist: 'YouTube',
      thumbnail: `https://i.ytimg.com/vi/${parsedVideoId}/hqdefault.jpg`,
      durationSeconds: 180,
    };
    setStarterPreview(fallbackPreview);

    const controller = new AbortController();
    fetch(`/api/youtube/info?id=${encodeURIComponent(parsedVideoId)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || data.valid === false) return;
        setStarterPreview({
          videoId: parsedVideoId,
          title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : fallbackPreview.title,
          artist: typeof data.artist === 'string' && data.artist.trim() ? data.artist.trim() : fallbackPreview.artist,
          thumbnail: typeof data.thumbnail === 'string' && data.thumbnail ? data.thumbnail : fallbackPreview.thumbnail,
          durationSeconds: Number.isFinite(data.durationSeconds) && data.durationSeconds > 0 ? data.durationSeconds : 180,
        });
      })
      .catch(() => {});

    return () => controller.abort();
  }, [parsedVideoId]);

  const resolvedJoinSlug = useMemo(() => extractRoomCode(joinInput), [joinInput]);
  const isJoinInputInvalid = Boolean(joinInput.trim()) && !resolvedJoinSlug;

  useEffect(() => {
    if (!isCreateRoomOpen || activeTab !== 'join') return;
    if (!resolvedJoinSlug) {
      setMatchedRoom(null);
      setJoinLookupStatus('idle');
      return;
    }

    const controller = new AbortController();
    setJoinLookupStatus('loading');

    const timer = setTimeout(() => {
      fetch(`/api/rooms/${encodeURIComponent(resolvedJoinSlug)}/state`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (res.status === 410) {
            setMatchedRoom(null);
            setJoinLookupStatus('closed');
            return;
          }
          if (res.status === 404 || !res.ok) {
            setMatchedRoom(null);
            setJoinLookupStatus(res.status === 404 ? 'not-found' : 'error');
            return;
          }
          const data = await res.json();
          const room = data?.room;
          if (!room) {
            setMatchedRoom(null);
            setJoinLookupStatus('not-found');
            return;
          }
          const queue = Array.isArray(data.queue) ? data.queue : [];
          const currentId = data.playback?.currentTrackId;
          const activeTrack =
            queue.find((t: any) => t?.id && t.id === currentId) || queue[0] || null;
          const listenerCount =
            typeof room.listenerCount === 'number'
              ? room.listenerCount
              : Array.isArray(data.participants)
                ? data.participants.length
                : 0;

          setMatchedRoom({
            slug: room.slug || resolvedJoinSlug,
            title: room.title || resolvedJoinSlug,
            listenerCount,
            isLive: room.isActive !== false && !data.wasDormant,
            trackTitle: activeTrack?.title || 'No track playing yet',
            youtubeId: activeTrack?.youtubeId || null,
            albumArt: activeTrack?.albumArt || null,
          });
          setJoinLookupStatus('found');
        })
        .catch((err) => {
          if (err?.name === 'AbortError') return;
          setMatchedRoom(null);
          setJoinLookupStatus('error');
        });
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isCreateRoomOpen, activeTab, resolvedJoinSlug]);

  const triggerShake = () => {
    setIsShaking(false);
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    requestAnimationFrame(() => {
      setIsShaking(true);
      shakeTimerRef.current = setTimeout(() => setIsShaking(false), 300);
    });
  };

  if (!mounted) return null;

  const isSubmitting = creating || createDone || isCreatingRoom;
  const canSubmit = Boolean(title.trim()) && !isStarterUrlInvalid && !isSubmitting;
  const canJoin =
    Boolean(resolvedJoinSlug) &&
    joinLookupStatus !== 'closed' &&
    joinLookupStatus !== 'not-found';
  const slugPreview = toRoomSlugPreview(title);

  const handlePasteJoinCode = async () => {
    if (joinPasteTimerRef.current) clearTimeout(joinPasteTimerRef.current);
    try {
      const text = await navigator.clipboard?.readText();
      if (typeof text === 'string' && text.trim()) {
        setJoinInput(text.trim());
        setJoinError(null);
        setJoinPasteNotice(extractRoomCode(text.trim()) ? 'pasted' : 'idle');
        joinPasteTimerRef.current = setTimeout(() => setJoinPasteNotice('idle'), 1600);
        return;
      }
    } catch {
      // Clipboard read denied: focus input cleanly
    }
    joinInputRef.current?.focus();
    setJoinPasteNotice('denied');
    joinPasteTimerRef.current = setTimeout(() => setJoinPasteNotice('idle'), 2200);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedJoinSlug) {
      setJoinError('Enter a valid room code or NOCTURNE invite link.');
      triggerShake();
      return;
    }
    if (joinLookupStatus === 'closed') {
      setJoinError('This room has been closed.');
      triggerShake();
      return;
    }
    if (joinLookupStatus === 'not-found') {
      setJoinError('Room not found. Check the code or invite link.');
      triggerShake();
      return;
    }
    const targetSlug = matchedRoom?.slug || resolvedJoinSlug;
    setJoinError(null);
    setJoinInput('');
    setMatchedRoom(null);
    setJoinLookupStatus('idle');
    setIsCreateRoomOpen(false);
    void router.push(`/room/${targetSlug}`);
  };

  const handlePasteStarter = async () => {
    if (pasteTimerRef.current) clearTimeout(pasteTimerRef.current);
    try {
      const text = await navigator.clipboard?.readText();
      if (typeof text === 'string' && text.trim()) {
        setStarterYoutubeUrl(text.trim());
        setPasteNotice(extractYoutubeVideoId(text.trim()) ? 'pasted' : 'idle');
        pasteTimerRef.current = setTimeout(() => setPasteNotice('idle'), 1600);
        return;
      }
    } catch {
      // Clipboard read denied: focus input cleanly
    }
    starterInputRef.current?.focus();
    setPasteNotice('denied');
    pasteTimerRef.current = setTimeout(() => setPasteNotice('idle'), 2200);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!title.trim()) {
      setCreateError('Enter a room title to continue.');
      triggerShake();
      return;
    }
    if (isStarterUrlInvalid) {
      setCreateError('Enter a valid YouTube link');
      triggerShake();
      return;
    }

    setCreating(true);
    setCreateError(null);

    try {
      const artworkId =
        selectedMood === 'Party' || selectedMood === 'English'
          ? 'noc-03'
          : selectedMood === 'Romantic'
            ? 'noc-01'
            : 'noc-02';

      const newRoom = await createRoom({
        title: title.trim(),
        vibeTag: selectedMood,
        mood: selectedMood,
        isPrivate: !isPublic,
        isPublic,
        mode: 'collaborative',
        artworkId,
      });

      if (parsedVideoId) {
        await addTrackToQueue({
          title: starterPreview?.title || `${title.trim()} (Opening Track)`,
          artist: starterPreview?.artist || 'YouTube',
          youtubeId: parsedVideoId,
          durationSeconds: starterPreview?.durationSeconds || 180,
          albumArt: starterPreview?.thumbnail || `https://i.ytimg.com/vi/${parsedVideoId}/hqdefault.jpg`,
          artworkId,
          sourceType: 'youtube',
        });
      }

      setCreateDone(true);
      toast.success(`Room "${newRoom.title || title.trim()}" is live`);
      await new Promise((r) => setTimeout(r, 180));
      setCreateDone(false);
      setIsCreateRoomOpen(false);
      setTitle('');
      setSelectedMood('Romantic');
      setIsPublic(true);
      setStarterYoutubeUrl('');
      setStarterPreview(null);
      void router.push(`/room/${newRoom.slug}?mood=${encodeURIComponent(selectedMood)}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Could not create this room. Try again.');
      triggerShake();
    } finally {
      setCreating(false);
    }
  };

  const formFields = (
    <div className="flex flex-col gap-4">
      {/* Field 1: Room Title + Live /slug-xxxx */}
      <div>
        <label htmlFor="room-title-input" className="text-xs font-medium text-[#181512] dark:text-[#EFECE4] mb-1.5 block">
          Room Title
        </label>
        <div className="relative flex items-center overflow-hidden rounded-[12px] bg-[#EFE9DC] dark:bg-[#12100E] border border-[rgba(24,21,18,0.16)] dark:border-[rgba(239,236,228,0.14)] focus-within:border-[rgba(24,21,18,0.44)] dark:focus-within:border-[rgba(239,236,228,0.36)] focus-within:ring-2 focus-within:ring-[rgba(24,21,18,0.10)] dark:focus-within:ring-[rgba(239,236,228,0.12)] transition-colors">
          <div className="relative flex-1 min-w-0">
            <input
              id="room-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (createError) setCreateError(null);
              }}
              autoComplete="off"
              minLength={activeTab === 'create' ? 2 : undefined}
              maxLength={60}
              required={activeTab === 'create'}
              aria-label="Room Title"
              className="nocturne-input-autofill w-full min-h-[44px] h-11 sm:h-10 pl-3.5 pr-2 bg-transparent border-0 outline-none ring-0 focus:outline-none focus:ring-0 focus:border-0 text-base sm:text-sm text-[#181512] dark:text-[#EFECE4]"
            />
            {!title && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-3.5 right-2 flex items-center text-base sm:text-sm text-[#6E675E] dark:text-[#8E877E] truncate"
              >
                <span className="truncate">
                  {prefersReducedMotion ? TITLE_HINTS[0] : TITLE_HINTS[hintIndex]}
                </span>
              </span>
            )}
          </div>
          <span
            title="A unique 4-character code is added on creation"
            className="pr-3.5 pl-1 font-mono text-[11.5px] text-[#6E675E] dark:text-[#8E877E] nocturne-tabular max-w-[46%] truncate shrink-0"
          >
            /{slugPreview}-xxxx
          </span>
        </div>
      </div>

      {/* Field 2: Uniform Mood Segmented Bar */}
      <div>
        <span id="create-room-mood-label" className="text-xs font-medium text-[#181512] dark:text-[#EFECE4] mb-1.5 block">
          Mood
        </span>
        <LayoutGroup id="create-room-modal-mood">
        <RadioGroup
          value={selectedMood}
          onValueChange={(val) => setSelectedMood(val as MoodAtmosphereId)}
          aria-labelledby="create-room-mood-label"
          data-base-ui-swipe-ignore
          className="relative grid grid-cols-5 p-1 rounded-[12px] bg-[#E8E1D3] dark:bg-[#12100E] border border-[rgba(24,21,18,0.14)] dark:border-[rgba(239,236,228,0.12)]"
        >
          {MOOD_OPTIONS.map((mood) => {
            const isActive = selectedMood === mood;
            return (
              <Radio.Root
                key={mood}
                value={mood}
                render={
                  <button
                    type="button"
                    className={`relative z-10 min-h-[38px] h-9 px-1 rounded-[9px] text-[12px] font-medium transition-colors duration-150 active:scale-[0.97] flex items-center justify-center truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
                      isActive
                        ? 'text-[#181512] dark:text-[#EFECE4] font-semibold'
                        : 'text-[#5E574F] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4]'
                    }`}
                  />
                }
              >
                {isActive && (
                  <motion.span
                    layoutId="create-modal-mood-pill"
                    transition={prefersReducedMotion ? { duration: 0.01 } : NOCTURNE_SPRING_TAB}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[9px] bg-[#FFFDF9] dark:bg-[#2D2823] border border-[rgba(24,21,18,0.12)] dark:border-[rgba(239,236,228,0.14)] shadow-[0_1px_3px_rgba(32,24,16,0.10),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,244,226,0.14)]"
                  />
                )}
                <span className="relative z-10 truncate">{mood}</span>
              </Radio.Root>
            );
          })}
        </RadioGroup>
        </LayoutGroup>
      </div>

      {/* Field 3: Public / Private Room Toggle Row (ON = Public, thumb right) */}
      <div className="flex items-center justify-between gap-3 py-1">
        <div className="flex items-center gap-2.5 min-w-0">
          {isPublic ? (
            <Globe className="w-4 h-4 text-[#2E624C] dark:text-[#66B491] shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="w-4 h-4 text-[#6E675E] dark:text-[#9E978E] shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <label
              htmlFor="private-room-switch"
              className="text-xs font-medium text-[#181512] dark:text-[#EFECE4] block cursor-pointer"
            >
              {isPublic ? 'Public room' : 'Private room'}
            </label>
            <p className="text-[12px] text-[#6E675E] dark:text-[#9E978E] truncate">
              {isPublic ? 'Listed in directory' : 'Invite link only'}
            </p>
          </div>
        </div>

        <div data-base-ui-swipe-ignore className="min-h-[40px] flex items-center justify-end shrink-0">
          <Switch.Root
            id="private-room-switch"
            aria-label={isPublic ? 'Public room' : 'Private room'}
            checked={isPublic}
            onCheckedChange={(checked) => setIsPublic(checked)}
            className="nocturne-create-switch-track relative inline-flex items-center h-[24px] w-[42px] rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E624C] dark:focus-visible:ring-[#66B491] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F0E6] dark:focus-visible:ring-offset-[#1A1714]"
          >
            <Switch.Thumb className="nocturne-create-switch-thumb block pointer-events-none" />
          </Switch.Root>
        </div>
      </div>

      {/* Field 4: Starter Track (Optional) + Inline Preview Strip */}
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <label htmlFor="starter-youtube-url" className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4]">
            Starter Track <span className="text-[#5C564E] dark:text-[#8A8A91] font-normal">(Optional)</span>
          </label>
          {pasteNotice === 'denied' && (
            <span className="text-[11px] text-[#5C564E] dark:text-[#8A8A91]">
              Press Ctrl+V to paste
            </span>
          )}
        </div>

        <div
          className={`flex items-center gap-2 overflow-hidden rounded-[12px] bg-[#EFE9DC] dark:bg-[#12100E] border transition-colors pr-1.5 ${
            isStarterUrlInvalid
              ? 'border-[#B53024] dark:border-[#E55343] ring-1 ring-[#B53024] dark:ring-[#E55343]'
              : 'border-[rgba(24,21,18,0.16)] dark:border-[rgba(239,236,228,0.14)] focus-within:border-[rgba(24,21,18,0.44)] dark:focus-within:border-[rgba(239,236,228,0.36)] focus-within:ring-2 focus-within:ring-[rgba(24,21,18,0.10)] dark:focus-within:ring-[rgba(239,236,228,0.12)]'
          }`}
        >
          <input
            ref={starterInputRef}
            id="starter-youtube-url"
            type="url"
            value={starterYoutubeUrl}
            onChange={(e) => {
              setStarterYoutubeUrl(e.target.value);
              if (createError) setCreateError(null);
            }}
            spellCheck={false}
            autoComplete="off"
            placeholder="YouTube video link"
            aria-invalid={isStarterUrlInvalid || undefined}
            className="nocturne-input-autofill flex-1 min-w-0 min-h-[44px] h-11 sm:h-10 pl-3.5 bg-transparent border-0 outline-none ring-0 focus:outline-none focus:ring-0 focus:border-0 text-base sm:text-sm text-[#181512] dark:text-[#EFECE4] placeholder:text-[#6E675E] dark:placeholder:text-[#8E877E]"
          />
          <button
            type="button"
            onClick={() => void handlePasteStarter()}
            className="min-h-[32px] h-8 px-2.5 rounded-[8px] bg-[#FFFDF9] dark:bg-[#26221D] border border-[rgba(24,21,18,0.16)] dark:border-[rgba(239,236,228,0.16)] text-[11px] font-medium text-[#181512] dark:text-[#EFECE4] hover:border-[rgba(24,21,18,0.34)] dark:hover:border-[rgba(239,236,228,0.30)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
          >
            {pasteNotice === 'pasted' ? 'Pasted ✓' : 'Paste'}
          </button>
        </div>

        {isStarterUrlInvalid && (
          <p className="mt-1.5 text-[11px] text-[#B53024] dark:text-[#E55343]">
            Enter a valid YouTube link
          </p>
        )}

        {starterPreview && (
          <div className="mt-2 p-2 rounded-[10px] bg-[#F5F2EB] dark:bg-[#121214] border border-[rgba(20,19,18,0.14)] dark:border-[#222225] flex items-center gap-2.5 animate-in fade-in duration-150">
            <img
              src={starterPreview.thumbnail}
              alt=""
              width={40}
              height={40}
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = '1';
                  img.src = `https://i.ytimg.com/vi/${starterPreview.videoId}/hqdefault.jpg`;
                }
              }}
              className="w-10 h-10 rounded-[6px] object-cover bg-black/20 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4] truncate">
                {starterPreview.title}
              </p>
              <p className="text-[11px] text-[#5C564E] dark:text-[#8A8A91] truncate">
                {starterPreview.artist}
              </p>
            </div>
            <div aria-hidden="true" className="flex items-end gap-[2px] h-3.5 px-1 shrink-0">
              <span
                className="nocturne-create-eq-bar w-[2px] h-3 rounded-full bg-[#B53024] dark:bg-[#E55343]"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="nocturne-create-eq-bar w-[2px] h-2.5 rounded-full bg-[#B53024] dark:bg-[#E55343]"
                style={{ animationDelay: '180ms' }}
              />
              <span
                className="nocturne-create-eq-bar w-[2px] h-3.5 rounded-full bg-[#B53024] dark:bg-[#E55343]"
                style={{ animationDelay: '340ms' }}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setStarterYoutubeUrl('');
                setStarterPreview(null);
              }}
              aria-label="Clear starter track"
              className="min-h-[32px] min-w-[32px] w-8 h-8 rounded-[6px] flex items-center justify-center text-[#5C564E] dark:text-[#8A8A91] hover:text-[#141312] dark:hover:text-[#F5F5F4] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {createError && (
        <div
          role="alert"
          className={`p-3 rounded-[10px] bg-[#B53024]/10 dark:bg-[#E55343]/15 border border-[#B53024]/30 dark:border-[#E55343]/40 text-[#B53024] dark:text-[#E55343] text-xs ${
            isShaking ? 'nocturne-error-shake' : ''
          }`}
        >
          {createError}
        </div>
      )}
    </div>
  );

  const tabSwitcher = (
    <LayoutGroup id="create-room-modal">
    <div
      role="tablist"
      aria-label="Enter room mode"
      data-base-ui-swipe-ignore
      className="relative grid grid-cols-2 h-[44px] p-1 rounded-[12px] bg-[#E8E1D3] dark:bg-[#12100E] border border-[rgba(24,21,18,0.14)] dark:border-[rgba(239,236,228,0.12)]"
    >
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'create'}
        onClick={() => {
          setActiveTab('create');
          setJoinError(null);
        }}
        className={`relative z-10 rounded-[9px] text-[13px] font-medium transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
          activeTab === 'create'
            ? 'text-[#181512] dark:text-[#EFECE4] font-semibold'
            : 'text-[#5E574F] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4]'
        }`}
      >
        {activeTab === 'create' && (
          <motion.span
            layoutId="create-modal-tab-pill"
            transition={prefersReducedMotion ? { duration: 0.01 } : NOCTURNE_SPRING_TAB}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[9px] bg-[#FFFDF9] dark:bg-[#2D2823] border border-[rgba(24,21,18,0.12)] dark:border-[rgba(239,236,228,0.14)] shadow-[0_1px_3px_rgba(32,24,16,0.10),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,244,226,0.14)]"
          />
        )}
        <span className="relative z-10">Create Room</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={activeTab === 'join'}
        onClick={() => {
          setActiveTab('join');
          setCreateError(null);
        }}
        className={`relative z-10 rounded-[9px] text-[13px] font-medium transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
          activeTab === 'join'
            ? 'text-[#181512] dark:text-[#EFECE4] font-semibold'
            : 'text-[#5E574F] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4]'
        }`}
      >
        {activeTab === 'join' && (
          <motion.span
            layoutId="create-modal-tab-pill"
            transition={prefersReducedMotion ? { duration: 0.01 } : NOCTURNE_SPRING_TAB}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[9px] bg-[#FFFDF9] dark:bg-[#2D2823] border border-[rgba(24,21,18,0.12)] dark:border-[rgba(239,236,228,0.14)] shadow-[0_1px_3px_rgba(32,24,16,0.10),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,244,226,0.14)]"
          />
        )}
        <span className="relative z-10">Join by Code</span>
      </button>
    </div>
    </LayoutGroup>
  );

  const joinFields = (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <label
            htmlFor="join-room-code-input"
            className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4]"
          >
            Room Code or Invite Link
          </label>
          {joinPasteNotice === 'denied' && (
            <span className="text-[11px] text-[#5C564E] dark:text-[#8A8A91]">
              Press Ctrl+V to paste
            </span>
          )}
        </div>

        <div
          className={`flex items-center gap-2 overflow-hidden rounded-[12px] min-h-[46px] bg-[#EFE9DC] dark:bg-[#12100E] border transition-colors pr-1.5 ${
            isJoinInputInvalid || joinLookupStatus === 'not-found' || joinLookupStatus === 'closed'
              ? 'border-[#B53024] dark:border-[#E55343]'
              : 'border-[rgba(24,21,18,0.16)] dark:border-[rgba(239,236,228,0.14)] focus-within:border-[rgba(24,21,18,0.44)] dark:focus-within:border-[rgba(239,236,228,0.36)] focus-within:ring-2 focus-within:ring-[rgba(24,21,18,0.10)] dark:focus-within:ring-[rgba(239,236,228,0.12)]'
          }`}
        >
          <input
            ref={joinInputRef}
            id="join-room-code-input"
            type="text"
            value={joinInput}
            onChange={(e) => {
              setJoinInput(e.target.value);
              if (joinError) setJoinError(null);
            }}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="NOCT-842K or /room/..."
            aria-invalid={isJoinInputInvalid || undefined}
            className="nocturne-input-autofill flex-1 min-w-0 min-h-[46px] pl-3.5 bg-transparent border-0 outline-none ring-0 focus:outline-none focus:ring-0 focus:border-0 font-mono text-[15px] text-[#181512] dark:text-[#EFECE4] placeholder:text-[#6E675E] dark:placeholder:text-[#8E877E]"
          />
          <button
            type="button"
            onClick={() => void handlePasteJoinCode()}
            className="min-h-[32px] h-8 px-2.5 rounded-[8px] bg-[#FFFDF9] dark:bg-[#26221D] border border-[rgba(24,21,18,0.16)] dark:border-[rgba(239,236,228,0.16)] text-[11.5px] font-medium text-[#181512] dark:text-[#EFECE4] hover:border-[rgba(24,21,18,0.34)] dark:hover:border-[rgba(239,236,228,0.30)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
          >
            {joinPasteNotice === 'pasted' ? 'Pasted ✓' : 'Paste'}
          </button>
        </div>

        {isJoinInputInvalid && (
          <p className="mt-2 px-1 text-[12px] text-[#5C564E] dark:text-[#8A8A91]">
            Enter a valid room slug or NOCTURNE invite link.
          </p>
        )}
        {joinLookupStatus === 'loading' && resolvedJoinSlug && (
          <p className="mt-2 px-1 text-[12px] text-[#5C564E] dark:text-[#8A8A91] inline-flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>Looking up /{resolvedJoinSlug}…</span>
          </p>
        )}
        {joinLookupStatus === 'not-found' && (
          <p className="mt-2 px-1 text-[12px] text-[#5C564E] dark:text-[#8A8A91]">
            No active room found for &ldquo;{resolvedJoinSlug}&rdquo;.
          </p>
        )}
        {joinLookupStatus === 'closed' && (
          <p className="mt-2 px-1 text-[12px] text-[#B53024] dark:text-[#E55343]">
            This listening room has already ended.
          </p>
        )}
      </div>

      {matchedRoom && joinLookupStatus === 'found' && (
        <div className="rounded-[18px] bg-[#F5F2EB] dark:bg-[#121214] border border-[rgba(20,19,18,0.14)] dark:border-[#27272A] p-3 flex items-center gap-3">
          <TrackArtwork
            src={matchedRoom.albumArt || null}
            videoId={matchedRoom.youtubeId}
            alt={matchedRoom.title}
            size={44}
            isActive={matchedRoom.isLive}
            className="w-11 h-11 rounded-[10px] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.04em] text-[#5C564E] dark:text-[#A1A1AA]">
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  matchedRoom.isLive
                    ? 'bg-[#B53024] dark:bg-[#E55343]'
                    : 'bg-[#5C564E]/60 dark:bg-[#8A8A91]'
                }`}
              />
              <span className="nocturne-tabular truncate">
                {matchedRoom.isLive
                  ? `Live, ${matchedRoom.listenerCount} listening`
                  : 'Saved, ready to wake'}
              </span>
            </div>
            <p className="mt-0.5 text-sm font-semibold text-[#141312] dark:text-[#F5F5F4] truncate">
              {matchedRoom.title}
            </p>
            <p className="text-xs text-[#5C564E] dark:text-[#8A8A91] truncate">
              {matchedRoom.trackTitle}
            </p>
          </div>
        </div>
      )}

      {joinError && (
        <div
          role="alert"
          className={`p-3 rounded-[12px] bg-[#B53024]/10 dark:bg-[#E55343]/15 border border-[#B53024]/30 dark:border-[#E55343]/40 text-[#B53024] dark:text-[#E55343] text-xs ${
            isShaking ? 'nocturne-error-shake' : ''
          }`}
        >
          {joinError}
        </div>
      )}
    </div>
  );

  const submitFooter =
    activeTab === 'join' ? (
      <button
        type="submit"
        aria-disabled={!canJoin || undefined}
        onClick={(e) => {
          if (!canJoin) {
            e.preventDefault();
            if (!resolvedJoinSlug) {
              setJoinError('Enter a valid room code or NOCTURNE invite link.');
              triggerShake();
            }
          }
        }}
        className={`w-full h-[46px] rounded-[12px] text-sm font-semibold inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F0E6] dark:focus-visible:ring-offset-[#1A1714] ${
          canJoin
            ? 'nocturne-pearl-cta'
            : 'bg-[#E5DEC9]/70 dark:bg-[#24201C] border border-[rgba(24,21,18,0.12)] dark:border-[rgba(239,236,228,0.10)] text-[#6E675E] dark:text-[#8E877E] cursor-not-allowed'
        }`}
      >
        <span>Join Room</span>
      </button>
    ) : (
      <button
        type="submit"
        aria-disabled={!canSubmit || undefined}
        onClick={(e) => {
          if (!canSubmit) {
            e.preventDefault();
            if (!title.trim() && !isSubmitting) {
              setCreateError('Enter a room title to continue.');
              triggerShake();
            }
          }
        }}
        className={`w-full h-[46px] rounded-[12px] text-sm font-semibold inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F0E6] dark:focus-visible:ring-offset-[#1A1714] ${
          canSubmit
            ? 'nocturne-pearl-cta'
            : 'bg-[#E5DEC9]/70 dark:bg-[#24201C] border border-[rgba(24,21,18,0.12)] dark:border-[rgba(239,236,228,0.10)] text-[#6E675E] dark:text-[#8E877E] cursor-not-allowed'
        }`}
      >
        {createDone ? (
          <span key="done" className="nocturne-icon-blur-swap inline-flex items-center gap-1.5">
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Saved ✓</span>
          </span>
        ) : creating || isCreatingRoom ? (
          <span key="opening" className="nocturne-icon-blur-swap inline-flex items-center gap-1.5">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span>Opening…</span>
          </span>
        ) : (
          <span key="idle" className="nocturne-icon-blur-swap">
            Create Room
          </span>
        )}
      </button>
    );

  const activeFormSubmit = activeTab === 'join' ? handleJoinSubmit : handleSubmit;

  const renderTabPanels = (innerClassName = '') => (
    <div className={innerClassName}>
      <div
        role="tabpanel"
        aria-hidden={activeTab !== 'create'}
        className={activeTab === 'create' ? 'block' : 'hidden'}
      >
        {formFields}
      </div>
      <div
        role="tabpanel"
        aria-hidden={activeTab !== 'join'}
        className={activeTab === 'join' ? 'block' : 'hidden'}
      >
        {joinFields}
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <Dialog.Root
        open={isCreateRoomOpen}
        onOpenChange={(open) => {
          if (!creating) setIsCreateRoomOpen(open);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="nocturne-create-backdrop fixed inset-0 z-50" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Popup
              finalFocus={triggerRef}
              className="nocturne-create-popup nocturne-create-shell w-full max-w-[440px] rounded-[20px] p-5 overflow-hidden outline-none"
            >
              <div className="pb-4 border-b border-[rgba(24,21,18,0.10)] dark:border-[rgba(239,236,228,0.10)] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Dialog.Title className="font-sans text-[19px] font-semibold tracking-[-0.02em] text-[#181512] dark:text-[#EFECE4] truncate">
                    Enter a Room
                  </Dialog.Title>
                  <Dialog.Description className="text-xs text-[#6E675E] dark:text-[#9E978E] mt-0.5 truncate">
                    Synced playback with a shared queue
                  </Dialog.Description>
                </div>

                <Dialog.Close
                  render={
                    <button
                      type="button"
                      aria-disabled={creating || undefined}
                      aria-label="Close dialog"
                      className="w-8 h-8 rounded-[10px] bg-[#EFE9DC] dark:bg-[#24201C] border border-[rgba(24,21,18,0.14)] dark:border-[rgba(239,236,228,0.14)] flex items-center justify-center text-[#5E574F] dark:text-[#9E978E] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
                    />
                  }
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </Dialog.Close>
              </div>

              <div className="pt-4">{tabSwitcher}</div>

              <form onSubmit={activeFormSubmit} noValidate className="pt-4 flex flex-col gap-5">
                <div className="max-h-[calc(100dvh-17rem)] overflow-y-auto nocturne-scrollbar pr-0.5">
                  {renderTabPanels()}
                </div>
                <div>{submitFooter}</div>
              </form>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Drawer.Root
      open={isCreateRoomOpen}
      onOpenChange={(open) => {
        if (!creating) setIsCreateRoomOpen(open);
      }}
      swipeDirection="down"
    >
      <Drawer.VirtualKeyboardProvider>
        <Drawer.Portal>
          <Drawer.Backdrop className="nocturne-create-backdrop fixed inset-0 z-50" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
            <Drawer.Popup
              finalFocus={triggerRef}
              className="nocturne-drawer-popup nocturne-create-shell w-full max-h-[82dvh] flex flex-col rounded-t-[28px] rounded-b-none border-t border-[rgba(20,19,18,0.14)] dark:border-[#52525B] overflow-hidden outline-none"
              style={{ paddingBottom: 'var(--drawer-keyboard-inset, 0px)' }}
            >
              {/* Drag grabber inside 48px vertical touch hit zone */}
              <div className="shrink-0 h-12 flex items-center justify-center">
                <span aria-hidden="true" className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/25" />
              </div>

              {/* Fixed Header outside Drawer.Content */}
              <div className="shrink-0 px-4 pb-3 border-b border-[rgba(24,21,18,0.10)] dark:border-[rgba(239,236,228,0.10)] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Drawer.Title className="font-sans text-[19px] font-semibold tracking-[-0.02em] text-[#181512] dark:text-[#EFECE4] truncate">
                    Enter a Room
                  </Drawer.Title>
                  <Drawer.Description className="text-xs text-[#6E675E] dark:text-[#9E978E] mt-0.5 truncate">
                    Synced playback with a shared queue
                  </Drawer.Description>
                </div>

                <Drawer.Close
                  render={
                    <button
                      type="button"
                      aria-disabled={creating || undefined}
                      aria-label="Close drawer"
                      className="min-h-[44px] min-w-[44px] w-11 h-11 rounded-[10px] bg-[#EFE9DC] dark:bg-[#24201C] border border-[rgba(24,21,18,0.14)] dark:border-[rgba(239,236,228,0.14)] flex items-center justify-center text-[#5E574F] dark:text-[#9E978E] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
                    />
                  }
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </Drawer.Close>
              </div>

              <div className="shrink-0 px-4 pt-3">{tabSwitcher}</div>

              <form onSubmit={activeFormSubmit} noValidate className="flex-1 min-h-0 flex flex-col">
                <Drawer.Content className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                  {renderTabPanels('px-4 py-4')}
                </Drawer.Content>
                <div className="shrink-0 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[rgba(20,19,18,0.10)] dark:border-[#222225]">
                  {submitFooter}
                </div>
              </form>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  );
};
