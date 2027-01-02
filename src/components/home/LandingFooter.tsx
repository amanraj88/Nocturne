import React, { useEffect, useState } from 'react';
import { NocturneWordmark } from '@/components/ui/NocturneWordmark';

export const LandingFooter: React.FC = () => {
  const [year, setYear] = useState<number>(() => new Date().getFullYear());

  useEffect(() => {
    const syncYear = () => {
      const current = new Date().getFullYear();
      setYear((prev) => (prev === current ? prev : current));
    };

    syncYear();
    document.addEventListener('visibilitychange', syncYear);

    return () => {
      document.removeEventListener('visibilitychange', syncYear);
    };
  }, []);

  return (
    <footer className="mt-auto w-full border-t border-[var(--kissa-hairline)] bg-transparent py-4 sm:py-5 text-[12.5px] text-[var(--kissa-muted)] transition-colors duration-200">
      <div className="w-full max-w-[1480px] mx-auto px-5 sm:px-8 lg:px-10 xl:px-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <p className="font-sans flex items-baseline gap-2.5">
          <NocturneWordmark size="footer" />
          <span>Made for late-night listening</span>
        </p>

        <div className="flex items-center gap-5">
          <span className="font-mono text-[12px] tabular-nums">
            © <span suppressHydrationWarning>{year}</span>
          </span>
          <a
            href="https://github.com/amanraj88/Nocturne"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
};
