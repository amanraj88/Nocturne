import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { motion, LayoutGroup } from 'framer-motion';
import { NOCTURNE_SPRING_TAB } from '@/lib/motion';
import { useLounge } from '@/context/LoungeContext';
import { useActiveRoomGuard } from '@/context/ActiveRoomGuardContext';
import { Tooltip } from '@/components/ui/Tooltip';
import { LetterSwap } from '@/components/ui/LetterSwap';
import { TactileLetterSwap } from '@/components/ui/tactile/TactileLetterSwap';
import { NocturneWordmark } from '@/components/ui/NocturneWordmark';
import {
  DEFAULT_SPIDER_ASSET_SRC,
  NocturneHangingSpider,
  NocturneWordmarkSilk,
  type SpiderMode,
} from '@/components/home/NocturneSpider';
import { playClick } from '@/lib/tactileAudio';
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
  const { guardRoomAction } = useActiveRoomGuard();

  const [isMounted, setIsMounted] = useState(false);
  const [themeSwapTick, setThemeSwapTick] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isScrolledForCta, setIsScrolledForCta] = useState(false);
  const [isCreateRoomPending, setIsCreateRoomPending] = useState(false);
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
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
      setIsScrolledForCta(window.scrollY > 180);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    let pendingTimer: ReturnType<typeof setTimeout> | null = null;
    const handleStart = () => {
      if (pendingTimer) clearTimeout(pendingTimer);
      pendingTimer = setTimeout(() => setIsCreateRoomPending(true), 150);
    };
    const handleDone = () => {
      if (pendingTimer) clearTimeout(pendingTimer);
      setIsCreateRoomPending(false);
    };
    router.events.on('routeChangeStart', handleStart);
    router.events.on('routeChangeComplete', handleDone);
    router.events.on('routeChangeError', handleDone);
    return () => {
      if (pendingTimer) clearTimeout(pendingTimer);
      router.events.off('routeChangeStart', handleStart);
      router.events.off('routeChangeComplete', handleDone);
      router.events.off('routeChangeError', handleDone);
    };
  }, [router.events]);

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

  const tabParam = typeof router.query.tab === 'string' ? router.query.tab : '';
  const isHomeActive = router.pathname === '/';
  const isMyRoomsActive =
    router.pathname === '/rooms' && (tabParam === 'my' || tabParam === 'my-rooms');
  const isDiscoverActive = router.pathname === '/rooms' && !isMyRoomsActive;
  const isRoomsActive = router.pathname === '/rooms';
  const spiderMode: SpiderMode = isRoomsActive ? 'perched' : 'web-only';

  return (
    <>
      {/* Mobile (< 768px): Exact PRE_7A Header across / and /rooms */}
      <header
        className={`md:hidden sticky top-0 z-50 w-full transition-colors duration-200 ${
          isScrolled
            ? 'bg-[#F5F2EB]/[0.92] dark:bg-[#000000]/[0.92] backdrop-blur-xl border-b border-black/[0.11] dark:border-[#242426]'
            : 'bg-[#F5F2EB]/[0.88] dark:bg-[#000000]/[0.88] backdrop-blur-xl border-b-0'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-[52px] flex items-center justify-between gap-2">
          <Link
            href="/"
            className="nocturne-pressable inline-flex items-center font-syne font-extrabold text-[15px] sm:text-lg tracking-[-0.03em] text-[var(--text-primary)] hover:opacity-90 transition-opacity shrink-0"
          >
            <span>NOCTURNE</span>
          </Link>

          <div className="flex items-center justify-end gap-1.5 min-w-0 shrink">
            <Tooltip
              content={
                isMounted
                  ? theme === 'dark'
                    ? 'Switch to Light Mode'
                    : 'Switch to Dark Mode'
                  : 'Switch theme'
              }
              side="bottom"
            >
              <button
                type="button"
                onClick={(e) => {
                  setThemeSwapTick((n) => n + 1);
                  toggleTheme(e.currentTarget);
                }}
                className="nocturne-pressable btn-nocturne-glass btn-nocturne-chrome min-h-[44px] min-w-[44px] w-11 h-11 rounded-full flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000]"
                aria-label={
                  isMounted
                    ? theme === 'dark'
                      ? 'Switch to Light Mode'
                      : 'Switch to Dark Mode'
                    : 'Switch theme'
                }
              >
                <span
                  key={themeSwapTick > 0 ? `m-toggle-${themeSwapTick}` : 'ssr-mobile'}
                  className={`nocturne-icon-blur-swap duration-[180ms] inline-flex items-center justify-center ${
                    themeSwapTick > 0 ? 'nocturne-theme-icon-swap' : ''
                  }`}
                >
                  <Moon className="w-4 h-4 text-[#181512] inline-block dark:hidden" aria-hidden="true" />
                  <Sun className="w-4 h-4 text-[#F5F2EB] hidden dark:inline-block" aria-hidden="true" />
                </span>
              </button>
            </Tooltip>

            <button
              type="button"
              aria-disabled={isCreateRoomPending || undefined}
              onClick={() => setIsCreateRoomOpen(true)}
              className="nocturne-pressable inline-flex items-center justify-center min-h-[36px] h-9 px-3.5 rounded-full bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] text-[13px] font-semibold tracking-[-0.01em] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#000000]"
            >
              <span>{isCreateRoomPending ? 'Opening...' : 'New Room'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Desktop (>= 768px): Pass 7D Warm Listening Bar Header (hidden on / where LandingTopBar renders) */}
      {router.pathname !== '/' && (
      <header className="nocturne-kissa-header hidden md:block sticky top-0 z-50 w-full border-b border-[var(--kissa-hairline)] bg-[var(--kissa-canvas)] transition-colors duration-200">
      <div className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 h-16 flex items-center justify-between gap-4">
        {/* Left Zone: Locked NOCTURNE wordmark + borderless underline nav */}
        <div className="flex items-center gap-6 min-w-0 shrink-0">
          <div className="relative inline-flex items-center overflow-visible shrink-0">
            <Link
              href="/"
              className="nocturne-pressable relative inline-flex items-center overflow-visible hover:opacity-90 transition-opacity shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
            >
              <NocturneWordmark />
              <NocturneWordmarkSilk visible />
            </Link>
            <NocturneHangingSpider
              assetSrc={DEFAULT_SPIDER_ASSET_SRC}
              mode={spiderMode}
            />
          </div>

          <LayoutGroup id="kissa-header-nav">
          <nav
            aria-label="Main Navigation"
            className="hidden md:flex items-center gap-1 shrink-0"
          >
            <Link
              href="/"
              aria-current={isHomeActive ? 'page' : undefined}
              className={`relative px-2.5 py-1.5 text-[13.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[5px] ${
                isHomeActive
                  ? 'text-[var(--kissa-ink)]'
                  : 'text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.04]'
              }`}
            >
              <LetterSwap label="Home" className="relative z-10" />
              {isHomeActive && (
                <motion.span
                  layoutId="kissa-header-active-tab"
                  transition={NOCTURNE_SPRING_TAB}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[5px] bg-[#181512]/[0.06] dark:bg-[#EFECE4]/[0.06]"
                >
                  <span className="absolute left-2.5 right-2.5 bottom-0 h-[1.5px] bg-[#181512] dark:bg-[#EFECE4]" />
                </motion.span>
              )}
            </Link>
            <Link
              href="/rooms"
              aria-current={isDiscoverActive ? 'page' : undefined}
              className={`relative px-2.5 py-1.5 text-[13.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[5px] ${
                isDiscoverActive
                  ? 'text-[var(--kissa-ink)]'
                  : 'text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.04]'
              }`}
            >
              <LetterSwap label="Rooms" className="relative z-10" />
              {isDiscoverActive && (
                <motion.span
                  layoutId="kissa-header-active-tab"
                  transition={NOCTURNE_SPRING_TAB}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[5px] bg-[#181512]/[0.06] dark:bg-[#EFECE4]/[0.06]"
                >
                  <span className="absolute left-2.5 right-2.5 bottom-0 h-[1.5px] bg-[#181512] dark:bg-[#EFECE4]" />
                </motion.span>
              )}
            </Link>
            <Link
              href="/rooms?tab=my"
              aria-current={isMyRoomsActive ? 'page' : undefined}
              className={`relative px-2.5 py-1.5 text-[13.5px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[5px] ${
                isMyRoomsActive
                  ? 'text-[var(--kissa-ink)]'
                  : 'text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-[#181512]/[0.04] dark:hover:bg-[#EFECE4]/[0.04]'
              }`}
            >
              <LetterSwap label="My rooms" className="relative z-10" />
              {isMyRoomsActive && (
                <motion.span
                  layoutId="kissa-header-active-tab"
                  transition={NOCTURNE_SPRING_TAB}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-[5px] bg-[#181512]/[0.06] dark:bg-[#EFECE4]/[0.06]"
                >
                  <span className="absolute left-2.5 right-2.5 bottom-0 h-[1.5px] bg-[#181512] dark:bg-[#EFECE4]" />
                </motion.span>
              )}
            </Link>
          </nav>
          </LayoutGroup>
        </div>

        {/* Right Zone: Listener Pass + Theme Toggle + Open a room */}
        <div className="flex items-center justify-end gap-2.5 sm:gap-4 min-w-0 shrink">
          {/* Zero-Friction Passwordless Listener Pass Trigger & Studio Keycard */}
          <div className="relative hidden md:block min-w-0 shrink">
            <button
              type="button"
              onClick={() => {
                playClick();
                setIsPassOpen((open) => !open);
              }}
              aria-expanded={isPassOpen}
              aria-haspopup="dialog"
              aria-label={passPillLabel ? `${passPillLabel}, open Listener Pass` : 'Open Listener Pass'}
              className="nocturne-hw-btn min-h-[36px] h-9 px-3 rounded-[4px] text-[12.5px] font-medium inline-flex items-center gap-1.5 max-w-full min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
              title="Open Listener Pass"
            >
              <span className="max-w-[130px] truncate inline-flex items-center">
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
          </div>

          {/* Borderless Theme Toggle */}
          <Tooltip
            content={
              isMounted
                ? theme === 'dark'
                  ? 'Switch to Light Mode'
                  : 'Switch to Dark Mode'
                : 'Switch theme'
            }
            side="bottom"
          >
            <button
              type="button"
              onClick={(e) => {
                setThemeSwapTick((n) => n + 1);
                toggleTheme(e.currentTarget);
              }}
              className="nocturne-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-[4px] flex items-center justify-center shrink-0 text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)]"
              aria-label={
                isMounted
                  ? theme === 'dark'
                    ? 'Switch to Light Mode'
                    : 'Switch to Dark Mode'
                  : 'Switch theme'
              }
            >
              <span
                key={themeSwapTick > 0 ? `d-toggle-${themeSwapTick}` : 'ssr'}
                className={`nocturne-icon-blur-swap duration-[180ms] inline-flex items-center justify-center ${
                  themeSwapTick > 0 ? 'nocturne-theme-icon-swap' : ''
                }`}
              >
                <Moon className="w-[17px] h-[17px] inline-block dark:hidden" aria-hidden="true" />
                <Sun className="w-[17px] h-[17px] hidden dark:inline-block" aria-hidden="true" />
              </span>
            </button>
          </Tooltip>

          {/* Machined Open a room Primary Keycap */}
          <button
            type="button"
            aria-disabled={isCreateRoomPending || undefined}
            onClick={() => {
              playClick();
              guardRoomAction({
                onProceed: () => setIsCreateRoomOpen(true),
              });
            }}
            className="nocturne-hw-btn-primary rounded-[4px] min-h-[40px] sm:min-h-0 sm:h-9 px-3.5 text-[13px] font-medium inline-flex items-center justify-center whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--kissa-canvas)]"
          >
            <TactileLetterSwap label={isCreateRoomPending ? 'Opening…' : 'Open a room'} />
          </button>
        </div>
      </div>
      </header>
      )}

      {/* Single Shared Studio Keycard Portal (zero duplicate dialogs/IDs) */}
      {isMounted &&
        isPassOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[130]">
            <div
              className="fixed inset-0 bg-black/35 sm:bg-transparent sm:backdrop-blur-none"
              onClick={() => setIsPassOpen(false)}
            />
            <div className="relative z-10 w-full max-w-[1480px] mx-auto h-full px-5 sm:px-8 lg:px-10 xl:px-12 flex items-center justify-center sm:block pointer-events-none">
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Listener Pass"
                className="nocturne-popover-tr pointer-events-auto relative w-[calc(100vw-2rem)] max-w-[380px] sm:w-[370px] sm:absolute sm:right-8 lg:right-10 xl:right-12 sm:top-[70px]"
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
                  className="nocturne-pass-tilt rounded-2xl overflow-hidden bg-[var(--kissa-surface)] border border-[var(--kissa-hairline)] shadow-2xl"
                >
                  <div className="relative z-10 p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2 min-w-0">
                        <KeyRound className="w-3.5 h-3.5 text-[#DF4A38] shrink-0" />
                        <span className="text-xs font-semibold text-[var(--kissa-ink)] tracking-tight truncate">
                          Listener Pass
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsPassOpen(false)}
                        className="btn-nocturne-ghost min-h-[40px] min-w-[40px] w-10 h-10 -mr-1.5 -my-1 rounded-xl inline-flex items-center justify-center text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] shrink-0"
                        aria-label="Close Listener Pass"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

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
                            className="flex-1 min-w-0 min-h-[40px] h-10 px-3 rounded-[4px] bg-[var(--kissa-canvas)] border border-[#DF4A38]/60 text-base sm:text-sm font-medium text-[var(--kissa-ink)] placeholder:text-[var(--kissa-muted)] focus:outline-none transition-colors"
                          />
                          <button
                            type="submit"
                            className="btn-nocturne-primary min-h-[40px] min-w-[40px] w-10 h-10 rounded-[4px] inline-flex items-center justify-center shrink-0"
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
                            className="group inline-flex items-center gap-2 min-w-0 max-w-full py-1 px-1.5 -ml-1.5 rounded-[4px] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]/60"
                            aria-label="Edit display name inline"
                          >
                            <span className="font-serif text-xl tracking-tight text-[var(--kissa-ink)] truncate">
                              {passPillLabel}
                            </span>
                            <Pencil className="w-3.5 h-3.5 text-[var(--kissa-muted)] group-hover:text-[#DF4A38] transition-colors shrink-0" />
                          </button>
                          {nameSavedBadge && (
                            <span className="nocturne-icon-swap shrink-0 px-2 py-0.5 rounded-[3px] text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-400 border border-emerald-700/25 dark:border-emerald-400/30">
                              Saved ✓
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="rounded-[4px] bg-[var(--kissa-canvas)] border border-[var(--kissa-hairline)] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <code className="font-mono text-[13px] font-semibold text-[var(--kissa-ink)] tracking-[0.18em] truncate pl-1">
                          {listenerPass}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyPass()}
                          className="btn-nocturne-glass min-w-[88px] min-h-[40px] h-10 sm:min-h-[36px] sm:h-9 px-3 rounded-[4px] text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                        >
                          <span key={passCopied ? 'pass-copied' : 'pass-copy'} className="nocturne-icon-swap inline-flex items-center">
                            {passCopied ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </span>
                          <span>{passCopied ? 'Copied ✓' : 'Copy'}</span>
                        </button>
                      </div>
                      <p className="text-[12px] text-[var(--kissa-muted)] pl-1 leading-snug">
                        Keeps your name and saved rooms synced across devices.
                      </p>
                    </div>

                    <div className="pt-1 border-t border-dashed border-[var(--kissa-hairline)]">
                      <button
                        type="button"
                        onClick={() => setIsLinkDeviceOpen((prev) => !prev)}
                        aria-expanded={isLinkDeviceOpen}
                        className="w-full min-h-[40px] px-2 -mx-0.5 rounded-[4px] flex items-center justify-between gap-2 text-xs font-medium text-[var(--kissa-muted)] hover:text-[var(--kissa-ink)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]/60"
                      >
                        <span className="inline-flex items-center gap-2">
                          <ArrowLeftRight className="w-3.5 h-3.5 text-[#DF4A38]" />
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
                                className="flex-1 min-w-0 min-h-[40px] h-10 px-3 rounded-[4px] bg-[var(--kissa-canvas)] border border-[var(--kissa-hairline)] focus:border-[#DF4A38]/60 text-base sm:text-sm font-mono text-[var(--kissa-ink)] placeholder:text-[var(--kissa-muted)] focus:outline-none uppercase transition-colors"
                              />
                              <button
                                type="submit"
                                tabIndex={isLinkDeviceOpen ? 0 : -1}
                                disabled={isSyncingPass || !linkCodeInput.trim()}
                                className="btn-nocturne-glass min-h-[40px] h-10 px-3.5 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40"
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
    </>
  );
};
