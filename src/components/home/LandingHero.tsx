import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Loader2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { NOCTURNE_EASE, NOCTURNE_DURATION } from '@/lib/motion';
import { useLounge } from '@/context/LoungeContext';
import { useActiveRoomGuard } from '@/context/ActiveRoomGuardContext';
import { extractRoomCode } from '@/lib/roomCode';
import { formatRoomTitle } from '@/lib/utils';
import { playClick } from '@/lib/tactileAudio';
import { StarterTape } from '@/data/starterTapes';
import { Magnetic } from '@/components/ui/tactile/Magnetic';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';
import { HeroTurntableDeck } from '@/components/ui/tactile/HeroTurntableDeck';

interface LandingHeroProps {
  inputRef: React.RefObject<HTMLInputElement>;
  previewTape?: StarterTape;
  onLaunchPreview?: (tape: StarterTape) => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({
  inputRef,
  previewTape,
  onLaunchPreview,
}) => {
  const router = useRouter();
  const {
    rooms,
    currentRoom,
    createRoom,
    setIsCreateRoomOpen,
    isCreatingRoom,
  } = useLounge();
  const { guardRoomAction } = useActiveRoomGuard();

  const [isMounted, setIsMounted] = useState(false);
  const [entryValue, setEntryValue] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isCreatingRoom) return;

    playClick();
    const trimmed = entryValue.trim();
    setActionError(null);

    // Empty submit opens the existing room-creation dialog cleanly (guarded if already in a room)
    if (!trimmed) {
      guardRoomAction({
        onProceed: () => setIsCreateRoomOpen(true),
      });
      return;
    }

    // 1. Explicit invite URL or /room/slug path -> validate & join directly
    const isExplicitUrl = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/room/');
    if (isExplicitUrl) {
      const slug = extractRoomCode(trimmed);
      if (!slug) {
        setActionError('Enter a valid NOCTURNE room code or invite link.');
        return;
      }
      guardRoomAction({
        targetSlugOrId: slug,
        onProceed: () => {
          void router.push(`/room/${encodeURIComponent(slug)}`);
        },
      });
      return;
    }

    // 2. Single-token slug/code candidate -> check live list & server state before deciding join vs create
    setIsSubmitting(true);
    try {
      const possibleSlug = !/\s/.test(trimmed) ? extractRoomCode(trimmed) : '';
      if (possibleSlug) {
        const matchesKnownLive = rooms.some(
          (r) => r.slug?.toLowerCase() === possibleSlug && !r.isFeatured
        );
        if (matchesKnownLive) {
          guardRoomAction({
            targetSlugOrId: possibleSlug,
            onProceed: () => {
              void router.push(`/room/${encodeURIComponent(possibleSlug)}`);
            },
          });
          return;
        }

        try {
          const res = await fetch(`/api/rooms/${encodeURIComponent(possibleSlug)}/state`);
          if (res.ok) {
            guardRoomAction({
              targetSlugOrId: possibleSlug,
              onProceed: () => {
                void router.push(`/room/${encodeURIComponent(possibleSlug)}`);
              },
            });
            return;
          }
          if (res.status === 410) {
            setActionError('That room has closed. Enter a new name to open a fresh one.');
            return;
          }
        } catch {
          // Fall through to creating a room with this name
        }
      }

      // 3. Create a new room using the entered name via existing LoungeContext contract
      if (trimmed.length < 2 || trimmed.length > 60) {
        setActionError('Room name must be between 2 and 60 characters.');
        return;
      }

      guardRoomAction({
        onProceed: async () => {
          try {
            const newRoom = await createRoom({
              title: trimmed,
              vibeTag: 'Romantic',
              mood: 'Romantic',
              isPrivate: false,
              isPublic: true,
              mode: 'collaborative',
              artworkId: 'noc-01',
            });
            if (newRoom?.slug) {
              void router.push(`/room/${encodeURIComponent(newRoom.slug)}`);
            }
          } catch (err: unknown) {
            setActionError(
              err instanceof Error ? err.message : 'Could not open this room right now. Please try again.'
            );
          }
        },
      });
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Could not open this room right now. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const busy = isSubmitting || isCreatingRoom;

  return (
    <section className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 pt-4 pb-4 lg:py-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 xl:gap-12 items-center">
        {/* Left Column */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: NOCTURNE_DURATION.slow, ease: NOCTURNE_EASE }}
          className="lg:col-span-7 min-w-0 lg:self-end lg:pb-5"
        >
          <h1 className="font-serif font-normal text-4xl sm:text-5xl lg:text-[56px] xl:text-[64px] leading-[1.02] tracking-[-0.025em] text-[var(--kissa-ink)] max-w-[14ch]">
            Listen together, in exact time
          </h1>

          <p className="mt-4 text-[15px] sm:text-[16px] leading-[1.55] text-[var(--kissa-muted)] max-w-[46ch]">
            Paste a YouTube link, share one room, and hear every second in sync
          </p>

          {/* Machined Recessed Command Console */}
          <form
            onSubmit={handleActionSubmit}
            className="mt-6 nocturne-hw-well rounded-[6px] p-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 max-w-[580px]"
          >
            <input
              ref={inputRef}
              type="text"
              value={entryValue}
              onChange={(e) => {
                setEntryValue(e.target.value);
                if (actionError) setActionError(null);
              }}
              placeholder="Name a room or paste a code"
              aria-label="Name a room or paste a code"
              aria-invalid={Boolean(actionError) || undefined}
              className="nocturne-kissa-input flex-1 min-w-0 h-11 sm:h-10 px-3 bg-transparent border-0 text-[16px] sm:text-[14.5px] text-[var(--kissa-ink)] placeholder:text-[var(--kissa-muted)] focus:outline-none focus:ring-0"
            />
            <Magnetic maxOffset={5} className="shrink-0">
              <button
                type="submit"
                disabled={busy}
                className="group nocturne-hw-key-vermilion h-11 sm:h-10 px-5 rounded-[4px] text-[13.5px] font-medium whitespace-nowrap inline-flex items-center justify-center gap-2 disabled:opacity-55 w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kissa-canvas)]"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Opening…</span>
                  </>
                ) : (
                  <TactileLetterSwap label="Start room" />
                )}
              </button>
            </Magnetic>
          </form>

          {actionError && (
            <p role="alert" className="mt-2.5 text-[13px] text-[#DF4A38]">
              {actionError}
            </p>
          )}

          <p className="mt-3 text-[12.5px] text-[var(--kissa-muted)]">
            No sign-up needed, syncs any YouTube link
          </p>

          {isMounted && currentRoom?.slug && (
            <div className="mt-4 flex items-center gap-2 text-[13px]">
              <span className="text-[var(--kissa-muted)]">Currently in:</span>
              <Link
                href={`/room/${encodeURIComponent(currentRoom.slug)}`}
                className="font-serif text-[14.5px] text-[var(--kissa-ink)] underline underline-offset-4 decoration-[var(--kissa-hairline)] hover:decoration-[var(--kissa-ink)] transition-colors"
              >
                {formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug}
              </Link>
            </div>
          )}
        </motion.div>

        {/* Right Column — Physical Interactive Turntable Deck */}
        <div className="lg:col-span-5 flex justify-center lg:justify-end min-w-0">
          <HeroTurntableDeck previewTape={previewTape} onLaunchPreview={onLaunchPreview} />
        </div>
      </div>
    </section>
  );
};
