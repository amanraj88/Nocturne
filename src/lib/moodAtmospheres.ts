export type MoodAtmosphereId = 'Romantic' | 'Sad' | 'Party' | 'Study' | 'English';

export interface MoodAtmosphereConfig {
  id: MoodAtmosphereId;
  label: string;
  badgeText: string;
  caption: string;
  backdropGradient: string;
  accentRimClass: string;
  badgeClass: string;
}

export const MOOD_ATMOSPHERES: Record<MoodAtmosphereId, MoodAtmosphereConfig> = {
  Romantic: {
    id: 'Romantic',
    label: 'Romantic',
    badgeText: 'ISHQ · WARM ROSE',
    caption: 'Late-night frequencies & timeless melodies',
    backdropGradient:
      'radial-gradient(circle at 50% 42%, rgba(244, 63, 94, 0.14) 0%, rgba(245, 158, 11, 0.08) 42%, transparent 74%)',
    accentRimClass: 'ring-1 ring-amber-400/30',
    badgeClass: 'bg-rose-500/12 text-rose-300 border border-rose-500/25',
  },
  Sad: {
    id: 'Sad',
    label: 'Sad',
    badgeText: 'BARISH · MIDNIGHT MIST',
    caption: 'Quiet rain on glass & echoing memories',
    backdropGradient:
      'radial-gradient(circle at 50% 42%, rgba(99, 102, 241, 0.14) 0%, rgba(71, 85, 105, 0.1) 46%, transparent 76%)',
    accentRimClass: 'ring-1 ring-indigo-400/25',
    badgeClass: 'bg-indigo-500/12 text-indigo-300 border border-indigo-500/25',
  },
  Party: {
    id: 'Party',
    label: 'Party',
    badgeText: 'HOUSE PARTY · HIGH PULSE',
    caption: 'Heavy basslines, Punjabi anthems & late-night energy',
    backdropGradient:
      'radial-gradient(circle at 50% 42%, rgba(236, 72, 153, 0.18) 0%, rgba(139, 92, 246, 0.12) 45%, transparent 74%)',
    accentRimClass: 'ring-2 ring-pink-500/35',
    badgeClass: 'bg-pink-500/15 text-pink-300 border border-pink-500/30',
  },
  Study: {
    id: 'Study',
    label: 'Study',
    badgeText: 'DND · DEEP FOCUS',
    caption: 'Calm acoustic warmth for uninterrupted flow',
    backdropGradient:
      'radial-gradient(circle at 50% 42%, rgba(16, 185, 129, 0.12) 0%, rgba(245, 158, 11, 0.06) 46%, transparent 75%)',
    accentRimClass: 'ring-1 ring-emerald-400/25',
    badgeClass: 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25',
  },
  English: {
    id: 'English',
    label: 'English',
    badgeText: 'NOCTURNE FM · LATE NIGHT',
    caption: 'Moonlit synthwave, indie R&B & after-hours airwaves',
    backdropGradient:
      'radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.12) 0%, rgba(148, 163, 184, 0.08) 46%, transparent 76%)',
    accentRimClass: 'ring-1 ring-sky-400/25',
    badgeClass: 'bg-sky-500/12 text-sky-300 border border-sky-500/25',
  },
};

export const VALID_MOOD_IDS: MoodAtmosphereId[] = ['Romantic', 'Sad', 'Party', 'Study', 'English'];

export function resolveMoodAtmosphere(vibeOrSlug?: string | null): MoodAtmosphereConfig | null {
  if (!vibeOrSlug || typeof vibeOrSlug !== 'string') return null;
  const raw = vibeOrSlug.trim().toLowerCase();
  if (!raw) return null;

  if (raw === 'romantic' || raw.includes('ishq') || raw.includes('bollywood') || raw.includes('romantic')) {
    return MOOD_ATMOSPHERES.Romantic;
  }
  if (raw === 'sad' || raw.includes('toote') || raw.includes('rain') || raw.includes('sad')) {
    return MOOD_ATMOSPHERES.Sad;
  }
  if (raw === 'party' || raw.includes('desi') || raw.includes('party') || raw.includes('punjabi')) {
    return MOOD_ATMOSPHERES.Party;
  }
  if (raw === 'study' || raw.includes('padhai') || raw.includes('focus') || raw.includes('study')) {
    return MOOD_ATMOSPHERES.Study;
  }
  if (raw === 'english' || raw.includes('midnight-english') || raw.includes('english')) {
    return MOOD_ATMOSPHERES.English;
  }
  return null;
}

/**
 * Lightweight Web Audio API filtered pink/brown-noise rain ambience generator.
 * Requires zero external MP3 dependencies and cleans up cleanly on stop/dispose.
 */
export function createRainAmbienceController() {
  let ctx: AudioContext | null = null;
  let sourceNode: AudioBufferSourceNode | null = null;
  let gainNode: GainNode | null = null;
  let active = false;

  const start = () => {
    if (typeof window === 'undefined' || active) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    ctx = ctx || new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Filtered brown/pink noise curve for soft rainfall texture
    let lastOut = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      const pink = b0 + b1 + b2 + white * 0.1848;
      lastOut = (lastOut + 0.03 * pink) / 1.03;
      data[i] = Math.max(-1, Math.min(1, lastOut * 0.18));
    }

    sourceNode = ctx.createBufferSource();
    sourceNode.buffer = buffer;
    sourceNode.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.55;

    gainNode = ctx.createGain();
    gainNode.gain.value = 0.28;

    sourceNode.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);
    sourceNode.start();
    active = true;
  };

  const stop = () => {
    active = false;
    if (sourceNode) {
      try {
        sourceNode.stop();
        sourceNode.disconnect();
      } catch {}
      sourceNode = null;
    }
    if (gainNode) {
      try {
        gainNode.disconnect();
      } catch {}
      gainNode = null;
    }
  };

  const dispose = () => {
    stop();
    if (ctx) {
      try {
        void ctx.close();
      } catch {}
      ctx = null;
    }
  };

  return {
    start,
    stop,
    dispose,
    isActive: () => active,
  };
}
