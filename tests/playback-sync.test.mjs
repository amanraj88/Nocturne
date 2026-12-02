import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Playback Synchronization & Light Theme Invariants', async (t) => {
  const vinylStageSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/lounge/VinylStage.tsx'), 'utf8');
  const loungeCtxSrc = fs.readFileSync(path.join(process.cwd(), 'src/context/LoungeContext.tsx'), 'utf8');
  const headerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/Header.tsx'), 'utf8');
  const footerSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/Footer.tsx'), 'utf8');
  const globalsCss = fs.readFileSync(path.join(process.cwd(), 'src/styles/globals.css'), 'utf8');

  await t.test('1. VinylStage uses loadedYoutubeIdRef to prevent video reloads on play/pause', () => {
    assert.ok(vinylStageSrc.includes('loadedYoutubeIdRef'), 'VinylStage must track loaded video ID with ref');
    assert.ok(vinylStageSrc.includes('loadedYoutubeIdRef.current !== targetYtId'), 'VinylStage must only reload when target YouTube ID changes');
    assert.ok(vinylStageSrc.includes('player.playVideo?.()'), 'VinylStage must play video on resume without calling loadVideoById');
    assert.ok(vinylStageSrc.includes('player.pauseVideo?.()'), 'VinylStage must pause video without calling cueVideoById');
  });

  await t.test('2. VinylStage contains continuous playhead tracking & gentle drift correction', () => {
    assert.ok(vinylStageSrc.includes('Periodic playhead tracking & gentle drift correction'), 'VinylStage must have continuous drift correction effect');
    assert.ok(vinylStageSrc.includes('drift > 2.5'), 'Drift threshold must be calibrated around 2.5s');
    assert.ok(vinylStageSrc.includes('player.seekTo'), 'Must seek to authoritative targetSeconds when drifted');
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

  await t.test('5. LoungeContext handleRealtimePlayback checks drift against live YouTube player', () => {
    assert.ok(loungeCtxSrc.includes('ytPlayerRef.current?.getCurrentTime'), 'handleRealtimePlayback must read live player clock');
    assert.ok(loungeCtxSrc.includes('const drift = Math.abs(localCurrentTime - payload.progressSeconds)'), 'Must calculate drift against local player time');
    assert.ok(loungeCtxSrc.includes('if (drift > 2.0)'), 'Must enforce 2.0s drift threshold');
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
    assert.ok(footerSrc.includes('bg-white dark:bg-[#0F0E17]'), 'Footer must have light background in light mode');
    assert.ok(footerSrc.includes('border-[#EDEAF5] dark:border-[#2D2945]'), 'Footer border must be light in light mode');
    assert.ok(footerSrc.includes('text-[#12101F] dark:text-white'), 'Footer title must be dark in light mode');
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
    // VinylStage onStateChange PLAYING handler must use 2.5s deadband, not 0.8s
    assert.ok(vinylStageSrc.includes('drift > 2.5'), 'onStateChange PLAYING must use 2.5s drift deadband');
    assert.ok(!vinylStageSrc.includes('drift > 0.9'), 'drift > 0.9 threshold must be removed — it caused the micro-seek loop');
    // Must not seek backward to 0 when player is near the start of a track
    assert.ok(vinylStageSrc.includes('targetSeconds === 0 && currentTime > 0.2 && currentTime < 3.5'), 'Must guard against backward seek to 0 during early playback');
    assert.ok(vinylStageSrc.includes('targetSeconds === 0 && curTime > 0.2 && curTime < 3.5'), 'Drift correction must also guard against backward seek to 0');
    // VinylStage must track programmatic seek timestamps to suppress BUFFERING→PLAYING re-broadcasts
    assert.ok(vinylStageSrc.includes('lastProgrammaticSeekAtRef'), 'VinylStage must have lastProgrammaticSeekAtRef');
    assert.ok(vinylStageSrc.includes('Date.now() - lastProgrammaticSeekAtRef.current > 1500'), 'syncYouTubePlaybackState must be suppressed within 1500ms of a programmatic seek');
  });

  await t.test('11. Host native iframe seek jump detection prevents arrow-key snap-back, with -10s/+10s controls', () => {
    assert.ok(vinylStageSrc.includes('lastObservedPlayerTimeRef'), 'VinylStage must track lastObservedPlayerTimeRef');
    assert.ok(vinylStageSrc.includes('seekToRef.current(currentTime, true)') || vinylStageSrc.includes('seekToRef.current(curTime, true)'), 'Host iframe seek jump must promote new timestamp via seekTo');
    assert.ok(vinylStageSrc.includes('-10s'), 'Transport deck must expose -10s seek button');
    assert.ok(vinylStageSrc.includes('+10s'), 'Transport deck must expose +10s seek button');
    assert.ok(vinylStageSrc.includes("'ArrowLeft'") && vinylStageSrc.includes("'ArrowRight'"), 'Global ArrowLeft/ArrowRight -10s/+10s shortcuts must be wired for Host');
  });

  await t.test('12. Synced playbackRate (0.75x-2x) and local video quality selector are wired into LoungeContext and VinylStage', () => {
    assert.ok(loungeCtxSrc.includes('playbackRate'), 'LoungeContext must expose playbackRate');
    assert.ok(loungeCtxSrc.includes('setPlaybackRate'), 'LoungeContext must expose setPlaybackRate');
    assert.ok(loungeCtxSrc.includes('transitDelaySec * incomingRate'), 'Transit delay compensation must scale by playbackRate');
    assert.ok(vinylStageSrc.includes('setPlaybackRate'), 'VinylStage must call player.setPlaybackRate');
    assert.ok(vinylStageSrc.includes('1.25') && vinylStageSrc.includes('1.5') && vinylStageSrc.includes('2'), 'Speed selector must support 1.25x, 1.5x, and 2x');
    assert.ok(vinylStageSrc.includes('preferredQuality') && vinylStageSrc.includes('setPlaybackQuality'), 'VinylStage must include local video quality selector');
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
});
