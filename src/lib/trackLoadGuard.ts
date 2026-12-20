export function resolveFreshTrackStartSeconds(params: {
  requestedSeconds: number;
  durationSeconds?: number | null;
  isPlaying: boolean;
}): number {
  const { requestedSeconds, durationSeconds, isPlaying } = params;
  if (!Number.isFinite(requestedSeconds) || requestedSeconds <= 0) {
    return 0;
  }
  if (
    isPlaying &&
    typeof durationSeconds === 'number' &&
    Number.isFinite(durationSeconds) &&
    durationSeconds > 2 &&
    requestedSeconds >= durationSeconds - 2
  ) {
    return 0;
  }
  return Math.floor(requestedSeconds);
}

export function shouldIgnoreYouTubeError(params: {
  isPlayerReady: boolean;
  currentYoutubeId: string;
  targetVideoId: string;
  playerState: number;
  errorCode: number;
  msSinceLoadStart: number;
}): boolean {
  const {
    isPlayerReady,
    currentYoutubeId,
    targetVideoId,
    playerState,
    errorCode,
    msSinceLoadStart,
  } = params;

  if (!isPlayerReady) return true;
  if (!currentYoutubeId) return true;
  if (playerState === 1 || playerState === 3) return true;
  if (!targetVideoId || targetVideoId !== currentYoutubeId) return true;

  // Transient error codes (2 / 5) right after loadVideoById handoff should not flash Unavailable
  if (msSinceLoadStart < 1500 && errorCode !== 101 && errorCode !== 150 && errorCode !== 100) {
    return true;
  }

  return false;
}
