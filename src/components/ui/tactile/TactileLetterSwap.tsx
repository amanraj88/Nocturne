import React from 'react';
import { LetterSwap } from '@/components/ui/LetterSwap';

export interface TactileLetterSwapProps {
  label: string;
  trailing?: React.ReactNode;
  className?: string;
}

export const TactileLetterSwap: React.FC<TactileLetterSwapProps> = ({
  label,
  trailing,
  className = '',
}) => {
  return (
    <span className={`inline-flex items-center gap-1.5 leading-none ${className}`}>
      <LetterSwap label={label} className="leading-[1.15]" />
      {trailing && (
        <span
          aria-hidden="true"
          className="inline-flex items-center transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover/row:translate-x-0.5"
        >
          {trailing}
        </span>
      )}
    </span>
  );
};
