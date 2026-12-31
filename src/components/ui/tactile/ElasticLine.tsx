import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

export interface ElasticLineProps {
  className?: string;
}

const PLUCK_SPRING = {
  stiffness: 380,
  damping: 22,
  mass: 0.5,
};

export const ElasticLine: React.FC<ElasticLineProps> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  // Start false on SSR and first client render so hydration markup matches on both desktop and touch devices.
  const [isFinePointer, setIsFinePointer] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const syncPointer = () => setIsFinePointer(mediaQuery.matches);
    syncPointer();
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncPointer);
      return () => mediaQuery.removeEventListener('change', syncPointer);
    }
    mediaQuery.addListener(syncPointer);
    return () => mediaQuery.removeListener(syncPointer);
  }, []);

  const rawBend = useMotionValue(0);
  const rawX = useMotionValue(500);
  const smoothBend = useSpring(rawBend, PLUCK_SPRING);
  const smoothX = useSpring(rawX, { stiffness: 320, damping: 30 });

  const pathD = useTransform([smoothX, smoothBend], ([cx, dy]: number[]) => {
    return `M 0 12 Q ${cx.toFixed(1)} ${(12 + dy).toFixed(2)} 1000 12`;
  });

  if (shouldReduceMotion || !isFinePointer) {
    return (
      <div
        aria-hidden="true"
        className={`w-full border-t border-[var(--kissa-hairline)] ${className}`}
      />
    );
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const pctX = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
    const offsetY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const clampedBend = Math.max(-1, Math.min(1, offsetY)) * 8;

    rawX.set(pctX * 1000);
    rawBend.set(clampedBend);
  };

  const reset = () => {
    rawBend.set(0);
  };

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      onPointerMove={handlePointerMove}
      onPointerLeave={reset}
      onPointerCancel={reset}
      className={`relative w-full h-6 -my-3 flex items-center select-none ${className}`}
    >
      <svg
        viewBox="0 0 1000 24"
        preserveAspectRatio="none"
        className="w-full h-6 overflow-visible pointer-events-none"
      >
        <motion.path
          d={pathD}
          fill="none"
          stroke="var(--kissa-hairline)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
};
