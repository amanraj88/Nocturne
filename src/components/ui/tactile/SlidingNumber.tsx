import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export interface SlidingNumberProps {
  value: number;
  padStart?: number;
  className?: string;
}

const DIGIT_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 30,
  mass: 0.7,
};

export const SlidingNumber: React.FC<SlidingNumberProps> = ({
  value,
  padStart,
  className = '',
}) => {
  const shouldReduceMotion = useReducedMotion();
  const safeVal = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const formatted = padStart ? String(safeVal).padStart(padStart, '0') : String(safeVal);

  if (shouldReduceMotion) {
    return (
      <span className={`inline-flex items-baseline font-mono tabular-nums ${className}`}>
        {formatted}
      </span>
    );
  }

  const chars = formatted.split('');

  return (
    <span
      className={`inline-flex items-baseline font-mono tabular-nums leading-none ${className}`}
      aria-label={formatted}
    >
      {chars.map((char, idx) => (
        <span
          key={`pos-${chars.length - idx}`}
          aria-hidden="true"
          className="relative inline-block overflow-hidden h-[1.1em] leading-[1.1]"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={char}
              initial={{ y: '75%', opacity: 0 }}
              animate={{ y: '0%', opacity: 1 }}
              exit={{ y: '-75%', opacity: 0 }}
              transition={DIGIT_SPRING}
              className="inline-block"
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  );
};
