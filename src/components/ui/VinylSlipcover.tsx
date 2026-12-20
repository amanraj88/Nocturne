import React from 'react';
import { Loader2 } from 'lucide-react';
import { TrackArtwork } from '@/components/shared/TrackArtwork';

const MOOD_DISC_ACCENTS: Record<string, string> = {
  Romantic: 'bg-rose-500',
  Sad: 'bg-indigo-500',
  Party: 'bg-amber-500',
  Study: 'bg-emerald-500',
  English: 'bg-sky-500',
};

function resolveMoodAccentClass(mood?: string): string {
  if (!mood) return 'bg-[#E55343]';
  const entry = Object.entries(MOOD_DISC_ACCENTS).find(([key]) =>
    mood.toLowerCase().includes(key.toLowerCase())
  );
  return entry ? entry[1] : 'bg-[#625C54]';
}

interface VinylSlipcoverProps {
  coverUrl: string | null;
  title: string;
  mood?: string;
  sizeClass?: string;
  isLoading?: boolean;
  knownAspect?: '16:9' | '4:3';
  priority?: boolean;
}

export const VinylSlipcover: React.FC<VinylSlipcoverProps> = ({
  coverUrl,
  title,
  mood,
  sizeClass = 'w-24 h-24',
  isLoading = false,
  knownAspect,
  priority = false,
}) => {
  const centerLabelColor = resolveMoodAccentClass(mood);
  const pxSize = sizeClass.includes('w-20') ? 80 : 96;

  return (
    <div className={`relative isolate ${sizeClass} shrink-0 mr-5 sm:mr-6`}>
      {/* Peeking Grooved Vinyl Disc (~22% exposed at rest) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-5 top-1/2 -translate-y-1/2 w-[84%] h-[84%] rounded-full z-0 bg-[radial-gradient(circle,#18181b_28%,#27272a_30%,#09090b_32%,#18181b_48%,#09090b_50%,#18181b_68%,#09090b_70%)] border border-black/25 dark:border-white/20 shadow-[0_10px_24px_rgba(0,0,0,0.45)] flex items-center justify-center transform-gpu transition-transform duration-300 ease-out group-hover:translate-x-3 group-hover:rotate-45 group-active:translate-x-2"
      >
        <div
          className={`w-[36%] h-[36%] rounded-full ${centerLabelColor} ring-1 ring-black/20 dark:ring-white/25 flex items-center justify-center shadow-inner`}
        >
          <div className="w-[30%] h-[30%] rounded-full bg-zinc-100 dark:bg-zinc-950 ring-1 ring-black/30 dark:ring-white/30" />
        </div>
      </div>

      {/* Sharp LP Album Sleeve via Shared TrackArtwork */}
      <TrackArtwork
        src={coverUrl}
        alt={title}
        size={pxSize}
        priority={priority}
        knownAspect={knownAspect}
        className={`relative z-10 ${sizeClass}`}
      >
        {isLoading && (
          <div className="absolute inset-0 z-20 bg-black/55 flex items-center justify-center">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>
        )}
      </TrackArtwork>
    </div>
  );
};
