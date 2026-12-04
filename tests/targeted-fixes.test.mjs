import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseIso8601Duration, formatTime, parseYouTubeVideoId } from '../src/lib/utils.ts';

// -----------------------------------------------------------------------------
// BUG 3: ISO 8601 Duration Parser & Time Formatting
// -----------------------------------------------------------------------------
test('BUG 3: ISO 8601 duration parser accurately parses all standard YouTube duration formats', () => {
  // Test required formats from prompt:
  // - PT1H (1 hour = 3600s)
  // - PT1H2M (1 hour 2 mins = 3720s)
  // - PT1H2M3S (1 hour 2 mins 3 secs = 3723s)
  // - PT3M (3 mins = 180s)
  // - PT45S (45 secs = 45s)
  assert.equal(parseIso8601Duration('PT1H'), 3600);
  assert.equal(parseIso8601Duration('PT1H2M'), 3720);
  assert.equal(parseIso8601Duration('PT1H2M3S'), 3723);
  assert.equal(parseIso8601Duration('PT3M'), 180);
  assert.equal(parseIso8601Duration('PT45S'), 45);

  // Additional edge cases:
  assert.equal(parseIso8601Duration('PT1H30S'), 3630);
  assert.equal(parseIso8601Duration('P1DT2H'), 93600);
  assert.equal(parseIso8601Duration(''), 0);
  assert.equal(parseIso8601Duration(null), 0);
});

test('BUG 3: formatTime formats durations with hours as HH:MM:SS and minutes as MM:SS', () => {
  assert.equal(formatTime(45), '00:45');
  assert.equal(formatTime(180), '03:00');
  assert.equal(formatTime(3600), '01:00:00');
  assert.equal(formatTime(3723), '01:02:03');
  assert.equal(formatTime(7325), '02:02:05');
  assert.equal(formatTime(0), '00:00');
});

test('BUG 3: QueueDock does not contain hardcoded 180-second duration fallback', () => {
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  assert.doesNotMatch(queueDock, /durationSeconds:\s*info\.durationSeconds\s*\|\|\s*180/);
  assert.match(queueDock, /durationSeconds:\s*info\.durationSeconds\s*\|\|\s*0/);
});

// -----------------------------------------------------------------------------
// BUG 2: YouTube Video Player DOM & Lifecycle Handling
// -----------------------------------------------------------------------------
test('BUG 2: VinylStage uses active ref and registerYouTubeDuration without stale closures', () => {
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  assert.match(vinylStage, /registerYouTubeDuration/);
  assert.match(vinylStage, /isPlayingRef/);
  assert.match(vinylStage, /currentYoutubeIdRef/);

  // Check that onReady uses currentYoutubeIdRef instead of stale currentTrack
  assert.match(vinylStage, /const activeYtId = currentYoutubeIdRef\.current/);

  // Check that onStateChange queries live duration from the YouTube player
  assert.match(vinylStage, /event\.target\.getDuration/);

  // Video container must maintain persistent positioning
  assert.match(vinylStage, /isVideoVisible\s*\?\s*'w-full aspect-video/);
  assert.match(vinylStage, /fixed -left-\[9999px\]/);
});

// -----------------------------------------------------------------------------
// BUG 1: Room Creation Limit & Stale Room Pruning
// -----------------------------------------------------------------------------
test('BUG 1: /api/rooms returns a helpful 429 message explaining active room limit', () => {
  const roomsApi = readFileSync('src/pages/api/rooms/index.ts', 'utf8');
  assert.match(roomsApi, /limit of 5 active listening lounges/);
});

test('BUG 1: Supabase create_room_with_host migration prunes abandoned rooms', () => {
  const migration = readFileSync('supabase/migrations/20261112_active_room_limit_and_stale_pruning.sql', 'utf8');
  assert.match(migration, /DELETE FROM public\.rooms/);
  assert.match(migration, /WHERE host_id = v_user_id/);
  assert.match(migration, /INTERVAL '2 hours'/);
  assert.match(migration, /Enforce 5-room maximum/);
});

// -----------------------------------------------------------------------------
// BUG 4: Rooms Page Discovery Route
// -----------------------------------------------------------------------------
test('BUG 4: /rooms route renders a complete functional discovery page', () => {
  assert.ok(existsSync('src/pages/rooms.tsx'), 'src/pages/rooms.tsx must exist');
  const roomsCode = readFileSync('src/pages/rooms.tsx', 'utf8');

  // Must not be an empty redirect
  assert.match(roomsCode, /export default function RoomsPage/);
  assert.match(roomsCode, /Listening Lounges/);
  assert.match(roomsCode, /CATEGORIES/);
  assert.match(roomsCode, /filteredRooms/);
  assert.match(roomsCode, /setIsCreateRoomOpen/);
});

// -----------------------------------------------------------------------------
// BUG 5: Light Theme Consistency & Removal of Unsupported Claims
// -----------------------------------------------------------------------------
test('BUG 5: Light Theme tokens map to approved Stitch palette and preserve black YouTube viewport', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  assert.match(css, /html\.light,\s*\[data-theme='light'\]\s*\{[\s\S]*?background-color:\s*#F8F7FC/);
  assert.match(css, /html\.light \.bg-\\\[\\#1A1829\\\]/);
  assert.match(css, /html\.light \.border-\\\[\\#2D2945\\\]/);
  assert.match(css, /html\.light #nocturne-yt-player/);
});

test('BUG 5: Unsupported claims "Dynamic Spatial Stereo" and "NOCTURNE Shared Spatial Audio" are removed', () => {
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  assert.doesNotMatch(vinylStage, /Dynamic Spatial Stereo/);
  assert.doesNotMatch(vinylStage, /NOCTURNE Shared Spatial Audio/);
  assert.match(vinylStage, /Room Audio • Stereo/);
});

test('POLISH: Fullscreen auto-hides idle transport controls and scales non-fullscreen video', () => {
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  assert.match(vinylStage, /controlsVisible/);
  assert.match(vinylStage, /idleTimerRef/);
  assert.match(vinylStage, /2500/);
  assert.match(vinylStage, /cursor-none/);
  assert.match(vinylStage, /max-w-\[min\(100%,calc\(\(100vh-250px\)\*16\/9\)\)\]/);
});

test('POLISH: Live display name propagation updates sessionNameMap, chat, queue, and persists via rename API', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  assert.match(lounge, /sessionNameMap/);
  assert.match(lounge, /member_renamed/);
  assert.match(lounge, /\/rename/);
  assert.ok(existsSync('src/pages/api/rooms/[id]/rename.ts'), 'src/pages/api/rooms/[id]/rename.ts must exist');
  const renameApi = readFileSync('src/pages/api/rooms/[id]/rename.ts', 'utf8');
  assert.match(renameApi, /chat_messages/);
  assert.match(renameApi, /tracks/);
});

test('CHAT & IDENTITY: state API fetches newest chat messages, heartbeat refreshes session, and guest identity persists in localStorage', () => {
  const stateApi = readFileSync('src/pages/api/rooms/[id]/state.ts', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');

  // Latest messages must be fetched descending then reversed so >50 messages never drop new chats
  assert.match(stateApi, /from\('chat_messages'\)[\s\S]*?ascending:\s*false[\s\S]*?\.limit\(100\)/);
  assert.match(stateApi, /\.slice\(\)\.reverse\(\)\.map\(mapDbChatToChat\)/);

  // LoungeContext must merge recent local/Realtime messages on refresh and refresh auth session in heartbeat
  assert.match(lounge, /recentUnpersisted/);
  assert.match(lounge, /refreshSession\(\)/);
  assert.match(lounge, /failed to send/);

  // Guest ID and display name must persist across page refreshes in localStorage
  assert.match(lounge, /localStorage\.getItem\('nocturne_client_id'\)/);
  assert.match(lounge, /localStorage\.setItem\('nocturne_client_id'/);
  assert.match(lounge, /localStorage\.getItem\('nocturne_client_name'\)/);
  assert.match(lounge, /localStorage\.setItem\('nocturne_client_name'/);
});

test('DESIGN SYSTEM: 3-tier smoked-glass button system & unified / and /rooms directory', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const cardCode = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');

  assert.match(css, /\.btn-nocturne-primary/);
  assert.match(css, /\.btn-nocturne-featured/);
  assert.match(css, /\.btn-nocturne-glass/);
  assert.match(css, /color:\s*#FFFFFF !important/);
  assert.match(css, /color:\s*#F4F2F7 !important/);

  assert.match(roomsPage, /btn-nocturne-glass/);
  assert.match(roomsPage, /All Rooms/);
  assert.doesNotMatch(roomsPage, /All Lounges/);
  assert.doesNotMatch(roomsPage, /Open Room/);
  assert.match(cardCode, /STARTER MIX/);
  assert.match(cardCode, /w-24 h-24 rounded-xl/);
});

test('MOOD VAULTS & ATMOSPHERES: 6 vaults have >=20 tracks, sampleFreshRoomQueue returns 12 distinct tracks (~40-65m), and all 5 mood atmospheres resolve', async () => {
  const { STARTER_TAPES, sampleFreshRoomQueue } = await import('../src/data/starterTapes.ts');
  const { MOOD_ATMOSPHERES, VALID_MOOD_IDS, resolveMoodAtmosphere } = await import('../src/lib/moodAtmospheres.ts');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');

  assert.equal(STARTER_TAPES.length, 6, 'Must expose 6 curated starter vaults');
  assert.equal(STARTER_TAPES[0].title, 'Ishq & Late Nights', 'Hero featured room must be Ishq & Late Nights');

  for (const vault of STARTER_TAPES) {
    assert.ok(vault.tracks.length >= 20, `${vault.id} vault must have at least 20 tracks (has ${vault.tracks.length})`);
    const sampled = sampleFreshRoomQueue(vault.id, 12);
    assert.equal(sampled.length, 12, `${vault.id} sampleFreshRoomQueue must return 12 tracks`);
    const uniqueIds = new Set(sampled.map((t) => t.youtubeId));
    assert.equal(uniqueIds.size, 12, `${vault.id} sampled tracks must be distinct`);
    const totalMins = sampled.reduce((sum, t) => sum + t.durationSeconds, 0) / 60;
    assert.ok(totalMins >= 35 && totalMins <= 75, `${vault.id} 12-track mix duration (${totalMins.toFixed(1)}m) must be ~40-65m`);
  }

  for (const mood of VALID_MOOD_IDS) {
    assert.ok(MOOD_ATMOSPHERES[mood], `Mood atmosphere ${mood} must be defined`);
    assert.equal(resolveMoodAtmosphere(mood)?.id, mood, `resolveMoodAtmosphere("${mood}") must resolve cleanly`);
  }

  assert.match(queueDock, /Shuffle Fresh Mix/);
  assert.match(vinylStage, /Rain Ambience|Rain:/);
  assert.match(vinylStage, /Focus Mode/);
});
