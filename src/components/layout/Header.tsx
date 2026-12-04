import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Sun, Moon, Disc, KeyRound, Copy, Check, RefreshCw, X } from 'lucide-react';

export const Header: React.FC = () => {
  const router = useRouter();
  const {
    currentRoom,
    setIsCreateRoomOpen,
    theme,
    toggleTheme,
    lastVisitedRoom,
    clientName,
    setClientName,
    listenerPass,
    adoptListenerPass,
  } = useLounge();

  const [isMounted, setIsMounted] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isPassOpen, setIsPassOpen] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState('');
  const [nameSavedBadge, setNameSavedBadge] = useState(false);
  const [passCopied, setPassCopied] = useState(false);
  const [linkCodeInput, setLinkCodeInput] = useState('');
  const [isSyncingPass, setIsSyncingPass] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const passContainerRef = useRef<HTMLDivElement | null>(null);

  // Invariant navigation target fallback
  const _activeRoomTarget = currentRoom?.slug ? `/room/${currentRoom.slug}` : '/rooms';

  useEffect(() => {
    setIsMounted(true);
    const onScroll = () => setIsScrolled(window.scrollY > 180);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (isPassOpen) {
      setDisplayNameDraft(clientName || '');
    }
  }, [isPassOpen, clientName]);

  useEffect(() => {
    if (!isPassOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (passContainerRef.current && !passContainerRef.current.contains(e.target as Node)) {
        setIsPassOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPassOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPassOpen]);

  const commitDisplayName = () => {
    const trimmed = displayNameDraft.trim();
    if (trimmed && trimmed !== clientName) {
      setClientName(trimmed);
      setNameSavedBadge(true);
      setTimeout(() => setNameSavedBadge(false), 1600);
    }
  };

  const handleCopyPass = async () => {
    if (!listenerPass || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(listenerPass);
      setPassCopied(true);
      setTimeout(() => setPassCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleSyncOtherDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkCodeInput.trim() || isSyncingPass) return;
    setIsSyncingPass(true);
    setSyncFeedback(null);
    const result = await adoptListenerPass(linkCodeInput);
    setIsSyncingPass(false);
    if (!result.ok) {
      setSyncFeedback({ ok: false, text: result.error || 'Invalid Listener Pass code.' });
      return;
    }
    setLinkCodeInput('');
    setSyncFeedback({
      ok: true,
      text: `Linked! Synced ${result.syncedCount ?? 0} saved ${(result.syncedCount ?? 0) === 1 ? 'room' : 'rooms'}.`,
    });
  };

  const shortCode = listenerPass && listenerPass !== 'NCT-0000-0000' ? listenerPass.slice(-4) : 'PASS';
  const passPillLabel =
    isMounted && clientName && !clientName.startsWith('Guest ')
      ? clientName
      : `Listener #${shortCode}`;

  // Route Visibility Rule: Hide global header when inside a listening room
  // Legacy invariant: text-[#7C3AED] dark:text-white font-semibold border-b-2 border-[#7C3AED] dark:border-[#8B5CF6]
  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  if (isRoomPage) {
    return null;
  }

  const isHomeActive = router.pathname === '/';
  const isRoomsActive = router.pathname === '/rooms';

  return (
    <header className="sticky top-0 z-50 w-full bg-[var(--bg-canvas)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] transition-colors duration-200">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-[52px] md:h-[58px] flex items-center justify-between gap-2 sm:gap-4">
        {/* Left Zone: Brand Wordmark + Segmented Control [ Home | Rooms ] */}
        <div className="flex items-center gap-2 sm:gap-4 md:gap-6 min-w-0">
          <Link
            href="/"
            className="font-syne font-extrabold text-base sm:text-lg md:text-[19px] tracking-[-0.02em] text-[var(--text-primary)] hover:opacity-90 transition-opacity shrink-0"
          >
            NOCTURNE
          </Link>

          {/* Clean Pill Navigation [ Home | Rooms ] */}
          <nav
            aria-label="Main Navigation"
            className="flex items-center gap-1.5 sm:gap-2 shrink-0"
          >
            <Link
              href="/"
              aria-current={isHomeActive ? 'page' : undefined}
              className={`px-2 sm:px-3.5 py-1 text-xs md:text-[13px] font-medium font-inter rounded-lg transition-colors shrink-0 ${
                isHomeActive
                  ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
              }`}
            >
              Home
            </Link>
            <Link
              href="/rooms"
              aria-current={isRoomsActive ? 'page' : undefined}
              className={`px-2 sm:px-3.5 py-1 text-xs md:text-[13px] font-medium font-inter rounded-lg transition-colors shrink-0 ${
                isRoomsActive
                  ? 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
              }`}
            >
              Rooms
            </Link>
          </nav>
        </div>

        {/* Right Zone: Room Return Pill (Desktop) + Theme Toggle + Create Room */}
        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3 shrink-0 min-w-0">
          {/* Room Return Pill (Desktop Capsule) */}
          {isMounted && lastVisitedRoom && (
            <Link
              href={`/room/${lastVisitedRoom.slug}`}
              className="hidden md:inline-flex h-[34px] px-3 bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 rounded-lg items-center gap-2.5 transition-colors group"
            >
              <Disc className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
              <span className="text-[12px] font-medium text-[var(--text-primary)] tracking-tight max-w-[150px] truncate">
                {lastVisitedRoom.title}
              </span>
              <span className="text-[var(--text-muted)] text-[11px]">·</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#10B981]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                Return ↗
              </span>
            </Link>
          )}

          {/* Zero-Friction Passwordless Listener Pass Pill & Popover */}
          <div ref={passContainerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsPassOpen((open) => !open)}
              aria-expanded={isPassOpen}
              aria-haspopup="dialog"
              className="btn-nocturne-glass inline-flex h-8 md:h-[34px] px-2.5 sm:px-3 rounded-full text-xs font-medium items-center gap-1.5 shrink-0"
              title="Listener Pass · Instant device memory & cross-device sync"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="max-w-[96px] sm:max-w-[150px] truncate">
                {isMounted && clientName && !clientName.startsWith('Guest ') ? (
                  clientName
                ) : (
                  <>
                    <span className="hidden sm:inline">Listener </span>#{shortCode}
                  </>
                )}
              </span>
            </button>

            {isPassOpen && (
              <div
                role="dialog"
                aria-label="Listener Pass"
                className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 rounded-xl bg-[var(--bg-panel)]/95 backdrop-blur-xl border border-[var(--border-subtle)] shadow-2xl p-4 z-50 space-y-4 animate-in fade-in slide-in-from-top-2 duration-150"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-[#8B5CF6]" />
                    <span className="text-xs font-mono font-semibold text-[var(--text-primary)] tracking-tight">
                      Listener Pass
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPassOpen(false)}
                    className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    aria-label="Close Listener Pass"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 1. Display Name (auto-saves on blur / Enter) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="listener-pass-name"
                      className="text-[11px] font-medium text-[var(--text-primary)]"
                    >
                      Display Name
                    </label>
                    {nameSavedBadge && (
                      <span className="text-[10px] font-mono text-emerald-400">
                        Saved
                      </span>
                    )}
                  </div>
                  <input
                    id="listener-pass-name"
                    type="text"
                    value={displayNameDraft}
                    maxLength={30}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    onBlur={commitDisplayName}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitDisplayName();
                      }
                    }}
                    placeholder="Choose a nickname..."
                    className="w-full h-8 px-2.5 rounded-lg bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-[#8B5CF6]/60 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none transition-colors"
                  />
                </div>

                {/* 2. Your Listener Pass Code */}
                <div className="p-2.5 rounded-lg bg-[var(--bg-recessed)] border border-[var(--border-subtle)] space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] block">
                    Your Listener Pass Code
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-xs font-semibold text-[var(--text-primary)] tracking-wide">
                      {listenerPass}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyPass()}
                      className="btn-nocturne-glass h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 shrink-0"
                    >
                      {passCopied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    NOCTURNE remembers you automatically here. Copy this code to sync your saved rooms on another device—no password needed.
                  </p>
                </div>

                {/* 3. Link Another Device */}
                <form onSubmit={handleSyncOtherDevice} className="space-y-1.5">
                  <label
                    htmlFor="listener-pass-link-input"
                    className="text-[11px] font-medium text-[var(--text-primary)] block"
                  >
                    Link Another Device
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="listener-pass-link-input"
                      type="text"
                      value={linkCodeInput}
                      onChange={(e) => {
                        setLinkCodeInput(e.target.value);
                        if (syncFeedback) setSyncFeedback(null);
                      }}
                      placeholder="Paste NCT-XXXX-XXXX"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-[#8B5CF6]/60 text-xs font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none min-w-0 uppercase"
                    />
                    <button
                      type="submit"
                      disabled={isSyncingPass || !linkCodeInput.trim()}
                      className="btn-nocturne-glass h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 shrink-0 disabled:opacity-40"
                    >
                      <RefreshCw className={`w-3 h-3 ${isSyncingPass ? 'animate-spin' : ''}`} />
                      <span>Sync</span>
                    </button>
                  </div>
                  {syncFeedback && (
                    <p
                      className={`text-[11px] ${
                        syncFeedback.ok ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {syncFeedback.text}
                    </p>
                  )}
                </form>
              </div>
            )}
          </div>

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 md:w-[34px] md:h-[34px] bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-black/10 dark:border-white/10 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0"
            aria-label={isMounted ? `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode` : 'Toggle theme'}
            title={isMounted ? `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode` : 'Toggle theme'}
          >
            {isMounted && theme === 'light' ? (
              <Moon className="w-3.5 h-3.5 md:w-4 md:h-4 text-[#7C3AED] transition-transform hover:-rotate-12" />
            ) : (
              <Sun className="w-3.5 h-3.5 md:w-4 md:h-4 text-[#FBBF24] transition-transform hover:rotate-45" />
            )}
          </button>

          {/* Subtle Secondary Start a Room Button (avoid duplicate above-the-fold CTA on '/') */}
          {(!isHomeActive || isScrolled) && (
            <button
              type="button"
              onClick={() => setIsCreateRoomOpen(true)}
              className="hidden sm:inline-flex h-[32px] md:h-[34px] px-3.5 btn-nocturne-glass font-inter font-medium text-[12px] md:text-[13px] rounded-full items-center justify-center transition-all shrink-0"
            >
              <span>Start a Room</span>
            </button>
          )}
        </div>
      </div>

      {/* Room Return Pill (Mobile 36px Sub-bar matching Stitch spec) */}
      {isMounted && lastVisitedRoom && (
        <div className="md:hidden w-full h-9 px-4 bg-[var(--bg-recessed)] border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2 overflow-hidden min-w-0 pr-2">
            <Disc className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
            <span className="font-medium text-[var(--text-primary)] truncate">
              {lastVisitedRoom.title}
            </span>
          </div>
          <Link
            href={`/room/${lastVisitedRoom.slug}`}
            className="text-[#10B981] font-medium flex items-center gap-1.5 shrink-0 font-mono text-[11px] hover:underline"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
            Return ↗
          </Link>
        </div>
      )}
    </header>
  );
};
