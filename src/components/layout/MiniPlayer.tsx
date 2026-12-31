import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Maximize2,
  Loader2,
  X,
} from 'lucide-react';
import {
  NOCTURNE_EASE,
  NOCTURNE_FLOAT_TILT_MAX_DEG,
  NOCTURNE_SPRING_FLOAT_LIFT,
  NOCTURNE_SPRING_FLOAT_SNAP,
  NOCTURNE_SPRING_FLOAT_TILT,
} from '@/lib/motion';
import { useLounge } from '@/context/LoungeContext';
import { usePreviewAudio } from '@/context/PreviewAudioContext';
import { TrackArtwork } from '@/components/shared/TrackArtwork';
import { PlayingEqualizer } from '@/components/shared/PlayingEqualizer';
import { formatRoomTitle } from '@/lib/utils';

export type MiniPlayerDock =
  | 'bottom-center'
  | 'bottom-right'
  | 'bottom-left'
  | 'top-right'
  | 'top-left';

const DOCK_STORAGE_KEY = 'nocturne-miniplayer-dock';
const DEFAULT_DOCK: MiniPlayerDock = 'bottom-center';
const ALL_DOCKS: MiniPlayerDock[] = [
  'bottom-center',
  'bottom-right',
  'bottom-left',
  'top-right',
  'top-left',
];

const SAFE_TOP_PX = 80;
const SAFE_LEFT_PX = 20;
const SAFE_RIGHT_PX = 20;
const SAFE_BOTTOM_PX = 20;
const CSS_ORIGIN_RIGHT_PX = 20;
const CSS_ORIGIN_BOTTOM_PX = 16;
const DRAG_THRESHOLD_PX = 5;
const EDGE_RESISTANCE = 0.18;
const VELOCITY_PROJECTION_SEC = 0.16;

interface AnchorCoords {
  left: number;
  top: number;
  dx: number;
  dy: number;
}

function isValidDock(val: string | null): val is MiniPlayerDock {
  return Boolean(val && (ALL_DOCKS as string[]).includes(val));
}

function computeDockMap(
  vw: number,
  vh: number,
  width: number,
  height: number
): Record<MiniPlayerDock, AnchorCoords> {
  const originLeft = vw - CSS_ORIGIN_RIGHT_PX - width;
  const originTop = vh - CSS_ORIGIN_BOTTOM_PX - height;
  const maxLeft = Math.max(SAFE_LEFT_PX, vw - SAFE_RIGHT_PX - width);
  const maxTop = Math.max(SAFE_TOP_PX, vh - SAFE_BOTTOM_PX - height);
  const centerLeft = Math.max(SAFE_LEFT_PX, Math.min(maxLeft, (vw - width) / 2));

  const make = (left: number, top: number): AnchorCoords => ({
    left,
    top,
    dx: left - originLeft,
    dy: top - originTop,
  });

  return {
    'bottom-center': make(centerLeft, maxTop),
    'bottom-right': make(maxLeft, maxTop),
    'bottom-left': make(SAFE_LEFT_PX, maxTop),
    'top-right': make(maxLeft, SAFE_TOP_PX),
    'top-left': make(SAFE_LEFT_PX, SAFE_TOP_PX),
  };
}

function pickNearestDock(
  projLeft: number,
  projTop: number,
  docks: Record<MiniPlayerDock, AnchorCoords>
): MiniPlayerDock {
  let best: MiniPlayerDock = DEFAULT_DOCK;
  let bestDist = Infinity;
  for (const key of ALL_DOCKS) {
    const a = docks[key];
    const dist = Math.hypot(projLeft - a.left, projTop - a.top);
    if (dist < bestDist) {
      bestDist = dist;
      best = key;
    }
  }
  return best;
}

function applyRubberBand(value: number, min: number, max: number): number {
  if (value < min) return min - (min - value) * EDGE_RESISTANCE;
  if (value > max) return max + (value - max) * EDGE_RESISTANCE;
  return value;
}

function getNeighborDock(current: MiniPlayerDock, key: string): MiniPlayerDock | null {
  if (key === 'ArrowLeft') {
    if (current === 'bottom-right') return 'bottom-center';
    if (current === 'bottom-center') return 'bottom-left';
    if (current === 'top-right') return 'top-left';
  }
  if (key === 'ArrowRight') {
    if (current === 'bottom-left') return 'bottom-center';
    if (current === 'bottom-center') return 'bottom-right';
    if (current === 'top-left') return 'top-right';
  }
  if (key === 'ArrowUp') {
    if (current === 'bottom-left') return 'top-left';
    if (current === 'bottom-right' || current === 'bottom-center') return 'top-right';
  }
  if (key === 'ArrowDown') {
    if (current === 'top-left') return 'bottom-left';
    if (current === 'top-right') return 'bottom-right';
  }
  return null;
}

interface GripHandleProps {
  onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  onDoubleClick: () => void;
}

const GripHandle: React.FC<GripHandleProps> = ({ onKeyDown, onDoubleClick }) => (
  <button
    type="button"
    data-grip-handle="true"
    aria-label="Move mini player"
    title="Drag to move, double-click to reset, or use arrow keys"
    onKeyDown={onKeyDown}
    onDoubleClick={onDoubleClick}
    className="nocturne-mini-grip hidden md:flex items-center justify-center w-4 h-9 -ml-0.5 rounded-[4px] cursor-grab active:cursor-grabbing touch-none shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
  >
    <span aria-hidden="true" className="grid grid-cols-2 gap-[3px]">
      {Array.from({ length: 6 }).map((_, i) => (
        <span
          key={i}
          className="nocturne-mini-grip-dot w-[2.5px] h-[2.5px] rounded-full transition-colors duration-150"
        />
      ))}
    </span>
  </button>
);

export const MiniPlayerBar: React.FC = () => {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const {
    currentRoom,
    currentTrack,
    isPlaying,
    playbackStatus,
    isPlaybackAdvancing,
    isMuted,
    isHost,
    canControlPlayback,
    togglePlay,
    skipTrack,
    toggleMute,
    leaveRoom,
    localTogglePersistentPlayer,
  } = useLounge();

  const {
    currentTrack: previewTrack,
    playerStatus: previewStatus,
    isPreviewActive,
    isMuted: isPreviewMuted,
    togglePlay: togglePreviewPlay,
    stepTrack: stepPreviewTrack,
    toggleMute: togglePreviewMute,
    stopPreview,
  } = usePreviewAudio();

  const isRoomPage = router.pathname === '/room' || router.pathname.startsWith('/room/');
  const isHomePage = router.pathname === '/';

  const hasActiveRoom = Boolean(currentRoom?.id && currentRoom?.slug && !isRoomPage);
  const showActiveRoomMini = Boolean(hasActiveRoom && currentTrack);
  const showPreviewMini = Boolean(!hasActiveRoom && !isRoomPage && !isHomePage && isPreviewActive && previewTrack);
  const isVisible = showActiveRoomMini || showPreviewMini;
  const isActivelySpinning =
    isPlaying &&
    isPlaybackAdvancing &&
    (playbackStatus === 'playing' || playbackStatus === 'muted');

  const chassisRef = useRef<HTMLElement | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [dock, setDock] = useState<MiniPlayerDock>(DEFAULT_DOCK);
  const [isDragging, setIsDragging] = useState(false);
  const [ghostDims, setGhostDims] = useState<{ w: number; h: number }>({ w: 384, h: 60 });

  const dockRef = useRef<MiniPlayerDock>(DEFAULT_DOCK);
  dockRef.current = dock;
  const dimsRef = useRef<{ w: number; h: number }>({ w: 384, h: 60 });
  const predictedDockRef = useRef<MiniPlayerDock>(DEFAULT_DOCK);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startDx: number;
    startDy: number;
    lastX: number;
    lastY: number;
    lastT: number;
    vx: number;
    vy: number;
    preDragDock: MiniPlayerDock;
    savedUserSelect: string;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startDx: 0,
    startDy: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    vx: 0,
    vy: 0,
    preDragDock: DEFAULT_DOCK,
    savedUserSelect: '',
  });

  // GPU-only MotionValues (zero per-frame React setState)
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const tiltRaw = useMotionValue(0);
  const rotate = useSpring(tiltRaw, NOCTURNE_SPRING_FLOAT_TILT);

  const ghostX = useMotionValue(0);
  const ghostY = useMotionValue(0);
  const ghostOpacity = useMotionValue(0);

  const persistDock = useCallback((next: MiniPlayerDock) => {
    try {
      window.localStorage.setItem(DOCK_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const moveToDock = useCallback(
    (targetDock: MiniPlayerDock, opts?: { instant?: boolean; vx?: number; vy?: number }) => {
      if (typeof window === 'undefined') return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const { w, h } = dimsRef.current;
      const map = computeDockMap(vw, vh, w, h);
      const coords = map[targetDock];

      if (opts?.instant || shouldReduceMotion) {
        x.set(coords.dx);
        y.set(coords.dy);
        scale.set(1);
        tiltRaw.set(0);
        return;
      }

      const clampVel = (v?: number) => Math.max(-900, Math.min(900, v ?? 0));
      animate(x, coords.dx, {
        ...NOCTURNE_SPRING_FLOAT_SNAP,
        velocity: clampVel(opts?.vx),
      });
      animate(y, coords.dy, {
        ...NOCTURNE_SPRING_FLOAT_SNAP,
        velocity: clampVel(opts?.vy),
      });
      animate(scale, 1, NOCTURNE_SPRING_FLOAT_LIFT);
      tiltRaw.set(0);
    },
    [shouldReduceMotion, x, y, scale, tiltRaw]
  );

  // Sync desktop breakpoint and persisted dock safely after mount (zero SSR mismatch)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const syncDesktop = () => setIsDesktop(mq.matches);
    syncDesktop();

    try {
      const saved = window.localStorage.getItem(DOCK_STORAGE_KEY);
      if (isValidDock(saved)) {
        setDock(saved);
        dockRef.current = saved;
        predictedDockRef.current = saved;
      }
    } catch {
      // Ignore storage access errors
    }

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', syncDesktop);
      return () => mq.removeEventListener('change', syncDesktop);
    }
    mq.addListener(syncDesktop);
    return () => mq.removeListener(syncDesktop);
  }, []);

  // Measure MiniPlayer dimensions via ResizeObserver and snap smoothly on resize
  useEffect(() => {
    if (!isVisible || !isDesktop) {
      x.set(0);
      y.set(0);
      scale.set(1);
      tiltRaw.set(0);
      return;
    }

    const measureAndSnap = (instant = false) => {
      const el = chassisRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          dimsRef.current = { w: Math.round(rect.width), h: Math.round(rect.height) };
          setGhostDims(dimsRef.current);
        }
      }
      moveToDock(dockRef.current, { instant });
    };

    const raf = requestAnimationFrame(() => measureAndSnap(true));

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && chassisRef.current) {
      ro = new ResizeObserver(() => {
        if (!dragStateRef.current.active) {
          measureAndSnap(false);
        }
      });
      ro.observe(chassisRef.current);
    }

    const onResize = () => {
      if (!dragStateRef.current.active) {
        measureAndSnap(false);
      }
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [isVisible, isDesktop, showPreviewMini, moveToDock, x, y, scale, tiltRaw]);

  const endDrag = useCallback(
    (cancel: boolean) => {
      const ds = dragStateRef.current;
      if (ds.pointerId !== null && chassisRef.current) {
        try {
          if (chassisRef.current.hasPointerCapture(ds.pointerId)) {
            chassisRef.current.releasePointerCapture(ds.pointerId);
          }
        } catch {
          // Safe release
        }
      }

      if (typeof document !== 'undefined' && ds.active) {
        document.body.style.userSelect = ds.savedUserSelect;
      }

      if (!ds.active) {
        ds.pointerId = null;
        return;
      }

      ds.active = false;
      ds.pointerId = null;
      setIsDragging(false);

      animate(ghostOpacity, 0, { duration: shouldReduceMotion ? 0.01 : 0.16, ease: NOCTURNE_EASE });

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const { w, h } = dimsRef.current;
      const map = computeDockMap(vw, vh, w, h);

      let targetDock = ds.preDragDock;
      if (!cancel) {
        const originLeft = vw - CSS_ORIGIN_RIGHT_PX - w;
        const originTop = vh - CSS_ORIGIN_BOTTOM_PX - h;
        const curLeft = originLeft + x.get();
        const curTop = originTop + y.get();
        const projLeft = Math.max(
          SAFE_LEFT_PX,
          Math.min(vw - SAFE_RIGHT_PX - w, curLeft + ds.vx * 1000 * VELOCITY_PROJECTION_SEC)
        );
        const projTop = Math.max(
          SAFE_TOP_PX,
          Math.min(vh - SAFE_BOTTOM_PX - h, curTop + ds.vy * 1000 * VELOCITY_PROJECTION_SEC)
        );
        targetDock = pickNearestDock(projLeft, projTop, map);
        setDock(targetDock);
        dockRef.current = targetDock;
        persistDock(targetDock);
      }

      moveToDock(targetDock, {
        vx: cancel ? 0 : ds.vx * 1000,
        vy: cancel ? 0 : ds.vy * 1000,
      });
    },
    [ghostOpacity, moveToDock, persistDock, shouldReduceMotion, x, y]
  );

  // Cancel cleanly on Escape, window blur, or unmount during active drag
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragStateRef.current.active) {
        e.preventDefault();
        endDrag(true);
      }
    };
    const onBlur = () => {
      if (dragStateRef.current.active) {
        endDrag(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
      if (dragStateRef.current.active && typeof document !== 'undefined') {
        document.body.style.userSelect = dragStateRef.current.savedUserSelect;
      }
    };
  }, [endDrag]);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDesktop) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const target = e.target as HTMLElement | null;
    if (
      target &&
      !target.closest('[data-grip-handle="true"]') &&
      target.closest('button, a, input, [role="slider"], [data-no-drag="true"]')
    ) {
      return;
    }

    const ds = dragStateRef.current;
    ds.active = false;
    ds.pointerId = e.pointerId;
    ds.startX = e.clientX;
    ds.startY = e.clientY;
    ds.startDx = x.get();
    ds.startDy = y.get();
    ds.lastX = e.clientX;
    ds.lastY = e.clientY;
    ds.lastT = performance.now();
    ds.vx = 0;
    ds.vy = 0;
    ds.preDragDock = dockRef.current;
    predictedDockRef.current = dockRef.current;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const ds = dragStateRef.current;
    if (!isDesktop || ds.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - ds.startX;
    const totalDy = e.clientY - ds.startY;

    if (!ds.active) {
      if (Math.hypot(totalDx, totalDy) < DRAG_THRESHOLD_PX) return;
      ds.active = true;
      ds.savedUserSelect = document.body.style.userSelect;
      document.body.style.userSelect = 'none';
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }

      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        dimsRef.current = { w: Math.round(rect.width), h: Math.round(rect.height) };
        setGhostDims(dimsRef.current);
      }

      const map = computeDockMap(window.innerWidth, window.innerHeight, dimsRef.current.w, dimsRef.current.h);
      const startGhost = map[dockRef.current];
      ghostX.set(startGhost.dx);
      ghostY.set(startGhost.dy);
      animate(ghostOpacity, 1, { duration: shouldReduceMotion ? 0.01 : 0.14, ease: NOCTURNE_EASE });

      if (!shouldReduceMotion) {
        animate(scale, 1.028, NOCTURNE_SPRING_FLOAT_LIFT);
      }
      setIsDragging(true);
    }

    const now = performance.now();
    const dt = Math.max(4, now - ds.lastT);
    const instVx = (e.clientX - ds.lastX) / dt;
    const instVy = (e.clientY - ds.lastY) / dt;
    ds.vx = ds.vx * 0.45 + instVx * 0.55;
    ds.vy = ds.vy * 0.45 + instVy * 0.55;
    ds.lastX = e.clientX;
    ds.lastY = e.clientY;
    ds.lastT = now;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { w, h } = dimsRef.current;
    const map = computeDockMap(vw, vh, w, h);

    const minDx = map['bottom-left'].dx;
    const maxDx = map['bottom-right'].dx;
    const minDy = map['top-right'].dy;
    const maxDy = map['bottom-right'].dy;

    const rawDx = ds.startDx + totalDx;
    const rawDy = ds.startDy + totalDy;
    const nextDx = shouldReduceMotion ? Math.max(minDx, Math.min(maxDx, rawDx)) : applyRubberBand(rawDx, minDx, maxDx);
    const nextDy = shouldReduceMotion ? Math.max(minDy, Math.min(maxDy, rawDy)) : applyRubberBand(rawDy, minDy, maxDy);

    x.set(nextDx);
    y.set(nextDy);

    if (!shouldReduceMotion) {
      const clampedTilt = Math.max(
        -NOCTURNE_FLOAT_TILT_MAX_DEG,
        Math.min(NOCTURNE_FLOAT_TILT_MAX_DEG, ds.vx * 1.45)
      );
      tiltRaw.set(clampedTilt);
    }

    const originLeft = vw - CSS_ORIGIN_RIGHT_PX - w;
    const originTop = vh - CSS_ORIGIN_BOTTOM_PX - h;
    const projLeft = originLeft + nextDx + ds.vx * 1000 * VELOCITY_PROJECTION_SEC;
    const projTop = originTop + nextDy + ds.vy * 1000 * VELOCITY_PROJECTION_SEC;
    const predicted = pickNearestDock(projLeft, projTop, map);

    if (predicted !== predictedDockRef.current) {
      predictedDockRef.current = predicted;
      const ghostCoords = map[predicted];
      if (shouldReduceMotion) {
        ghostX.set(ghostCoords.dx);
        ghostY.set(ghostCoords.dy);
      } else {
        animate(ghostX, ghostCoords.dx, { type: 'spring', stiffness: 420, damping: 36 });
        animate(ghostY, ghostCoords.dy, { type: 'spring', stiffness: 420, damping: 36 });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (dragStateRef.current.pointerId === e.pointerId) {
      endDrag(false);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLElement>) => {
    if (dragStateRef.current.pointerId === e.pointerId) {
      endDrag(true);
    }
  };

  const handleGripKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const next = getNeighborDock(dockRef.current, e.key);
    if (!next) return;
    e.preventDefault();
    setDock(next);
    dockRef.current = next;
    predictedDockRef.current = next;
    persistDock(next);
    moveToDock(next);
  };

  const handleGripDoubleClick = () => {
    if (dragStateRef.current.active || dragStateRef.current.pointerId !== null) {
      endDrag(true);
    } else {
      setIsDragging(false);
      animate(ghostOpacity, 0, { duration: shouldReduceMotion ? 0.01 : 0.14, ease: NOCTURNE_EASE });
    }
    setDock(DEFAULT_DOCK);
    dockRef.current = DEFAULT_DOCK;
    predictedDockRef.current = DEFAULT_DOCK;
    persistDock(DEFAULT_DOCK);
    moveToDock(DEFAULT_DOCK);
  };

  // Weighted mount entrance using GPU MotionValues (zero prop conflict with drag x/y/scale/rotate)
  useEffect(() => {
    if (!isVisible || !isDesktop || shouldReduceMotion) return;
    scale.set(0.96);
    animate(scale, 1, { duration: 0.32, ease: NOCTURNE_EASE });
  }, [isVisible, isDesktop, shouldReduceMotion, scale]);

  return (
    <AnimatePresence>
      {isVisible && (
        <React.Fragment key="miniplayer-desktop-shell">
          {/* Magnetic hairline ghost drop-zone indicator (visible strictly while dragging on desktop) */}
          {isDesktop && (
            <motion.div
              aria-hidden="true"
              style={{
                width: `${ghostDims.w}px`,
                height: `${ghostDims.h}px`,
                x: ghostX,
                y: ghostY,
                opacity: ghostOpacity,
              }}
              className="nocturne-mini-ghost pointer-events-none hidden md:block fixed bottom-4 right-5 z-[38] rounded-[10px]"
            />
          )}

          {/* Active Room Mini Player */}
          {showActiveRoomMini && currentTrack && (
            <motion.aside
              ref={chassisRef}
              aria-label="Active Room Mini-Player"
              data-dragging={isDragging ? 'true' : 'false'}
              data-mini-dock={dock}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, transition: { duration: 0.2, ease: NOCTURNE_EASE } }}
              transition={{ duration: 0.32, ease: NOCTURNE_EASE }}
              style={isDesktop ? { x, y, scale, rotate } : undefined}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className={`${isHomePage ? 'md:hidden ' : ''}nocturne-mini-chassis fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-96 ${
                isDragging ? 'z-[45]' : 'z-40'
              } rounded-full md:rounded-[10px] bg-[#FAF8F3]/[0.95] dark:bg-[#1A1714]/[0.95] backdrop-blur-md transform-gpu will-change-transform border border-black/[0.12] dark:border-[#EFECE4]/[0.14] shadow-[0_8px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.72)] px-2 py-1.5 md:p-2.5 flex items-center gap-2 md:cursor-grab ${
                isDragging ? 'md:cursor-grabbing' : ''
              }`}
            >
              <GripHandle onKeyDown={handleGripKeyDown} onDoubleClick={handleGripDoubleClick} />

              <Link
                href={`/room/${encodeURIComponent(currentRoom.slug)}`}
                aria-label={`Return to ${formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug}`}
                className="min-w-0 flex-1 flex items-center gap-2.5 rounded-full md:rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B53024] dark:focus-visible:ring-[#DF4A38]"
              >
                <TrackArtwork
                  src={
                    currentTrack.albumArt ||
                    (currentTrack.youtubeId
                      ? `https://i.ytimg.com/vi/${currentTrack.youtubeId}/hqdefault.jpg`
                      : null)
                  }
                  videoId={currentTrack.youtubeId}
                  alt={currentTrack.title}
                  size={36}
                  isActive={isActivelySpinning}
                  className="w-9 h-9 md:w-10 md:h-10 rounded-[8px] md:rounded-[4px] md:bg-[#0F0D0B] shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-[13px] md:font-serif font-semibold md:font-normal text-[#181512] dark:text-[#EFECE4] truncate leading-tight">
                    {currentTrack.title}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] md:text-[11.5px] text-[#4E473F] dark:text-[#B5AEA3] truncate">
                    <PlayingEqualizer isPlaying={isActivelySpinning} />
                    <span className="truncate">
                      {currentTrack.artist ||
                        formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) ||
                        currentRoom.slug}
                    </span>
                  </div>
                </div>
              </Link>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (canControlPlayback || isHost) {
                      togglePlay(true);
                    } else {
                      localTogglePersistentPlayer();
                    }
                  }}
                  className="btn-nocturne-primary md:nocturne-mini-keycap w-11 h-11 md:w-8 md:h-8 rounded-full md:rounded-[4px] flex items-center justify-center shrink-0 active:scale-95 transition-transform touch-manipulation"
                  title={isPlaying ? 'Pause' : 'Play'}
                  aria-label={isPlaying ? 'Pause track' : 'Play track'}
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 md:w-3.5 md:h-3.5 fill-current translate-x-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => toggleMute()}
                  className="hidden md:flex nocturne-mini-keycap w-8 h-8 rounded-[4px] items-center justify-center shrink-0"
                  title={isMuted ? 'Unmute audio' : 'Mute audio'}
                  aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>

                {isHost && (
                  <button
                    type="button"
                    onClick={() => skipTrack(true)}
                    className="hidden md:flex nocturne-mini-keycap w-8 h-8 rounded-[4px] items-center justify-center shrink-0"
                    title="Next track"
                    aria-label="Next track"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                )}

                <Link
                  href={`/room/${encodeURIComponent(currentRoom.slug)}`}
                  aria-label="Return to room"
                  title="Return to room"
                  className="hidden md:inline-flex nocturne-mini-keycap h-8 px-2 rounded-[4px] text-[11.5px] font-medium items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="w-3 h-3" aria-hidden="true" />
                  <span>Return</span>
                </Link>

                <button
                  type="button"
                  onClick={() => void leaveRoom()}
                  className="hidden md:inline-flex h-8 px-2 rounded-[4px] items-center justify-center text-[11.5px] font-medium text-[#4E473F] dark:text-[#B5AEA3] hover:text-[#DF4A38] transition-colors shrink-0"
                  title="Leave room"
                  aria-label="Leave room"
                >
                  Leave
                </button>
              </div>
            </motion.aside>
          )}

          {/* Persistent Preview Audio Mini Player (shown only on /rooms and non-/ non-/room routes when NOT in a room) */}
          {showPreviewMini && previewTrack && (
            <motion.aside
              ref={chassisRef}
              aria-label="Preview Audio Mini-Player"
              data-dragging={isDragging ? 'true' : 'false'}
              data-mini-dock={dock}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, transition: { duration: 0.2, ease: NOCTURNE_EASE } }}
              transition={{ duration: 0.32, ease: NOCTURNE_EASE }}
              style={isDesktop ? { x, y, scale, rotate } : undefined}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className={`nocturne-mini-chassis fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-[440px] ${
                isDragging ? 'z-[45]' : 'z-40'
              } rounded-full md:rounded-[10px] bg-[#FAF8F3]/[0.95] dark:bg-[#1A1714]/[0.95] backdrop-blur-md transform-gpu will-change-transform border border-black/[0.12] dark:border-[#EFECE4]/[0.14] shadow-[0_8px_28px_rgba(0,0,0,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.72)] px-2.5 py-1.5 md:p-2.5 flex items-center gap-2 md:cursor-grab ${
                isDragging ? 'md:cursor-grabbing' : ''
              }`}
            >
              <GripHandle onKeyDown={handleGripKeyDown} onDoubleClick={handleGripDoubleClick} />

              <Link
                href="/"
                aria-label="Open deck on homepage"
                className="min-w-0 flex-1 flex items-center gap-2.5 rounded-full md:rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
              >
                {/* Mini spinning vinyl disc */}
                <div
                  aria-hidden="true"
                  className="nocturne-vinyl-disc w-9 h-9 md:w-10 md:h-10 shrink-0 flex items-center justify-center animate-spin motion-reduce:animate-none"
                  style={{
                    animationDuration: '8s',
                    animationPlayState: previewStatus === 'playing' ? 'running' : 'paused',
                  }}
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-[#DFCFAF] border border-[#181512]/30 flex items-center justify-center">
                    <span className="w-1 h-1 rounded-full bg-[#181512]" />
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[13px] md:font-serif font-semibold md:font-normal text-[#181512] dark:text-[#EFECE4] truncate leading-tight">
                    {previewTrack.title}
                  </p>
                  <p className="mt-0.5 text-[11px] md:text-[11.5px] text-[#4E473F] dark:text-[#B5AEA3] truncate">
                    {previewStatus === 'buffering'
                      ? 'Buffering...'
                      : previewStatus === 'error'
                        ? 'Preview unavailable'
                        : previewTrack.artist || 'Curated preview'}
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => stepPreviewTrack(-1)}
                  aria-label="Previous preview track"
                  className="hidden md:flex w-7 h-7 rounded-[4px] items-center justify-center text-[#4E473F] dark:text-[#B5AEA3] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
                >
                  <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={togglePreviewPlay}
                  aria-label={previewStatus === 'playing' ? 'Pause preview audio' : 'Play preview audio'}
                  className="nocturne-mini-keycap w-10 h-10 md:w-8 md:h-8 rounded-full md:rounded-[4px] flex items-center justify-center shrink-0"
                >
                  {previewStatus === 'buffering' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : previewStatus === 'playing' ? (
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => stepPreviewTrack(1)}
                  aria-label="Next preview track"
                  className="hidden md:flex w-7 h-7 rounded-[4px] items-center justify-center text-[#4E473F] dark:text-[#B5AEA3] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={togglePreviewMute}
                  aria-label={isPreviewMuted ? 'Unmute preview audio' : 'Mute preview audio'}
                  className="hidden md:flex w-7 h-7 rounded-[4px] items-center justify-center text-[#4E473F] dark:text-[#B5AEA3] hover:text-[#181512] dark:hover:text-[#EFECE4] transition-colors shrink-0"
                >
                  {isPreviewMuted ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                <Link
                  href="/"
                  className="hidden md:inline-flex nocturne-mini-keycap h-8 px-2.5 rounded-[4px] text-[11.5px] font-medium items-center whitespace-nowrap shrink-0"
                >
                  Open deck
                </Link>

                <button
                  type="button"
                  onClick={stopPreview}
                  aria-label="Close preview audio"
                  title="Stop preview"
                  className="w-8 h-8 md:w-7 md:h-7 rounded-full md:rounded-[4px] inline-flex items-center justify-center text-[#4E473F] dark:text-[#B5AEA3] hover:text-[#DF4A38] transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </motion.aside>
          )}
        </React.Fragment>
      )}
    </AnimatePresence>
  );
};

export const MiniPlayer = MiniPlayerBar;
