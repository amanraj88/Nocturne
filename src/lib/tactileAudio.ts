const SFX_MUTED_KEY = 'nocturne:sfx-muted';

let sharedAudioCtx: AudioContext | null = null;
let crackleSource: AudioBufferSourceNode | null = null;
let crackleGain: GainNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SFX_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSfxMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SFX_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors cleanly
  }
  if (muted) {
    stopAmbientCrackle();
  }
}

export function playClick(): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.018);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.025);
  } catch {
    // Safe no-op if blocked
  }
}

export function playNeedleDrop(): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    // Soft low-end cartridge thump
    const osc = ctx.createOscillator();
    const subGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);

    subGain.gain.setValueAtTime(0.045, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(subGain);
    subGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    // Subtle stylus paper brush transient
    const sampleCount = Math.floor(ctx.sampleRate * 0.045);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = 1 - i / sampleCount;
      data[i] = (Math.random() * 2 - 1) * env * 0.25;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.028, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  } catch {
    // Safe no-op
  }
}

export function startAmbientCrackle(): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx || crackleSource) return;

  try {
    const durationSec = 2;
    const sampleCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      // Sparse soft vinyl dust ticks + faint warm floor
      const base = (Math.random() * 2 - 1) * 0.04;
      const tick = Math.random() > 0.9965 ? (Math.random() * 2 - 1) * 0.42 : 0;
      data[i] = base + tick;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.012;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    crackleSource = src;
    crackleGain = gain;
  } catch {
    crackleSource = null;
    crackleGain = null;
  }
}

export function stopAmbientCrackle(): void {
  try {
    if (crackleSource) {
      crackleSource.stop();
      crackleSource.disconnect();
    }
    if (crackleGain) {
      crackleGain.disconnect();
    }
  } catch {
    // Ignore cleanup errors
  } finally {
    crackleSource = null;
    crackleGain = null;
  }
}
