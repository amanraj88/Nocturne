import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Loader2 } from 'lucide-react';
import { useLounge } from '@/context/LoungeContext';
import { extractRoomCode } from '@/lib/roomCode';
import { formatRoomTitle } from '@/lib/utils';
import { SessionReceiptPreview } from '@/components/home/SessionReceiptPreview';

interface LandingHeroProps {
  inputRef: React.RefObject<HTMLInputElement>;
}

export const LandingHero: React.FC<LandingHeroProps> = ({ inputRef }) => {
  const router = useRouter();
  const {
    rooms,
    currentRoom,
    createRoom,
    setIsCreateRoomOpen,
    isCreatingRoom,
  } = useLounge();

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

    const trimmed = entryValue.trim();
    setActionError(null);

    // Empty submit opens the existing room-creation dialog cleanly
    if (!trimmed) {
      setIsCreateRoomOpen(true);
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
      void router.push(`/room/${encodeURIComponent(slug)}`);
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
          void router.push(`/room/${encodeURIComponent(possibleSlug)}`);
          return;
        }

        try {
          const res = await fetch(`/api/rooms/${encodeURIComponent(possibleSlug)}/state`);
          if (res.ok) {
            void router.push(`/room/${encodeURIComponent(possibleSlug)}`);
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
    } finally {
      setIsSubmitting(false);
    }
  };

  const busy = isSubmitting || isCreatingRoom;

  return (
    <section className="w-full max-w-[1160px] mx-auto px-5 sm:px-8 pt-10 pb-12 sm:pt-16 sm:pb-16 lg:pt-20 lg:pb-20">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
        {/* Left Column */}
        <div className="lg:col-span-7 min-w-0">
          <h1 className="font-serif font-normal text-4xl sm:text-5xl lg:text-[56px] leading-[1.05] tracking-[-0.025em] text-[var(--kissa-ink)]">
            Listen to the same song, at the same second.
          </h1>

          <p className="mt-5 text-[15px] sm:text-[16px] leading-[1.6] text-[var(--kissa-muted)] max-w-[46ch]">
            Drop a YouTube link, send the URL, and hear every chorus together.
          </p>

          <form
            onSubmit={handleActionSubmit}
            className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-[540px]"
          >
            <input
              ref={inputRef}
              type="text"
              value={entryValue}
              onChange={(e) => {
                setEntryValue(e.target.value);
                if (actionError) setActionError(null);
              }}
              placeholder="Name a room or paste a code..."
              aria-label="Name a room or paste a code"
              aria-invalid={Boolean(actionError) || undefined}
              className="nocturne-kissa-input flex-1 min-w-0 h-12 sm:h-11 px-3.5 rounded-[4px] bg-[var(--kissa-surface)] border border-[var(--kissa-hairline)] text-[16px] sm:text-[14.5px] text-[var(--kissa-ink)] placeholder:text-[var(--kissa-muted)] focus:border-[#181512]/40 dark:focus:border-[#EFECE4]/40 transition-colors"
            />
            <button
              type="submit"
              disabled={busy}
              className="nocturne-pressable h-12 sm:h-11 px-5 rounded-[4px] bg-[#DF4A38] hover:bg-[#C93E2D] text-[#FAF8F4] text-[14px] font-medium whitespace-nowrap inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-55 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kissa-canvas)]"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Opening…</span>
                </>
              ) : (
                <span>Start listening →</span>
              )}
            </button>
          </form>

          {actionError && (
            <p role="alert" className="mt-2.5 text-[13px] text-[#DF4A38]">
              {actionError}
            </p>
          )}

          <p className="mt-3 text-[12.5px] text-[var(--kissa-muted)]">
            No sign-up needed · Syncs any YouTube link
          </p>

          {isMounted && currentRoom?.slug && (
            <div className="mt-4 flex items-center gap-2 text-[13px]">
              <span className="text-[var(--kissa-muted)]">Currently in:</span>
              <Link
                href={`/room/${encodeURIComponent(currentRoom.slug)}`}
                className="font-serif text-[14.5px] text-[var(--kissa-ink)] underline underline-offset-4 decoration-[var(--kissa-hairline)] hover:decoration-[var(--kissa-ink)] transition-colors"
              >
                {formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug} →
              </Link>
            </div>
          )}
        </div>

        {/* Right Column — Physical Artifact Showcase */}
        <div className="lg:col-span-5 flex justify-center lg:justify-end min-w-0">
          <SessionReceiptPreview />
        </div>
      </div>
    </section>
  );
};
