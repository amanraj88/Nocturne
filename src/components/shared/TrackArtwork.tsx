import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { Disc3 } from 'lucide-react';

export interface TrackArtworkProps {
  src?: string | null;
  videoId?: string | null;
  alt: string;
  aspect?: 'square' | 'video';
  size?: number;
  width?: number;
  height?: number;
  priority?: boolean;
  isActive?: boolean;
  knownAspect?: '16:9' | '4:3';
  className?: string;
  imgClassName?: string;
  children?: React.ReactNode;
}

const YT_ID_FROM_URL_RE = /i\.ytimg\.com\/vi(?:_webp)?\/([a-zA-Z0-9_-]{11})\/([a-z0-9]+)\.(?:jpg|webp)/i;

function isWideYouTubeThumb(url: string): boolean {
  return /\/(?:maxresdefault|mqdefault|maxres[123]|mq[123])\.(?:jpg|webp)(?:\?|$)/i.test(url);
}

function isLetterboxed4x3YouTubeThumb(url: string): boolean {
  return /\/(?:hqdefault|sddefault|default|hq[123]|sd[123])\.(?:jpg|webp)(?:\?|$)/i.test(url);
}

function extractYouTubeId(src?: string | null, videoId?: string | null): string | null {
  if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId.trim())) {
    return videoId.trim();
  }
  if (src) {
    const match = src.match(YT_ID_FROM_URL_RE);
    if (match?.[1]) return match[1];
  }
  return null;
}

function buildFallbackHqUrl(url: string, ytId: string | null): string | null {
  if (ytId) {
    const hq = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    return hq !== url ? hq : null;
  }
  return null;
}

export const TrackArtwork: React.FC<TrackArtworkProps> = ({
  src,
  videoId,
  alt,
  aspect = 'square',
  size,
  width,
  height,
  priority = false,
  isActive = false,
  knownAspect,
  className = '',
  imgClassName = '',
  children,
}) => {
  const ytId = extractYouTubeId(src, videoId);
  const initialSrc =
    src && src.trim()
      ? src.trim()
      : ytId
      ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
      : '';

  const [currentSrc, setCurrentSrc] = useState<string>(initialSrc);
  const [didFallback, setDidFallback] = useState<boolean>(false);
  const [failed, setFailed] = useState<boolean>(!initialSrc);

  useEffect(() => {
    setCurrentSrc(initialSrc);
    setDidFallback(false);
    setFailed(!initialSrc);
  }, [initialSrc]);

  const resolvedWidth = width ?? size ?? (aspect === 'video' ? 320 : 96);
  const resolvedHeight = height ?? size ?? (aspect === 'video' ? 180 : 96);

  const shouldZoomTrim4x3 =
    !failed &&
    currentSrc !== '' &&
    (knownAspect === '4:3'
      ? true
      : knownAspect === '16:9'
      ? false
      : isLetterboxed4x3YouTubeThumb(currentSrc) && !isWideYouTubeThumb(currentSrc));

  const tryFallback = () => {
    if (!didFallback) {
      const fb = buildFallbackHqUrl(currentSrc, ytId);
      if (fb) {
        setDidFallback(true);
        setCurrentSrc(fb);
        return;
      }
    }
    setFailed(true);
  };

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    // YouTube returns a 120x90 grey placeholder when maxresdefault/sddefault is missing
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalWidth <= 120) {
      tryFallback();
    }
  };

  const aspectClass = aspect === 'video' ? 'aspect-video' : 'aspect-square';
  const canUseNextImage =
    priority &&
    !failed &&
    /^https:\/\/(?:i\.ytimg\.com|images\.unsplash\.com|api\.dicebear\.com)\//i.test(currentSrc);
  const imgClassNames = `w-full h-full object-cover transition-[filter,transform] duration-300 ease-out ${
    shouldZoomTrim4x3 ? 'scale-[1.34]' : 'scale-100'
  } ${
    isActive
      ? 'saturate-100 contrast-100'
      : 'saturate-[0.88] contrast-[1.03] dark:saturate-[0.85] dark:contrast-[1.05] group-hover:saturate-100 group-hover:contrast-100'
  } ${imgClassName}`;

  return (
    <div
      className={`nocturne-art-outline relative overflow-hidden rounded-[6px] bg-[#EAE5DC] dark:bg-[#0A0A0B] shadow-[0_1px_3px_rgba(24,21,18,0.12)] dark:shadow-none ${aspectClass} ${className}`}
    >
      {!failed && currentSrc ? (
        canUseNextImage ? (
          <Image
            src={currentSrc}
            alt={alt}
            width={aspect === 'video' ? 640 : resolvedWidth}
            height={aspect === 'video' ? 360 : resolvedHeight}
            sizes={aspect === 'video' ? '(max-width: 1023px) 92vw, 500px' : `${resolvedWidth}px`}
            priority
            onLoad={handleLoad}
            onError={tryFallback}
            className={imgClassNames}
          />
        ) : (
          <img
            src={currentSrc}
            alt={alt}
            width={resolvedWidth}
            height={resolvedHeight}
            loading={priority ? 'eager' : 'lazy'}
            decoding={priority ? 'sync' : 'async'}
            fetchPriority={priority ? 'high' : undefined}
            onLoad={handleLoad}
            onError={tryFallback}
            className={imgClassNames}
          />
        )
      ) : (
        <div
          aria-hidden="true"
          className="w-full h-full flex items-center justify-center bg-[#EAE5DC] dark:bg-[#1D1B18] text-[#625C54] dark:text-[#968F86]"
        >
          <Disc3 className="w-[38%] h-[38%] max-w-[44px] max-h-[44px] opacity-65" strokeWidth={1.5} />
        </div>
      )}
      {children}
    </div>
  );
};
