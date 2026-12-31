/**
 * Pass 7W: Zero-CORS-error, HSL-clamped artwork palette extractor.
 * Feeds the double-buffered zero-blur radial ambient stage in VinylStage.
 */

export interface ArtworkPalette {
  dark: [string, string];
  light: [string, string];
}

const CACHE_MAX_ENTRIES = 100;
const SAMPLE_SIZE = 24;
const SECTOR_COUNT = 12;
const SECTOR_WIDTH = 360 / SECTOR_COUNT;
const MIN_SECONDARY_DISTANCE = 45;

// Verified via curl -sI: i.ytimg.com returns Access-Control-Allow-Origin: *
// and Cross-Origin-Resource-Policy: cross-origin.
const VERIFIED_CORS_ORIGINS = new Set([
  'https://i.ytimg.com',
  'https://img.youtube.com',
]);

const MOOD_BASE_HUES: Record<string, [number, number]> = {
  romantic: [14, 344],
  sad: [216, 252],
  party: [8, 36],
  study: [158, 198],
  english: [28, 212],
};

const paletteCache = new Map<string, ArtworkPalette>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeHue(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function circularHueDistance(a: number, b: number): number {
  const diff = Math.abs(normalizeHue(a) - normalizeHue(b));
  return Math.min(diff, 360 - diff);
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) return [0, 0, l];

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) / 6;
  } else if (max === gn) {
    h = ((bn - rn) / delta + 2) / 6;
  } else {
    h = ((rn - gn) / delta + 4) / 6;
  }
  return [h * 360, s, l];
}

export function buildClampedPalette(
  primaryHue: number,
  secondaryHue: number,
  primarySat = 0.34,
  primaryLight = 0.4,
  secondarySat = 0.28,
  secondaryLight = 0.36
): ArtworkPalette {
  const h1 = Math.round(normalizeHue(primaryHue));
  const h2 = Math.round(normalizeHue(secondaryHue));

  const darkS1 = Math.round(clamp(primarySat * 100, 22, 42));
  const darkL1 = Math.round(clamp(primaryLight * 100, 32, 46));
  const darkS2 = Math.round(clamp(secondarySat * 100, 22, 42));
  const darkL2 = Math.round(clamp(secondaryLight * 100, 32, 46));

  const lightS1 = Math.round(clamp(primarySat * 100 * 0.72, 16, 30));
  const lightL1 = Math.round(clamp(58 + primaryLight * 24, 58, 70));
  const lightS2 = Math.round(clamp(secondarySat * 100 * 0.72, 16, 30));
  const lightL2 = Math.round(clamp(58 + secondaryLight * 24, 58, 70));

  return {
    dark: [`hsl(${h1}, ${darkS1}%, ${darkL1}%)`, `hsl(${h2}, ${darkS2}%, ${darkL2}%)`],
    light: [`hsl(${h1}, ${lightS1}%, ${lightL1}%)`, `hsl(${h2}, ${lightS2}%, ${lightL2}%)`],
  };
}

export function getFallbackPalette(
  seed?: string | null,
  mood?: string | null
): ArtworkPalette {
  const moodKey = (mood || '').trim().toLowerCase();
  const basePair = MOOD_BASE_HUES[moodKey];
  const hash = hashSeed(`${moodKey}:${seed || 'nocturne'}`);

  if (basePair) {
    const jitter = (hash % 19) - 9;
    return buildClampedPalette(
      basePair[0] + jitter,
      basePair[1] - jitter * 0.5,
      0.3,
      0.38,
      0.26,
      0.36
    );
  }

  const primaryHue = hash % 360;
  const secondaryHue = normalizeHue(primaryHue + 52 + (hash % 24));
  return buildClampedPalette(primaryHue, secondaryHue, 0.28, 0.38, 0.24, 0.36);
}

export function isCorsSafeArtworkUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  // Same-origin relative paths (e.g., /artwork/mix-*.jpg)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(
      trimmed,
      typeof window !== 'undefined' ? window.location.origin : 'https://nocturne.local'
    );
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return true;
    }
    return VERIFIED_CORS_ORIGINS.has(parsed.origin);
  } catch {
    return false;
  }
}

export function extractPaletteFromPixels(
  data: Uint8ClampedArray | number[],
  fallback?: ArtworkPalette
): ArtworkPalette {
  const sectorWeight = new Array<number>(SECTOR_COUNT).fill(0);
  const sectorHueSin = new Array<number>(SECTOR_COUNT).fill(0);
  const sectorHueCos = new Array<number>(SECTOR_COUNT).fill(0);
  const sectorSatSum = new Array<number>(SECTOR_COUNT).fill(0);
  const sectorLightSum = new Array<number>(SECTOR_COUNT).fill(0);

  let totalWeight = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;

    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (l < 0.1 || l > 0.9 || s < 0.14) continue;

    const weight = s * (1 - Math.abs(2 * l - 1));
    if (weight <= 0.01) continue;

    const sector = Math.min(SECTOR_COUNT - 1, Math.floor(normalizeHue(h) / SECTOR_WIDTH));
    const rad = (h * Math.PI) / 180;
    sectorWeight[sector] += weight;
    sectorHueSin[sector] += Math.sin(rad) * weight;
    sectorHueCos[sector] += Math.cos(rad) * weight;
    sectorSatSum[sector] += s * weight;
    sectorLightSum[sector] += l * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0.01) {
    return fallback || getFallbackPalette('mono', null);
  }

  let primaryIdx = 0;
  for (let i = 1; i < SECTOR_COUNT; i += 1) {
    if (sectorWeight[i] > sectorWeight[primaryIdx]) {
      primaryIdx = i;
    }
  }

  const sectorMeanHue = (idx: number): number => {
    if (sectorWeight[idx] <= 0) return idx * SECTOR_WIDTH + SECTOR_WIDTH / 2;
    return normalizeHue(
      (Math.atan2(sectorHueSin[idx], sectorHueCos[idx]) * 180) / Math.PI
    );
  };

  const primaryHue = sectorMeanHue(primaryIdx);
  const primarySat = sectorSatSum[primaryIdx] / sectorWeight[primaryIdx];
  const primaryLight = sectorLightSum[primaryIdx] / sectorWeight[primaryIdx];

  let secondaryIdx = -1;
  let secondaryBestWeight = 0;
  for (let i = 0; i < SECTOR_COUNT; i += 1) {
    if (i === primaryIdx || sectorWeight[i] <= 0) continue;
    const candidateHue = sectorMeanHue(i);
    if (circularHueDistance(primaryHue, candidateHue) < MIN_SECONDARY_DISTANCE) continue;
    if (sectorWeight[i] > secondaryBestWeight) {
      secondaryBestWeight = sectorWeight[i];
      secondaryIdx = i;
    }
  }

  const secondaryHue =
    secondaryIdx >= 0 ? sectorMeanHue(secondaryIdx) : normalizeHue(primaryHue + 32);
  const secondarySat =
    secondaryIdx >= 0 ? sectorSatSum[secondaryIdx] / sectorWeight[secondaryIdx] : primarySat * 0.85;
  const secondaryLight =
    secondaryIdx >= 0
      ? sectorLightSum[secondaryIdx] / sectorWeight[secondaryIdx]
      : clamp(primaryLight - 0.04, 0.25, 0.6);

  return buildClampedPalette(
    primaryHue,
    secondaryHue,
    primarySat,
    primaryLight,
    secondarySat,
    secondaryLight
  );
}

function storeInCache(key: string, palette: ArtworkPalette): void {
  if (paletteCache.has(key)) {
    paletteCache.delete(key);
  }
  if (paletteCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = paletteCache.keys().next().value;
    if (oldestKey !== undefined) {
      paletteCache.delete(oldestKey);
    }
  }
  paletteCache.set(key, palette);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    if (!url.startsWith('/') || url.startsWith('//')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => {
      img.src = '';
      reject(new Error('Artwork palette load timeout'));
    }, 3500);

    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Artwork palette load failed'));
    };
    img.src = url;
  });
}

export async function getArtworkPalette(
  url?: string | null,
  seed?: string | null,
  mood?: string | null
): Promise<ArtworkPalette> {
  const fallback = getFallbackPalette(seed || url, mood);
  const trimmedUrl = (url || '').trim();
  const cacheKey = `${trimmedUrl}|${mood || ''}|${seed || ''}`;

  const cached = paletteCache.get(cacheKey);
  if (cached) return cached;

  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !trimmedUrl ||
    !isCorsSafeArtworkUrl(trimmedUrl)
  ) {
    storeInCache(cacheKey, fallback);
    return fallback;
  }

  try {
    const img = await loadImage(trimmedUrl);
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      storeInCache(cacheKey, fallback);
      return fallback;
    }
    ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const extracted = extractPaletteFromPixels(data, fallback);
    storeInCache(cacheKey, extracted);
    return extracted;
  } catch {
    storeInCache(cacheKey, fallback);
    return fallback;
  }
}

export function clearArtworkPaletteCache(): void {
  paletteCache.clear();
}
