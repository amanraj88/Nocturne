import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';
import {
  NOCTURNE_EASE,
  NOCTURNE_DURATION,
  NOCTURNE_SPRING_TONEARM,
  NOCTURNE_SPRING_VINYL_SWAP,
} from '@/lib/motion';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Loader2,
  Maximize2,
} from 'lucide-react';
import { StarterTape } from '@/data/starterTapes';
import { useLounge } from '@/context/LoungeContext';
import { usePreviewAudio } from '@/context/PreviewAudioContext';
import { formatRoomTitle } from '@/lib/utils';
import { playClick } from '@/lib/tactileAudio';
import { Magnetic } from '@/components/ui/tactile/Magnetic';
import { SlidingNumber } from '@/components/ui/tactile/SlidingNumber';

export interface HeroTurntableDeckProps {
  previewTape?: StarterTape;
  onLaunchPreview?: (tape: StarterTape) => void;
}

/* Verified Technics SL-1200 + 12-inch LP orthographic proportions (viewBox 468 x 260) */
const VB_W = 468;
const VB_H = 260;
const PLATTER_CX = 178;
const PLATTER_CY = 130;
const R_PLATTER = 114;
const R_LP = 0.918 * R_PLATTER; // 104.65
const R_OUTER_GROOVE = 0.880 * R_PLATTER; // 100.32
const R_INNER_GROOVE = 0.363 * R_PLATTER; // 41.38
const R_LABEL = 0.301 * R_PLATTER; // 34.31
const R_PRESSING_RING = 0.208 * R_PLATTER; // 23.71
const R_DEADWAX_TEXT = (R_INNER_GROOVE + R_LABEL) / 2; // 37.85
const R_LOCKOUT = R_LABEL + 1.15;

/* Tonearm Law-of-Cosines geometry: D = 1.295 * R, L = 1.386 * R, offset = 22deg */
const ARM_DIST = 1.295 * R_PLATTER; // 147.63
const ARM_LEN = 1.386 * R_PLATTER; // 158.00
const PIVOT_DY = -58;
const PIVOT_DX = Math.sqrt(ARM_DIST * ARM_DIST - PIVOT_DY * PIVOT_DY); // 135.76
const PIVOT_X = PLATTER_CX + PIVOT_DX; // 313.76
const PIVOT_Y = PLATTER_CY + PIVOT_DY; // 72.00
const PS_ANGLE_DEG = (Math.atan2(PLATTER_CY - PIVOT_Y, PLATTER_CX - PIVOT_X) * 180) / Math.PI;
const ARM_REST_DEG = -6;
const HEADSHELL_OFFSET_DEG = 22;
const HEAD_LEN = 33;
const COLLAR_X = HEAD_LEN * Math.sin((HEADSHELL_OFFSET_DEG * Math.PI) / 180); // 12.36
const COLLAR_Y = ARM_LEN - HEAD_LEN * Math.cos((HEADSHELL_OFFSET_DEG * Math.PI) / 180); // 127.41

function armAngleForRadius(r: number): number {
  const cosAlpha = (ARM_DIST * ARM_DIST + ARM_LEN * ARM_LEN - r * r) / (2 * ARM_DIST * ARM_LEN);
  const clamped = Math.max(-1, Math.min(1, cosAlpha));
  const alphaDeg = (Math.acos(clamped) * 180) / Math.PI;
  return PS_ANGLE_DEG - alphaDeg - 90;
}

const ARM_RUNOUT_DEG = armAngleForRadius(R_LABEL + 1.26);

/* Rest cradle sits directly under local (0, 76) on the paused S-arm shaft, outside the platter rim */
const CRADLE_RAD = (ARM_REST_DEG * Math.PI) / 180;
const CRADLE_X = PIVOT_X - 76 * Math.sin(CRADLE_RAD); // 321.70
const CRADLE_Y = PIVOT_Y + 76 * Math.cos(CRADLE_RAD); // 147.58

/* Strobe turret along lower-left platter rim (7:30 to 8 o'clock) */
const TURRET_ANGLE_DEG = 136;
const TURRET_RAD = (TURRET_ANGLE_DEG * Math.PI) / 180;
const TURRET_R = R_PLATTER + 9.5;
const TURRET_X = PLATTER_CX + TURRET_R * Math.cos(TURRET_RAD);
const TURRET_Y = PLATTER_CY + TURRET_R * Math.sin(TURRET_RAD);

/* 4 exact staggered polar strobe dot rows on the stepped chrome skirt */
const STROBE_ROWS = [
  { key: 'p6', r: 112.0, count: 60, dotD: 1.35, phaseDeg: 0 },
  { key: 'p3', r: 110.3, count: 60, dotD: 1.55, phaseDeg: 3 },
  { key: 'z0', r: 108.4, count: 60, dotD: 2.35, phaseDeg: 0 },
  { key: 'm3', r: 106.5, count: 60, dotD: 1.35, phaseDeg: 3 },
] as const;

/* 4 countersunk corner hex-socket fasteners */
const CORNER_SCREWS = [
  { key: 'tl', x: 11, y: 11 },
  { key: 'tr', x: VB_W - 11, y: 11 },
  { key: 'bl', x: 11, y: VB_H - 11 },
  { key: 'br', x: VB_W - 11, y: VB_H - 11 },
] as const;

/* Vertical static pitch fader coordinates (clear right margin) */
const FADER_X = 416;
const FADER_TOP_Y = 104;
const FADER_BOT_Y = 236;
const FADER_MID_Y = (FADER_TOP_Y + FADER_BOT_Y) / 2;

const S_ARM_PATH = `M 0 0 L 0 22 C 0 46, -8 58, 0 76 C 7 92, 17 104, 15.8 118.9 L ${COLLAR_X.toFixed(2)} ${COLLAR_Y.toFixed(2)}`;

const METER_SEGMENTS = [
  { peak: 0.72, phase: 0.1 },
  { peak: 0.94, phase: 1.2 },
  { peak: 0.62, phase: 2.3 },
  { peak: 0.88, phase: 0.7 },
  { peak: 0.98, phase: 3.1 },
  { peak: 0.56, phase: 1.8 },
  { peak: 0.82, phase: 2.6 },
  { peak: 0.68, phase: 0.4 },
] as const;

function getMoodAccentColor(mood: string): string {
  const lower = mood.toLowerCase();
  if (lower.includes('romantic') || lower.includes('ishq') || lower.includes('love')) {
    return '#A64432';
  }
  if (lower.includes('sad') || lower.includes('rain') || lower.includes('toote')) {
    return '#4E6274';
  }
  if (lower.includes('party') || lower.includes('house') || lower.includes('club')) {
    return '#9F5B3A';
  }
  if (lower.includes('english') || lower.includes('midnight')) {
    return '#676E76';
  }
  return '#9B7E4E';
}

function describeArcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startDeg));
  const y1 = cy + r * Math.sin(toRad(startDeg));
  const x2 = cx + r * Math.cos(toRad(endDeg));
  const y2 = cy + r * Math.sin(toRad(endDeg));
  const sweep = endDeg > startDeg ? 1 : 0;
  const largeArc = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/* Polar strobe wedge lighting strictly the nearest 6 to 9 dots inside the turret arc */
const STROBE_WEDGE_PATH = (() => {
  const rIn = R_PLATTER - 10;
  const rOut = R_PLATTER + 1;
  const a0 = ((TURRET_ANGLE_DEG - 13) * Math.PI) / 180;
  const a1 = ((TURRET_ANGLE_DEG + 13) * Math.PI) / 180;
  const x1 = PLATTER_CX + rOut * Math.cos(a0);
  const y1 = PLATTER_CY + rOut * Math.sin(a0);
  const x2 = PLATTER_CX + rOut * Math.cos(a1);
  const y2 = PLATTER_CY + rOut * Math.sin(a1);
  const x3 = PLATTER_CX + rIn * Math.cos(a1);
  const y3 = PLATTER_CY + rIn * Math.sin(a1);
  const x4 = PLATTER_CX + rIn * Math.cos(a0);
  const y4 = PLATTER_CY + rIn * Math.sin(a0);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOut} ${rOut} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rIn} ${rIn} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
})();

export const HeroTurntableDeck: React.FC<HeroTurntableDeckProps> = ({
  previewTape,
  onLaunchPreview,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const chassisRef = useRef<HTMLDivElement | null>(null);
  const pointerRafRef = useRef<number | null>(null);
  const pendingPointerRef = useRef<{ mx: number; my: number }>({ mx: 0, my: 0 });
  const scrubTrackRef = useRef<HTMLDivElement | null>(null);
  const platterSpinRef = useRef<HTMLDivElement | null>(null);
  const strobeDotsRef = useRef<SVGGElement | null>(null);
  const meterBarRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const meterPeakRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const spindleGlintRef = useRef<SVGCircleElement | null>(null);
  const armRotateGroupRef = useRef<SVGGElement | null>(null);
  const armAngleRef = useRef<number>(ARM_REST_DEG);

  const [rpmMode, setRpmMode] = useState<33 | 45>(33);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubPct, setScrubPct] = useState<number | null>(null);
  const [isRunoutHold, setIsRunoutHold] = useState(false);
  const prevTrackKeyRef = useRef<string>('');
  const wasPlayingRef = useRef<boolean>(false);
  const prevElapsedRef = useRef<number>(0);

  const spinStateRef = useRef({
    angle: 0,
    velocity: 0,
    recoilPhase: 0,
    wasRunning: false,
  });

  const {
    currentRoom,
    currentTrack: roomTrack,
    isPlaying: roomIsPlaying,
    playbackStatus: roomPlaybackStatus,
    isPlaybackAdvancing: roomIsAdvancing,
    progressSeconds: roomProgressSeconds,
    durationSeconds: roomDurationSeconds,
    isMuted: roomIsMuted,
    isHost,
    canControlPlayback,
    togglePlay: toggleRoomPlay,
    seekTo: seekRoomTo,
    toggleMute: toggleRoomMute,
    skipTrack: skipRoomTrack,
    localTogglePersistentPlayer,
  } = useLounge();

  const {
    deckTape,
    currentTrack: previewTrack,
    playerStatus: previewStatus,
    elapsedSeconds: previewElapsed,
    totalSeconds: previewTotal,
    isMuted: previewIsMuted,
    selectTape,
    togglePlay: togglePreviewPlay,
    stepTrack: stepPreviewTrack,
    seekTo: seekPreviewTo,
    toggleMute: togglePreviewMute,
  } = usePreviewAudio();

  const isRoomMode = Boolean(currentRoom?.id && currentRoom?.slug);

  // Sync hovered curated sleeve ONLY when NOT in an active room
  useEffect(() => {
    if (isRoomMode || !previewTape) return;
    selectTape(previewTape);
  }, [isRoomMode, previewTape, selectTape]);

  const activeRoomTitle = isRoomMode
    ? formatRoomTitle(currentRoom.title, currentRoom.slug, currentRoom.id) || currentRoom.slug
    : '';

  const isRoomBuffering =
    isRoomMode &&
    roomIsPlaying &&
    !roomIsAdvancing &&
    roomPlaybackStatus === 'loading';
  const isRoomActivelyPlaying =
    isRoomMode &&
    roomIsPlaying &&
    roomIsAdvancing &&
    (roomPlaybackStatus === 'playing' || roomPlaybackStatus === 'muted');

  const isPlaying = isRoomMode ? isRoomActivelyPlaying : previewStatus === 'playing';
  const isBuffering = isRoomMode ? isRoomBuffering : previewStatus === 'buffering';
  const isMuted = isRoomMode ? roomIsMuted : previewIsMuted;
  const elapsedSeconds = isRoomMode ? Math.max(0, Math.floor(roomProgressSeconds || 0)) : previewElapsed;
  const totalSeconds = isRoomMode
    ? Math.max(1, Math.round(roomDurationSeconds || roomTrack?.durationSeconds || 240))
    : previewTotal;

  const displayTitle = isRoomMode
    ? roomTrack?.title || activeRoomTitle
    : previewTrack?.title || deckTape.title;
  const displayArtist = isRoomMode
    ? isRoomBuffering
      ? 'Buffering…'
      : roomTrack?.artist || activeRoomTitle
    : previewStatus === 'buffering'
    ? 'Buffering…'
    : previewTrack?.artist || deckTape.subtitle;
  const discMoodText = isRoomMode
    ? activeRoomTitle.slice(0, 14)
    : deckTape.mood;
  const displayThumb = isRoomMode
    ? roomTrack?.albumArt || deckTape.coverImage
    : deckTape.coverImage;
  const statusChipLabel = isBuffering
    ? 'Buffering'
    : isRoomMode
    ? 'In sync'
    : isPlaying
    ? 'Playing'
    : 'Preview';

  const trackIdentityKey = isRoomMode
    ? `room:${roomTrack?.youtubeId || roomTrack?.title || currentRoom?.id}`
    : `preview:${deckTape.id}:${previewTrack?.youtubeId || previewTrack?.title || '0'}`;
  const safeSvgId = useMemo(
    () => trackIdentityKey.replace(/[^a-zA-Z0-9_-]/g, '_'),
    [trackIdentityKey]
  );

  const moodAccent = useMemo(() => getMoodAccentColor(discMoodText), [discMoodText]);
  const canSeek = isRoomMode ? Boolean(canControlPlayback || isHost) : true;

  // Detect natural track end for brief run-out glide before auto-return to cradle
  useEffect(() => {
    const reachedEnd =
      wasPlayingRef.current &&
      !isPlaying &&
      totalSeconds > 10 &&
      prevElapsedRef.current >= totalSeconds - 2;
    wasPlayingRef.current = isPlaying;
    prevElapsedRef.current = elapsedSeconds;

    if (!reachedEnd || shouldReduceMotion) return;
    setIsRunoutHold(true);
    const timer = window.setTimeout(() => {
      setIsRunoutHold(false);
    }, 680);
    return () => window.clearTimeout(timer);
  }, [isPlaying, elapsedSeconds, totalSeconds, shouldReduceMotion]);

  // Brief spindle glint pulse when track swaps on Next/Prev
  useEffect(() => {
    if (!prevTrackKeyRef.current) {
      prevTrackKeyRef.current = trackIdentityKey;
      return;
    }
    if (prevTrackKeyRef.current === trackIdentityKey) return;
    prevTrackKeyRef.current = trackIdentityKey;
    const glint = spindleGlintRef.current;
    if (!glint || shouldReduceMotion) return;
    glint.style.opacity = '0.95';
    const timer = window.setTimeout(() => {
      if (spindleGlintRef.current) spindleGlintRef.current.style.opacity = '0';
    }, 260);
    return () => window.clearTimeout(timer);
  }, [trackIdentityKey, shouldReduceMotion]);

  // Fine-pointer overhead lamp tracking (zero React setState on pointer move)
  const commitPointerVars = useCallback(() => {
    pointerRafRef.current = null;
    const el = chassisRef.current;
    if (!el) return;
    el.style.setProperty('--deck-mx', pendingPointerRef.current.mx.toFixed(3));
    el.style.setProperty('--deck-my', pendingPointerRef.current.my.toFixed(3));
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (shouldReduceMotion || e.pointerType !== 'mouse') return;
      if (typeof window !== 'undefined' && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        return;
      }
      const el = chassisRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const mx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
      const my = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
      pendingPointerRef.current.mx = mx;
      pendingPointerRef.current.my = my;
      if (pointerRafRef.current === null) {
        pointerRafRef.current = window.requestAnimationFrame(commitPointerVars);
      }
    },
    [commitPointerVars, shouldReduceMotion]
  );

  const handlePointerLeave = useCallback(() => {
    pendingPointerRef.current.mx = 0;
    pendingPointerRef.current.my = 0;
    if (pointerRafRef.current === null) {
      pointerRafRef.current = window.requestAnimationFrame(commitPointerVars);
    }
  }, [commitPointerVars]);

  useEffect(() => {
    return () => {
      if (pointerRafRef.current !== null) {
        window.cancelAnimationFrame(pointerRafRef.current);
      }
    };
  }, []);

  // Motor spin-up, 33/45 ratio, firm SL-1200 electronic brake + ~1deg cog recoil,
  // 0.3px real-record eccentric drift, and peak-hold 8-segment LED meter (RAF direct DOM)
  useEffect(() => {
    if (shouldReduceMotion) {
      if (platterSpinRef.current) platterSpinRef.current.style.transform = 'rotate(0deg)';
      if (strobeDotsRef.current) strobeDotsRef.current.setAttribute('transform', `rotate(0 ${PLATTER_CX} ${PLATTER_CY})`);
      meterBarRefs.current.forEach((bar) => {
        if (bar) bar.style.transform = 'scaleY(0.14)';
      });
      meterPeakRefs.current.forEach((pip) => {
        if (pip) {
          pip.style.opacity = '0';
          pip.style.transform = 'translateY(0px)';
        }
      });
      return;
    }

    const targetDegPerSec = isPlaying ? (rpmMode === 45 ? 40.5 : 30) : 0;
    const meterValues = new Float32Array(METER_SEGMENTS.length);
    const meterPeaks = new Float32Array(METER_SEGMENTS.length);
    const meterHoldMs = new Float32Array(METER_SEGMENTS.length);
    let lastTs = performance.now();
    let rafId = 0;
    let simTime = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      simTime += dt;

      const s = spinStateRef.current;
      if (targetDegPerSec > 0) {
        s.wasRunning = true;
        s.recoilPhase = 0;
        const accel = (targetDegPerSec - s.velocity) * Math.min(1, dt * 4.2);
        s.velocity += accel;
      } else {
        if (s.wasRunning && Math.abs(s.velocity) > 0.25) {
          s.velocity *= Math.pow(0.035, dt);
          if (Math.abs(s.velocity) <= 0.35) {
            s.velocity = 0;
            s.recoilPhase = 0.001;
          }
        } else {
          s.velocity = 0;
          s.wasRunning = false;
        }
      }

      s.angle = (s.angle + s.velocity * dt) % 360;

      // Whisper-subtle ~1deg motor-cog recoil settle after electronic brake stops platter
      let recoilDeg = 0;
      if (s.recoilPhase > 0 && targetDegPerSec === 0) {
        s.recoilPhase += dt;
        if (s.recoilPhase < 0.32) {
          const p = s.recoilPhase / 0.32;
          recoilDeg = -1.1 * Math.sin(p * Math.PI * 1.45) * (1 - p);
        } else {
          s.recoilPhase = 0;
        }
      }

      const displayAngle = s.angle + recoilDeg;
      const rad = (displayAngle * Math.PI) / 180;
      const wobbleActive = s.velocity > 0.5 ? 0.3 : 0;
      const wx = wobbleActive * Math.cos(rad);
      const wy = wobbleActive * Math.sin(rad);

      if (platterSpinRef.current) {
        platterSpinRef.current.style.transform = `translate3d(${wx.toFixed(2)}px, ${wy.toFixed(2)}px, 0) rotate(${displayAngle.toFixed(2)}deg)`;
      }
      if (strobeDotsRef.current) {
        strobeDotsRef.current.setAttribute(
          'transform',
          `rotate(${displayAngle.toFixed(2)} ${PLATTER_CX} ${PLATTER_CY})`
        );
      }

      // 8-segment peak-hold LED meter
      let meterActive = false;
      for (let i = 0; i < METER_SEGMENTS.length; i++) {
        const seg = METER_SEGMENTS[i];
        const target = isPlaying
          ? Math.max(
              0.16,
              Math.min(
                1,
                seg.peak *
                  (0.58 +
                    0.28 * Math.sin(simTime * (4.1 + i * 0.55) + seg.phase) +
                    0.16 * Math.sin(simTime * 8.4 + seg.phase * 1.9))
              )
            )
          : 0.12;

        if (target > meterValues[i]) {
          meterValues[i] += (target - meterValues[i]) * Math.min(1, dt * 18);
        } else {
          meterValues[i] += (target - meterValues[i]) * Math.min(1, dt * 6.5);
        }

        if (isPlaying && meterValues[i] >= meterPeaks[i]) {
          meterPeaks[i] = meterValues[i];
          meterHoldMs[i] = 350;
        } else if (meterHoldMs[i] > 0) {
          meterHoldMs[i] -= dt * 1000;
        } else {
          meterPeaks[i] = Math.max(0.12, meterPeaks[i] - dt * 1.35);
        }

        const bar = meterBarRefs.current[i];
        if (bar) {
          bar.style.transform = `scaleY(${meterValues[i].toFixed(3)})`;
          bar.style.opacity = isPlaying ? '1' : '0.32';
        }
        const pip = meterPeakRefs.current[i];
        if (pip) {
          const offsetY = -(meterPeaks[i] * 10);
          pip.style.transform = `translateY(${offsetY.toFixed(1)}px)`;
          pip.style.opacity = isPlaying || meterPeaks[i] > 0.16 ? '0.92' : '0';
        }
        if (meterValues[i] > 0.14 || meterPeaks[i] > 0.14) meterActive = true;
      }

      const keepRunning = isPlaying || s.velocity > 0.15 || s.recoilPhase > 0 || meterActive;
      if (keepRunning) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, rpmMode, shouldReduceMotion]);

  const handleTogglePlay = () => {
    playClick();
    if (isRoomMode) {
      if (canControlPlayback || isHost) {
        toggleRoomPlay(true);
      } else {
        localTogglePersistentPlayer();
      }
      return;
    }
    togglePreviewPlay();
  };

  const handleToggleMute = () => {
    if (isRoomMode) {
      playClick();
      toggleRoomMute();
      return;
    }
    togglePreviewMute();
  };

  const computePctFromClientX = (clientX: number): number | null => {
    if (!scrubTrackRef.current) return null;
    const rect = scrubTrackRef.current.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const commitSeekPct = (pct: number) => {
    const targetSec = Math.round(pct * totalSeconds);
    if (isRoomMode) {
      seekRoomTo(targetSec, true);
    } else {
      seekPreviewTo(targetSec);
    }
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canSeek) return;
    const pct = computePctFromClientX(e.clientX);
    if (pct === null) return;
    setIsScrubbing(true);
    setScrubPct(pct);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing || !canSeek) return;
    const pct = computePctFromClientX(e.clientX);
    if (pct !== null) setScrubPct(pct);
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    const pct = computePctFromClientX(e.clientX) ?? scrubPct;
    setIsScrubbing(false);
    setScrubPct(null);
    if (pct !== null) commitSeekPct(pct);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
  };

  const liveProgressRatio =
    scrubPct !== null
      ? scrubPct
      : Math.min(1, Math.max(0, elapsedSeconds / Math.max(1, totalSeconds)));
  const progressPct = liveProgressRatio * 100;
  const shownSeconds =
    scrubPct !== null ? Math.round(scrubPct * totalSeconds) : elapsedSeconds;
  const elapsedMins = Math.floor(shownSeconds / 60);
  const elapsedSecs = shownSeconds % 60;
  const totalMins = Math.floor(totalSeconds / 60);
  const totalSecs = totalSeconds % 60;

  /* Exact SL-1200 tonearm rotation tracking music grooves cleanly */
  const targetRadius = R_OUTER_GROOVE - liveProgressRatio * (R_OUTER_GROOVE - R_INNER_GROOVE);
  const armTargetDeg = isRunoutHold
    ? ARM_RUNOUT_DEG
    : isPlaying || isScrubbing
    ? armAngleForRadius(targetRadius)
    : ARM_REST_DEG;

  const shadowDx = isScrubbing ? 3.4 : isPlaying ? 1.8 : 4.0;
  const shadowDy = isScrubbing ? 5.2 : isPlaying ? 2.8 : 6.0;
  const shadowOpacity = isScrubbing ? 0.45 : isPlaying ? 0.56 : 0.42;

  // Drive tonearm rotation strictly via SVG rotate(deg PIVOT_X PIVOT_Y) so gimbal never drifts
  useEffect(() => {
    const node = armRotateGroupRef.current;
    if (!node) return;
    if (shouldReduceMotion) {
      armAngleRef.current = armTargetDeg;
      node.setAttribute('transform', `rotate(${armTargetDeg.toFixed(3)} ${PIVOT_X.toFixed(2)} ${PIVOT_Y.toFixed(2)})`);
      return;
    }
    const ctrl = animate(armAngleRef.current, armTargetDeg, {
      ...NOCTURNE_SPRING_TONEARM,
      onUpdate: (latest) => {
        armAngleRef.current = latest;
        if (armRotateGroupRef.current) {
          armRotateGroupRef.current.setAttribute(
            'transform',
            `rotate(${latest.toFixed(3)} ${PIVOT_X.toFixed(2)} ${PIVOT_Y.toFixed(2)})`
          );
        }
      },
    });
    return () => ctrl.stop();
  }, [armTargetDeg, shouldReduceMotion]);

  const topLabelArcPath = useMemo(
    () => describeArcPath(PLATTER_CX, PLATTER_CY, R_LABEL - 4.4, 198, 342),
    []
  );
  const bottomLabelArcPath = useMemo(
    () => describeArcPath(PLATTER_CX, PLATTER_CY, R_LABEL - 4.4, 158, 22),
    []
  );
  const deadwaxTopArc = useMemo(
    () => describeArcPath(PLATTER_CX, PLATTER_CY, R_DEADWAX_TEXT, 204, 336),
    []
  );
  const deadwaxBotArc = useMemo(
    () => describeArcPath(PLATTER_CX, PLATTER_CY, R_DEADWAX_TEXT, 154, 26),
    []
  );

  const pitchTicks = useMemo(() => {
    const items: { y: number; major: boolean; label?: string }[] = [];
    for (let v = -8; v <= 8; v++) {
      const y = FADER_MID_Y + (v / 8) * ((FADER_BOT_Y - FADER_TOP_Y - 12) / 2);
      const major = v === -8 || v === -4 || v === 0 || v === 4 || v === 8;
      items.push({
        y,
        major,
        label: v === -8 ? '-8' : v === 0 ? '0' : v === 8 ? '+8' : undefined,
      });
    }
    return items;
  }, []);

  const lpWidthPct = (R_LP * 2 * 100) / VB_W;
  const lpHeightPct = (R_LP * 2 * 100) / VB_H;
  const lpLeftPct = ((PLATTER_CX - R_LP) * 100) / VB_W;
  const lpTopPct = ((PLATTER_CY - R_LP) * 100) / VB_H;

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: NOCTURNE_DURATION.slow, delay: 0.06, ease: NOCTURNE_EASE }}
      className="relative w-full max-w-[440px] xl:max-w-[468px] select-none"
    >
      {/* Subtle studio rim glow pool under deck chassis (desktop only) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none hidden md:block absolute -inset-4 rounded-[28px] blur-2xl transition-opacity duration-500 ${
          isPlaying ? 'opacity-100' : 'opacity-70'
        }`}
        style={{
          background:
            'radial-gradient(ellipse at 50% 34%, rgba(239, 236, 228, 0.14), rgba(164, 154, 140, 0.07) 48%, transparent 76%)',
        }}
      />

      {/* Unified Stacked Hi-Fi Deck Chassis (Plinth + Transport Faceplate) */}
      <div
        ref={chassisRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="nocturne-deck-chassis relative z-10 w-full rounded-[14px] overflow-hidden"
      >
        {/* Top Deck Plinth: locked 468 x 260 orthographic SL-1200 macro surface */}
        <div className="relative w-full aspect-[468/260]">
          {/* Base Plinth SVG: cavity, corner hex fasteners, silkscreen, chrome strobe rim, turret & static pitch fader */}
          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="kissa-platter-well" cx="50%" cy="50%" r="50%">
                <stop offset="86%" stopColor="#080706" />
                <stop offset="96%" stopColor="#14110F" />
                <stop offset="100%" stopColor="rgba(239,236,228,0.14)" />
              </radialGradient>
              <linearGradient id="kissa-platter-skirt" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#6D665C" />
                <stop offset="32%" stopColor="#2A2622" />
                <stop offset="70%" stopColor="#171412" />
                <stop offset="100%" stopColor="#3B352E" />
              </linearGradient>
              <radialGradient id="kissa-strobe-beam" cx="25%" cy="80%" r="90%">
                <stop offset="0%" stopColor="#F06A4B" stopOpacity="0.95" />
                <stop offset="48%" stopColor="#E25A3C" stopOpacity="0.58" />
                <stop offset="100%" stopColor="#E25A3C" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="kissa-turret-body" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#5C554C" />
                <stop offset="38%" stopColor="#2B2622" />
                <stop offset="100%" stopColor="#14110F" />
              </linearGradient>
              <linearGradient id="kissa-fader-slot" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0D0B09" />
                <stop offset="50%" stopColor="#1C1916" />
                <stop offset="100%" stopColor="#0D0B09" />
              </linearGradient>
              <linearGradient id="kissa-fader-cap" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#DDD6CA" />
                <stop offset="18%" stopColor="#9A9287" />
                <stop offset="82%" stopColor="#5A534B" />
                <stop offset="100%" stopColor="#2B2622" />
              </linearGradient>
              <radialGradient id="kissa-screw-head" cx="32%" cy="30%" r="72%">
                <stop offset="0%" stopColor="#A9A196" />
                <stop offset="48%" stopColor="#4F4942" />
                <stop offset="100%" stopColor="#1E1B18" />
              </radialGradient>
            </defs>

            {/* Four countersunk 10.5px hex-socket corner screws with 11 o'clock glint */}
            {CORNER_SCREWS.map((s) => (
              <g key={s.key} transform={`translate(${s.x}, ${s.y})`}>
                <circle r="5.3" fill="rgba(0,0,0,0.52)" />
                <circle r="4.6" fill="url(#kissa-screw-head)" stroke="rgba(239,236,228,0.18)" strokeWidth="0.6" />
                <polygon
                  points="0,-2.1 1.8,-1.05 1.8,1.05 0,2.1 -1.8,1.05 -1.8,-1.05"
                  fill="#171412"
                  stroke="rgba(239,236,228,0.12)"
                  strokeWidth="0.35"
                />
              </g>
            ))}

            {/* Recessed stepped platter well */}
            <circle cx={PLATTER_CX} cy={PLATTER_CY} r={R_PLATTER + 3.4} fill="url(#kissa-platter-well)" />
            <circle
              cx={PLATTER_CX}
              cy={PLATTER_CY}
              r={R_PLATTER + 2.8}
              fill="none"
              stroke="rgba(0,0,0,0.72)"
              strokeWidth="1.6"
            />

            {/* Stepped aluminum platter rim framing the 4-row strobe skirt */}
            <circle
              cx={PLATTER_CX}
              cy={PLATTER_CY}
              r={R_PLATTER}
              fill="url(#kissa-platter-skirt)"
              stroke="rgba(239,236,228,0.22)"
              strokeWidth="0.8"
            />
            <circle
              cx={PLATTER_CX}
              cy={PLATTER_CY}
              r={R_PLATTER - 8.6}
              fill="#0A0908"
              stroke="rgba(239,236,228,0.14)"
              strokeWidth="0.65"
            />

            {/* 4 exact staggered polar strobe dot rows (+6%, +3.3%, primary 0%, -3.3%) */}
            <g ref={strobeDotsRef}>
              {STROBE_ROWS.map((row) => {
                const circumference = 2 * Math.PI * row.r;
                const step = circumference / row.count;
                const dash = `0.01 ${(step - 0.01).toFixed(3)}`;
                return (
                  <g
                    key={row.key}
                    transform={`rotate(${row.phaseDeg} ${PLATTER_CX} ${PLATTER_CY})`}
                  >
                    <circle
                      cx={PLATTER_CX}
                      cy={PLATTER_CY}
                      r={row.r}
                      fill="none"
                      stroke="#181512"
                      strokeWidth={row.dotD + 0.5}
                      strokeLinecap="round"
                      strokeDasharray={dash}
                    />
                    <circle
                      cx={PLATTER_CX}
                      cy={PLATTER_CY}
                      r={row.r}
                      fill="none"
                      stroke={row.key === 'z0' ? '#C4BCB0' : '#8D867B'}
                      strokeWidth={row.dotD}
                      strokeLinecap="round"
                      strokeDasharray={dash}
                    />
                  </g>
                );
              })}
            </g>

            {/* Strobe illuminator beam grazing strictly the nearest 6 to 9 dots */}
            <path
              d={STROBE_WEDGE_PATH}
              fill="url(#kissa-strobe-beam)"
              className={isPlaying ? 'nocturne-strobe-active' : undefined}
              style={{ opacity: isPlaying ? 0.86 : 0.2 }}
            />

            {/* Classic slanted rectangular strobe turret housing (NOT a round silver knob) */}
            <g transform={`translate(${TURRET_X.toFixed(2)}, ${TURRET_Y.toFixed(2)}) rotate(${TURRET_ANGLE_DEG - 90})`}>
              <rect x="-11.5" y="-6.5" width="23" height="14" rx="2.2" fill="rgba(0,0,0,0.58)" transform="translate(2, 2.5)" />
              <rect
                x="-11.5"
                y="-7.5"
                width="23"
                height="13.5"
                rx="2"
                fill="url(#kissa-turret-body)"
                stroke="rgba(239,236,228,0.22)"
                strokeWidth="0.7"
              />
              <line x1="-9.5" y1="-5.8" x2="9.5" y2="-5.8" stroke="rgba(239,236,228,0.34)" strokeWidth="0.7" />
              {/* Recessed red-orange slit lens */}
              <rect x="-6.5" y="-7.1" width="13" height="2.4" rx="0.8" fill="#1A0E0B" />
              <rect
                x="-5.6"
                y="-6.7"
                width="11.2"
                height="1.6"
                rx="0.5"
                fill={isPlaying ? '#F06343' : '#A9412D'}
                className={isPlaying ? 'nocturne-strobe-active' : undefined}
                style={{ opacity: isPlaying ? 0.96 : 0.38 }}
              />
            </g>

            {/* Static precision vertical pitch fader (far right, parked cleanly at 0% Quartz Lock) */}
            <g>
              <text
                x={FADER_X}
                y={FADER_TOP_Y - 12}
                textAnchor="middle"
                className="font-mono fill-[#7D756B] dark:fill-[#9C9488]"
                style={{ fontSize: '6.8px', letterSpacing: '0.16em' }}
              >
                PITCH %
              </text>
              {/* Engraved tick scale */}
              {pitchTicks.map((t, idx) => (
                <g key={idx}>
                  <line
                    x1={t.major ? FADER_X - 18 : FADER_X - 14}
                    x2={FADER_X - 8}
                    y1={t.y}
                    y2={t.y}
                    stroke={t.label === '0' ? '#B9B1A5' : 'rgba(141,134,123,0.58)'}
                    strokeWidth={t.major ? 0.85 : 0.55}
                  />
                  {t.label && (
                    <text
                      x={FADER_X - 21}
                      y={t.y + 2.2}
                      textAnchor="end"
                      className="font-mono fill-[#6B6257] dark:fill-[#9C9488]"
                      style={{ fontSize: '6.2px', letterSpacing: '0.02em' }}
                    >
                      {t.label}
                    </text>
                  )}
                </g>
              ))}
              {/* Recessed aluminum fader track well */}
              <rect
                x={FADER_X - 4.5}
                y={FADER_TOP_Y}
                width="9"
                height={FADER_BOT_Y - FADER_TOP_Y}
                rx="2"
                fill="url(#kissa-fader-slot)"
                stroke="rgba(239,236,228,0.16)"
                strokeWidth="0.65"
              />
              <line
                x1={FADER_X}
                x2={FADER_X}
                y1={FADER_TOP_Y + 5}
                y2={FADER_BOT_Y - 5}
                stroke="#070605"
                strokeWidth="2"
              />
              {/* Green Quartz Lock LED at 0% center detent */}
              <circle cx={FADER_X + 18} cy={FADER_MID_Y} r="3.4" fill="#0B0A09" stroke="rgba(239,236,228,0.16)" strokeWidth="0.55" />
              <circle cx={FADER_X + 18} cy={FADER_MID_Y} r="2.1" fill="#4FA368" />
              <circle cx={FADER_X + 17.3} cy={FADER_MID_Y - 0.6} r="0.65" fill="#A6E2B7" opacity="0.85" />
              {/* Beveled rectangular aluminum fader cap parked at 0% */}
              <g transform={`translate(${FADER_X - 11.5}, ${FADER_MID_Y - 7.5})`}>
                <rect x="2" y="2.5" width="23" height="15" rx="2" fill="rgba(0,0,0,0.52)" />
                <rect
                  width="23"
                  height="15"
                  rx="1.8"
                  fill="url(#kissa-fader-cap)"
                  stroke="rgba(24,21,18,0.65)"
                  strokeWidth="0.7"
                />
                <line x1="1.5" y1="1.2" x2="21.5" y2="1.2" stroke="rgba(255,252,244,0.62)" strokeWidth="0.8" />
                <line x1="2.5" y1="7.5" x2="20.5" y2="7.5" stroke="#181512" strokeWidth="1.6" />
                <line x1="2.5" y1="8.7" x2="20.5" y2="8.7" stroke="rgba(239,236,228,0.32)" strokeWidth="0.5" />
              </g>
            </g>
          </svg>

          {/* Crisp silkscreen typography tucked cleanly left of the platter rim */}
          <div className="pointer-events-none absolute top-[11px] left-[25px] leading-none">
            <p className="font-mono text-[8.5px] sm:text-[9px] font-medium uppercase tracking-[0.13em] text-[#443D36] dark:text-[#C5BEB2]">
              MK-I DIRECT DRIVE
            </p>
            <p className="mt-1 font-mono text-[6.4px] uppercase tracking-[0.09em] text-[#5A5248] dark:text-[#8E867B]">
              QUARTZ LOCK
            </p>
            <p className="mt-0.5 font-mono text-[6.4px] uppercase tracking-[0.09em] text-[#5A5248] dark:text-[#8E867B]">
              NO. 0417
            </p>
          </div>

          {/* Recessed 33 / 45 RPM visual speed selector buttons (lower-left plinth; zero audio change) */}
          <div
            className="absolute z-20 flex items-center gap-1"
            style={{
              left: `${(18 / VB_W) * 100}%`,
              bottom: `${(18 / VB_H) * 100}%`,
            }}
          >
            {([33, 45] as const).map((rpm) => {
              const active = rpmMode === rpm;
              return (
                <button
                  key={rpm}
                  type="button"
                  data-active={active ? 'true' : 'false'}
                  aria-pressed={active}
                  aria-label={`Set platter visual speed to ${rpm} RPM`}
                  onClick={() => {
                    playClick();
                    setRpmMode(rpm);
                  }}
                  className="nocturne-deck-rpm-btn h-[18px] px-1.5 min-w-[26px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E55343]"
                >
                  <span
                    aria-hidden="true"
                    className={`w-[3.5px] h-[3.5px] rounded-full ${
                      active
                        ? 'bg-[#E55343] shadow-[0_0_5px_rgba(229,83,67,0.75)]'
                        : 'bg-[#5A5248]/60 dark:bg-[#7D756B]/60'
                    }`}
                  />
                  <span>{rpm}</span>
                </button>
              );
            })}
          </div>

          {/* 180g Pressed Vinyl LP Assembly: rotating grooves/label + anti-static swap */}
          <div
            className="absolute z-10 pointer-events-none"
            style={{
              left: `${lpLeftPct}%`,
              top: `${lpTopPct}%`,
              width: `${lpWidthPct}%`,
              height: `${lpHeightPct}%`,
            }}
          >
            <AnimatePresence mode="sync" initial={false}>
              <motion.div
                key={trackIdentityKey}
                initial={
                  shouldReduceMotion
                    ? false
                    : { opacity: 0, y: -12, scale: 1.015 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: -24, y: -16, scale: 0.96 }
                }
                transition={
                  shouldReduceMotion
                    ? { duration: 0.01 }
                    : NOCTURNE_SPRING_VINYL_SWAP
                }
                className="absolute inset-0"
              >
                <div
                  ref={platterSpinRef}
                  className="nocturne-turntable-lp absolute inset-0"
                  style={{
                    willChange: isPlaying && !shouldReduceMotion ? 'transform' : 'auto',
                    backfaceVisibility: 'hidden',
                  }}
                >
                  {/* Rotating dead-wax run-out etchings + lock-out groove + Blue Note center label */}
                  <svg
                    viewBox={`${PLATTER_CX - R_LP} ${PLATTER_CY - R_LP} ${R_LP * 2} ${R_LP * 2}`}
                    className="absolute inset-0 w-full h-full"
                    aria-hidden="true"
                  >
                    <defs>
                      <radialGradient id={`kissa-label-${safeSvgId}`} cx="38%" cy="32%" r="68%">
                        <stop offset="0%" stopColor="#F1EBDE" />
                        <stop offset="62%" stopColor="#DED4C2" />
                        <stop offset="100%" stopColor="#BFB29B" />
                      </radialGradient>
                      <path id={`dw-top-${safeSvgId}`} d={deadwaxTopArc} />
                      <path id={`dw-bot-${safeSvgId}`} d={deadwaxBotArc} />
                      <path id={`lb-top-${safeSvgId}`} d={topLabelArcPath} />
                      <path id={`lb-bot-${safeSvgId}`} d={bottomLabelArcPath} />
                    </defs>

                    {/* Whisper-fine lock-out groove in glossy run-out */}
                    <circle
                      cx={PLATTER_CX}
                      cy={PLATTER_CY}
                      r={R_LOCKOUT}
                      fill="none"
                      stroke="rgba(239,236,228,0.12)"
                      strokeWidth="0.45"
                    />

                    {/* Etched dead-wax run-out legends */}
                    <text
                      fill="rgba(239,236,228,0.24)"
                      className="font-mono"
                      style={{ fontSize: '3.2px', letterSpacing: '0.18em' }}
                    >
                      <textPath href={`#dw-top-${safeSvgId}`} startOffset="50%" textAnchor="middle">
                        NCT-001 A
                      </textPath>
                    </text>
                    <text
                      fill="rgba(239,236,228,0.22)"
                      className="font-mono"
                      style={{ fontSize: '3.0px', letterSpacing: '0.16em' }}
                    >
                      <textPath href={`#dw-bot-${safeSvgId}`} startOffset="50%" textAnchor="middle">
                        STEREO MASTER
                      </textPath>
                    </text>

                    {/* Archival Blue Note style cream paper center label */}
                    <circle
                      cx={PLATTER_CX}
                      cy={PLATTER_CY}
                      r={R_LABEL}
                      fill={`url(#kissa-label-${safeSvgId})`}
                      stroke="rgba(24,21,18,0.38)"
                      strokeWidth="0.7"
                    />
                    {/* Mood-matched hairline ring accent */}
                    <circle
                      cx={PLATTER_CX}
                      cy={PLATTER_CY}
                      r={R_LABEL - 1.8}
                      fill="none"
                      stroke={moodAccent}
                      strokeWidth="1.2"
                      opacity="0.88"
                    />
                    {/* Recessed ~69 mm stamper pressing ring */}
                    <circle
                      cx={PLATTER_CX}
                      cy={PLATTER_CY}
                      r={R_PRESSING_RING}
                      fill="none"
                      stroke="rgba(24,21,18,0.22)"
                      strokeWidth="0.85"
                    />
                    <circle
                      cx={PLATTER_CX}
                      cy={PLATTER_CY}
                      r={R_PRESSING_RING - 0.85}
                      fill="none"
                      stroke="rgba(255,252,244,0.42)"
                      strokeWidth="0.45"
                    />

                    {/* Curved micro-legends */}
                    <text
                      fill="#4B433B"
                      className="font-mono"
                      style={{ fontSize: '2.55px', letterSpacing: '0.11em' }}
                    >
                      <textPath href={`#lb-top-${safeSvgId}`} startOffset="50%" textAnchor="middle">
                        NOCTURNE PRESSING  STEREO  33 1/3 RPM
                      </textPath>
                    </text>
                    <text
                      fill="#5A5147"
                      className="font-mono"
                      style={{ fontSize: '2.55px', letterSpacing: '0.14em' }}
                    >
                      <textPath href={`#lb-bot-${safeSvgId}`} startOffset="50%" textAnchor="middle">
                        SIDE A  SYNCED MASTER
                      </textPath>
                    </text>

                    {/* Crisp brand & live dynamic mood */}
                    <text
                      x={PLATTER_CX}
                      y={PLATTER_CY - 9.2}
                      textAnchor="middle"
                      fill="#181512"
                      className="font-serif"
                      style={{ fontSize: '6.2px', letterSpacing: '0.19em', fontWeight: 500 }}
                    >
                      NOCTURNE
                    </text>
                    <text
                      x={PLATTER_CX}
                      y={PLATTER_CY + 13.5}
                      textAnchor="middle"
                      fill={moodAccent}
                      className="font-mono"
                      style={{ fontSize: '5.1px', letterSpacing: '0.16em', fontWeight: 600 }}
                    >
                      {discMoodText.toUpperCase()}
                    </text>
                  </svg>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Stationary Dual Opposing Anisotropic Bowtie Light Cones (OUTSIDE rotating disc) */}
            <div
              aria-hidden="true"
              className="nocturne-vinyl-bowtie absolute inset-0 rounded-full"
            />
          </div>

          {/* Locked Top SVG Layer: stationary spindle cap + shadow, U-notch rest cradle, precision S-tonearm assembly */}
          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="kissa-arm-metal" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#2B2622" />
                <stop offset="28%" stopColor="#7F7970" />
                <stop offset="48%" stopColor="#D8D3C9" />
                <stop offset="68%" stopColor="#7F7970" />
                <stop offset="100%" stopColor="#2B2622" />
              </linearGradient>
              <radialGradient id="kissa-gimbal-cap" cx="34%" cy="30%" r="68%">
                <stop offset="0%" stopColor="#D1CBC0" />
                <stop offset="48%" stopColor="#6D665D" />
                <stop offset="100%" stopColor="#1E1B18" />
              </radialGradient>
              <linearGradient id="kissa-counterweight" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1B1815" />
                <stop offset="32%" stopColor="#6E675E" />
                <stop offset="56%" stopColor="#9A9287" />
                <stop offset="78%" stopColor="#35302B" />
                <stop offset="100%" stopColor="#161311" />
              </linearGradient>
              <radialGradient id="kissa-spindle-cap" cx="32%" cy="28%" r="70%">
                <stop offset="0%" stopColor="#FAF7F2" />
                <stop offset="42%" stopColor="#B8B0A4" />
                <stop offset="78%" stopColor="#504A43" />
                <stop offset="100%" stopColor="#221E1A" />
              </radialGradient>
            </defs>

            {/* Brushed-steel center spindle + stationary 4:30 pin shadow + swap glint */}
            <g transform={`translate(${PLATTER_CX}, ${PLATTER_CY})`}>
              <ellipse cx="2.6" cy="3.6" rx="4.2" ry="2.6" fill="rgba(0,0,0,0.44)" transform="rotate(35)" />
              <circle r="4.6" fill="#231F1B" stroke="rgba(24,21,18,0.55)" strokeWidth="0.6" />
              <circle r="3.4" fill="url(#kissa-spindle-cap)" stroke="rgba(24,21,18,0.45)" strokeWidth="0.55" />
              <circle
                ref={spindleGlintRef}
                r="6.2"
                fill="none"
                stroke="#F5EFE4"
                strokeWidth="1.2"
                style={{ opacity: 0, transition: 'opacity 180ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
            </g>

            {/* Molded U-notch Tonearm Rest Cradle + Clasp OUTSIDE the 332 mm platter rim */}
            <g transform={`translate(${CRADLE_X.toFixed(2)}, ${CRADLE_Y.toFixed(2)}) rotate(${ARM_REST_DEG})`}>
              <rect x="-8" y="-4" width="16" height="10" rx="2" fill="rgba(0,0,0,0.48)" transform="translate(2, 3)" />
              <rect
                x="-8"
                y="-5"
                width="16"
                height="9.5"
                rx="1.8"
                fill="#292420"
                stroke="rgba(239,236,228,0.2)"
                strokeWidth="0.65"
              />
              <rect x="-3.4" y="-5" width="6.8" height="9.5" fill="#13100E" />
              <line x1="-6.8" y1="-4.2" x2="6.8" y2="-4.2" stroke="rgba(239,236,228,0.22)" strokeWidth="0.5" />
              <rect x="-4.5" y="-5.6" width="9" height="1.6" rx="0.7" fill="#5A534B" />
            </g>

            {/* Static Arm Base Deck: 0-6 mm VTA knurled lock ring, 4 micro-bolts, anti-skate dial, static cueing lever */}
            <g transform={`translate(${PIVOT_X.toFixed(2)}, ${PIVOT_Y.toFixed(2)})`}>
              <circle r="31" fill="rgba(0,0,0,0.46)" transform="translate(3, 4)" />
              <circle r="30" fill="#1A1714" stroke="rgba(239,236,228,0.16)" strokeWidth="0.8" />
              {/* Knurled 0-6 mm VTA lock ring */}
              <circle
                r="26.5"
                fill="#24201C"
                stroke="rgba(196,188,176,0.34)"
                strokeWidth="1.3"
                strokeDasharray="1.8 1.8"
              />
              <circle r="23.5" fill="#161311" stroke="rgba(239,236,228,0.18)" strokeWidth="0.75" />
              {/* 4 micro-bolts around VTA collar */}
              {[
                [-17.5, -17.5],
                [17.5, -17.5],
                [-17.5, 17.5],
                [17.5, 17.5],
              ].map(([bx, by], i) => (
                <circle key={i} cx={bx} cy={by} r="1.45" fill="#8C857B" stroke="#141210" strokeWidth="0.4" />
              ))}

              {/* Knurled rotary anti-skate dial at 7 o'clock */}
              <g transform="translate(-19, 17)">
                <circle r="6.8" fill="rgba(0,0,0,0.52)" transform="translate(1.2, 1.8)" />
                <circle r="6.2" fill="#2B2622" stroke="rgba(239,236,228,0.22)" strokeWidth="0.7" />
                <circle r="5.1" fill="none" stroke="rgba(216,211,201,0.3)" strokeWidth="0.7" strokeDasharray="1.1 1.2" />
                <line x1="0" y1="-4.2" x2="0" y2="-1.2" stroke="#E55343" strokeWidth="0.9" strokeLinecap="round" />
              </g>

              {/* Purely decorative static cueing lift lever (pointer-events-none, no click handler) */}
              <g transform="translate(22, 16)">
                <circle r="3.4" fill="#26221E" stroke="rgba(239,236,228,0.2)" strokeWidth="0.6" />
                <path d="M 0 0 L 14 -3" stroke="#9A9287" strokeWidth="2.1" strokeLinecap="round" />
                <rect x="12.5" y="-6" width="6.5" height="6" rx="1.2" fill="#1F1B18" stroke="rgba(239,236,228,0.25)" strokeWidth="0.55" />
              </g>
            </g>

            {/* Rotating S-Tonearm Assembly locked inside the same SVG coordinate space via pure SVG rotate() */}
            <g
              ref={armRotateGroupRef}
              transform={`rotate(${ARM_REST_DEG} ${PIVOT_X.toFixed(2)} ${PIVOT_Y.toFixed(2)})`}
            >
              <g transform={`translate(${PIVOT_X.toFixed(2)}, ${PIVOT_Y.toFixed(2)})`}>
                {/* Elevation-linked Soft cast shadow offset down-right beneath arm */}
                <motion.g
                  initial={false}
                  animate={{ x: shadowDx, y: shadowDy, opacity: shadowOpacity }}
                  transition={shouldReduceMotion ? { duration: 0.01 } : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                >
                  <rect x="-10" y="-44" width="20" height="25" rx="2.5" fill="#000000" />
                  <path d={S_ARM_PATH} stroke="#000000" strokeWidth="6.2" strokeLinecap="round" fill="none" />
                  <g transform={`translate(${COLLAR_X.toFixed(2)}, ${COLLAR_Y.toFixed(2)}) rotate(${HEADSHELL_OFFSET_DEG})`}>
                    <rect x="-6.5" y="0" width="13" height="31" rx="2" fill="#000000" />
                  </g>
                </motion.g>

                {/* Knurled rear counterweight barrel with etched tracking-force scale */}
                <g>
                  <rect x="-3.5" y="-22" width="7" height="14" fill="url(#kissa-arm-metal)" />
                  <rect
                    x="-10.5"
                    y="-44"
                    width="21"
                    height="24"
                    rx="2.6"
                    fill="url(#kissa-counterweight)"
                    stroke="rgba(239,236,228,0.22)"
                    strokeWidth="0.7"
                  />
                  {/* Silver end-cap */}
                  <rect x="-9.5" y="-44" width="19" height="2.4" rx="1" fill="#C4BCB0" opacity="0.75" />
                  {/* Etched tracking-force ticks (0 / 1.0 / 1.5 / 2.0 / 3.0) */}
                  <line x1="-10" y1="-26" x2="10" y2="-26" stroke="#181512" strokeWidth="1" />
                  {[-7, -3.5, 0, 3.5, 7].map((tx, i) => (
                    <line
                      key={i}
                      x1={tx}
                      y1="-25.5"
                      x2={tx}
                      y2={i % 2 === 0 ? -22.2 : -23.6}
                      stroke="rgba(239,236,228,0.68)"
                      strokeWidth="0.55"
                    />
                  ))}
                  {/* Micro knurling lines */}
                  <line x1="-9.8" y1="-35" x2="9.8" y2="-35" stroke="rgba(239,236,228,0.24)" strokeWidth="0.65" strokeDasharray="1 1.4" />
                  <line x1="-9.8" y1="-39" x2="9.8" y2="-39" stroke="rgba(0,0,0,0.45)" strokeWidth="0.65" strokeDasharray="1 1.4" />
                </g>

                {/* Multi-pass tubular S-arm (dark underside -> smoked-silver midtone -> ivory highlight) */}
                <path d={S_ARM_PATH} stroke="#2B2622" strokeWidth="5.4" strokeLinecap="round" fill="none" />
                <path d={S_ARM_PATH} stroke="url(#kissa-arm-metal)" strokeWidth="3.9" strokeLinecap="round" fill="none" />
                <path
                  d={S_ARM_PATH}
                  transform="translate(-0.7, -0.4)"
                  stroke="#D8D3C9"
                  strokeWidth="0.8"
                  strokeLinecap="round"
                  strokeOpacity="0.62"
                  fill="none"
                />

                {/* Stacked gimbal bearing tower + cross-pivot yoke + top cap */}
                <circle r="13.5" fill="#2A2622" stroke="rgba(239,236,228,0.22)" strokeWidth="0.75" />
                <rect x="-15" y="-5.2" width="30" height="10.4" rx="2.2" fill="#201C19" stroke="rgba(239,236,228,0.2)" strokeWidth="0.65" />
                <circle r="8.2" fill="url(#kissa-gimbal-cap)" stroke="#141210" strokeWidth="0.8" />
                <circle r="2.3" fill="#211D1A" stroke="rgba(239,236,228,0.24)" strokeWidth="0.4" />
                <circle cx="-11.6" cy="0" r="1.45" fill="#CFCAC2" />
                <circle cx="11.6" cy="0" r="1.45" fill="#CFCAC2" />

                {/* Ribbed H-4 bayonet collar + 4 color-coded phono lead wires + 22deg headshell + cartridge */}
                <g transform={`translate(${COLLAR_X.toFixed(2)}, ${COLLAR_Y.toFixed(2)}) rotate(${HEADSHELL_OFFSET_DEG})`}>
                  {/* Ribbed locking collar */}
                  <rect x="-4.1" y="-5.2" width="8.2" height="7" rx="1.2" fill="#7D766D" stroke="#181512" strokeWidth="0.6" />
                  <line x1="-3.5" y1="-3" x2="3.5" y2="-3" stroke="#1F1B18" strokeWidth="0.7" />
                  <line x1="-3.5" y1="-1" x2="3.5" y2="-1" stroke="#1F1B18" strokeWidth="0.7" />

                  {/* 4 razor-fine color-coded phono lead wire accents at rear seam */}
                  <path d="M -3.1 1.6 C -4.6 4.2, -5.2 6.8, -3.9 9.5" stroke="#F0EDE6" strokeWidth="0.75" fill="none" />
                  <path d="M -1.3 1.6 C -2.0 4.5, -2.5 7.2, -2.1 9.5" stroke="#4D84B8" strokeWidth="0.75" fill="none" />
                  <path d="M 1.3 1.6 C 2.0 4.5, 2.5 7.2, 2.1 9.5" stroke="#C94B3B" strokeWidth="0.75" fill="none" />
                  <path d="M 3.1 1.6 C 4.6 4.2, 5.2 6.8, 3.9 9.5" stroke="#4FA368" strokeWidth="0.75" fill="none" />

                  {/* Curved chrome finger-lift tab */}
                  <path
                    d="M 5.8 11 L 12.2 13.8 C 13.4 14.3, 13.5 16.0, 12.2 16.8"
                    stroke="#D8D1C6"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                    fill="none"
                  />

                  {/* Tapered dark anodized slotted headshell */}
                  <path
                    d="M -5.4 2.5 L 5.4 2.5 L 6.6 25.5 C 6.6 27.2, 5.4 28.2, 3.8 28.2 L -3.8 28.2 C -5.4 28.2, -6.6 27.2, -6.6 25.5 Z"
                    fill="#1E1A17"
                    stroke="rgba(239,236,228,0.28)"
                    strokeWidth="0.7"
                  />
                  {/* Twin cartridge mounting bolt heads */}
                  <circle cx="-3.1" cy="12" r="1.25" fill="#B5ADA2" stroke="#141210" strokeWidth="0.35" />
                  <circle cx="3.1" cy="12" r="1.25" fill="#B5ADA2" stroke="#141210" strokeWidth="0.35" />
                  {/* Slotted machining channels */}
                  <line x1="-3.1" y1="7.5" x2="-3.1" y2="18" stroke="#0C0A09" strokeWidth="1.2" strokeLinecap="round" />
                  <line x1="3.1" y1="7.5" x2="3.1" y2="18" stroke="#0C0A09" strokeWidth="1.2" strokeLinecap="round" />

                  {/* Rectangular cartridge body + vermilion front stripe + tiny stylus tip */}
                  <rect x="-4.4" y="21.5" width="8.8" height="8.5" rx="1" fill="#14110F" stroke="rgba(239,236,228,0.2)" strokeWidth="0.55" />
                  <rect x="-4.2" y="27.2" width="8.4" height="2.4" rx="0.5" fill="#E55343" />
                  <circle cx="0" cy="33" r="1.15" fill="#FAF6F0" />
                </g>
              </g>
            </g>
          </svg>
        </div>

        {/* Milled Horizontal Seam Separating Plinth & Transport Faceplate */}
        <div aria-hidden="true" className="nocturne-deck-seam w-full" />

        {/* Bottom Recessed Transport Faceplate (Unified Anodized Block, High Contrast) */}
        <div className="nocturne-deck-faceplate px-3.5 py-2 flex flex-col gap-1.5">
          {/* Row 1: Mini Recessed Sleeve Thumbnail + Track Meta + Status & Sunken Readout Well */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-[4px] overflow-hidden shrink-0 bg-[#1B1815] border border-[#181512]/25 dark:border-[#EFECE4]/[0.18] shadow-[inset_0_1px_2px_rgba(0,0,0,0.52),0_1px_2px_rgba(0,0,0,0.22)]">
              <img
                src={displayThumb}
                alt=""
                width={40}
                height={40}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="font-serif text-[14.5px] leading-tight text-[#181512] dark:text-[#EFECE4] truncate">
                {displayTitle}
              </p>
              <p className="text-[11.5px] leading-tight text-[#443D36] dark:text-[#B5AEA3] truncate mt-0.5">
                {displayArtist}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] px-1.5 py-0.5 rounded-[3px] border border-[#181512]/[0.18] dark:border-[#EFECE4]/[0.14] bg-[#EFE8DB] dark:bg-[#0F0D0B] text-[#3F3831] dark:text-[#DFD9CE]">
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    isPlaying ? 'bg-[#E55343]' : 'bg-[#7A7268]'
                  }`}
                />
                {statusChipLabel}
              </span>
              {/* Sunken smoked-glass digital time readout well */}
              <span className="nocturne-deck-readout-well inline-flex items-baseline font-mono text-[10.5px] tabular-nums px-1.5 py-[1.5px] rounded-[3px] text-[#221D18] dark:text-[#C8C2B9]">
                <SlidingNumber value={elapsedMins} padStart={2} />:
                <SlidingNumber value={elapsedSecs} padStart={2} />
                <span className="opacity-70">
                  /{String(totalMins).padStart(2, '0')}:{String(totalSecs).padStart(2, '0')}
                </span>
              </span>
            </div>
          </div>

          {/* Row 2: Mechanical Transport Keycaps + 8-Segment Peak-Hold LED Meter + Mute / Return */}
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              {!isRoomMode && (
                <button
                  type="button"
                  onClick={() => stepPreviewTrack(-1)}
                  aria-label="Previous preview track"
                  className="nocturne-deck-keycap w-7 h-7 rounded-[5px] inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}

              <Magnetic maxOffset={4}>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={
                    isRoomMode
                      ? isPlaying
                        ? 'Pause active room playback'
                        : 'Play active room playback'
                      : isPlaying
                      ? 'Pause turntable preview'
                      : 'Play turntable preview'
                  }
                  className="nocturne-hw-btn-primary w-8 h-8 rounded-[6px] flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  {isBuffering ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden="true" />
                  )}
                </button>
              </Magnetic>

              {!isRoomMode ? (
                <button
                  type="button"
                  onClick={() => stepPreviewTrack(1)}
                  aria-label="Next preview track"
                  className="nocturne-deck-keycap w-7 h-7 rounded-[5px] inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : isHost ? (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    skipRoomTrack(true);
                  }}
                  aria-label="Next room track"
                  className="nocturne-deck-keycap w-7 h-7 rounded-[5px] inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : null}

              {/* 8-Segment Recessed Peak-Hold Mini Level Meter */}
              <div
                aria-hidden="true"
                className="nocturne-deck-meter-well ml-1 h-[18px] px-1.5 rounded-[3px] flex items-end gap-[2.5px] py-[2.5px] shrink-0"
              >
                {METER_SEGMENTS.map((_, i) => (
                  <div
                    key={i}
                    className="relative w-[2.5px] h-[12px] flex items-end rounded-[0.5px] bg-[#181512]/25 dark:bg-[#2B2520]/85"
                  >
                    <span
                      ref={(el) => {
                        meterBarRefs.current[i] = el;
                      }}
                      className="w-full h-full rounded-[0.5px]"
                      style={{
                        transformOrigin: 'bottom',
                        transform: 'scaleY(0.14)',
                        opacity: 0.38,
                        background:
                          'linear-gradient(180deg, #E55343 0%, #D9915A 34%, #CBB898 100%)',
                      }}
                    />
                    <span
                      ref={(el) => {
                        meterPeakRefs.current[i] = el;
                      }}
                      className="absolute bottom-0 left-0 w-full h-[1.5px] rounded-[0.5px] bg-[#E55343]"
                      style={{ opacity: 0 }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isRoomMode && (
                <Link
                  href={`/room/${encodeURIComponent(currentRoom.slug)}`}
                  aria-label={`Return to ${activeRoomTitle}`}
                  className="nocturne-deck-keycap h-7 px-2.5 rounded-[5px] inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DF4A38]"
                >
                  <Maximize2 className="w-3 h-3" aria-hidden="true" />
                  <span>Return to room</span>
                </Link>
              )}

              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                title={isMuted ? 'Unmute audio' : 'Mute audio'}
                className="nocturne-deck-keycap min-h-[28px] min-w-[28px] w-7 h-7 rounded-[5px] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EFECE4]"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Row 3: Precision Recessed Scrub Groove / Error Row */}
          {!isRoomMode && previewStatus === 'error' ? (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11.5px] text-[#443D36] dark:text-[#B5AEA3]">
                Preview unavailable
              </span>
              <button
                type="button"
                onClick={() => onLaunchPreview?.(deckTape)}
                className="text-[11.5px] font-medium text-[#E55343] hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DF4A38] rounded-[2px]"
              >
                Open room
              </button>
            </div>
          ) : (
            <div
              ref={scrubTrackRef}
              role={canSeek ? 'slider' : 'progressbar'}
              tabIndex={canSeek ? 0 : -1}
              aria-label={isRoomMode ? 'Room playback position' : 'Turntable preview position'}
              aria-valuemin={0}
              aria-valuemax={totalSeconds}
              aria-valuenow={shownSeconds}
              onPointerDown={canSeek ? handleScrubPointerDown : undefined}
              onPointerMove={canSeek ? handleScrubPointerMove : undefined}
              onPointerUp={canSeek ? handleScrubPointerUp : undefined}
              onPointerCancel={canSeek ? handleScrubPointerUp : undefined}
              onKeyDown={
                canSeek
                  ? (e) => {
                      if (e.key === 'ArrowRight') {
                        const next = Math.min(totalSeconds, elapsedSeconds + 5);
                        if (isRoomMode) seekRoomTo(next, true);
                        else seekPreviewTo(next);
                      } else if (e.key === 'ArrowLeft') {
                        const next = Math.max(0, elapsedSeconds - 5);
                        if (isRoomMode) seekRoomTo(next, true);
                        else seekPreviewTo(next);
                      }
                    }
                  : undefined
              }
              className={`relative h-3.5 flex items-center rounded-[2px] touch-none ${
                canSeek
                  ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DF4A38]'
                  : 'cursor-default'
              }`}
            >
              <div className="nocturne-deck-scrub-rail w-full rounded-full relative overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-[#E55343]"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {/* Notched anodized vertical slider thumb */}
              <span
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[7px] h-3 rounded-[1.5px] border border-[#181512]/70 dark:border-[#FAF6F0]/40 shadow-[0_1px_4px_rgba(0,0,0,0.65)] flex items-center justify-center"
                style={{
                  left: `${progressPct}%`,
                  background: 'linear-gradient(180deg, #E3DCD0 0%, #8A8277 52%, #3D3731 100%)',
                }}
              >
                <span className="w-[1px] h-2 bg-[#E55343]" />
              </span>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
