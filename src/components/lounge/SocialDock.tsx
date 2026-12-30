import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useStickToBottom } from 'use-stick-to-bottom';
import { useLounge } from '@/context/LoungeContext';
import { formatLocalTime } from '@/lib/utils';
import { ExpressiveEmoji, EXPRESSIVE_REACTIONS } from '@/components/ui/ExpressiveEmoji';
import {
  Send,
  Smile,
  Music,
  MessageSquare,
  RotateCw,
  ArrowDown,
} from 'lucide-react';

const EMOJI_CATEGORIES = {
  Vibes: [...EXPRESSIVE_REACTIONS.map((r) => r.emoji), '✨', '🎶'],
  Faces: ['😂', '🥹', '😭', '😍', '🤯', '🫠', '😎', '🥳', '🥺', '💀', '🤍', '🤝'],
  Gestures: ['👏', '💯', '✌️', '🫰', '🫡', '🙏', '💪', '👀', '🙌', '🫶'],
} as const;

type EmojiCategory = keyof typeof EMOJI_CATEGORIES;

const getUserAvatarColor = (name: string): string => {
  const gradients = [
    'from-[#8B5CF6] to-[#7C3AED]',
    'from-[#EC4899] to-[#FF5C8A]',
    'from-[#06B6D4] to-[#38BDF8]',
    'from-[#10B981] to-[#34D399]',
    'from-[#F59E0B] to-[#FBBF24]',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return gradients[Math.abs(hash) % gradients.length];
};

export const SocialDock: React.FC<{ insideDrawer?: boolean }> = ({ insideDrawer = false }) => {
  const {
    currentRoom,
    chatMessages,
    sendChatMessage,
    retryChatMessage,
    clientName,
    setClientName,
    clientId,
    authUid,
    typingUsers,
    notifyTyping,
  } = useLounge();

  const [chatInput, setChatInput] = useState('');
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameInput, setEditNameInput] = useState('');
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [activeEmojiCategory, setActiveEmojiCategory] = useState<EmojiCategory>('Vibes');
  const [keyboardBottom, setKeyboardBottom] = useState(0);
  const [sendKick, setSendKick] = useState(false);
  const { scrollRef, contentRef, isAtBottom, scrollToBottom } = useStickToBottom({
    resize: 'smooth',
    initial: 'instant',
  });
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const changeNameBtnRef = useRef<HTMLButtonElement | null>(null);
  const emojiPickerRef = useRef<HTMLDivElement | null>(null);
  const typingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendKickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateKeyboardOffset = () => {
      if (window.innerWidth >= 1024) {
        setKeyboardBottom(0);
        return;
      }
      const nextOffset = Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)));
      setKeyboardBottom(nextOffset > 80 ? nextOffset : 0);
    };
    updateKeyboardOffset();
    vv.addEventListener('resize', updateKeyboardOffset);
    vv.addEventListener('scroll', updateKeyboardOffset);
    window.addEventListener('resize', updateKeyboardOffset);
    return () => {
      vv.removeEventListener('resize', updateKeyboardOffset);
      vv.removeEventListener('scroll', updateKeyboardOffset);
      window.removeEventListener('resize', updateKeyboardOffset);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current) {
        clearTimeout(typingIdleTimerRef.current);
      }
      if (sendKickTimerRef.current) {
        clearTimeout(sendKickTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isEmojiPickerOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) {
        setIsEmojiPickerOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsEmojiPickerOpen(false);
        chatInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isEmojiPickerOpen]);

  const handleInsertEmoji = (emoji: string) => {
    const input = chatInputRef.current;
    if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const nextVal = chatInput.slice(0, start) + emoji + chatInput.slice(end);
      setChatInput(nextVal);
      const nextCursor = start + emoji.length;
      requestAnimationFrame(() => {
        if (chatInputRef.current) {
          chatInputRef.current.focus();
          chatInputRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      });
      return;
    }

    setChatInput((prev) => prev + emoji);
    requestAnimationFrame(() => {
      chatInputRef.current?.focus();
    });
  };

  const handleJumpToBottom = useCallback(() => {
    void scrollToBottom({ animation: 'smooth' });
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [scrollToBottom, scrollRef]);

  useEffect(() => {
    if (keyboardBottom > 80 && isAtBottom) {
      void scrollToBottom('instant');
    }
  }, [keyboardBottom, isAtBottom, scrollToBottom]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    notifyTyping(false);
    sendChatMessage(text);
    setChatInput('');
    setSendKick(true);
    if (sendKickTimerRef.current) clearTimeout(sendKickTimerRef.current);
    sendKickTimerRef.current = setTimeout(() => setSendKick(false), 160);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editNameInput.trim();
    if (trimmed) {
      setClientName(trimmed);
      setIsEditingName(false);
    }
  };

  const sortedMessages = useMemo(() => {
    const withOrder = chatMessages.map((msg, idx) => {
      const raw = msg.createdAt || msg.timestamp;
      const parsed = raw ? new Date(raw).getTime() : NaN;
      return { msg, idx, ts: Number.isFinite(parsed) ? parsed : idx };
    });
    withOrder.sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.idx - b.idx));

    const result: typeof chatMessages = [];
    for (const entry of withOrder) {
      const m = entry.msg;
      if (m.isSystem && result.length > 0) {
        const last = result[result.length - 1];
        if (last.isSystem && last.text === m.text) {
          const prevTs = new Date(last.createdAt || last.timestamp || 0).getTime();
          if (!Number.isFinite(prevTs) || Math.abs(entry.ts - prevTs) < 15000) {
            continue;
          }
        }
      }
      result.push(m);
    }
    return result;
  }, [chatMessages]);

  return (
    <div className="h-full flex-1 min-h-0 min-w-0 w-full max-w-full overflow-hidden flex flex-col bg-[var(--bg-panel)] md:bg-transparent">
      {/* Calm editorial section header (desktop >= md) */}
      <div className="hidden md:flex px-3.5 py-2.5 border-b border-[var(--kissa-hairline)] items-center justify-between gap-2 shrink-0">
        <span className="font-serif text-[17px] leading-none font-normal text-[var(--kissa-ink)]">
          Room chat
        </span>
      </div>
      {/* ================================================================== */}
      {/* 1. SCROLLABLE MESSAGE STREAM (Borderless participant rows)          */}
      {/* ================================================================== */}
      <div className="relative flex-1 min-h-0 w-full max-w-full flex flex-col overflow-hidden">
      <div
        ref={scrollRef}
        tabIndex={0}
        role="log"
        aria-label="Room chat messages"
        data-base-ui-swipe-ignore="y"
        className={`flex-1 min-h-0 w-full max-w-full overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-2 md:px-3.5 md:py-2.5 custom-scrollbar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] md:dark:focus-visible:ring-[#EFECE4] focus-visible:ring-inset ${
          !insideDrawer && keyboardBottom > 80 ? 'max-lg:pb-[120px]' : ''
        }`}
      >
        <div ref={contentRef} className="flex flex-col gap-2.5 min-h-full">
        <div className="flex justify-center pt-0.5 pb-1">
          <span className="text-[10px] font-mono text-[var(--text-muted)] md:text-[var(--kissa-muted)] tracking-wide">
            Messages auto-delete after 15m
          </span>
        </div>
        {sortedMessages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-10 px-4 text-center">
            <MessageSquare className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-2 opacity-60" />
            <p className="text-xs font-semibold text-[var(--text-primary)]">Room chat is live</p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1 max-w-[200px]">
              Say hi or drop a reaction to the current soundscape.
            </p>
          </div>
        ) : (
          sortedMessages.map((msg, idx) => {
            const userName = msg.user?.name || (msg as any).userName || 'Listener';
            const userRole = msg.user?.role || (msg as any).userRole;
            const senderId = (msg as any).senderId || msg.user?.id || '';
            const selfIds = new Set([clientId, authUid].filter(Boolean));
            const isSelf = Boolean(senderId && selfIds.has(senderId));
            const isHost = userRole === 'host' || (Boolean(senderId) && senderId === currentRoom.host?.id);
            const isAdmin = !isHost && (userRole === 'cohost' || userRole === 'admin');
            const isFailed = Boolean(msg.failed || msg.text.endsWith('(failed to send)'));
            const displayBody = isFailed ? msg.text.replace(/\s*\(failed to send\)$/i, '') : msg.text;
            const isSystemMessage = Boolean(
              msg.isSystem === true ||
              (msg as any).type === 'system' ||
              msg.user?.id === 'system' ||
              (msg as any).senderId === 'system' ||
              /^(?:Queued (?:YouTube stream|track):|Queued · |Imported \d+ tracks?\b|(?:Room|Lounge) "[^"]+" opened\.)/i.test(msg.text)
            );

            // Understated Inline System / Queue / Presence Activity Row
            // (< md: original PRE_7C pill; >= md: quiet italic footnote)
            if (isSystemMessage) {
              const isPresenceNotice = Boolean(
                msg.isSystem && (msg.text.endsWith(' joined') || msg.text.endsWith(' left'))
              );
              const cleanText = msg.text
                .replace(/^🎵\s*/, '')
                .replace(/^Queued YouTube stream:\s*["']?(.+?)["']?$/i, 'Queued: $1');
              if (isPresenceNotice) {
                return (
                  <div key={msg.id} className="nocturne-msg-enter w-full max-w-full min-w-0 overflow-hidden">
                    <div className="md:hidden flex justify-center my-0.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[10px] text-[#5C564E] dark:text-[#ABA49A] font-mono">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            msg.text.endsWith(' joined') ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-zinc-500'
                          }`}
                        />
                        <span className="truncate max-w-[220px]">{cleanText}</span>
                      </span>
                    </div>
                    <p className="hidden md:block py-0.5 italic text-[12.5px] leading-snug text-[var(--kissa-ink)] opacity-55 truncate">
                      {cleanText}
                    </p>
                  </div>
                );
              }
              return (
                <div key={msg.id} className="nocturne-msg-enter w-full max-w-full min-w-0 overflow-hidden">
                  <div className="md:hidden flex justify-center my-1">
                    <div className="w-full max-w-full min-w-0 px-2.5 py-1 rounded-md bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[11px] text-[#5C564E] dark:text-[#ABA49A] flex items-center gap-1.5 shadow-sm font-mono overflow-hidden">
                      <Music className="w-3.5 h-3.5 text-[#625C54] dark:text-[#ABA49A] shrink-0" />
                      <span className="min-w-0 flex-1 break-words whitespace-normal">{cleanText}</span>
                    </div>
                  </div>
                  <p className="hidden md:block py-0.5 italic text-[12.5px] leading-snug text-[var(--kissa-ink)] opacity-55 break-words whitespace-normal">
                    {cleanText}
                  </p>
                </div>
              );
            }

            // Group consecutive human messages strictly by immutable senderId (never displayName)
            const prevMsg = idx > 0 ? sortedMessages[idx - 1] : null;
            const prevIsSystem = prevMsg
              ? Boolean(
                  prevMsg.isSystem === true ||
                  (prevMsg as any).type === 'system' ||
                  prevMsg.user?.id === 'system' ||
                  (prevMsg as any).senderId === 'system' ||
                  /^(?:Queued (?:YouTube stream|track):|Queued · |Imported \d+ tracks?\b|(?:Room|Lounge) "[^"]+" opened\.)/i.test(prevMsg.text)
                )
              : true;
            const prevSenderId = prevMsg ? ((prevMsg as any).senderId || prevMsg.user?.id || '') : '';
            const isGroupedWithPrev = Boolean(
              prevMsg && !prevIsSystem && senderId && prevSenderId && senderId === prevSenderId
            );

            // Standard Participant Message: Clean borderless layout
            const avatarGrad = getUserAvatarColor(userName);
            const initial = userName.trim().charAt(0).toUpperCase() || 'L';

            return (
              <div
                key={msg.id}
                className={`nocturne-msg-enter w-full max-w-full min-w-0 flex items-start gap-2.5 group overflow-hidden ${
                  isGroupedWithPrev ? '-mt-1.5' : ''
                }`}
              >
                {/* 24x24 Avatar Circle or alignment spacer when grouped */}
                {isGroupedWithPrev ? (
                  <div className="w-6 shrink-0" aria-hidden="true" />
                ) : (
                  <div
                    className={`w-6 h-6 rounded-full bg-gradient-to-tr ${avatarGrad} flex items-center justify-center shrink-0 mt-0.5 text-white text-[10px] font-semibold font-mono shadow-sm`}
                  >
                    {initial}
                  </div>
                )}

                {/* Content */}
                <div className="flex-1 min-w-0 w-full max-w-full overflow-hidden">
                  {!isGroupedWithPrev && (
                    <div className="flex items-center gap-1.5 leading-none mb-1">
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {userName}
                      </span>

                      {isSelf && (
                        <span className="rounded-md px-1 py-0.5 text-[9px] bg-[var(--bg-recessed)] border border-[var(--border-subtle)] text-[var(--text-muted)] font-mono font-medium shrink-0">
                          You
                        </span>
                      )}

                      {/* Needle Vermilion HOST Badge or Violet ADMIN Badge (WCAG AA contrast) */}
                      {isHost && userName !== 'NOCTURNE' && !msg.isSystem && (
                        <span className="rounded-md px-1.5 py-0.5 text-[9px] bg-[#B53024]/10 text-[#8A2218] dark:bg-[#E55343]/15 dark:text-[#F5F5F4] font-mono font-semibold tracking-wide shrink-0">
                          HOST
                        </span>
                      )}
                      {isAdmin && userName !== 'NOCTURNE' && !msg.isSystem && (
                        <span className="rounded-md px-1.5 py-0.5 text-[9px] bg-[#6D28D9]/12 text-[#5B21B6] dark:bg-[#8B5CF6]/20 dark:text-[#C4B5FD] font-mono font-semibold tracking-wide shrink-0">
                          ADMIN
                        </span>
                      )}

                      {/* Tabular Right Timestamp */}
                      <span className="nocturne-tabular text-[10px] font-mono text-[var(--text-muted)] ml-auto shrink-0">
                        {formatLocalTime(msg.createdAt || msg.timestamp)}
                      </span>
                    </div>
                  )}

                  {/* Clean Borderless Message Body */}
                  <div className="flex items-baseline gap-2 min-w-0">
                    <p className={`text-[13px] leading-relaxed break-words whitespace-normal min-w-0 flex-1 ${isFailed ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                      {displayBody}
                    </p>
                    {isGroupedWithPrev && (
                      <span className="nocturne-tabular text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                        {formatLocalTime(msg.createdAt || msg.timestamp)}
                      </span>
                    )}
                  </div>
                  {isFailed && (
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-rose-700 dark:text-rose-400">
                      <span>(failed to send)</span>
                      <button
                        type="button"
                        onClick={() => void retryChatMessage(msg.id)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-medium transition-colors"
                      >
                        <RotateCw className="w-2.5 h-2.5" />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        </div>
      </div>

      {/* Floating ↓ New messages pill when user scrolled up */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center z-20 transition-[opacity,transform] duration-200 ease-[var(--ease-out)] ${
          !isAtBottom && sortedMessages.length > 0
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-1'
        }`}
      >
        <button
          type="button"
          onClick={handleJumpToBottom}
          tabIndex={!isAtBottom && sortedMessages.length > 0 ? 0 : -1}
          className="pointer-events-auto nocturne-pressable nocturne-surface-ring inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181512] text-[#F5F2EB] dark:bg-[#F5F5F4] dark:text-[#0F0F10] text-[11px] font-medium shadow-lg"
        >
          <ArrowDown className="w-3 h-3 shrink-0" />
          <span>New messages</span>
        </button>
      </div>
      </div>

      {/* Instagram-Style Avatar + 3-Dot Typing Indicator */}
      {typingUsers.length > 0 && (
        <div
          aria-live="polite"
          className="px-3 pt-1.5 pb-0.5 flex items-center gap-2 shrink-0 bg-[var(--bg-panel)]"
        >
          <div className="flex -space-x-1.5 items-center shrink-0">
            {typingUsers.slice(0, 3).map((typer) => {
              const avatarGrad = getUserAvatarColor(typer.name);
              const initial = typer.name.trim().charAt(0).toUpperCase() || 'L';
              return (
                <span
                  key={typer.clientId}
                  title={typer.name}
                  className={`w-5 h-5 rounded-full bg-gradient-to-tr ${avatarGrad} ring-2 ring-[var(--bg-panel)] flex items-center justify-center text-white text-[9px] font-mono font-bold shadow-sm`}
                >
                  {initial}
                </span>
              );
            })}
          </div>
          <div className="h-6 px-2.5 rounded-full bg-[var(--bg-recessed)] border border-[var(--border-subtle)] inline-flex items-center gap-1 shadow-inner">
            <span
              className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] nocturne-typing-dot"
              style={{ animationDelay: '0ms' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] nocturne-typing-dot"
              style={{ animationDelay: '150ms' }}
            />
            <span
              className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)] nocturne-typing-dot"
              style={{ animationDelay: '300ms' }}
            />
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* 2. PINNED BOTTOM CHAT COMPOSER                                     */}
      {/* ================================================================== */}
      <div
        data-base-ui-swipe-ignore
        style={!insideDrawer && keyboardBottom > 80 ? { bottom: `${keyboardBottom}px` } : undefined}
        className={`shrink-0 p-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-black/10 dark:border-white/10 bg-[#FCFBF8]/95 dark:bg-[#0E0E10]/95 md:backdrop-blur-md lg:border-[var(--kissa-plane-1-border)] lg:bg-transparent ${
          !insideDrawer && keyboardBottom > 80
            ? 'max-lg:fixed max-lg:inset-x-0 max-lg:z-50 max-lg:pb-2.5 nocturne-bottom-dock max-lg:shadow-2xl'
            : ''
        }`}
      >
        {/* Identity Helper Line with Inline Rename */}
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          {isEditingName ? (
            <form onSubmit={handleSaveName} className="flex items-center gap-1.5 w-full">
              <span className="shrink-0">Chat as:</span>
              <input
                type="text"
                value={editNameInput}
                onChange={(e) => setEditNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    setEditNameInput(clientName);
                    setIsEditingName(false);
                    requestAnimationFrame(() => changeNameBtnRef.current?.focus());
                  }
                }}
                maxLength={24}
                className="flex-1 bg-[var(--bg-recessed)] border border-[var(--border-subtle)] px-2 py-1 rounded text-base lg:text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#181512] dark:focus:border-[#F5F2EB]"
                autoFocus
              />
              <button
                type="submit"
                className="text-xs text-[#181512] dark:text-[#F5F2EB] underline underline-offset-2 decoration-black/30 dark:decoration-white/30 hover:opacity-80 font-semibold shrink-0"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setIsEditingName(false)}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
              >
                Cancel
              </button>
            </form>
          ) : (
            <>
              <span className="truncate">
                Chatting as{' '}
                <strong className="font-mono font-medium text-[var(--text-primary)]">
                  {clientName}
                </strong>
              </span>
              <button
                ref={changeNameBtnRef}
                type="button"
                onClick={() => {
                  setEditNameInput(clientName);
                  setIsEditingName(true);
                }}
                className="text-[#181512] dark:text-[#F5F2EB] underline underline-offset-2 decoration-black/30 dark:decoration-white/30 hover:opacity-80 font-medium ml-2 shrink-0"
              >
                Change
              </button>
            </>
          )}
        </div>

        {/* Recessed Message Input Capsule */}
        <form onSubmit={handleSend} className="w-full relative" ref={emojiPickerRef as any}>
          {/* Interactive Smoked-Glass Emoji Picker Popover */}
          {isEmojiPickerOpen && (
            <div
              role="dialog"
              aria-label="Emoji Picker"
              className="absolute bottom-full right-0 mb-2 w-[264px] max-w-[calc(100vw-2rem)] rounded-xl bg-[#FCFBF8]/95 dark:bg-[#141311]/95 backdrop-blur-xl border border-black/10 dark:border-white/15 shadow-2xl p-2.5 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150"
            >
              {/* Category Tabs */}
              <div className="flex items-center gap-1 pb-2 mb-2 border-b border-[var(--border-subtle)]">
                {(Object.keys(EMOJI_CATEGORIES) as EmojiCategory[]).map((cat) => {
                  const isActive = activeEmojiCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setActiveEmojiCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[#F43F5E]/15 border border-[#F43F5E]/40 text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {/* Emoji Grid */}
              <div className="grid grid-cols-5 gap-1.5">
                {EMOJI_CATEGORIES[activeEmojiCategory].map((emoji) => {
                  const matched = EXPRESSIVE_REACTIONS.find((r) => r.emoji === emoji);
                  const label = matched ? `${matched.label} (${emoji})` : `Insert ${emoji}`;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleInsertEmoji(emoji)}
                      className="w-10 h-10 mx-auto rounded-lg hover:bg-black/[0.06] dark:hover:bg-white/[0.09] flex items-center justify-center transition-transform active:scale-90"
                      title={label}
                      aria-label={label}
                    >
                      <ExpressiveEmoji emoji={emoji} label={matched?.label} size={24} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="min-h-[44px] lg:min-h-0 lg:h-9 rounded-full lg:rounded-[5px] bg-[var(--bg-recessed)] dark:bg-[#080809] border border-black/[0.12] dark:border-[#222225] focus-within:bg-white dark:focus-within:bg-[#080809] focus-within:border-[#141416] focus-within:ring-2 focus-within:ring-black/[0.06] dark:focus-within:border-[#52525B] dark:focus-within:ring-0 lg:bg-[#FAF7F1] lg:dark:bg-[#110F0D] lg:border lg:border-[#181512]/[0.16] lg:dark:border-[#EFECE4]/[0.14] lg:focus-within:bg-[#FCF9F4] lg:dark:focus-within:bg-[#141210] lg:focus-within:border-[#181512]/50 lg:dark:focus-within:border-[#EFECE4]/42 lg:focus-within:ring-0 px-3.5 lg:pl-2.5 lg:pr-2 flex items-center gap-1.5 transition-all">
            <input
              ref={chatInputRef}
              type="text"
              value={chatInput}
              onChange={(e) => {
                const next = e.target.value;
                setChatInput(next);
                if (next.trim().length > 0) {
                  notifyTyping(true);
                  if (typingIdleTimerRef.current) {
                    clearTimeout(typingIdleTimerRef.current);
                  }
                  typingIdleTimerRef.current = setTimeout(() => {
                    typingIdleTimerRef.current = null;
                    notifyTyping(false);
                  }, 2500);
                } else {
                  if (typingIdleTimerRef.current) {
                    clearTimeout(typingIdleTimerRef.current);
                    typingIdleTimerRef.current = null;
                  }
                  notifyTyping(false);
                }
              }}
              onFocus={() => {
                if (isAtBottom) {
                  requestAnimationFrame(() => void scrollToBottom('instant'));
                }
              }}
              enterKeyHint="send"
              placeholder="Say something"
              className="flex-1 bg-transparent border-0 p-0 text-base lg:text-xs text-[var(--text-primary)] lg:text-[var(--kissa-ink)] placeholder:text-[var(--text-muted)] lg:placeholder:text-[var(--kissa-muted)] focus:ring-0 focus:outline-none outline-none min-w-0"
            />
            <button
              type="button"
              onClick={() => setIsEmojiPickerOpen((open) => !open)}
              aria-expanded={isEmojiPickerOpen}
              aria-label="Toggle emoji picker"
              className={`min-h-[40px] min-w-[40px] w-10 h-10 lg:min-h-0 lg:min-w-0 lg:w-7 lg:h-7 inline-flex items-center justify-center transition-colors p-1 rounded-full lg:rounded-[4px] shrink-0 ${
                isEmojiPickerOpen
                  ? 'text-[#B53024] dark:text-[#E55343] bg-[#B53024]/10 dark:bg-[#E55343]/15 lg:text-[#DF4A38] lg:bg-[#DF4A38]/10'
                  : 'text-[#3D352D] hover:text-[#181512] dark:text-[#C8C2B9] dark:hover:text-[#EFECE4] hover:bg-[#181512]/[0.06] dark:hover:bg-[#EFECE4]/[0.07]'
              }`}
              title="Emoji picker"
            >
              <Smile className="w-4 h-4" />
            </button>
            <button
              type="submit"
              disabled={!chatInput.trim()}
              className={`min-h-[36px] min-w-[36px] w-9 h-9 lg:min-h-0 lg:min-w-0 lg:w-7 lg:h-7 rounded-full lg:rounded-[4px] flex items-center justify-center shrink-0 transition-transform duration-150 active:scale-95 ${
                chatInput.trim()
                  ? 'bg-[#141312] text-[#F5F2EB] dark:bg-[#E8E8E6] dark:text-[#0A0A0B] lg:bg-[#181512] lg:text-[#F3EFE6] lg:dark:bg-[#EFECE4] lg:dark:text-[#12100E] shadow-sm'
                  : 'bg-[#181512]/[0.07] dark:bg-[#EFECE4]/[0.07] border border-[#181512]/[0.16] dark:border-[#EFECE4]/[0.14] text-[#4A4239] dark:text-[#B5AEA3] cursor-not-allowed'
              }`}
              title="Send Message"
              aria-label="Send message"
            >
              <Send
                className={`w-3.5 h-3.5 transition-transform duration-150 ease-[var(--ease-out)] ${
                  sendKick ? 'translate-x-[2px] -translate-y-[2px]' : ''
                }`}
              />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
