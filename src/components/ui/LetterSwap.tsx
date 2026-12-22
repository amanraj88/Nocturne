import React from 'react';

export interface LetterSwapProps {
  label: string;
  className?: string;
}

export const LetterSwap: React.FC<LetterSwapProps> = ({ label, className = '' }) => {
  return (
    <span className={`nocturne-letter-swap inline-flex overflow-hidden relative leading-none ${className}`}>
      <span className="nocturne-letter-swap-rest block">{label}</span>
      <span aria-hidden="true" className="nocturne-letter-swap-clone block">
        {label}
      </span>
    </span>
  );
};
