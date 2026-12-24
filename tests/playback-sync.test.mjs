import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeAccumulatedSeekTarget,
  computeExpectedPosition,
  evaluateMovieDriftStrategy,
  shouldAcceptIncomingPlaybackPacket,
  evaluatePlayerTick,
} from '../src/lib/playbackSync.ts';

test('Playback Synchronization & Light Theme Invariants', async (t) => {
  const vinylStageSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/lounge/VinylStage.tsx'), 'utf8');
  const persistentHostSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/PersistentMediaHost.tsx'), 'utf8');
  const miniPlayerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/MiniPlayer.tsx'), 'utf8');
  const loungeCtxSrc = fs.readFileSync(path.join(process.cwd(), 'src/context/LoungeContext.tsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/Header.tsx'), 'utf8');
  const footerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/Footer.tsx'), 'utf8');
  const globalsCss = fs.readFileSync(path.join(process.cwd(), 'src/styles/globals.css'), 'utf8');

  await t.test('1. PersistentMediaHost uses loadedYoutubeIdRef and zero-reparenting projection to prevent video reloads', () => {
    assert.ok(persistentHostSrc.includes('loadedYoutubeIdRef'), 'PersistentMediaHost must track loaded video ID with ref');
    assert.ok(persistentHostSrc.includes('loadedYoutubeIdRef.current !== targetYtId'), 'PersistentMediaHost must only reload when target YouTube ID changes');
    assert.ok(persistentHostSrc.includes('player.playVideo?.()'), 'PersistentMediaHost must play video on resume without calling loadVideoById');
    assert.ok(persistentHostSrc.includes('player.pauseVideo?.()'), 'PersistentMediaHost must pause video without calling cueVideoById');
    assert.ok(!miniPlayerSrc.includes('new window.YT.Player'), 'MiniPlayer must not mount a duplicate YT player');
    assert.ok(!vinylStageSrc.includes('new window.YT.Player'), 'VinylStage must not mount a duplicate YT player');
  });

  await t.test('2. PersistentMediaHost contains continuous playhead tracking & soft rate drift catch-up', () => {
    assert.ok(persistentHostSrc.includes('Periodic playhead tracking & soft rate catch-up drift compensation'), 'PersistentMediaHost must have continuous drift compensation effect');
    assert.ok(persistentHostSrc.includes('evaluateMovieDriftStrategy'), 'PersistentMediaHost must use evaluateMovieDriftStrategy for soft catch-up');
    assert.ok(persistentHostSrc.includes('lastDriftSeekAtRef'), 'PersistentMediaHost must enforce 8000ms cooldown via lastDriftSeekAtRef');
    assert.ok(persistentHostSrc.includes('player.seekTo'), 'Must seek cleanly when hard-seek threshold > 4.5s is crossed');
  });

  await t.test('3. LoungeContext togglePlay captures authoritative live YouTube time at toggle moment', () => {
    assert.ok(loungeCtxSrc.includes('ytPlayerRef.current.getCurrentTime()'), 'togglePlay must inspect live player time');
    assert.ok(loungeCtxSrc.includes('progressSecondsRef.current = realTime'), 'Must set real-time position into ref before broadcast');
  });

  await t.test('4. LoungeContext host sync broadcasts authoritative progress to room members over Realtime', () => {
    assert.ok(loungeCtxSrc.includes("realtimeChannelRef.current.send"), 'Host interval must broadcast playhead');
    assert.ok(loungeCtxSrc.includes("progressSeconds: currentSecs"), 'Broadcast must supply authoritative seconds');
    assert.ok(loungeCtxSrc.includes("type: 'PLAY'"), 'Broadcast must supply playback event');
  });

  await t.test('5. LoungeContext handleRealtimePlayback checks drift against live YouTube player without small-drift hard seeks', () => {
    assert.ok(loungeCtxSrc.includes('ytPlayerRef.current?.getCurrentTime'), 'handleRealtimePlayback must read live player clock');
    assert.ok(loungeCtxSrc.includes('expectedDrift = Math.abs(localCurrentTime - expectedPos)'), 'Must calculate drift against expected anchor position');
    assert.ok(loungeCtxSrc.includes('expectedDrift > 4.5'), 'Must only hard-seek passive drift > 4.5s and leave 1.2s-4.5s to soft rate catch-up');
    assert.ok(loungeCtxSrc.includes('isRemotePause'), 'Remote pause must immediately pause members');
  });

  await t.test('6. Header isRoomPage strictly matches /room and /room/ without false-positive on /rooms', () => {
    assert.ok(headerSrc.includes("router.pathname === '/room' || router.pathname.startsWith('/room/')"), 'isRoomPage must not match /rooms');
    assert.ok(headerSrc.includes("text-[#7C3AED] dark:text-white font-semibold border-b-2 border-[#7C3AED] dark:border-[#8B5CF6]"), 'Active /rooms link must use deep violet text in light mode');
  });

  await t.test('7. globals.css enforces violet contrast on active nav links and dark text in Light Mode', () => {
    assert.ok(globalsCss.includes("html.light header nav a.border-b-2 *"), 'Active header nav items must force #7C3AED in light mode');
    assert.ok(globalsCss.includes("color: #7C3AED !important"), 'Violet color must be forced with !important');
    assert.ok(globalsCss.includes("color: #5E5873 !important"), 'Non-active header nav items must use #5E5873 in light mode');
  });

  await t.test('8. Footer cleanly supports light mode and dark mode', () => {
    assert.ok(footerSrc.includes('bg-[var(--bg-canvas)]'), 'Footer must use theme-aware canvas background');
    assert.ok(footerSrc.includes('border-[var(--border-subtle)]'), 'Footer border must use theme-aware subtle border');
    assert.ok(footerSrc.includes('text-[var(--text-primary)]'), 'Footer title must use theme-aware primary ink');
  });

  await t.test('9. Host Pause is not reverted by stale echo — lastLocalIntentRef guards incoming isPlaying', () => {
    // LoungeContext must record local intent in togglePlay so stale echoes are suppressed
    assert.ok(loungeCtxSrc.includes('lastLocalIntentRef'), 'LoungeContext must have lastLocalIntentRef for echo suppression');
    assert.ok(loungeCtxSrc.includes('localRevisionCounterRef'), 'LoungeContext must track local revision counter');
    assert.ok(loungeCtxSrc.includes('lastLocalIntentRef.current = { isPlaying: next, timestamp: Date.now()'), 'togglePlay must record intent with isPlaying and timestamp');
    // handleRealtimePlayback must check the local intent window before applying remote isPlaying
    assert.ok(loungeCtxSrc.includes('payload.isPlaying !== localIntent.isPlaying'), 'handleRealtimePlayback must compare incoming isPlaying against local intent');
    assert.ok(loungeCtxSrc.includes('Date.now() - localIntent.timestamp < 1500'), 'Echo suppression window must be 1500ms');
  });

  await t.test('10. Small-drift and position-0 seeks are suppressed to prevent micro-seek backward loops', () => {
    const playbackSyncSrc = fs.readFileSync(path.join(process.cwd(), 'src/lib/playbackSync.ts'), 'utf8');
    // PersistentMediaHost uses evaluateMovieDriftStrategy (<= 1.2s deadzone, 1.2-4.5s soft rate, > 4.5s hard seek / 8000ms cooldown)
    assert.ok(playbackSyncSrc.includes('absDelta <= 1.2'), 'Deadzone must suppress small <= 1.2s drifts');
    assert.ok(!persistentHostSrc.includes('drift > 0.9'), 'drift > 0.9 threshold must be removed — it caused the micro-seek loop');
    // Must not seek backward to 0 when player is near the start of a track
    assert.ok(playbackSyncSrc.includes('params.expectedTime === 0 && params.actualTime > 0.2 && params.actualTime < 3.5'), 'Must guard against backward action at 0 during early playback');
    // PersistentMediaHost must track programmatic seek timestamps to suppress BUFFERING→PLAYING re-broadcasts
    assert.ok(persistentHostSrc.includes('lastProgrammaticSeekAtRef'), 'PersistentMediaHost must have lastProgrammaticSeekAtRef');
    assert.ok(persistentHostSrc.includes('Date.now() - lastProgrammaticSeekAtRef.current > 1500'), 'syncYouTubePlaybackState must be suppressed within 1500ms of a programmatic seek');
  });

  await t.test('11. Host native iframe seek jump detection prevents arrow-key snap-back, with -10s/+10s controls', () => {
    assert.ok(persistentHostSrc.includes('lastObservedPlayerTimeRef'), 'PersistentMediaHost must track lastObservedPlayerTimeRef');
    assert.ok(persistentHostSrc.includes('seekToRef.current(currentTime, true)') || persistentHostSrc.includes('seekToRef.current(curTime, true)'), 'Host iframe seek jump must promote new timestamp via seekTo');
    assert.ok(vinylStageSrc.includes('-10s'), 'Transport deck must expose -10s seek button');
    assert.ok(vinylStageSrc.includes('+10s'), 'Transport deck must expose +10s seek button');
    assert.ok(vinylStageSrc.includes("'ArrowLeft'") && vinylStageSrc.includes("'ArrowRight'"), 'Global ArrowLeft/ArrowRight -10s/+10s shortcuts must be wired for Host');
  });

  await t.test('12. Synced playbackRate (0.75x-2x) and local video quality selector are wired into LoungeContext, PersistentMediaHost, and VinylStage', () => {
    assert.ok(loungeCtxSrc.includes('playbackRate'), 'LoungeContext must expose playbackRate');
    assert.ok(loungeCtxSrc.includes('setPlaybackRate'), 'LoungeContext must expose setPlaybackRate');
    assert.ok(loungeCtxSrc.includes('transitDelaySec * incomingRate'), 'Transit delay compensation must scale by playbackRate');
    assert.ok(persistentHostSrc.includes('setPlaybackRate'), 'PersistentMediaHost must call player.setPlaybackRate');
    assert.ok(vinylStageSrc.includes('1.25') && vinylStageSrc.includes('1.5') && vinylStageSrc.includes('2'), 'Speed selector must support 1.25x, 1.5x, and 2x');
    assert.ok(persistentHostSrc.includes('onPlaybackQualityChange') && vinylStageSrc.includes('activeQualityLabel'), 'Adaptive stream quality badge must update passively from onPlaybackQualityChange without deprecated setPlaybackQuality');
  });

  await t.test('13. Play/Pause toggle updates isPlayingRef synchronously and Play/Pause button has high-z click target', () => {
    assert.ok(loungeCtxSrc.includes('const next = !isPlayingRef.current;\n    isPlayingRef.current = next;\n    setIsPlaying(next);'), 'togglePlay must update isPlayingRef synchronously outside setIsPlaying updater');
    assert.ok(vinylStageSrc.includes('e.stopPropagation();') && vinylStageSrc.includes('relative z-30 max-w-[840px]'), 'Play/Pause button and non-fullscreen deck must sit above stage overlays');
  });

  await t.test('14. Local seek guard (lastLocalSeekAtRef) prevents ±10s seek timer flicker from stale packets and player ticks', () => {
    assert.ok(loungeCtxSrc.includes('lastLocalSeekAtRef'), 'LoungeContext must track lastLocalSeekAtRef');
    assert.ok(loungeCtxSrc.includes('lastLocalSeekTargetRef'), 'LoungeContext must track lastLocalSeekTargetRef');
    assert.ok(loungeCtxSrc.includes('withinLocalSeekWindow'), 'handleRealtimePlayback must ignore stale packets during local seek window');
    assert.ok(loungeCtxSrc.includes('withinSeekSettle'), '500ms getCurrentTime polling must not flash pre-seek time during seek settle');
    assert.ok(globalsCss.includes('.vinyl-grooves') && globalsCss.includes('repeating-radial-gradient'), 'globals.css must define .vinyl-grooves with realistic pressed vinyl texture');
  });

  await t.test('15. Rapid consecutive +10s -> +10s -> -10s seeks accumulate off inFlightSeekRef despite lagging player time', () => {
    const t0 = 100000;
    const step1 = computeAccumulatedSeekTarget({
      deltaSeconds: 10,
      playerCurrentTime: 84,
      progressSeconds: 84,
      durationSeconds: 300,
      inFlightSeek: null,
      now: t0,
    });
    assert.equal(step1.target, 94);

    // 150ms later, iframe is still buffering and reports old time 84 — must still advance to 104!
    const step2 = computeAccumulatedSeekTarget({
      deltaSeconds: 10,
      playerCurrentTime: 84,
      progressSeconds: 94,
      durationSeconds: 300,
      inFlightSeek: step1.nextInFlightSeek,
      now: t0 + 150,
    });
    assert.equal(step2.target, 104);

    // 150ms later, -10s seeks cleanly back to 94 (never jumping back to 74)
    const step3 = computeAccumulatedSeekTarget({
      deltaSeconds: -10,
      playerCurrentTime: 84,
      progressSeconds: 104,
      durationSeconds: 300,
      inFlightSeek: step2.nextInFlightSeek,
      now: t0 + 300,
    });
    assert.equal(step3.target, 94);
  });

  await t.test('16. Programmatic seeks suppress duplicate drift/native-jump feedback until player settles', () => {
    const t0 = 200000;
    const inFlight = { target: 94, issuedAt: t0 };

    // While player still reports 84 (buffering), tick must hold observed=94 and NOT re-seek or promote native jump
    const bufferingTick = evaluatePlayerTick({
      playerTime: 84,
      authoritativeTarget: 94,
      isHost: true,
      inFlightSeek: inFlight,
      lastProgrammaticSeekAt: t0,
      lastObservedPlayerTime: 94,
      now: t0 + 300,
    });
    assert.equal(bufferingTick.action, 'none');
    assert.equal(bufferingTick.clearInFlight, false);
    assert.equal(bufferingTick.nextObservedTime, 94);

    // Once player arrives near 94 (<1.2s), lock observed=playerTime and clear inFlight
    const arrivedTick = evaluatePlayerTick({
      playerTime: 94.3,
      authoritativeTarget: 94,
      isHost: true,
      inFlightSeek: inFlight,
      lastProgrammaticSeekAt: t0,
      lastObservedPlayerTime: 94,
      now: t0 + 700,
    });
    assert.equal(arrivedTick.action, 'none');
    assert.equal(arrivedTick.clearInFlight, true);
    assert.equal(arrivedTick.nextObservedTime, 94.3);

    // Later, a genuine user native iframe arrow-key jump (>3.5s outside cooldown) promotes cleanly
    const nativeJumpTick = evaluatePlayerTick({
      playerTime: 106,
      authoritativeTarget: 95,
      isHost: true,
      inFlightSeek: null,
      lastProgrammaticSeekAt: t0,
      lastObservedPlayerTime: 95,
      now: t0 + 2200,
    });
    assert.equal(nativeJumpTick.action, 'promote-native-seek');
    assert.equal(nativeJumpTick.seekTarget, 106);
  });

  await t.test('17. Monotonic seq rejects out-of-order/stale packets & timeline anchor scales by playbackRate', () => {
    const t0 = 300000;

    // Out-of-order seq <= lastAppliedSeq is rejected completely
    const staleSeq = shouldAcceptIncomingPlaybackPacket({
      incomingSeq: 4,
      lastAppliedSeq: 5,
      incomingTimestamp: t0 + 500,
      lastLocalSeekAt: t0 - 5000,
      packetType: 'PLAY',
      now: t0 + 500,
    });
    assert.equal(staleSeq.acceptPacket, false);
    assert.equal(staleSeq.acceptPosition, false);

    // Heartbeat arriving within 2000ms of a local seek cannot overwrite position even with higher seq
    const heartbeatDuringSeek = shouldAcceptIncomingPlaybackPacket({
      incomingSeq: 6,
      lastAppliedSeq: 5,
      incomingTimestamp: t0 + 100,
      lastLocalSeekAt: t0,
      packetType: 'PLAY',
      intentKind: 'HEARTBEAT',
      now: t0 + 400,
    });
    assert.equal(heartbeatDuringSeek.acceptPacket, true);
    assert.equal(heartbeatDuringSeek.acceptPosition, false);

    // Timeline anchor computes exact synced position across speeds (1x, 1.5x, 2x)
    const pos15x = computeExpectedPosition(
      { anchorPosition: 60, anchorTimestamp: t0, isPlaying: true, playbackRate: 1.5, seq: 6 },
      t0 + 4000
    );
    assert.equal(pos15x, 66);

    const posPaused = computeExpectedPosition(
      { anchorPosition: 60, anchorTimestamp: t0, isPlaying: false, playbackRate: 2, seq: 7 },
      t0 + 10000
    );
    assert.equal(posPaused, 60);
  });

  await t.test('18. Soft playback-rate drift strategy avoids seekTo in 1.2s-4.5s, ignores buffering, and respects non-1x rates', () => {
    const t0 = 500000;

    // Never runs while buffering (state 3) or paused
    const buffering = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 3,
      expectedTime: 100,
      actualTime: 92,
      baseRate: 1.25,
      isCatchingUp: false,
      lastDriftSeekAt: 0,
      now: t0,
    });
    assert.equal(buffering.action, 'none');

    // <= 1.2s deadzone restores/preserves room baseRate (e.g. 1.25x, never hardcoded 1.0)
    const inDeadzone = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 1,
      expectedTime: 101.0,
      actualTime: 100.0,
      baseRate: 1.25,
      isCatchingUp: false,
      lastDriftSeekAt: 0,
      now: t0,
    });
    assert.equal(inDeadzone.action, 'restore-rate');
    assert.equal(inDeadzone.targetRate, 1.25);

    // 1.2s < delta <= 4.5s uses soft rate nudge (baseRate * 1.06 / 0.94), NO hard seek
    const behindSoft = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 1,
      expectedTime: 102.5,
      actualTime: 100.0,
      baseRate: 1.25,
      isCatchingUp: false,
      lastDriftSeekAt: 0,
      now: t0,
    });
    assert.equal(behindSoft.action, 'soft-rate');
    assert.equal(behindSoft.targetRate, 1.325);
    assert.equal(behindSoft.isCatchingUp, true);

    const aheadSoft = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 1,
      expectedTime: 100.0,
      actualTime: 103.0,
      baseRate: 1,
      isCatchingUp: false,
      lastDriftSeekAt: 0,
      now: t0,
    });
    assert.equal(aheadSoft.action, 'soft-rate');
    assert.equal(aheadSoft.targetRate, 0.94);

    // Hysteresis stays catching up at 0.8s, restores at <= 0.35s
    const midCatchup = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 1,
      expectedTime: 100.8,
      actualTime: 100.0,
      baseRate: 1.5,
      isCatchingUp: true,
      lastDriftSeekAt: 0,
      now: t0,
    });
    assert.equal(midCatchup.action, 'soft-rate');
    const converged = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 1,
      expectedTime: 100.3,
      actualTime: 100.0,
      baseRate: 1.5,
      isCatchingUp: true,
      lastDriftSeekAt: 0,
      now: t0,
    });
    assert.equal(converged.action, 'restore-rate');
    assert.equal(converged.targetRate, 1.5);

    // > 4.5s enforces 8000ms cooldown before hard-seek
    const blockedByCooldown = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 1,
      expectedTime: 108.0,
      actualTime: 100.0,
      baseRate: 1,
      isCatchingUp: false,
      lastDriftSeekAt: t0 - 5000,
      now: t0,
    });
    assert.equal(blockedByCooldown.action, 'soft-rate');

    const allowedHardSeek = evaluateMovieDriftStrategy({
      isPlaying: true,
      playerState: 1,
      expectedTime: 108.0,
      actualTime: 100.0,
      baseRate: 1.25,
      isCatchingUp: false,
      lastDriftSeekAt: t0 - 8500,
      now: t0,
    });
    assert.equal(allowedHardSeek.action, 'hard-seek');
    assert.equal(allowedHardSeek.seekTarget, 108.0);
    assert.equal(allowedHardSeek.targetRate, 1.25);
  });
});
