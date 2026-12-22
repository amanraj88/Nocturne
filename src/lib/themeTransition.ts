import { flushSync } from 'react-dom';

type ViewTransitionLike = { ready: Promise<void>; finished: Promise<void> };

export function runThemeTransition(
  triggerEl: HTMLElement | null,
  applyThemeSync: () => void,
  duration = 400
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    applyThemeSync();
    return;
  }

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike;
  };

  if (prefersReduced || !triggerEl || typeof doc.startViewTransition !== 'function') {
    applyThemeSync();
    return;
  }

  const rect = triggerEl.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  document.documentElement.classList.add('theme-switching');
  let transition: ViewTransitionLike;
  try {
    transition = doc.startViewTransition(() => {
      flushSync(applyThemeSync);
    });
  } catch {
    document.documentElement.classList.remove('theme-switching');
    applyThemeSync();
    return;
  }

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          pseudoElement: '::view-transition-new(root)',
        }
      );
    })
    .catch(() => {
      // Ignore abort errors from rapid double-taps
    });

  transition.finished.finally(() => {
    document.documentElement.classList.remove('theme-switching');
  });
}
