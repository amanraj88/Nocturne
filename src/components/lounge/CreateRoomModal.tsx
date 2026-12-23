import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/router';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { RadioGroup } from '@base-ui/react/radio-group';
import { Radio } from '@base-ui/react/radio';
import { Switch } from '@base-ui/react/switch';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { toast } from 'sonner';
import { useLounge } from '@/context/LoungeContext';
import type { MoodAtmosphereId } from '@/lib/moodAtmospheres';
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

export const CreateRoomModal: React.FC = () => {
  const router = useRouter();
  const { isCreateRoomOpen, setIsCreateRoomOpen, createRoom, addTrackToQueue, isCreatingRoom } = useLounge();
  const { mounted, matches: isDesktop } = useMediaQuery('(min-width: 768px)');
  const prefersReducedMotion = useReducedMotion();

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

  const triggerRef = useRef<HTMLElement | null>(null);
  const starterInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pasteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isCreateRoomOpen && !wasOpenRef.current && typeof document !== 'undefined') {
      const active = document.activeElement;
      triggerRef.current = active instanceof HTMLElement ? active : null;
    }
    wasOpenRef.current = isCreateRoomOpen;
  }, [isCreateRoomOpen]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (pasteTimerRef.current) clearTimeout(pasteTimerRef.current);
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
  const slugPreview = toRoomSlugPreview(title);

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
      {/* Field 1: Room Title + Live /slug */}
      <div>
        <label htmlFor="room-title-input" className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4] mb-1.5 block">
          Room Title
        </label>
        <div className="relative flex items-center rounded-[12px] bg-[#F5F2EB] dark:bg-[#080809] border border-[rgba(20,19,18,0.14)] dark:border-[#222225] focus-within:border-[rgba(20,19,18,0.40)] dark:focus-within:border-[#71717A] transition-colors">
          <div className="relative flex-1 min-w-0">
            <input
              id="room-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (createError) setCreateError(null);
              }}
              minLength={2}
              maxLength={60}
              required
              aria-label="Room Title"
              className="w-full min-h-[44px] h-11 sm:h-10 pl-3.5 pr-2 bg-transparent focus:outline-none text-base sm:text-sm text-[#141312] dark:text-[#F5F5F4]"
            />
            {!title && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-3.5 right-2 flex items-center text-base sm:text-sm text-[#5C564E] dark:text-[#7A7A82] truncate"
              >
                {prefersReducedMotion ? (
                  <span className="truncate">{TITLE_HINTS[0]}</span>
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={TITLE_HINTS[hintIndex]}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="truncate"
                    >
                      {TITLE_HINTS[hintIndex]}
                    </motion.span>
                  </AnimatePresence>
                )}
              </span>
            )}
          </div>
          <span className="pr-3.5 pl-1 font-mono text-[12px] text-[#5C564E] dark:text-[#7A7A82] nocturne-tabular max-w-[42%] truncate shrink-0">
            /{slugPreview}
          </span>
        </div>
      </div>

      {/* Field 2: Uniform Mood Segmented Bar */}
      <div>
        <span id="create-room-mood-label" className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4] mb-1.5 block">
          Mood
        </span>
        <RadioGroup
          value={selectedMood}
          onValueChange={(val) => setSelectedMood(val as MoodAtmosphereId)}
          aria-labelledby="create-room-mood-label"
          data-base-ui-swipe-ignore
          className="grid grid-cols-5 p-1 rounded-[12px] bg-[#F5F2EB] dark:bg-[#080809] border border-[rgba(20,19,18,0.14)] dark:border-[#222225] gap-0.5"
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
                    className={`relative min-h-[38px] h-9 px-1 rounded-[8px] text-[12px] font-medium transition-transform duration-150 active:scale-[0.97] flex items-center justify-center truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] ${
                      isActive
                        ? 'text-[#141312] dark:text-[#F4F4F5] font-semibold'
                        : 'text-[#5C564E] dark:text-[#8A8A91] hover:text-[#141312] dark:hover:text-[#F5F5F4]'
                    }`}
                  />
                }
              >
                {isActive && (
                  <motion.span
                    layoutId="create-room-mood-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 380, damping: 32 }
                    }
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[8px] bg-[#EAE5DC] dark:bg-[#27272A] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] dark:shadow-[inset_0_1px_0_#3F3F46]"
                  />
                )}
                <span className="relative z-10 truncate">{mood}</span>
              </Radio.Root>
            );
          })}
        </RadioGroup>
      </div>

      {/* Field 3: Compact Private Room Toggle Row */}
      <div className="flex items-center justify-between gap-3 py-1">
        <div className="flex items-center gap-2.5 min-w-0">
          {isPublic ? (
            <Globe className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="w-4 h-4 text-[#5C564E] dark:text-[#A1A1AA] shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <label
              htmlFor="private-room-switch"
              className="text-xs font-medium text-[#141312] dark:text-[#F5F5F4] block cursor-pointer"
            >
              {isPublic ? 'Public room' : 'Private room'}
            </label>
            <p className="text-[12px] text-[#5C564E] dark:text-[#8A8A91] truncate">
              {isPublic ? 'Listed in directory' : 'Invite link only'}
            </p>
          </div>
        </div>

        <div data-base-ui-swipe-ignore className="min-h-[40px] flex items-center justify-end shrink-0">
          <Switch.Root
            id="private-room-switch"
            aria-label="Private room"
            checked={!isPublic}
            onCheckedChange={(checked) => setIsPublic(!checked)}
            className="nocturne-create-switch-track relative inline-flex items-center h-[24px] w-[42px] rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCFBF8] dark:focus-visible:ring-offset-[#0B0B0C]"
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
          className={`flex items-center gap-2 rounded-[12px] bg-[#F5F2EB] dark:bg-[#080809] border transition-colors pr-1.5 ${
            isStarterUrlInvalid
              ? 'border-[#B53024] dark:border-[#E55343] ring-1 ring-[#B53024] dark:ring-[#E55343]'
              : 'border-[rgba(20,19,18,0.14)] dark:border-[#222225] focus-within:border-[rgba(20,19,18,0.40)] dark:focus-within:border-[#71717A]'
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
            placeholder="youtube.com/watch?v=..."
            aria-invalid={isStarterUrlInvalid || undefined}
            className="flex-1 min-w-0 min-h-[44px] h-11 sm:h-10 pl-3.5 bg-transparent focus:outline-none text-base sm:text-sm text-[#141312] dark:text-[#F5F5F4] placeholder:text-[#5C564E] dark:placeholder:text-[#7A7A82]"
          />
          <button
            type="button"
            onClick={() => void handlePasteStarter()}
            className="min-h-[32px] h-8 px-2.5 rounded-[8px] bg-white/80 dark:bg-[#1C1C1F] border border-[rgba(20,19,18,0.16)] dark:border-[#323236] text-[11px] font-medium text-[#141312] dark:text-[#F5F5F4] hover:border-[rgba(20,19,18,0.35)] dark:hover:border-[#52525B] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
          >
            {pasteNotice === 'pasted' ? 'Pasted ✓' : 'Paste'}
          </button>
        </div>

        {isStarterUrlInvalid && (
          <p className="mt-1.5 text-[11px] text-[#B53024] dark:text-[#E55343]">
            Enter a valid YouTube link
          </p>
        )}

        <AnimatePresence initial={false}>
          {starterPreview && (
            <motion.div
              key={starterPreview.videoId}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="mt-2 p-2 rounded-[10px] bg-[#F5F2EB] dark:bg-[#121214] border border-[rgba(20,19,18,0.14)] dark:border-[#222225] flex items-center gap-2.5"
            >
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
            </motion.div>
          )}
        </AnimatePresence>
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

  const submitFooter = (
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
      className={`w-full h-[46px] rounded-[12px] text-sm font-semibold inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCFBF8] dark:focus-visible:ring-offset-[#0B0B0C] ${
        canSubmit
          ? 'nocturne-pearl-cta'
          : 'bg-black/[0.06] dark:bg-white/[0.08] border border-black/10 dark:border-white/10 text-[#5C564E] dark:text-[#8A8A91] cursor-not-allowed'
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
              <div className="pb-4 border-b border-[rgba(20,19,18,0.10)] dark:border-[#222225] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] shrink-0"
                    />
                    <Dialog.Title className="font-sans text-[19px] font-semibold tracking-[-0.02em] text-[#141312] dark:text-[#F5F5F4] truncate">
                      Start a Listening Room
                    </Dialog.Title>
                  </div>
                  <Dialog.Description className="text-xs text-[#5C564E] dark:text-[#A1A1AA] mt-0.5 pl-3.5 truncate">
                    Synced playback with a shared queue
                  </Dialog.Description>
                </div>

                <Dialog.Close
                  render={
                    <button
                      type="button"
                      aria-disabled={creating || undefined}
                      aria-label="Close dialog"
                      className="w-8 h-8 rounded-full bg-[#F5F2EB] dark:bg-[#18181B] border border-[rgba(20,19,18,0.14)] dark:border-[#27272A] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] hover:text-[#141312] dark:hover:text-[#F5F5F4] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
                    />
                  }
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </Dialog.Close>
              </div>

              <form onSubmit={handleSubmit} className="pt-4 flex flex-col gap-5">
                <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto nocturne-scrollbar pr-0.5">
                  {formFields}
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
              className="nocturne-drawer-popup nocturne-create-shell w-full max-h-[90dvh] flex flex-col rounded-t-[20px] rounded-b-none overflow-hidden outline-none"
              style={{ paddingBottom: 'var(--drawer-keyboard-inset, 0px)' }}
            >
              {/* Drag handle */}
              <div className="shrink-0 pt-2.5 pb-1 flex justify-center">
                <span aria-hidden="true" className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
              </div>

              {/* Fixed Header outside Drawer.Content */}
              <div className="shrink-0 px-4 py-3 border-b border-[rgba(20,19,18,0.10)] dark:border-[#222225] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#B53024] dark:bg-[#E55343] shrink-0"
                    />
                    <Drawer.Title className="font-sans text-[19px] font-semibold tracking-[-0.02em] text-[#141312] dark:text-[#F5F5F4] truncate">
                      Start a Listening Room
                    </Drawer.Title>
                  </div>
                  <Drawer.Description className="text-xs text-[#5C564E] dark:text-[#A1A1AA] mt-0.5 pl-3.5 truncate">
                    Synced playback with a shared queue
                  </Drawer.Description>
                </div>

                <Drawer.Close
                  render={
                    <button
                      type="button"
                      aria-disabled={creating || undefined}
                      aria-label="Close drawer"
                      className="min-h-[40px] min-w-[40px] w-10 h-10 rounded-full bg-[#F5F2EB] dark:bg-[#18181B] border border-[rgba(20,19,18,0.14)] dark:border-[#27272A] flex items-center justify-center text-[#5C564E] dark:text-[#A1A1AA] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#E55343]"
                    />
                  }
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </Drawer.Close>
              </div>

              <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
                <Drawer.Content className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4">
                  {formFields}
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
