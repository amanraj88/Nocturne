import { useEffect, useState, useCallback, RefObject } from 'react';

interface SlidingPillStyle {
  transform: string;
  width: number;
  opacity: number;
  transition?: string;
}

/**
 * Measures the active tab button inside a segmented tablist using ResizeObserver
 * so the sliding pill indicator animates smoothly via GPU transform + width with
 * zero initial-mount jump.
 */
export function useSlidingPill(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string
): SlidingPillStyle {
  const [style, setStyle] = useState<SlidingPillStyle>({
    transform: 'translateX(0px)',
    width: 0,
    opacity: 0,
    transition: 'none',
  });

  const measure = useCallback(
    (animate: boolean) => {
      const container = containerRef.current;
      if (!container) return;
      const activeEl = container.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"]');
      if (!activeEl) return;
      const left = activeEl.offsetLeft;
      const width = activeEl.offsetWidth;
      if (width <= 0) return;
      setStyle({
        transform: `translateX(${left}px)`,
        width,
        opacity: 1,
        transition: animate ? undefined : 'none',
      });
    },
    [containerRef]
  );

  useEffect(() => {
    // Initial measure without transition so there is zero jump on mount
    let initialized = false;
    const raf = requestAnimationFrame(() => {
      measure(false);
      initialized = true;
    });

    const container = containerRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined' && container
        ? new ResizeObserver(() => measure(initialized))
        : null;
    if (ro && container) ro.observe(container);

    const onResize = () => measure(false);
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [containerRef, measure]);

  useEffect(() => {
    measure(true);
  }, [activeKey, measure]);

  return style;
}
