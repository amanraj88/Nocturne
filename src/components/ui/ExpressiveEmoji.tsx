import React, { useState } from 'react';

export const EXPRESSIVE_REACTIONS = [
  { emoji: '❤️', label: 'Love' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '😂', label: 'Laugh' },
  { emoji: '😍', label: 'Adore' },
  { emoji: '😭', label: 'Emotional' },
  { emoji: '🤯', label: 'Mind Blown' },
  { emoji: '👏', label: 'Applause' },
  { emoji: '🎧', label: 'Vibing' },
  { emoji: '💯', label: '100' },
  { emoji: '💀', label: 'Dead' },
] as const;

export function toEmojiUnifiedHex(emoji: string): string {
  return Array.from(emoji)
    .map((ch) => ch.codePointAt(0)?.toString(16))
    .filter((hex): hex is string => Boolean(hex))
    .join('-');
}

export function getAppleEmojiCdnUrl(emoji: string): string {
  const unified = toEmojiUnifiedHex(emoji);
  return `https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/${unified}.png`;
}

interface ExpressiveEmojiProps {
  emoji: string;
  size?: number;
  label?: string;
  className?: string;
}

export const ExpressiveEmoji: React.FC<ExpressiveEmojiProps> = ({
  emoji,
  size = 24,
  label,
  className = '',
}) => {
  const [hasError, setHasError] = useState(false);

  if (hasError || !emoji) {
    return (
      <span
        role="img"
        aria-label={label || emoji}
        className={`inline-flex items-center justify-center leading-none select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.85)) }}
      >
        {emoji}
      </span>
    );
  }

  return (
    <img
      src={getAppleEmojiCdnUrl(emoji)}
      alt={label || emoji}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setHasError(true)}
      style={{ width: size, height: size }}
      className={`inline-block object-contain select-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] ${className}`}
    />
  );
};
