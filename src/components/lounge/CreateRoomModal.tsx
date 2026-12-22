import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import { Dialog } from '@base-ui/react/dialog';
import { Drawer } from '@base-ui/react/drawer';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { useLounge } from '@/context/LoungeContext';
import type { MoodAtmosphereId } from '@/lib/moodAtmospheres';
import { Disc, X, Loader2, Globe, Lock, Check } from 'lucide-react';

const MOOD_OPTIONS: Array<{ id: MoodAtmosphereId; activeClass: string }> = [
  {
    id: 'Romantic',
    activeClass:
      'bg-rose-500/15 border-rose-500/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(244,63,94,0.16)]',
  },
  {
    id: 'Sad',
    activeClass:
      'bg-indigo-500/15 border-indigo-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(99,102,241,0.16)]',
  },
  {
    id: 'Party',
    activeClass:
      'bg-fuchsia-500/15 border-fuchsia-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(217,70,239,0.16)]',
  },
  {
    id: 'Study',
    activeClass:
      'bg-emerald-500/15 border-emerald-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(16,185,129,0.16)]',
  },
  {
    id: 'English',
    activeClass:
      'bg-sky-500/15 border-sky-400/55 text-[var(--text-primary)] shadow-[0_0_0_2px_rgba(56,189,248,0.16)]',
  },
];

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
  const { mounted, matches: isDesktop } = useMediaQuery('(min-width: 640px)');

  const [title, setTitle] = useState('');
  const [selectedMood, setSelectedMood] = useState<MoodAtmosphereId>('Romantic');
  const [isPublic, setIsPublic] = useState(true);
  const [starterYoutubeUrl, setStarterYoutubeUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [createDone, setCreateDone] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  const triggerRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    };
  }, []);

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
  const canSubmit = Boolean(title.trim()) && !isSubmitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!title.trim()) {
      setCreateError('Enter a room title to continue.');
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

      if (starterYoutubeUrl.trim()) {
        const url = starterYoutubeUrl.trim();
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
        const match = url.match(regExp);
        const videoId = match && match[2].length === 11 ? match[2] : null;

        if (videoId) {
          await addTrackToQueue({
            title: title.trim() + ' (Opening Track)',
            artist: 'YouTube',
            youtubeId: videoId,
            durationSeconds: 180,
            albumArt: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            artworkId,
            sourceType: 'youtube',
          });
        }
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
      void router.push(`/room/${newRoom.slug}?mood=${encodeURIComponent(selectedMood)}`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Could not create this room. Try again.');
      triggerShake();
    } finally {
      setCreating(false);
    }
  };

  const formFields = (
    <div className="space-y-4">
      {/* Field 1: Room Title */}
      <div>
        <label htmlFor="room-title-input" className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
          Room Title *
        </label>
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
          placeholder="e.g. Raat Bhar Padhai"
          required
          className="w-full min-h-[44px] h-11 sm:h-10 px-3.5 rounded-[12px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-black/[0.25] dark:focus:border-white/[0.25] focus:ring-2 focus:ring-[#181512]/15 dark:focus:ring-[#F5F2EB]/20 focus:outline-none text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
        />
      </div>

      {/* Field 2: Select Mood */}
      <div>
        <label className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
          Room Mood
        </label>
        <div data-base-ui-swipe-ignore className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {MOOD_OPTIONS.map((mood) => {
            const isActive = selectedMood === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => setSelectedMood(mood.id)}
                className={`nocturne-pressable min-h-[42px] sm:min-h-0 sm:h-8 px-3 rounded-[10px] text-xs font-medium border transition-colors text-center truncate ${
                  isActive
                    ? mood.activeClass
                    : 'bg-[var(--bg-recessed)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mood.id}
              </button>
            );
          })}
        </div>
      </div>

      {/* Field 3: Room Visibility (Sliding Public / Private Switch) */}
      <div>
        <label className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
          Room Visibility
        </label>
        <div
          data-base-ui-swipe-ignore
          className="relative grid grid-cols-2 p-1 rounded-[12px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)]"
        >
          <button
            type="button"
            onClick={() => setIsPublic(true)}
            className={`nocturne-pressable relative z-10 min-h-[42px] h-10 sm:h-9 pl-2.5 pr-3 rounded-[8px] text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
              isPublic ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isPublic && (
              <motion.span
                layoutId="create-room-visibility-pill"
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[8px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] dark:border-[#242426] shadow-sm"
              />
            )}
            <Globe className="relative z-10 w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="relative z-10">Public</span>
          </button>
          <button
            type="button"
            onClick={() => setIsPublic(false)}
            className={`nocturne-pressable relative z-10 min-h-[42px] h-10 sm:h-9 pl-2.5 pr-3 rounded-[8px] text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
              !isPublic ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {!isPublic && (
              <motion.span
                layoutId="create-room-visibility-pill"
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[8px] bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] dark:border-[#242426] shadow-sm"
              />
            )}
            <Lock className="relative z-10 w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" aria-hidden="true" />
            <span className="relative z-10">Private</span>
          </button>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={isPublic ? 'public-caption' : 'private-caption'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
            className="mt-1.5 text-[12px] text-[#625C54] dark:text-[#A1A1AA]"
          >
            {isPublic ? 'Listed in directory' : 'Invite code only'}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Field 4: Optional Starter YouTube URL */}
      <div>
        <label htmlFor="starter-youtube-url" className="text-xs font-medium text-[var(--text-primary)] mb-1.5 block">
          Starter YouTube URL (optional)
        </label>
        <input
          id="starter-youtube-url"
          type="url"
          value={starterYoutubeUrl}
          onChange={(e) => setStarterYoutubeUrl(e.target.value)}
          placeholder="Paste a YouTube link to play first..."
          className="w-full min-h-[44px] h-11 sm:h-10 px-3.5 rounded-[12px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-black/[0.25] dark:focus:border-white/[0.25] focus:ring-2 focus:ring-[#181512]/15 dark:focus:ring-[#F5F2EB]/20 focus:outline-none text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors"
        />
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
    <div className="flex items-center justify-end gap-2.5">
      <button
        type="button"
        aria-disabled={isSubmitting || undefined}
        onClick={() => {
          if (!isSubmitting) setIsCreateRoomOpen(false);
        }}
        className="btn-nocturne-glass nocturne-pressable flex-1 sm:flex-initial min-h-[44px] h-[44px] sm:min-h-0 sm:h-9 px-4 rounded-[10px] text-sm sm:text-xs font-medium disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="submit"
        aria-disabled={!canSubmit || undefined}
        className="btn-nocturne-primary nocturne-pressable flex-1 sm:flex-initial min-w-[132px] min-h-[44px] h-[44px] sm:min-h-0 sm:h-9 pl-4 pr-5 rounded-[10px] text-sm sm:text-xs font-medium inline-flex items-center justify-center gap-1.5 aria-disabled:opacity-50"
      >
        {createDone ? (
          <>
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Saved ✓</span>
          </>
        ) : creating || isCreatingRoom ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            <span>Opening…</span>
          </>
        ) : (
          <span>Create Room</span>
        )}
      </button>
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
          <Dialog.Backdrop className="nocturne-dialog-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Popup
              finalFocus={triggerRef}
              className="nocturne-dialog-popup w-full max-w-lg rounded-[24px] p-4 bg-[#FCFBF8] dark:bg-[#0F0F10] border border-black/[0.11] dark:border-[#242426] shadow-2xl overflow-hidden"
            >
              <div className="pb-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[10px] bg-[#B53024]/10 dark:bg-[#E55343]/15 border border-[#B53024]/25 dark:border-[#E55343]/30 flex items-center justify-center text-[#B53024] dark:text-[#E55343] shrink-0">
                    <Disc className="w-[18px] h-[18px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <Dialog.Title className="font-syne text-base font-bold text-[var(--text-primary)] tracking-tight truncate">
                      Start a Listening Room
                    </Dialog.Title>
                    <Dialog.Description className="text-xs text-[var(--text-muted)] truncate">
                      Synced playback with a shared queue
                    </Dialog.Description>
                  </div>
                </div>
                <Dialog.Close
                  render={
                    <button
                      type="button"
                      aria-disabled={creating || undefined}
                      className="nocturne-pressable w-8 h-8 rounded-[10px] bg-[var(--bg-recessed)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                      aria-label="Close dialog"
                    />
                  }
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </Dialog.Close>
              </div>

              <form onSubmit={handleSubmit} className="pt-4 space-y-5">
                <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto nocturne-scrollbar pr-0.5">
                  {formFields}
                </div>
                <div className="pt-4 border-t border-[var(--border-subtle)]">
                  {submitFooter}
                </div>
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
          <Drawer.Backdrop className="nocturne-drawer-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center">
            <Drawer.Popup
              finalFocus={triggerRef}
              className="nocturne-drawer-popup w-full max-h-[90dvh] flex flex-col rounded-t-[24px] bg-[#FCFBF8] dark:bg-[#0F0F10] border-t border-x border-black/[0.11] dark:border-[#242426] shadow-2xl overflow-hidden"
              style={{ paddingBottom: 'var(--drawer-keyboard-inset, 0px)' }}
            >
              {/* Drag handle */}
              <div className="shrink-0 pt-2.5 pb-1 flex justify-center">
                <span aria-hidden="true" className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20" />
              </div>

              {/* Fixed Header outside Drawer.Content */}
              <div className="shrink-0 px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-[10px] bg-[#B53024]/10 dark:bg-[#E55343]/15 border border-[#B53024]/25 dark:border-[#E55343]/30 flex items-center justify-center text-[#B53024] dark:text-[#E55343] shrink-0">
                    <Disc className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <Drawer.Title className="font-syne text-base font-bold text-[var(--text-primary)] tracking-tight truncate">
                      Start a Listening Room
                    </Drawer.Title>
                    <Drawer.Description className="text-xs text-[var(--text-muted)] truncate">
                      Synced playback with a shared queue
                    </Drawer.Description>
                  </div>
                </div>
                <Drawer.Close
                  render={
                    <button
                      type="button"
                      aria-disabled={creating || undefined}
                      className="nocturne-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-[10px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] shrink-0"
                      aria-label="Close drawer"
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
                <div className="shrink-0 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[var(--border-subtle)] bg-[#FCFBF8] dark:bg-[#0F0F10]">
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
