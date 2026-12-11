import React from 'react';
import { Disc3 } from 'lucide-react';

interface NocturneCoverFallbackProps {
  mood?: string | null;
  iconClassName?: string;
}

export const getMoodFallbackGradient = (mood?: string | null): string => {
  const normalized = (mood || '').toLowerCase();
  if (normalized.includes('romantic') || normalized.includes('party') || normalized.includes('love')) {
    return 'bg-[radial-gradient(circle_at_30%_25%,rgba(244,63,94,0.48),rgba(139,92,246,0.22)_58%,#12101B_100%)]';
  }
  if (normalized.includes('study') || normalized.includes('focus') || normalized.includes('english')) {
    return 'bg-[radial-gradient(circle_at_30%_25%,rgba(56,189,248,0.38),rgba(16,185,129,0.2)_58%,#0F111A_100%)]';
  }
  return 'bg-[radial-gradient(circle_at_30%_25%,rgba(139,92,246,0.44),rgba(244,63,94,0.18)_58%,#10101A_100%)]';
};

export const NocturneCoverFallback: React.FC<NocturneCoverFallbackProps> = ({
  mood,
  iconClassName = 'w-7 h-7 text-rose-200/80',
}) => {
  return (
    <div
      className={`w-full h-full flex items-center justify-center relative overflow-hidden ${getMoodFallbackGradient(mood)}`}
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-white/[0.05] pointer-events-none" />
      <Disc3 className={`${iconClassName} relative z-10`} />
    </div>
  );
};
