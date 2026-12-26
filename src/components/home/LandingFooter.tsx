import React from 'react';
import Link from 'next/link';

export const LandingFooter: React.FC = () => {
  return (
    <footer className="w-full border-t border-[var(--kissa-hairline)] bg-[var(--kissa-canvas)] py-6 text-[12.5px] text-[var(--kissa-muted)] transition-colors duration-200">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <p className="font-sans">
          <span className="font-serif text-[14px] text-[var(--kissa-ink)]">nocturne</span>
          <span> · Made for late-night listening</span>
        </p>

        <div className="flex items-center gap-5">
          <span className="font-mono text-[12px] tabular-nums">© 2026</span>
          <Link
            href="/rooms"
            className="hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
          >
            Rooms
          </Link>
          <Link
            href="/rooms?tab=my"
            className="hover:text-[var(--kissa-ink)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--kissa-ink)] rounded-[2px]"
          >
            My rooms
          </Link>
        </div>
      </div>
    </footer>
  );
};
