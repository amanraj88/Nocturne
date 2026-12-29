// LOCKED BRAND WORDMARK: Matches pre-Pass-7 mobile design (commit 037ac50). Do NOT change font, casing, tracking, weight, or styling unless the user explicitly instructs it.
import React from 'react';

type NocturneWordmarkSize = 'header' | 'footer';

interface NocturneWordmarkProps {
  size?: NocturneWordmarkSize;
  className?: string;
}

const SIZE_CLASSES: Record<NocturneWordmarkSize, string> = {
  header: 'text-[15px] sm:text-lg md:text-[19px]',
  footer: 'text-[13px]',
};

export const NocturneWordmark: React.FC<NocturneWordmarkProps> = ({
  size = 'header',
  className = '',
}) => {
  return (
    <span
      className={`nocturne-wordmark-locked inline-flex items-center text-[var(--text-primary)] ${SIZE_CLASSES[size]} ${className}`.trim()}
    >
      NOCTURNE
    </span>
  );
};
