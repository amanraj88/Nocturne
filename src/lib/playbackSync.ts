export interface InFlightSeek {
  target: number;
  issuedAt: number;
}

export interface PlaybackTimelineAnchor {
  anchorPosition: number;
  anchorTimestamp: number;
  isPlaying: boolean;
  playbackRate: number;
  seq: number;
}

export interface SeekSignal {
  target: number;
  issuedAt: number;
  seq: number;
}

/**
 * Accumulates rapid consecutive delta seeks (e.g. +10s -> +10s -> -10s) off an
 * in-flight seek target so slow async player buffering never causes stale reads.
 */
export function computeAccumulatedSeekTarget(params: {
  deltaSeconds: number;
  playerCurrentTime: number;
  progressSeconds: number;
  durationSeconds: number;
  inFlightSeek: InFlightSeek | null;
  now?: number;
  inFlightWindowMs?: number;
}): { target: number; nextInFlightSeek: InFlightSeek } {
  const now = params.now ?? Date.now();
  const windowMs = params.inFlightWindowMs ?? 2000;
  const hasActiveInFlight =
    params.inFlightSeek !== null && now - params.inFlightSeek.issuedAt < windowMs;
  const basePosition = hasActiveInFlight
    ? params.inFlightSeek!.target
    : Number.isFinite(params.playerCurrentTime) && params.playerCurrentTime >= 0
      ? params.playerCurrentTime
      : params.progressSeconds;
  const maxDur = params.durationSeconds > 0 ? params.durationSeconds : Infinity;
  const target = Math.max(0, Math.min(maxDur, basePosition + params.deltaSeconds));
  return {
    target,
    nextInFlightSeek: { target, issuedAt: now },
  };
}

/**
 * Computes expected room playhead from an explicit timeline anchor and playbackRate.
 */
export function computeExpectedPosition(anchor: PlaybackTimelineAnchor, now = Date.now()): number {
  if (!anchor.isPlaying) return Math.max(0, anchor.anchorPosition);
  const elapsedSec = Math.max(0, (now - anchor.anchorTimestamp) / 1000);
  return Math.max(0, anchor.anchorPosition + elapsedSec * anchor.playbackRate);
}

/**
 * Enforces monotonic seq ordering and local seek cooldown against stale Realtime packets.
 */
export function shouldAcceptIncomingPlaybackPacket(params: {
  incomingSeq?: number;
  lastAppliedSeq: number;
  incomingRevision?: number;
  lastReceivedRevision: number;
  incomingTimestamp?: number;
  lastLocalSeekAt: number;
  packetType?: string;
  intentKind?: string;
  now?: number;
}): { acceptPacket: boolean; acceptPosition: boolean; nextSeq: number } {
  const now = params.now ?? Date.now();
  const hasSeq = typeof params.incomingSeq === 'number' && params.incomingSeq > 0;
  if (hasSeq && params.incomingSeq! <= params.lastAppliedSeq) {
    return { acceptPacket: false, acceptPosition: false, nextSeq: params.lastAppliedSeq };
  }

  const hasRev = typeof params.incomingRevision === 'number' && params.incomingRevision > 0;
  if (hasRev && params.incomingRevision! <= params.lastReceivedRevision && !hasSeq) {
    return { acceptPacket: false, acceptPosition: false, nextSeq: params.lastAppliedSeq };
  }

  const nextSeq = hasSeq ? Math.max(params.lastAppliedSeq, params.incomingSeq!) : params.lastAppliedSeq;
  const withinSeekCooldown = now - params.lastLocalSeekAt < 2000;
  const isExplicitSeek = params.packetType === 'SEEK' || params.intentKind === 'SEEK';
  const isNewerSeekAfterLocal =
    isExplicitSeek &&
    typeof params.incomingTimestamp === 'number' &&
    params.incomingTimestamp > params.lastLocalSeekAt;

  if (withinSeekCooldown && !isExplicitSeek && !isNewerSeekAfterLocal) {
    return { acceptPacket: true, acceptPosition: false, nextSeq };
  }

  return { acceptPacket: true, acceptPosition: true, nextSeq };
}

/**
 * Evaluates a YouTube player tick without fighting in-flight programmatic seeks.
 */
export function evaluatePlayerTick(params: {
  playerTime: number;
  authoritativeTarget: number;
  isHost: boolean;
  inFlightSeek: InFlightSeek | null;
  lastProgrammaticSeekAt: number;
  lastObservedPlayerTime: number;
  now?: number;
}): {
  action: 'none' | 'promote-native-seek' | 'correct-drift';
  seekTarget?: number;
  nextObservedTime: number;
  clearInFlight: boolean;
} {
  const now = params.now ?? Date.now();
  const hasInFlight =
    params.inFlightSeek !== null && now - params.inFlightSeek.issuedAt < 2500;

  if (hasInFlight && params.inFlightSeek) {
    const arrived = Math.abs(params.playerTime - params.inFlightSeek.target) < 1.2;
    if (arrived) {
      return {
        action: 'none',
        nextObservedTime: params.playerTime,
        clearInFlight: true,
      };
    }
    return {
      action: 'none',
      nextObservedTime: params.inFlightSeek.target,
      clearInFlight: false,
    };
  }

  const outsideCooldown = now - params.lastProgrammaticSeekAt > 1500;
  if (
    params.isHost &&
    outsideCooldown &&
    Math.abs(params.playerTime - params.lastObservedPlayerTime) > 3.5
  ) {
    return {
      action: 'promote-native-seek',
      seekTarget: params.playerTime,
      nextObservedTime: params.playerTime,
      clearInFlight: true,
    };
  }

  const drift = Math.abs(params.playerTime - params.authoritativeTarget);
  if (
    drift > 2.5 &&
    !(params.authoritativeTarget === 0 && params.playerTime > 0.2 && params.playerTime < 3.5)
  ) {
    return {
      action: 'correct-drift',
      seekTarget: params.authoritativeTarget,
      nextObservedTime: params.authoritativeTarget,
      clearInFlight: false,
    };
  }

  return {
    action: 'none',
    nextObservedTime: params.playerTime,
    clearInFlight: true,
  };
}

export interface MovieDriftDecision {
  action: 'none' | 'restore-rate' | 'soft-rate' | 'hard-seek';
  targetRate: number;
  seekTarget?: number;
  delta: number;
  isCatchingUp: boolean;
}

/**
 * Soft playback-rate drift compensation for long YouTube videos/movies:
 * - Never acts while paused or buffering (playerState !== 1).
 * - Deadzone (|delta| <= 1.2s): keeps/restores baseRate (unless already catching up until |delta| <= 0.35s).
 * - Soft catch-up (1.2s < |delta| <= 4.5s): nudges rate by *1.06 / *0.94 cleanly without calling seekTo().
 * - Hard seek (|delta| > 4.5s): seeks once per >= 8000ms cooldown; otherwise falls back to soft catch-up.
 */
export function evaluateMovieDriftStrategy(params: {
  isPlaying: boolean;
  playerState: number;
  expectedTime: number;
  actualTime: number;
  baseRate: number;
  isCatchingUp: boolean;
  lastDriftSeekAt: number;
  now?: number;
}): MovieDriftDecision {
  const now = params.now ?? Date.now();
  const baseRate = params.baseRate > 0 ? params.baseRate : 1;
  const delta = params.expectedTime - params.actualTime;
  const absDelta = Math.abs(delta);

  // Never correct drift when paused or buffering (state !== 1)
  if (!params.isPlaying || params.playerState !== 1 || !Number.isFinite(delta)) {
    return {
      action: 'none',
      targetRate: baseRate,
      delta: Number.isFinite(delta) ? delta : 0,
      isCatchingUp: false,
    };
  }

  // Startup buffer-jitter deadband near 0s
  if (params.expectedTime === 0 && params.actualTime > 0.2 && params.actualTime < 3.5) {
    return {
      action: 'none',
      targetRate: baseRate,
      delta,
      isCatchingUp: false,
    };
  }

  // Soft catch-up hysteresis convergence threshold
  if (params.isCatchingUp && absDelta <= 0.35) {
    return {
      action: 'restore-rate',
      targetRate: baseRate,
      delta,
      isCatchingUp: false,
    };
  }

  // Deadzone (|delta| <= 1.2s) when not actively completing a soft catch-up
  if (!params.isCatchingUp && absDelta <= 1.2) {
    return {
      action: 'restore-rate',
      targetRate: baseRate,
      delta,
      isCatchingUp: false,
    };
  }

  // Hard Seek Zone (|delta| > 4.5s) subject to strict 8000ms cooldown
  if (absDelta > 4.5 && now - params.lastDriftSeekAt >= 8000) {
    return {
      action: 'hard-seek',
      targetRate: baseRate,
      seekTarget: Math.max(0, params.expectedTime),
      delta,
      isCatchingUp: false,
    };
  }

  // Soft Catch-Up Zone (1.2s < |delta| <= 4.5s, or > 4.5s inside 8000ms seek cooldown, or <= 1.2s finishing to 0.35s)
  const nudgeRate =
    delta > 0
      ? Math.min(2, Number((baseRate * 1.06).toFixed(3)))
      : Math.max(0.5, Number((baseRate * 0.94).toFixed(3)));

  return {
    action: 'soft-rate',
    targetRate: nudgeRate,
    delta,
    isCatchingUp: true,
  };
}
