import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';

export interface MagneticProps {
  children: React.ReactNode;
  maxOffset?: number;
  className?: string;
}

const MAGNETIC_SPRING = {
  stiffness: 340,
  damping: 26,
  mass: 0.6,
};

export const Magnetic: React.FC<MagneticProps> = ({
  children,
  maxOffset = 5,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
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

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, MAGNETIC_SPRING);
  const y = useSpring(rawY, MAGNETIC_SPRING);

  const enabled = !shouldReduceMotion && isFinePointer;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enabled || e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const clampedX = Math.max(-1, Math.min(1, relX));
    const clampedY = Math.max(-1, Math.min(1, relY));

    rawX.set(clampedX * maxOffset);
    rawY.set(clampedY * maxOffset);
  };

  const reset = () => {
    rawX.set(0);
    rawY.set(0);
  };

  if (!enabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      style={{ x, y }}
      onPointerMove={handlePointerMove}
      onPointerLeave={reset}
      onPointerCancel={reset}
      className={className}
    >
      {children}
    </motion.div>
  );
};
