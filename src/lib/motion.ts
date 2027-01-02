/**
 * Unified Phase 3 (Pass 7M) Motion Tokens for NOCTURNE.
 * GPU-compositor safe (transform / opacity only) with zero-wobble springs.
 */

export const NOCTURNE_EASE = [0.22, 1, 0.36, 1] as const;
export const NOCTURNE_EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const NOCTURNE_SPRING_TAB = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 38,
  mass: 0.7,
};

export const NOCTURNE_SPRING_TACTILE = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const NOCTURNE_SPRING_DETENT = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 40,
  mass: 0.6,
};

export const NOCTURNE_DURATION = {
  instant: 0.12,
  fast: 0.18,
  base: 0.28,
  slow: 0.45,
} as const;

export const NOCTURNE_VIEWPORT = {
  once: true,
  amount: 0.15,
} as const;

export const NOCTURNE_SPRING_SILK = {
  type: 'spring' as const,
  stiffness: 170,
  damping: 24,
  mass: 0.9,
} as const;

export const NOCTURNE_SPIDER_SWAY_MAX_DEG = 6;

export const NOCTURNE_EASE_SILK_REEL = [0.22, 1, 0.36, 1] as const;
export const NOCTURNE_EASE_SILK_RAPPEL = [0.28, 0.08, 0.24, 1] as const;
export const NOCTURNE_DURATION_SILK_REEL = 0.76;
export const NOCTURNE_DURATION_SILK_RAPPEL = 0.88;
export const NOCTURNE_DURATION_SILK_TUCK = 0.56;

export const NOCTURNE_SPRING_FLOAT_SNAP = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 32,
  mass: 0.92,
};

export const NOCTURNE_SPRING_FLOAT_LIFT = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.65,
};

export const NOCTURNE_SPRING_FLOAT_TILT = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 24,
  mass: 0.7,
};

export const NOCTURNE_FLOAT_TILT_MAX_DEG = 2.6;

/* Pass 7W: Signature animation tokens */
export const NOCTURNE_DURATION_THEME_REVEAL = 460;
export const NOCTURNE_EASE_THEME_REVEAL = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const NOCTURNE_EASE_KEYCAP_DOWN = 'cubic-bezier(0.32, 0, 0.67, 0)';
export const NOCTURNE_EASE_KEYCAP_UP = 'cubic-bezier(0.2, 0.9, 0.3, 1)';
export const NOCTURNE_EASE_RECEIPT_FEED = [0.22, 0.9, 0.32, 1] as const;

export const NOCTURNE_SPRING_REFLOW = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 34,
  mass: 0.85,
};

export const NOCTURNE_DURATION_AMBIENT_SHIFT = 1.6;

/* Pass 8A: Turntable hardware motion tokens */
export const NOCTURNE_SPRING_TONEARM = {
  type: 'spring' as const,
  stiffness: 185,
  damping: 26,
  mass: 0.9,
} as const;

export const NOCTURNE_SPRING_VINYL_SWAP = {
  type: 'spring' as const,
  stiffness: 290,
  damping: 30,
  mass: 0.85,
} as const;
