import { flushSync } from 'react-dom';
import {
  NOCTURNE_DURATION_THEME_REVEAL,
  NOCTURNE_EASE_THEME_REVEAL,
} from '@/lib/motion';

type ViewTransitionLike = {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
};

type ThemeOriginInput =
  | HTMLElement
  | Element
  | { clientX?: number; clientY?: number; currentTarget?: EventTarget | null }
  | null
  | undefined;

let activeTransition: ViewTransitionLike | null = null;

function resolveOrigin(trigger: ThemeOriginInput): { cx: number; cy: number } {
  const fallback = {
    cx: Math.max(24, window.innerWidth - 32),
    cy: 32,
  };

  if (!trigger) return fallback;

  if (typeof trigger === 'object') {
    if ('getBoundingClientRect' in trigger && typeof trigger.getBoundingClientRect === 'function') {
      const rect = trigger.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          cx: rect.left + rect.width / 2,
          cy: rect.top + rect.height / 2,
        };
      }
      return fallback;
    }

    const eventLike = trigger as {
      clientX?: number;
      clientY?: number;
      currentTarget?: EventTarget | null;
    };
    const target = eventLike.currentTarget;
    if (
      target &&
      typeof target === 'object' &&
      'getBoundingClientRect' in target &&
      typeof (target as Element).getBoundingClientRect === 'function'
    ) {
      const rect = (target as Element).getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        return {
          cx: rect.left + rect.width / 2,
          cy: rect.top + rect.height / 2,
        };
      }
    }

    const clientX = eventLike.clientX;
    const clientY = eventLike.clientY;
    if (
      typeof clientX === 'number' &&
      typeof clientY === 'number' &&
      Number.isFinite(clientX) &&
      Number.isFinite(clientY) &&
      (clientX > 0 || clientY > 0)
    ) {
      return { cx: clientX, cy: clientY };
    }
  }

  return fallback;
}

function clearTransitionFlags(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.remove('theme-switching');
  document.documentElement.removeAttribute('data-theme-vt');
}

function executeThemeTransition(
  applyThemeSync: () => void,
  originInput: ThemeOriginInput,
  duration = NOCTURNE_DURATION_THEME_REVEAL
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    applyThemeSync();
    return;
  }

  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike;
  };

  if (prefersReduced || typeof doc.startViewTransition !== 'function') {
    applyThemeSync();
    return;
  }

  // Cancel any in-flight reveal cleanly so the latest toggle always wins
  if (activeTransition) {
    try {
      activeTransition.skipTransition?.();
    } catch {
      // Ignore abort errors during rapid double-toggles
    }
    activeTransition = null;
  }

  const { cx, cy } = resolveOrigin(originInput);
  const endRadius =
    Math.hypot(
      Math.max(cx, window.innerWidth - cx),
      Math.max(cy, window.innerHeight - cy)
    ) + 2;

  document.documentElement.classList.add('theme-switching');
  document.documentElement.setAttribute('data-theme-vt', 'active');

  let transition: ViewTransitionLike;
  try {
    transition = doc.startViewTransition(() => {
      document.documentElement.setAttribute('data-theme-vt', 'active');
      flushSync(() => {
        applyThemeSync();
      });
      const isLight = document.documentElement.classList.contains('light');
      document.documentElement.style.colorScheme = isLight ? 'light' : 'dark';
    });
  } catch {
    clearTransitionFlags();
    applyThemeSync();
    return;
  }

  activeTransition = transition;

  Promise.resolve(transition.ready)
    .then(() => {
      if (activeTransition !== transition) return;
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${cx}px ${cy}px)`,
            `circle(${endRadius}px at ${cx}px ${cy}px)`,
          ],
        },
        {
          duration,
          easing: NOCTURNE_EASE_THEME_REVEAL,
          pseudoElement: '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {
      // Ignore abort errors from rapid double-toggles
    });

  Promise.resolve(transition.finished)
    .catch(() => {
      // Ignore abort errors from skipped or interrupted transitions
    })
    .finally(() => {
      if (activeTransition === transition) {
        activeTransition = null;
        clearTransitionFlags();
      }
    });
}

// Overload preserving LoungeContext call shape (triggerEl, applyThemeSync, duration?)
// and supporting Pass 7W shape (applyTheme, eventOrEl?, duration?)
export function runThemeTransition(
  triggerEl: HTMLElement | null,
  applyThemeSync: () => void,
  duration?: number
): void;
export function runThemeTransition(
  applyTheme: () => void,
  eventOrEl?: ThemeOriginInput,
  duration?: number
): void;
export function runThemeTransition(
  first: HTMLElement | null | (() => void),
  second?: (() => void) | ThemeOriginInput,
  duration = NOCTURNE_DURATION_THEME_REVEAL
): void {
  if (typeof first === 'function') {
    executeThemeTransition(first, second as ThemeOriginInput, duration);
    return;
  }
  if (typeof second === 'function') {
    executeThemeTransition(second, first, duration);
  }
}
