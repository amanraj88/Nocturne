import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import {
  animate,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  useReducedMotion,
} from 'framer-motion';
import {
  NOCTURNE_DURATION_SILK_RAPPEL,
  NOCTURNE_DURATION_SILK_REEL,
  NOCTURNE_DURATION_SILK_TUCK,
  NOCTURNE_EASE_SILK_RAPPEL,
  NOCTURNE_EASE_SILK_REEL,
  NOCTURNE_SPRING_SILK,
  NOCTURNE_SPIDER_SWAY_MAX_DEG,
} from '@/lib/motion';

export type SpiderMode = 'hero' | 'perched' | 'web-only';

export const DEFAULT_SPIDER_ASSET_SRC = '/assets/nocturne-spider.png';

// Dragline originates directly on the visible web junction knot at the lower-left edge of N
// (viewBox 164x40 placed at -left-3 -top-2.5 => knot (26, 34) sits at CSS (14px, 24px)).
const ANCHOR_LEFT_PX = 14;
const ANCHOR_TOP_PX = 24;
const REST_DROP_PX = 42;
const MAX_DROP_PX = 340;
const SPINNERET_Y_PCT = '16.27%';

const PERCHED_DROP_PX = 0;
const PERCHED_SCALE = 0.48;
const PERCHED_ROTATE_DEG = -6;

const TUCK_DROP_PX = -24;
const TUCK_SCALE = 0.36;
const TUCK_ROTATE_DEG = -12;

interface SpiderPoseSnapshot {
  hasMountedOnce: boolean;
  mode: SpiderMode;
  dropY: number;
  scale: number;
  rotate: number;
  opacity: number;
  anchorX: number | null;
  anchorY: number | null;
  timestamp: number;
}

const lastPose: SpiderPoseSnapshot = {
  hasMountedOnce: false,
  mode: 'hero',
  dropY: REST_DROP_PX,
  scale: 1,
  rotate: 0,
  opacity: 1,
  anchorX: null,
  anchorY: null,
  timestamp: 0,
};

type KnotListener = () => void;
const knotListeners = new Set<KnotListener>();

function emitKnotPulse() {
  knotListeners.forEach((fn) => fn());
}

function getRestingPose(mode: SpiderMode) {
  if (mode === 'perched') {
    return {
      dropY: PERCHED_DROP_PX,
      scale: PERCHED_SCALE,
      rotate: PERCHED_ROTATE_DEG,
      opacity: 1,
    };
  }
  if (mode === 'web-only') {
    return {
      dropY: TUCK_DROP_PX,
      scale: TUCK_SCALE,
      rotate: TUCK_ROTATE_DEG,
      opacity: 0,
    };
  }
  return {
    dropY: REST_DROP_PX,
    scale: 1,
    rotate: 0,
    opacity: 1,
  };
}

export interface NocturneWordmarkSilkProps {
  visible?: boolean;
}

/**
 * Visible multi-weight orb-weaver silk web spun directly over the outer corners
 * of the locked NOCTURNE wordmark. Desktop only, pointer-events-none.
 */
export const NocturneWordmarkSilk: React.FC<NocturneWordmarkSilkProps> = ({
  visible = true,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [pulseCount, setPulseCount] = useState(0);

  useEffect(() => {
    if (shouldReduceMotion) return;
    const onPulse = () => setPulseCount((c) => c + 1);
    knotListeners.add(onPulse);
    return () => {
      knotListeners.delete(onPulse);
    };
  }, [shouldReduceMotion]);

  if (!visible) return null;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 164 40"
      fill="none"
      className="hidden md:block pointer-events-none select-none absolute -left-3 -top-2.5 w-[calc(100%+24px)] h-[calc(100%+20px)] overflow-visible z-[2]"
    >
      {/* Subtle dark-mode bloom halo behind primary radial anchors so silk catches studio light */}
      <g className="hidden dark:inline" opacity="0.16">
        <path
          d="M 1 2 L 26 34"
          stroke="#F8F5EE"
          strokeWidth="2.4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M 2 2 Q 20 14 48 2"
          stroke="#F8F5EE"
          strokeWidth="2.4"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M 26 34 Q 34 20 46 4"
          stroke="#F8F5EE"
          strokeWidth="2.2"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </g>

      {/* Primary radial and frame anchor lines hugging N and reaching gently toward O */}
      <path
        d="M 1 2 L 26 34"
        stroke="var(--kissa-silk-main)"
        strokeWidth="1.05"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 2 2 Q 20 14 48 2"
        stroke="var(--kissa-silk-main)"
        strokeWidth="1.05"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 12 2 L 26 34"
        stroke="var(--kissa-silk-main)"
        strokeWidth="0.95"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 26 34 Q 34 20 46 4"
        stroke="var(--kissa-silk-main)"
        strokeWidth="0.95"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 2 18 Q 14 24 26 34"
        stroke="var(--kissa-silk-main)"
        strokeWidth="0.9"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Delicate sagging spiral capture arcs */}
      <path
        d="M 6 9 Q 16 14 25 9 Q 35 12 43 7"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.72"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 9 15 Q 17 20 27 16 Q 35 18 40 13"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.68"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 13 22 Q 20 25 27 22 Q 33 23 36 19"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.65"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Faint echoing anchor strands hugging the top-right curve of E */}
      <path
        d="M 136 6 Q 149 12 162 3"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.75"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 142 32 Q 152 24 162 15"
        stroke="var(--kissa-silk-main)"
        strokeWidth="0.85"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 149 26 Q 155 18 159 8"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.65"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Glistening anchor knots and dew beads (including exact dragline origin knot at 26,34) */}
      <motion.circle
        key={pulseCount}
        cx="26"
        cy="34"
        r="1.5"
        fill="var(--kissa-silk-glint)"
        style={{ transformOrigin: '26px 34px' }}
        initial={pulseCount > 0 ? { scale: 1, opacity: 0.65 } : false}
        animate={pulseCount > 0 ? { scale: [1, 1.5, 1], opacity: [0.65, 1, 0.72] } : undefined}
        transition={{ duration: 0.42, ease: NOCTURNE_EASE_SILK_REEL }}
      />
      <circle cx="12" cy="9.5" r="1.1" fill="var(--kissa-silk-glint)" />
      <circle cx="22" cy="17.5" r="0.95" fill="var(--kissa-silk-glint)" />
      <circle cx="46" cy="4" r="1.05" fill="var(--kissa-silk-glint)" />
      <circle cx="154" cy="21" r="1.0" fill="var(--kissa-silk-glint)" />
    </svg>
  );
};

export interface NocturneHangingSpiderProps {
  assetSrc?: string | null;
  mode?: SpiderMode;
}

/**
 * Unbroken vertical dragline thread originating directly from the web junction knot
 * inside the wordmark wrapper, crossing cleanly over the header border straight
 * into the single dual-theme charcoal-pewter spider's spinneret.
 * Persists pose across route changes for smooth reel-up, perch, rappel, and tuck motion.
 */
export const NocturneHangingSpider: React.FC<NocturneHangingSpiderProps> = ({
  assetSrc,
  mode = 'hero',
}) => {
  const router = useRouter();
  const shouldReduceMotion = useReducedMotion();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [renderSpider, setRenderSpider] = useState(mode !== 'web-only');
  const [isSettledHero, setIsSettledHero] = useState(mode === 'hero');
  const [isPerchedVisual, setIsPerchedVisual] = useState(mode === 'perched');

  const anchorRef = useRef<HTMLDivElement | null>(null);
  const transitionActiveRef = useRef(false);
  const savedForRouteRef = useRef(false);
  const mountedAtRef = useRef(0);
  const initialPrevRef = useRef<SpiderPoseSnapshot | null>(null);
  const prevModeRef = useRef<SpiderMode>(mode);
  const modeRef = useRef<SpiderMode>(mode);
  modeRef.current = mode;

  const rest = getRestingPose(mode);
  const dropY = useMotionValue(rest.dropY);
  const scaleMV = useMotionValue(rest.scale);
  const rotateMV = useMotionValue(rest.rotate);
  const opacityMV = useMotionValue(rest.opacity);
  const offsetXMV = useMotionValue(0);

  const threadScaleY = useTransform(dropY, (val) => Math.max(0, val / MAX_DROP_PX));

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, NOCTURNE_SPRING_SILK);
  const progressVelocity = useVelocity(smoothProgress);
  const rawTilt = useTransform(
    progressVelocity,
    [-1.5, 0, 1.5],
    [NOCTURNE_SPIDER_SWAY_MAX_DEG, 0, -NOCTURNE_SPIDER_SWAY_MAX_DEG]
  );
  const swayRotate = useSpring(rawTilt, {
    stiffness: 120,
    damping: 18,
    mass: 0.6,
  });

  const captureSnapshot = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    lastPose.hasMountedOnce = true;
    lastPose.mode = modeRef.current;
    lastPose.dropY = dropY.get();
    lastPose.scale = scaleMV.get();
    lastPose.rotate = rotateMV.get();
    lastPose.opacity = opacityMV.get();
    if (rect && (rect.width > 0 || rect.height > 0 || rect.left > 0)) {
      lastPose.anchorX = rect.left;
      lastPose.anchorY = rect.top;
    }
    lastPose.timestamp = Date.now();
  };

  // Capture exact live mid-scroll / mid-flight pose before Next.js swaps header containers.
  useEffect(() => {
    mountedAtRef.current = Date.now();
    const handleRouteStart = () => {
      savedForRouteRef.current = true;
      captureSnapshot();
    };
    router.events.on('routeChangeStart', handleRouteStart);
    return () => {
      router.events.off('routeChangeStart', handleRouteStart);
      // Skip immediate React StrictMode dev double-invoke cleanup so outgoing snapshot stays intact.
      if (!savedForRouteRef.current && Date.now() - mountedAtRef.current > 150) {
        captureSnapshot();
      }
      savedForRouteRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.events]);

  // Run cross-route choreography after mount without changing initial SSR HTML.
  useLayoutEffect(() => {
    // Capture source pose once per mount (StrictMode-safe) or from live values if mode prop changes in place.
    if (prevModeRef.current !== mode) {
      const rectNow = anchorRef.current?.getBoundingClientRect();
      initialPrevRef.current = {
        hasMountedOnce: true,
        mode: prevModeRef.current,
        dropY: dropY.get(),
        scale: scaleMV.get(),
        rotate: rotateMV.get(),
        opacity: opacityMV.get(),
        anchorX: rectNow && rectNow.left > 0 ? rectNow.left : lastPose.anchorX,
        anchorY: rectNow && rectNow.top > 0 ? rectNow.top : lastPose.anchorY,
        timestamp: Date.now(),
      };
      prevModeRef.current = mode;
    } else if (!initialPrevRef.current) {
      initialPrevRef.current = { ...lastPose };
    }

    const prev = initialPrevRef.current;
    const rect = anchorRef.current?.getBoundingClientRect();
    const dx =
      prev.hasMountedOnce && prev.anchorX !== null && rect && rect.left > 0
        ? prev.anchorX - rect.left
        : 0;

    // Fresh page load or reduced motion: jump straight to settled resting state.
    if (!prev.hasMountedOnce || shouldReduceMotion || prev.mode === mode) {
      const target = getRestingPose(mode);
      dropY.set(target.dropY);
      scaleMV.set(target.scale);
      rotateMV.set(target.rotate);
      opacityMV.set(target.opacity);
      offsetXMV.set(0);
      transitionActiveRef.current = false;
      setRenderSpider(mode !== 'web-only');
      setIsSettledHero(mode === 'hero');
      setIsPerchedVisual(mode === 'perched');
      lastPose.hasMountedOnce = true;
      lastPose.mode = mode;
      lastPose.dropY = target.dropY;
      lastPose.scale = target.scale;
      lastPose.rotate = target.rotate;
      lastPose.opacity = target.opacity;
      if (rect && rect.left > 0) {
        lastPose.anchorX = rect.left;
        lastPose.anchorY = rect.top;
      }
      return;
    }

    const controls: Array<{ stop: () => void }> = [];
    const target = getRestingPose(mode);

    transitionActiveRef.current = true;
    setIsSettledHero(false);

    // Seed live motion values from previous route's exact captured pose.
    dropY.set(prev.dropY);
    scaleMV.set(prev.scale);
    rotateMV.set(prev.rotate);
    opacityMV.set(prev.mode === 'web-only' ? 0 : prev.opacity);
    offsetXMV.set(dx);

    if (mode === 'perched') {
      // Beat 1 & 2: weighted reel-up from current hero/mid-scroll drop or emergence from web-only.
      setRenderSpider(true);
      setIsPerchedVisual(false);
      const fromWebOnly = prev.mode === 'web-only';
      const dur = fromWebOnly ? NOCTURNE_DURATION_SILK_TUCK : NOCTURNE_DURATION_SILK_REEL;
      const ease = fromWebOnly ? NOCTURNE_EASE_SILK_RAPPEL : NOCTURNE_EASE_SILK_REEL;

      controls.push(animate(dropY, target.dropY, { duration: dur, ease }));
      controls.push(animate(scaleMV, target.scale, { duration: dur, ease }));
      controls.push(animate(rotateMV, target.rotate, { duration: dur, ease }));
      controls.push(animate(offsetXMV, 0, { duration: dur, ease }));
      controls.push(
        animate(opacityMV, 1, {
          duration: fromWebOnly ? dur * 0.35 : 0.16,
          ease,
        })
      );

      const timer = window.setTimeout(() => {
        transitionActiveRef.current = false;
        setIsPerchedVisual(true);
        // Beat 3: subtle dew-knot glint settle on the N web junction.
        emitKnotPulse();
        lastPose.mode = 'perched';
        lastPose.dropY = target.dropY;
        lastPose.scale = target.scale;
        lastPose.rotate = target.rotate;
        lastPose.opacity = 1;
      }, Math.round(dur * 1000));

      return () => {
        window.clearTimeout(timer);
        controls.forEach((c) => c.stop());
      };
    }

    if (mode === 'hero') {
      // Brief knot glint release before descending back into resting hero drop.
      setRenderSpider(true);
      setIsPerchedVisual(false);
      emitKnotPulse();
      const maxScroll =
        typeof document !== 'undefined'
          ? Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
          : 0;
      const scrollRatio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      const heroTargetY = REST_DROP_PX + scrollRatio * (MAX_DROP_PX - REST_DROP_PX);
      const dur = NOCTURNE_DURATION_SILK_RAPPEL;

      controls.push(animate(dropY, heroTargetY, { duration: dur, ease: NOCTURNE_EASE_SILK_RAPPEL }));
      controls.push(animate(scaleMV, 1, { duration: dur, ease: NOCTURNE_EASE_SILK_RAPPEL }));
      controls.push(animate(rotateMV, 0, { duration: dur, ease: NOCTURNE_EASE_SILK_RAPPEL }));
      controls.push(animate(offsetXMV, 0, { duration: dur, ease: NOCTURNE_EASE_SILK_RAPPEL }));
      controls.push(
        animate(opacityMV, 1, {
          duration: prev.mode === 'web-only' ? dur * 0.35 : 0.16,
          ease: NOCTURNE_EASE_SILK_RAPPEL,
        })
      );

      const timer = window.setTimeout(() => {
        transitionActiveRef.current = false;
        setIsSettledHero(true);
        lastPose.mode = 'hero';
      }, Math.round(dur * 1000));

      return () => {
        window.clearTimeout(timer);
        controls.forEach((c) => c.stop());
      };
    }

    // mode === 'web-only': quiet tuck up behind the N knot, fading strictly in final 40% of travel.
    setRenderSpider(true);
    setIsPerchedVisual(false);
    const dur = NOCTURNE_DURATION_SILK_TUCK;

    controls.push(animate(dropY, TUCK_DROP_PX, { duration: dur, ease: NOCTURNE_EASE_SILK_REEL }));
    controls.push(animate(scaleMV, TUCK_SCALE, { duration: dur, ease: NOCTURNE_EASE_SILK_REEL }));
    controls.push(animate(rotateMV, TUCK_ROTATE_DEG, { duration: dur, ease: NOCTURNE_EASE_SILK_REEL }));
    controls.push(animate(offsetXMV, 0, { duration: dur, ease: NOCTURNE_EASE_SILK_REEL }));
    controls.push(
      animate(opacityMV, 0, {
        delay: dur * 0.6,
        duration: dur * 0.4,
        ease: NOCTURNE_EASE_SILK_REEL,
      })
    );

    const timer = window.setTimeout(() => {
      transitionActiveRef.current = false;
      setRenderSpider(false);
      lastPose.mode = 'web-only';
      lastPose.dropY = TUCK_DROP_PX;
      lastPose.scale = TUCK_SCALE;
      lastPose.rotate = TUCK_ROTATE_DEG;
      lastPose.opacity = 0;
    }, Math.round(dur * 1000));

    return () => {
      window.clearTimeout(timer);
      controls.forEach((c) => c.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, shouldReduceMotion]);

  // Bind live scroll descent and velocity sway cleanly once hero rappel settles.
  useEffect(() => {
    if (mode !== 'hero' || shouldReduceMotion) return;

    const unsubScroll = smoothProgress.on('change', (p) => {
      if (transitionActiveRef.current) return;
      dropY.set(REST_DROP_PX + p * (MAX_DROP_PX - REST_DROP_PX));
    });
    const unsubTilt = swayRotate.on('change', (deg) => {
      if (transitionActiveRef.current) return;
      rotateMV.set(deg);
    });

    return () => {
      unsubScroll();
      unsubTilt();
    };
  }, [mode, shouldReduceMotion, smoothProgress, swayRotate, dropY, rotateMV]);

  // If the user actively scrolls mid-rappel on /, blend cleanly into live scroll tracking.
  useEffect(() => {
    if (mode !== 'hero' || shouldReduceMotion) return;
    const onUserScroll = () => {
      if (!transitionActiveRef.current) return;
      if (window.scrollY > 24) {
        transitionActiveRef.current = false;
        setIsSettledHero(true);
      }
    };
    window.addEventListener('scroll', onUserScroll, { passive: true });
    return () => window.removeEventListener('scroll', onUserScroll);
  }, [mode, shouldReduceMotion]);

  if (!assetSrc || failedSrc === assetSrc) {
    return null;
  }

  return (
    <div
      ref={anchorRef}
      aria-hidden="true"
      style={{ left: `${ANCHOR_LEFT_PX}px`, top: `${ANCHOR_TOP_PX}px` }}
      className="hidden md:block pointer-events-none select-none absolute w-0 h-[340px] z-[42]"
    >
      {/* Keep thread rendered strictly while spider is visible or transitioning */}
      {renderSpider && (
        <>
          {/* Static centering wrapper so Framer Motion transform never clobbers -translate-x-1/2 */}
          <div className="absolute top-0 left-0 -translate-x-1/2 w-[1.2px] h-[340px]">
            {/* Continuous solid dragline thread crossing cleanly over the header bottom border */}
            <motion.div
              style={{
                transformOrigin: 'top center',
                scaleY: threadScaleY,
                opacity: opacityMV,
                backgroundColor: 'var(--kissa-silk-main)',
              }}
              className="w-full h-full will-change-transform shadow-[0_0_2px_rgba(248,245,238,0.18)]"
            />
          </div>

          {/* Spider wrapper locked mathematically to thread tip via shared dropY MotionValue */}
          <motion.div
            data-spider-mode={mode}
            data-spider-settled={isPerchedVisual ? 'perched' : isSettledHero ? 'hero' : 'moving'}
            style={{
              x: offsetXMV,
              y: dropY,
              scale: scaleMV,
              rotate: rotateMV,
              opacity: opacityMV,
              transformOrigin: '0px 0px',
            }}
            className="absolute top-0 left-0 will-change-transform"
          >
            {/* Pull spider upward by measured spinneret Y ratio so thread plugs straight into spinneret */}
            <div style={{ transform: `translate(-50%, -${SPINNERET_Y_PCT})` }}>
              <div
                style={{ transformOrigin: `50% ${SPINNERET_Y_PCT}` }}
                className={
                  isSettledHero && !shouldReduceMotion
                    ? 'nocturne-spider-sway drop-shadow-[0_5px_10px_rgba(24,21,18,0.18)] dark:drop-shadow-[0_6px_14px_rgba(0,0,0,0.52)]'
                    : isPerchedVisual
                      ? 'drop-shadow-[0_2px_5px_rgba(24,21,18,0.24)] dark:drop-shadow-[0_2px_6px_rgba(0,0,0,0.64)]'
                      : 'drop-shadow-[0_4px_9px_rgba(24,21,18,0.20)] dark:drop-shadow-[0_5px_12px_rgba(0,0,0,0.58)]'
                }
              >
                <img
                  src={assetSrc}
                  alt=""
                  draggable={false}
                  decoding="async"
                  onError={() => setFailedSrc(assetSrc)}
                  className="block w-[46px] lg:w-[48px] xl:w-[50px] max-w-none h-auto select-none pointer-events-none"
                />
              </div>
            </div>
          </motion.div>
        </>
      )}
    </div>
  );
};
