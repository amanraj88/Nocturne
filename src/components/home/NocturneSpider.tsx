import React, { useState } from 'react';
import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  useVelocity,
  useReducedMotion,
} from 'framer-motion';
import {
  NOCTURNE_SPRING_SILK,
  NOCTURNE_SPIDER_SWAY_MAX_DEG,
} from '@/lib/motion';

// Dragline originates directly on the visible web junction knot at the lower-left edge of N
// (viewBox 164x40 placed at -left-3 -top-2.5 => knot (26, 34) sits at CSS (14px, 24px)).
const ANCHOR_LEFT_PX = 14;
const ANCHOR_TOP_PX = 24;
const REST_DROP_PX = 76;
const MAX_DROP_PX = 340;
const REST_SCALE_Y = REST_DROP_PX / MAX_DROP_PX;
const SPINNERET_Y_PCT = '16.27%';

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

      {/* Primary radial & frame anchor lines hugging N and reaching gently toward O */}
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

      {/* Glistening anchor knots & dew beads (including exact dragline origin knot at 26,34) */}
      <circle cx="26" cy="34" r="1.5" fill="var(--kissa-silk-glint)" />
      <circle cx="12" cy="9.5" r="1.1" fill="var(--kissa-silk-glint)" />
      <circle cx="22" cy="17.5" r="0.95" fill="var(--kissa-silk-glint)" />
      <circle cx="46" cy="4" r="1.05" fill="var(--kissa-silk-glint)" />
      <circle cx="154" cy="21" r="1.0" fill="var(--kissa-silk-glint)" />
    </svg>
  );
};

export interface NocturneHangingSpiderProps {
  assetSrc?: string | null;
}

/**
 * Unbroken vertical dragline thread originating directly from the web junction knot
 * inside the wordmark wrapper, crossing cleanly over the header border straight
 * into the single dual-theme charcoal-pewter spider's spinneret.
 */
export const NocturneHangingSpider: React.FC<NocturneHangingSpiderProps> = ({
  assetSrc,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, NOCTURNE_SPRING_SILK);
  const progressVelocity = useVelocity(smoothProgress);

  const threadScaleY = useTransform(smoothProgress, [0, 1], [REST_SCALE_Y, 1]);
  const spiderY = useTransform(smoothProgress, [0, 1], [REST_DROP_PX, MAX_DROP_PX]);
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

  if (!assetSrc || failedSrc === assetSrc) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      style={{ left: `${ANCHOR_LEFT_PX}px`, top: `${ANCHOR_TOP_PX}px` }}
      className="hidden md:block pointer-events-none select-none absolute w-0 h-[340px] z-[42]"
    >
      {/* Static centering wrapper so Framer Motion transform never clobbers -translate-x-1/2 */}
      <div className="absolute top-0 left-0 -translate-x-1/2 w-[1.2px] h-[340px]">
        {/* Continuous solid dragline thread crossing cleanly over the header bottom border */}
        <motion.div
          style={{
            transformOrigin: 'top center',
            scaleY: shouldReduceMotion ? REST_SCALE_Y : threadScaleY,
            backgroundColor: 'var(--kissa-silk-main)',
          }}
          className="w-full h-full will-change-transform shadow-[0_0_2px_rgba(248,245,238,0.18)]"
        />
      </div>

      {/* Spider wrapper locked mathematically to thread tip via matching y transform */}
      <motion.div
        style={{
          y: shouldReduceMotion ? REST_DROP_PX : spiderY,
          rotate: shouldReduceMotion ? 0 : swayRotate,
          transformOrigin: '0px 0px',
        }}
        className="absolute top-0 left-0 will-change-transform"
      >
        {/* Pull spider upward by measured spinneret Y ratio so thread plugs straight into spinneret */}
        <div
          style={{ transform: `translate(-50%, -${SPINNERET_Y_PCT})` }}
        >
          <div
            style={{ transformOrigin: `50% ${SPINNERET_Y_PCT}` }}
            className={
              shouldReduceMotion
                ? 'drop-shadow-[0_6px_12px_rgba(24,21,18,0.20)] dark:drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)]'
                : 'nocturne-spider-sway drop-shadow-[0_6px_12px_rgba(24,21,18,0.20)] dark:drop-shadow-[0_8px_18px_rgba(0,0,0,0.65)]'
            }
          >
            <img
              src={assetSrc}
              alt=""
              draggable={false}
              decoding="async"
              onError={() => setFailedSrc(assetSrc)}
              className="block w-[56px] lg:w-[58px] xl:w-[62px] max-w-none h-auto select-none pointer-events-none"
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
};
