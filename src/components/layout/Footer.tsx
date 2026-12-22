import React from 'react';
import Link from 'next/link';
import { LetterSwap } from '@/components/ui/LetterSwap';

export const Footer: React.FC = () => {
  return (
    <footer className="hidden md:block w-full border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-6 max-sm:pb-8 px-4 sm:px-6 mt-12 text-xs transition-colors">
      <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="font-syne font-bold text-[var(--text-primary)] tracking-wider">NOCTURNE</span>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-6 text-xs text-[var(--text-muted)]">
          <Link href="/" className="nocturne-pressable hover:text-[var(--text-primary)] transition-colors">
            <LetterSwap label="Home" />
          </Link>
          <Link href="/rooms" className="nocturne-pressable hover:text-[var(--text-primary)] transition-colors">
            <LetterSwap label="Rooms" />
          </Link>
          <a
            href="https://github.com/amanraj88"
            target="_blank"
            rel="noopener noreferrer"
            className="nocturne-pressable nocturne-github-link hover:text-[var(--text-primary)] transition-colors inline-flex items-center gap-1 font-medium"
          >
            <LetterSwap label="GitHub" />
            <span aria-hidden="true" className="nocturne-arrow-lift inline-block">↗</span>
          </a>
        </nav>
      </div>
    </footer>
  );
};
