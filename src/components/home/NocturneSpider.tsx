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

const REST_DROP_PX = 48;
const MAX_DROP_PX = 324;
const REST_SCALE_Y = REST_DROP_PX / MAX_DROP_PX;
const SPINNERET_Y_PCT = '16.27%';

export interface NocturneWordmarkSilkProps {
  visible?: boolean;
}

/**
 * Partial gossamer silk overlay wrapped externally around the locked NOCTURNE wordmark.
 * Desktop only, pointer-events-none, covers roughly 25-35% of outer edges.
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
      className="hidden md:block pointer-events-none select-none absolute -left-3 -top-2.5 w-[calc(100%+24px)] h-[calc(100%+20px)] overflow-visible z-10"
    >
      {/* Top-left catenary arc hugging outer N corner */}
      <path
        d="M 2 2 Q 16 14 34 3"
        stroke="var(--kissa-silk-main)"
        strokeWidth="0.7"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 10 2 L 6 20"
        stroke="var(--kissa-silk-main)"
        strokeWidth="0.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 4 10 Q 17 16 28 8"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.55"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 17 6 Q 24 12 31 6"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.55"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Delicate upper spoke brushing near O */}
      <path
        d="M 38 4 Q 54 10 66 2"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.55"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Quiet lower-right edge span near E */}
      <path
        d="M 134 33 Q 148 36 160 22"
        stroke="var(--kissa-silk-main)"
        strokeWidth="0.65"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 142 36 Q 152 32 159 27"
        stroke="var(--kissa-silk-sub)"
        strokeWidth="0.55"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Tiny studio-lit dew bead glints */}
      <circle cx="16" cy="9.5" r="0.95" fill="var(--kissa-silk-glint)" />
      <circle cx="149" cy="31" r="0.85" fill="var(--kissa-silk-glint)" />
    </svg>
  );
};

export interface NocturneHangingSpiderProps {
  assetSrc?: string | null;
}

/**
 * Scroll-linked vertical silk thread and single dual-theme charcoal-pewter spider.
 * Zero CSS invert, hue-rotate, or theme image swap across Dark and Light modes.
 * Renders null cleanly if no raster asset exists or if image loading fails.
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
      className="hidden md:block pointer-events-none select-none absolute top-full left-0 lg:left-[-6px] xl:left-[-12px] w-0 h-[324px] z-[38]"
    >
      {/* Static centering wrapper so Framer Motion transform never clobbers -translate-x-1/2 */}
      <div className="absolute top-0 left-0 -translate-x-1/2 w-px h-[324px]">
        {/* Vertical silk thread anchored to wordmark left edge; scales GPU scaleY only */}
        <motion.div
          style={{
            transformOrigin: 'top center',
            scaleY: shouldReduceMotion ? REST_SCALE_Y : threadScaleY,
            scaleX: 0.75,
            background:
              'linear-gradient(180deg, transparent 0%, var(--kissa-silk-main) 14%, var(--kissa-silk-main) 100%)',
          }}
          className="w-full h-full will-change-transform"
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
        {/* Pull spider upward by measured spinneret Y ratio so thread plugs into spinneret between raised rear legs */}
        <div
          style={{ transform: `translate(-50%, -${SPINNERET_Y_PCT})` }}
        >
          <div
            style={{ transformOrigin: `50% ${SPINNERET_Y_PCT}` }}
            className={
              shouldReduceMotion
                ? 'drop-shadow-[0_5px_10px_rgba(24,21,18,0.18)] dark:drop-shadow-[0_6px_14px_rgba(0,0,0,0.52)]'
                : 'nocturne-spider-sway drop-shadow-[0_5px_10px_rgba(24,21,18,0.18)] dark:drop-shadow-[0_6px_14px_rgba(0,0,0,0.52)]'
            }
          >
            <img
              src={assetSrc}
              alt=""
              draggable={false}
              decoding="async"
              onError={() => setFailedSrc(assetSrc)}
              className="block w-[54px] lg:w-[60px] xl:w-[64px] max-w-none h-auto select-none pointer-events-none"
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
};
