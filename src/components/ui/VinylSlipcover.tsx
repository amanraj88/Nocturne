import React from 'react';
import { Loader2 } from 'lucide-react';
import { NocturneCoverFallback } from '@/components/rooms/NocturneCoverFallback';

const MOOD_DISC_ACCENTS: Record<string, string> = {
  Romantic: 'bg-rose-500',
  Sad: 'bg-indigo-500',
  Party: 'bg-amber-500',
  Study: 'bg-emerald-500',
  English: 'bg-sky-500',
};

function resolveMoodAccentClass(mood?: string): string {
  if (!mood) return 'bg-[#F43F5E]';
  const entry = Object.entries(MOOD_DISC_ACCENTS).find(([key]) =>
    mood.toLowerCase().includes(key.toLowerCase())
  );
  return entry ? entry[1] : 'bg-[#8B5CF6]';
}

interface VinylSlipcoverProps {
  coverUrl: string | null;
  title: string;
  mood?: string;
  sizeClass?: string;
  isLoading?: boolean;
}

export const VinylSlipcover: React.FC<VinylSlipcoverProps> = ({
  coverUrl,
  title,
  mood,
  sizeClass = 'w-24 h-24',
  isLoading = false,
}) => {
  const centerLabelColor = resolveMoodAccentClass(mood);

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

      {/* Album Sleeve with Spine Crease + Diagonal Sheen */}
      <div
        className={`relative z-10 ${sizeClass} rounded-xl overflow-hidden bg-[#181624] ring-1 ring-inset ring-black/10 dark:border dark:border-white/15 shadow-sm before:content-[''] before:pointer-events-none before:absolute before:inset-y-0 before:left-1.5 before:w-px before:bg-black/15 dark:before:bg-white/25 before:z-10 after:content-[''] after:pointer-events-none after:absolute after:inset-0 after:bg-gradient-to-br after:from-white/20 after:via-transparent after:to-transparent after:z-10`}
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={title}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              if (e.currentTarget.nextElementSibling) {
                (e.currentTarget.nextElementSibling as HTMLElement).style.display = 'flex';
              }
            }}
            className="w-full h-full object-cover scale-[1.25] transition-transform duration-300 ease-out group-hover:scale-[1.3]"
          />
        ) : null}
        <div
          style={{ display: coverUrl ? 'none' : 'flex' }}
          className="w-full h-full items-center justify-center"
        >
          <NocturneCoverFallback mood={mood} iconClassName="w-8 h-8 text-rose-200/85" />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />
        {isLoading && (
          <div className="absolute inset-0 z-20 bg-black/55 flex items-center justify-center">
            <Loader2 className="w-5 h-5 text-white animate-spin" />
          </div>
        )}
      </div>
    </div>
  );
};
