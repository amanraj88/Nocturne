import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useLounge } from '@/context/LoungeContext';
import { Sun, Moon, KeyRound, Copy, Check, RefreshCw, X, ChevronDown, Pencil, ArrowLeftRight } from 'lucide-react';

export const Header: React.FC = () => {
  const router = useRouter();
  const {
    currentRoom,
    setIsCreateRoomOpen,
    theme,
    toggleTheme,
    clientName,
    setClientName,
    listenerPass,
    adoptListenerPass,
  } = useLounge();

  const [isMounted, setIsMounted] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isPassOpen, setIsPassOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const isEditingNameRef = useRef(false);
  isEditingNameRef.current = isEditingName;
  const [isLinkDeviceOpen, setIsLinkDeviceOpen] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState('');
  const [nameSavedBadge, setNameSavedBadge] = useState(false);
  const [passCopied, setPassCopied] = useState(false);
  const [linkCodeInput, setLinkCodeInput] = useState('');
  const [isSyncingPass, setIsSyncingPass] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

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
    } else {
      setIsEditingName(false);
      setIsLinkDeviceOpen(false);
    }
  }, [isPassOpen, clientName]);

  useEffect(() => {
    if (!isEditingName) return;
    const raf = requestAnimationFrame(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
  }, [isEditingName]);

  useEffect(() => {
    if (!isPassOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isEditingNameRef.current) {
        e.preventDefault();
        e.stopPropagation();
        isEditingNameRef.current = false;
        setDisplayNameDraft(clientName || '');
        setIsEditingName(false);
        return;
      }
      e.preventDefault();
      setIsPassOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isPassOpen, clientName]);

  const startEditingName = () => {
    setDisplayNameDraft(clientName || '');
    setIsEditingName(true);
  };

  const commitDisplayName = () => {
    const trimmed = displayNameDraft.trim();
    if (trimmed && trimmed !== clientName) {
      setClientName(trimmed);
      setNameSavedBadge(true);
      setTimeout(() => setNameSavedBadge(false), 1600);
    }
  };

  const handleCopyPass = async () => {
    if (!listenerPass || typeof document === 'undefined') return;
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(listenerPass);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = listenerPass;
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
      setPassCopied(true);
      setTimeout(() => setPassCopied(false), 1800);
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

  const passPillLabel = isMounted && clientName ? clientName : '';

  // Route Visibility Rule: Hide global header when inside a listening room
  // Legacy invariant: text-[#7C3AED] dark:text-white font-semibold border-b-2 border-[#7C3AED] dark:border-[#8B5CF6]
  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  if (isRoomPage) {
    return null;
  }

  const isHomeActive = router.pathname === '/';
  const isRoomsActive = router.pathname === '/rooms';

  return (
    <header className="sticky top-0 z-50 w-full bg-[#F5F2EB]/[0.92] dark:bg-[#0B0A09]/[0.92] backdrop-blur-md border-b border-black/[0.11] dark:border-white/[0.10] transition-colors duration-200">
      <div className="max-w-[1440px] mx-auto px-2.5 sm:px-6 h-[52px] md:h-[58px] flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Left Zone: Brand Wordmark + Segmented Control [ Home | Rooms ] */}
        <div className="flex items-center gap-1.5 sm:gap-3 md:gap-5 min-w-0 shrink-0">
          <Link
            href="/"
            className="font-syne font-extrabold text-[14px] sm:text-lg md:text-[19px] tracking-[-0.03em] text-[var(--text-primary)] hover:opacity-90 transition-opacity shrink-0"
          >
            NOCTURNE
          </Link>

          {/* Clean Pill Navigation [ Home | Rooms ] (hidden on mobile; handled by MobileBottomNav) */}
          <nav
            aria-label="Main Navigation"
            className="relative hidden md:inline-grid grid-cols-2 items-center p-1 rounded-full bg-[#EAE5DC] dark:bg-[#1D1B18] border border-black/[0.11] dark:border-white/[0.10] shrink-0"
          >
            {(isHomeActive || isRoomsActive) && (
              <span
                aria-hidden="true"
                className={`nocturne-segment-pill pointer-events-none absolute top-1 bottom-1 left-1 z-0 w-[calc(50%-4px)] rounded-full transform-gpu ${
                  isRoomsActive ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
            )}
            <Link
              href="/"
              aria-current={isHomeActive ? 'page' : undefined}
              className={`relative z-10 w-[76px] inline-flex items-center justify-center py-1 text-center text-[13px] font-medium font-inter rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#EAE5DC] dark:focus-visible:ring-offset-[#1D1B18] ${
                isHomeActive
                  ? 'nocturne-segment-tab-active'
                  : 'text-[#5C564E] dark:text-[#ABA49A] hover:text-[#181512] dark:hover:text-[#F5F2EB]'
              }`}
            >
              Home
            </Link>
            <Link
              href="/rooms"
              aria-current={isRoomsActive ? 'page' : undefined}
              className={`relative z-10 w-[76px] inline-flex items-center justify-center py-1 text-center text-[13px] font-medium font-inter rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#EAE5DC] dark:focus-visible:ring-offset-[#1D1B18] ${
                isRoomsActive
                  ? 'nocturne-segment-tab-active'
                  : 'text-[#5C564E] dark:text-[#ABA49A] hover:text-[#181512] dark:hover:text-[#F5F2EB]'
              }`}
            >
              Rooms
            </Link>
          </nav>
        </div>

        {/* Right Zone: Listener Pass + Theme Toggle + Create Room */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-3 min-w-0 shrink">

          {/* Zero-Friction Passwordless Listener Pass Pill & Studio Keycard */}
          <div className="relative min-w-0 shrink">
            <button
              type="button"
              onClick={() => setIsPassOpen((open) => !open)}
              aria-expanded={isPassOpen}
              aria-haspopup="dialog"
              aria-label={passPillLabel ? `${passPillLabel}, open Listener Pass` : 'Open Listener Pass'}
              className="btn-nocturne-glass btn-nocturne-chrome inline-flex min-h-[40px] h-10 sm:min-h-0 sm:h-9 px-2.5 sm:px-3 rounded-[10px] text-[12px] font-medium items-center gap-1.5 max-w-full min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#0B0A09]"
              title="Open Listener Pass"
            >
              <span className="max-w-[96px] sm:max-w-[150px] truncate inline-flex items-center">
                {passPillLabel ? (
                  passPillLabel
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-block w-14 h-3 rounded bg-black/10 dark:bg-white/10"
                  />
                )}
              </span>
              <ChevronDown className={`w-3 h-3 opacity-60 shrink-0 transition-transform ${isPassOpen ? 'rotate-180' : ''}`} />
            </button>

            {isMounted &&
              isPassOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <div className="fixed inset-0 z-[130]">
                  {/* Light unblurred dim on mobile (above MobileBottomNav); transparent & unblurred on desktop */}
                  <div
                    className="fixed inset-0 bg-black/35 sm:bg-transparent sm:backdrop-blur-none"
                    onClick={() => setIsPassOpen(false)}
                  />

                  {/* Positioned Studio Keycard: centered on mobile, top-right anchored on desktop */}
                  <div className="relative z-10 max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-center sm:block pointer-events-none">
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Listener Pass"
                      className="nocturne-popover-tr pointer-events-auto relative w-[calc(100vw-2rem)] max-w-[380px] sm:w-[370px] sm:absolute sm:right-6 sm:top-[66px]"
                    >
                      <div
                        onPointerMove={(e) => {
                          if (e.pointerType !== 'mouse') return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (rect.width <= 0 || rect.height <= 0) return;
                          const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                          const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
                          const ry = ((px - 0.5) * 10).toFixed(2);
                          const rx = ((0.5 - py) * 10).toFixed(2);
                          e.currentTarget.style.setProperty('--rx', `${rx}deg`);
                          e.currentTarget.style.setProperty('--ry', `${ry}deg`);
                          e.currentTarget.style.setProperty('--shine-x', `${Math.round(px * 100)}%`);
                          e.currentTarget.style.setProperty('--shine-y', `${Math.round(py * 100)}%`);
                        }}
                        onPointerLeave={(e) => {
                          e.currentTarget.style.setProperty('--rx', '0deg');
                          e.currentTarget.style.setProperty('--ry', '0deg');
                        }}
                        onPointerCancel={(e) => {
                          e.currentTarget.style.setProperty('--rx', '0deg');
                          e.currentTarget.style.setProperty('--ry', '0deg');
                        }}
                        className="nocturne-pass-tilt rounded-2xl overflow-hidden bg-[var(--bg-panel)] border border-[var(--border-strong)] shadow-2xl"
                      >
                      <div className="relative z-10 p-4 space-y-3.5">
                        {/* 1. Card Header: Listener Pass + Close */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-2 min-w-0">
                            <KeyRound className="w-3.5 h-3.5 text-[#F43F5E] shrink-0" />
                            <span className="text-xs font-semibold text-[var(--text-primary)] tracking-tight truncate">
                              Listener Pass
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsPassOpen(false)}
                            className="btn-nocturne-ghost min-h-[40px] min-w-[40px] w-10 h-10 -mr-1.5 -my-1 rounded-xl inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                            aria-label="Close Listener Pass"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        {/* 2. Inline Editable Listener Name */}
                        <div>
                          {isEditingName ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                commitDisplayName();
                                setIsEditingName(false);
                              }}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                ref={nameInputRef}
                                id="listener-pass-name"
                                type="text"
                                value={displayNameDraft}
                                maxLength={30}
                                onChange={(e) => setDisplayNameDraft(e.target.value)}
                                placeholder="Choose a nickname..."
                                aria-label="Display name"
                                className="flex-1 min-w-0 min-h-[40px] h-10 px-3 rounded-xl bg-[var(--bg-recessed)] border border-[#F43F5E]/60 text-base sm:text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[#F43F5E]/25 transition-colors"
                              />
                              <button
                                type="submit"
                                className="btn-nocturne-primary min-h-[40px] min-w-[40px] w-10 h-10 rounded-xl inline-flex items-center justify-center shrink-0"
                                aria-label="Save display name"
                                title="Save name"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                            </form>
                          ) : (
                            <div className="flex items-center justify-between gap-2 min-h-[40px]">
                              <button
                                type="button"
                                onClick={startEditingName}
                                className="group inline-flex items-center gap-2 min-w-0 max-w-full py-1 px-1.5 -ml-1.5 rounded-lg hover:bg-[var(--bg-recessed)]/70 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
                                aria-label="Edit display name inline"
                              >
                                <span className="text-xl font-semibold tracking-tight text-[var(--text-primary)] truncate">
                                  {passPillLabel}
                                </span>
                                <Pencil className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[#F43F5E] transition-colors shrink-0" />
                              </button>
                              {nameSavedBadge && (
                                <span className="nocturne-icon-swap shrink-0 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-700/25 dark:border-emerald-400/30">
                                  Saved ✓
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* 3. Stamped Serial Code Plate */}
                        <div className="rounded-xl bg-[var(--bg-recessed)] border border-[var(--border-subtle)] p-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <code className="font-mono text-[13px] font-semibold text-[var(--text-primary)] tracking-[0.18em] truncate pl-1">
                              {listenerPass}
                            </code>
                            <button
                              type="button"
                              onClick={() => void handleCopyPass()}
                              className="btn-nocturne-glass min-w-[88px] min-h-[40px] h-10 sm:min-h-[36px] sm:h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                            >
                              <span key={passCopied ? 'pass-copied' : 'pass-copy'} className="nocturne-icon-swap inline-flex items-center">
                                {passCopied ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                              </span>
                              <span>{passCopied ? 'Copied ✓' : 'Copy'}</span>
                            </button>
                          </div>
                          <p className="text-[12px] text-[#625C54] dark:text-[#968F86] pl-1 leading-snug">
                            Keeps your name and saved rooms synced across devices.
                          </p>
                        </div>

                        {/* 4. Collapsible "Link Another Device" Accordion */}
                        <div className="pt-1 border-t border-dashed border-[var(--border-strong)]">
                          <button
                            type="button"
                            onClick={() => setIsLinkDeviceOpen((prev) => !prev)}
                            aria-expanded={isLinkDeviceOpen}
                            className="w-full min-h-[40px] px-2 -mx-0.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F43F5E]/60"
                          >
                            <span className="inline-flex items-center gap-2">
                              <ArrowLeftRight className="w-3.5 h-3.5 text-[#F43F5E]" />
                              <span>Link Another Device</span>
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 opacity-70 transition-transform duration-200 ${
                                isLinkDeviceOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          <div
                            aria-hidden={!isLinkDeviceOpen}
                            className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                              isLinkDeviceOpen ? 'grid-rows-[1fr] opacity-100 mt-2' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                            }`}
                          >
                            <div className="overflow-hidden">
                              <form onSubmit={handleSyncOtherDevice} className="space-y-1.5 pb-0.5">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    id="listener-pass-link-input"
                                    type="text"
                                    tabIndex={isLinkDeviceOpen ? 0 : -1}
                                    value={linkCodeInput}
                                    onChange={(e) => {
                                      setLinkCodeInput(e.target.value);
                                      if (syncFeedback) setSyncFeedback(null);
                                    }}
                                    placeholder="PASTE NCT-XXXX-XXXX"
                                    aria-label="Paste Listener Pass code"
                                    className="flex-1 min-w-0 min-h-[40px] h-10 px-3 rounded-lg bg-[var(--bg-recessed)] border border-[var(--border-subtle)] focus:border-[#F43F5E]/60 text-base sm:text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none uppercase transition-colors"
                                  />
                                  <button
                                    type="submit"
                                    tabIndex={isLinkDeviceOpen ? 0 : -1}
                                    disabled={isSyncingPass || !linkCodeInput.trim()}
                                    className="btn-nocturne-glass min-h-[40px] h-10 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40"
                                  >
                                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingPass ? 'animate-spin' : ''}`} />
                                    <span>Sync</span>
                                  </button>
                                </div>
                                {syncFeedback && (
                                  <p
                                    className={`text-[12px] px-0.5 ${
                                      syncFeedback.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-300'
                                    }`}
                                  >
                                    {syncFeedback.text}
                                  </p>
                                )}
                              </form>
                            </div>
                          </div>
                        </div>
                      </div>
                      </div>
                    </div>
                  </div>
                </div>,
                document.body
              )}
          </div>

          {/* Theme Toggle Button */}
          <button
            type="button"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const isKeyboard = e.clientX === 0 && e.clientY === 0;
              const x = isKeyboard ? rect.left + rect.width / 2 : e.clientX;
              const y = isKeyboard ? rect.top + rect.height / 2 : e.clientY;
              toggleTheme({ x, y });
            }}
            className="btn-nocturne-glass btn-nocturne-chrome min-h-[40px] min-w-[40px] w-10 h-10 sm:min-h-0 sm:min-w-0 sm:w-9 sm:h-9 rounded-[10px] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#0B0A09]"
            aria-label="Switch theme"
            title={isMounted ? `Switch theme (${theme === 'dark' ? 'Dark' : 'Light'})` : 'Switch theme'}
          >
            <span className="nocturne-icon-swap inline-flex items-center justify-center">
              <Moon className="w-3.5 h-3.5 md:w-4 md:h-4 text-[#181512] inline-block dark:hidden transition-transform hover:-rotate-12" aria-hidden="true" />
              <Sun className="w-3.5 h-3.5 md:w-4 md:h-4 text-[#F5F2EB] hidden dark:inline-block transition-transform hover:rotate-45" aria-hidden="true" />
            </span>
          </button>

          {/* Subtle Secondary Start a Room Button (avoid duplicate above-the-fold CTA on '/' and '/rooms', hidden on mobile) */}
          {((!isHomeActive && !isRoomsActive) || isScrolled) && (
            <button
              type="button"
              onClick={() => setIsCreateRoomOpen(true)}
              className="hidden md:inline-flex h-9 px-3.5 btn-nocturne-primary font-inter font-medium text-[13px] rounded-[10px] items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#0B0A09]"
            >
              <span>Start a Room</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
