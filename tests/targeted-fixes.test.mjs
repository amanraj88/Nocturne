import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { parseIso8601Duration, formatTime, parseYouTubeVideoId } from '../src/lib/utils.ts';
import { detectPlaylistUrl } from '../src/lib/playlistParser.ts';
import {
  deriveQueuePlaylistState,
  saveQueueToPlaylists,
  isTrackLikedInPlaylists,
  toggleTrackInLikedSongsPlaylist,
} from '../src/lib/savedPlaylists.ts';
import {
  computeNextSequentialPosition,
  reconcileIncomingQueueSnapshot,
  shouldIgnoreDuplicateEndAdvance,
} from '../src/lib/queueReconciliation.ts';
import {
  clearPersistedReceiptState,
  loadPersistedReceiptState,
  savePersistedReceiptState,
} from '../src/lib/receiptPersistence.ts';
import {
  resolveFreshTrackStartSeconds,
  shouldIgnoreYouTubeError,
} from '../src/lib/trackLoadGuard.ts';
import { resolveLiveDocumentTitle } from '../src/hooks/useLiveDocumentTitle.ts';
import { extractRoomCode } from '../src/lib/roomCode.ts';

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
test('BUG 2: PersistentMediaHost uses active ref and registerYouTubeDuration without stale closures, and VinylStage projects into videoSlotRef', () => {
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  assert.match(persistentHost, /registerYouTubeDuration/);
  assert.match(persistentHost, /isPlayingRef/);
  assert.match(persistentHost, /currentYoutubeIdRef/);

  // Check that onReady uses currentYoutubeIdRef instead of stale currentTrack
  assert.match(persistentHost, /const activeYtId = currentYoutubeIdRef\.current/);

  // Check that onStateChange queries live duration from the YouTube player
  assert.match(persistentHost, /event\.target\.getDuration/);

  // Persistent container stays mounted non-zero offscreen and projects cleanly into VinylStage slot
  assert.match(persistentHost, /left:\s*'-9999px'/);
  assert.match(vinylStage, /registerVideoSlot\(videoSlotRef\.current/);
  assert.match(vinylStage, /aspect-video/);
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
  assert.match(roomsCode, /Listening rooms/);
  assert.match(roomsCode, /CATEGORIES|MOOD_FILTERS/);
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
  assert.match(css, /color:\s*#F5F2EB !important/);

  assert.match(roomsPage, /nocturne-kissa/);
  assert.match(roomsPage, /Spinning now/);
  assert.match(roomsPage, /MOOD_FILTERS/);
  assert.doesNotMatch(roomsPage, /All Lounges/);
  assert.doesNotMatch(roomsPage, /Open Room/);
  assert.match(cardCode, /catalogNumber/);
  assert.match(cardCode, /sizeClass="w-24 h-24\b/);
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

test('YOUTUBE SEARCH: cached /api/youtube/search endpoint & QueueDock unified search-or-paste UX', () => {
  const searchApi = readFileSync('src/pages/api/youtube/search.ts', 'utf8');
  const youtubeSearchLib = readFileSync('src/lib/server/youtubeSearch.ts', 'utf8');
  const searchCombined = `${searchApi}\n${youtubeSearchLib}`;
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');

  assert.match(searchCombined, /CACHE_TTL_MS\s*=\s*15\s*\*\s*60\s*\*\s*1000/);
  assert.match(searchCombined, /MAX_CACHE_ENTRIES\s*=\s*200/);
  assert.match(searchApi, /sanitized\.length < 2 \|\| sanitized\.length > 100/);
  assert.match(searchCombined, /videoEmbeddable=true/);
  assert.match(searchCombined, /youtubei\/v1\/search/);
  assert.match(searchApi, /res\.status\(400\)/);

  assert.match(queueDock, /Search, YouTube, or Spotify/);
  assert.match(queueDock, /\/api\/youtube\/search\?q=/);
  assert.match(queueDock, /400\);/);
  assert.match(queueDock, /aria-label="YouTube search results"/);
  assert.match(queueDock, /<TrackArtwork/);
  assert.match(queueDock, /<span>Added<\/span>/);
  assert.match(queueDock, /aria-label="Add YouTube URL"/);
});

test('PERSISTENT PUBLIC/PRIVATE ROOMS: schema migration, visibility toggle, public filtering, savedRooms, & My Rooms tab', async () => {
  const migration = readFileSync('supabase/migrations/20261204_persistent_public_private_rooms.sql', 'utf8');
  const visibilityApi = readFileSync('src/pages/api/rooms/[id]/visibility.ts', 'utf8');
  const myRoomsApi = readFileSync('src/pages/api/rooms/my.ts', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const liveGrid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const heroSection = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');

  assert.match(migration, /ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS owner_user_id uuid NULL REFERENCES auth\.users\(id\)/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS mood text NULL/);
  assert.match(migration, /sync_room_visibility_flags/);

  assert.match(visibilityApi, /Only the room host can change room visibility/);
  assert.match(myRoomsApi, /owner_user_id/);
  assert.match(createModal, /Private room/);
  assert.match(createModal, /Invite link only/);
  assert.match(roomPage, /Save Room/);
  assert.match(roomPage, /toggle room visibility/i);
  assert.match(header, /Listener Pass/);
  assert.match(roomsPage, /My rooms/);
  assert.match(roomsPage, /Public/);
  assert.match(roomsPage, /Private/);
  assert.match(roomsPage, /!r\.isPrivate && r\.isPublic !== false/);
  assert.match(liveGrid, /!r\.isPrivate && r\.isPublic !== false/);
  assert.match(heroSection, /!r\.isPrivate && r\.isPublic !== false/);

  const { mergeServerAndLocalSavedRooms } = await import('../src/lib/savedRooms.ts');
  const merged = mergeServerAndLocalSavedRooms(
    [
      {
        id: 'room-server-priv',
        slug: 'server-priv',
        title: 'Server Private Room',
        mood: 'Sad',
        isPublic: false,
        trackCount: 4,
        updatedAt: '2026-12-04T12:00:00.000Z',
        isOwned: true,
      },
    ],
    [
      {
        id: 'room-server-priv',
        slug: 'server-priv',
        title: 'Server Private Room',
        mood: 'Sad',
        isPublic: true,
        trackCount: 2,
        updatedAt: '2026-12-04T10:00:00.000Z',
        isOwned: false,
      },
      {
        id: 'room-local-pub',
        slug: 'local-pub',
        title: 'Local Bookmark',
        mood: 'Study',
        isPublic: true,
        trackCount: 8,
        updatedAt: '2026-12-04T11:00:00.000Z',
      },
    ]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].slug, 'server-priv');
  assert.equal(merged[0].isPublic, false);
  assert.equal(merged[0].trackCount, 4);
  assert.equal(merged[0].isOwned, true);

  const serverRooms = readFileSync('src/lib/server/rooms.ts', 'utf8');
  assert.match(serverRooms, /public getAllRooms\(options\?: \{ includePrivate\?: boolean \}\): Room\[\]/);
  assert.match(serverRooms, /if \(!includePrivate && isPrivate\) return;/);
  assert.match(serverRooms, /public setRoomVisibility\(/);
  assert.match(serverRooms, /status: 403/);
  assert.match(serverRooms, /public getMyRooms\(userId: string\): Room\[\]/);
  assert.match(serverRooms, /ROOM_VISIBILITY_UPDATE/);
});

test('LISTENER PASS: removes broken Google OAuth trigger and wires passwordless device identity & cross-device sync', async () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const myRoomsApi = readFileSync('src/pages/api/rooms/my.ts', 'utf8');
  const roomsApi = readFileSync('src/pages/api/rooms/index.ts', 'utf8');
  const visibilityApi = readFileSync('src/pages/api/rooms/[id]/visibility.ts', 'utf8');
  const migration = readFileSync('supabase/migrations/20261204_persistent_public_private_rooms.sql', 'utf8');

  // Google OAuth must be completely removed from Header and LoungeContext
  assert.doesNotMatch(header, /signInWithGoogle|signInWithOAuth|Google/i);
  assert.doesNotMatch(lounge, /signInWithGoogle|signInWithOAuth/);

  // Header must implement the Listener Pass pill & Studio Keycard overlay
  assert.match(header, /aria-label="Listener Pass"/);
  assert.match(header, /Listener Pass/);
  assert.match(header, /Edit display name/);
  assert.match(header, /Link Another Device/);
  assert.match(header, /adoptListenerPass/);
  assert.match(header, /Keeps your name and saved rooms synced across devices\./);

  // Silent anonymous boot & pass headers wired through APIs
  assert.match(lounge, /initAnonymousAuth\(\)/);
  assert.match(lounge, /x-nocturne-listener-pass/);
  assert.match(myRoomsApi, /listener_pass/);
  assert.match(roomsApi, /listener_pass/);
  assert.match(visibilityApi, /listener_pass/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS listener_pass text NULL/);

  // Pure Listener Pass normalization/validation tests
  const {
    LISTENER_PASS_STORAGE_KEY,
    generateListenerPass,
    normalizeListenerPass,
    isValidListenerPass,
  } = await import('../src/lib/savedRooms.ts');

  assert.equal(LISTENER_PASS_STORAGE_KEY, 'nocturne_listener_pass_v1');
  const generated = generateListenerPass();
  assert.match(generated, /^NCT-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(isValidListenerPass(generated), true);
  assert.equal(normalizeListenerPass('nct a7k2 9m4p'), 'NCT-A7K2-9M4P');
  assert.equal(isValidListenerPass('nct a7k2 9m4p'), true);
  assert.equal(isValidListenerPass('invalid-pass'), false);
});

test('UI POLISH: CreateRoomModal 5 moods & presets, SocialDock interactive emoji picker, & Hero rose-glass focus-within', () => {
  const modal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const heroSection = readFileSync('src/components/home/HeroSection.tsx', 'utf8');

  // 1. CreateRoomModal updated moods, presets, and smoked-glass buttons
  for (const mood of ['Romantic', 'Sad', 'Party', 'Study', 'English']) {
    assert.match(modal, new RegExp(`'${mood}'`));
  }
  for (const oldMood of ['Late Night', 'Deep Focus', 'Electronic', 'Ambient']) {
    assert.doesNotMatch(modal, new RegExp(`'${oldMood}'`));
  }
  assert.doesNotMatch(modal, /PRESET_TITLES/);
  assert.doesNotMatch(modal, /Ishq & Late Nights/);
  assert.match(modal, /Raat Bhar Padhai/);
  assert.match(modal, /nocturne-pearl-cta/);
  assert.match(modal, /nocturne-create-shell/);
  assert.doesNotMatch(modal, />Cancel</);

  // 2. SocialDock interactive multi-category emoji picker popover
  assert.doesNotMatch(socialDock, /setChatInput\(\(prev\) => prev \+ ' ✨'\)/);
  assert.match(socialDock, /aria-label="Emoji Picker"/);
  assert.match(socialDock, /Vibes/);
  assert.match(socialDock, /Faces/);
  assert.match(socialDock, /Gestures/);
  assert.match(socialDock, /handleInsertEmoji/);

  // 3. HeroSection unified outer focus-within rose glow without inner outline
  assert.match(heroSection, /focus-within:border-black\/\[0\.25\]/);
  assert.match(heroSection, /focus:outline-none focus:ring-0 focus:border-0/);
});

test('BACKGROUND PLAYBACK, FULLSCREEN CHAT OVERLAY, & INSTAGRAM TYPING INDICATOR', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const miniPlayer = readFileSync('src/components/layout/MiniPlayer.tsx', 'utf8');
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  const appFile = readFileSync('src/pages/_app.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');

  // 1. Media Session lock-screen controls & PersistentMediaHost + MiniPlayerBar background playback & 101/150 auto-skip
  assert.match(lounge, /navigator\.mediaSession/);
  assert.match(lounge, /MediaMetadata/);
  assert.match(lounge, /setActionHandler/);
  assert.match(appFile, /<PersistentMediaHost\s*\/>/);
  assert.match(miniPlayer, /MiniPlayerBar/);
  assert.match(miniPlayer, /fixed bottom-\[calc\(4\.5rem\+env\(safe-area-inset-bottom\)\)\] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-96/);
  assert.match(miniPlayer, /localTogglePersistentPlayer/);
  assert.doesNotMatch(miniPlayer, /new window\.YT\.Player/);
  assert.match(persistentHost, /nocturne-yt-player/);
  assert.match(persistentHost, /code === 101 \|\| code === 150 \|\| code === 100/);
  assert.match(persistentHost, /lastAutoSkippedTrackKeyRef/);
  assert.match(persistentHost, /skipTrackRef\.current\(/);
  assert.match(persistentHost, /2600\);/);

  // 2. Fullscreen boxless translucent chat overlay & mute toggle persisted in localStorage
  assert.match(vinylStage, /nocturne_fs_chat_overlay_v1/);
  assert.match(vinylStage, /\[text-shadow:0_1px_8px_rgba\(0,0,0,0\.92\),0_0_2px_rgba\(0,0,0,0\.98\)\]/);
  assert.match(vinylStage, /Chat Overlay:/);
  assert.match(vinylStage, /4500\);/);

  // 3. Instagram-style avatar initial + 3-dot typing indicator without "is typing" text
  assert.match(lounge, /event:\s*'typing'/);
  assert.match(lounge, /notifyTyping/);
  assert.match(socialDock, /typingUsers/);
  assert.match(socialDock, /nocturne-typing-dot/);
  assert.doesNotMatch(socialDock, /is typing/i);
  assert.match(css, /@keyframes nocturneTypingDot/);
});

test('ADMIN/CO-HOST PROMOTION, BOTTOM-RIGHT FS OVERLAY, & MOBILE MID-STREAM AUTOPLAY SYNC', () => {
  const promoteRoute = readFileSync('src/pages/api/rooms/[id]/promote.ts', 'utf8');
  const migration = readFileSync('supabase/migrations/20261207_fix_room_memberships_permissions.sql', 'utf8');
  const serverRooms = readFileSync('src/lib/server/rooms.ts', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');

  // 1. promote.ts uses supabaseAdmin for room_memberships and promotes listeners to Co-Host/Admin
  assert.match(promoteRoute, /getSupabaseAdmin/);
  assert.match(promoteRoute, /supabaseAdmin[\s\S]*?\.from\('room_memberships'\)/);
  assert.match(promoteRoute, /'cohost'/);
  assert.match(migration, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public\.room_memberships TO service_role/);
  assert.match(migration, /CHECK \(role IN \('host', 'cohost', 'admin', 'listener'\)\)/);
  assert.match(serverRooms, /setParticipantRole/);
  assert.match(lounge, /promoteToAdmin/);
  assert.match(lounge, /canControlPlayback/);
  assert.match(lounge, /member_role_updated/);
  assert.match(roomPage, /Make Admin/);
  assert.match(roomPage, /Co-host/);
  assert.match(roomPage, /Demote/);

  // 2. Fullscreen boxless chat overlay anchored in tight bottom-right corner
  assert.match(vinylStage, /absolute bottom-3 right-3 sm:bottom-4 sm:right-4 max-w-\[78vw\] sm:max-w-xs flex flex-col items-end text-right z-40/);

  // 3. Mobile mid-stream join onReady alignment & 2500ms mute+playVideo fallback with Tap to Unmute
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(persistentHost, /getExpectedPlaybackTimeRef\.current\(\)/);
  assert.match(persistentHost, /isAutoplayMutedFallback/);
  assert.match(persistentHost, /2500\);/);
  assert.match(persistentHost, /2800\);/);
  assert.match(vinylStage, /Tap to Unmute/);
});

test('MOBILE ROOM OVERHAUL: 2-tab Chat/Queue switcher, mobile ⋯ Room Options sheet, & stale Return purge', () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');

  // 1. Stale Return bar removed from Header and lastVisitedRoom purged on leave/end/404
  assert.doesNotMatch(header, /Return ↗/);
  assert.match(lounge, /clearLastVisitedRoom/);
  assert.match(lounge, /sessionStorage\.removeItem\('nocturne_last_room'\)/);
  assert.match(lounge, /localStorage\.removeItem\('nocturne_last_room'\)/);

  // 2. Mobile "⋯" Room Options sheet & 2-zone Chat / Queue (N) tabs on room/[id].tsx
  assert.match(roomPage, /aria-label="Room Options"/);
  assert.match(roomPage, /setIsMobileMenuOpen\(true\)/);
  assert.match(roomPage, /Room Atmosphere/);
  assert.match(roomPage, /Rain Ambience/);
  assert.match(roomPage, /setMobileTab\('chat'\)/);
  assert.match(roomPage, /setMobileTab\('queue'\)/);
  assert.match(roomPage, /Queue \(\{upcomingCount\}\)/);
  assert.match(roomPage, /embeddedMobileTab/);
  assert.match(queueDock, /embeddedMobileTab = false/);

  // 3. Mobile stage decluttered (desktop-only mood ribbon & volume slider hidden on < sm)
  assert.match(vinylStage, /hidden md:flex w-full px-5 pt-2\.5/);
  assert.match(vinylStage, /hidden md:flex w-20 md:w-24/);

  // 4. Mobile chat pinned composer + scrollable viewport & unified Leave trigger beside "⋯"
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  assert.match(roomPage, /h-\[100dvh\] max-h-\[100dvh\] overflow-hidden/);
  assert.match(roomPage, /<span>Leave<\/span>/);
  assert.match(roomPage, /aria-label="Host exit options"/);
  assert.match(socialDock, /h-full flex-1 min-h-0 min-w-0/);
  assert.match(socialDock, /overflow-y-auto overflow-x-hidden overscroll-contain/);
  assert.match(socialDock, /shrink-0 p-3 pb-\[max\(0\.5rem,env\(safe-area-inset-bottom\)\)\]/);
});

test('1-CLICK PAUSE, QUEUE REORDER/CLEAR, FINISHED OVERLAY & PRESENCE CHAT PILLS', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const actionRoute = readFileSync('src/pages/api/rooms/[id]/action.ts', 'utf8');

  // 1. 1-click pause & track transition intent shields
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(lounge, /pendingPlayStateRef/);
  assert.match(lounge, /pendingTrackTransitionRef/);
  assert.match(lounge, /matchesTrackIdentity/);
  assert.match(persistentHost, /if \(!isPlayingRef\.current\) \{[\s\S]*?pauseVideo\?\.\(\)/);
  assert.match(persistentHost, /if \(!isPlayingRef\.current \|\| !isPlaying\) return;/);

  // 2. End-of-queue Start Over state & overlay
  assert.match(lounge, /isQueueFinished/);
  assert.match(lounge, /restartQueue/);
  assert.match(persistentHost, /skipTrackRef\.current\(true, \{ fromEnded: true \}\)/);
  assert.match(vinylStage, /Your queue is finished/);
  assert.match(vinylStage, /Start Over/);

  // 3. Clean queue management controls (desktop hover + mobile ⋯ menu + toolbar)
  assert.match(lounge, /shuffleUpcomingQueue/);
  assert.match(lounge, /playTrackNext/);
  assert.match(lounge, /moveQueueTrack/);
  assert.match(lounge, /clearUpcomingQueue/);
  assert.match(actionRoute, /case 'QUEUE_REORDER':/);
  assert.match(actionRoute, /case 'QUEUE_CLEAR_UPCOMING':/);
  assert.match(queueDock, /aria-label="Shuffle upcoming queue"/);
  assert.match(queueDock, /aria-label="Clear upcoming queue"/);
  assert.match(queueDock, /Hold\.\.\./);
  assert.match(queueDock, /Play Next/);
  assert.match(queueDock, /Move Up/);
  assert.match(queueDock, /Move Down/);
  assert.match(queueDock, /Track actions for /);

  // 4. Presence join/leave inline chat notices & admin role preservation
  assert.match(lounge, /previousPresenceUsersRef/);
  assert.match(lounge, /existingRoleMap/);
  assert.match(lounge, /`\$\{uname\} joined`/);
  assert.match(lounge, /`\$\{prevName\} left`/);
  assert.match(socialDock, /msg\.text\.endsWith\(' joined'\) \|\| msg\.text\.endsWith\(' left'\)/);
});

test('MOVIE SYNC SOFT CATCH-UP, REMOTE PAUSE, +/-10S SEEK, TRIGGER SERVICE_ROLE EXEMPTIONS, & SISTER BUGS', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const playbackSync = readFileSync('src/lib/playbackSync.ts', 'utf8');
  const triggerMigration = readFileSync('supabase/migrations/20261209_allow_service_role_triggers.sql', 'utf8');

  // 1. Soft catch-up & 8000ms hard-seek cooldown
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(playbackSync, /evaluateMovieDriftStrategy/);
  assert.match(playbackSync, /absDelta <= 0\.35/);
  assert.match(playbackSync, /now - params\.lastDriftSeekAt >= 8000/);
  assert.match(persistentHost, /softCatchUpRateRef/);
  assert.match(persistentHost, /lastDriftSeekAtRef/);
  assert.match(persistentHost, /liveState !== window\.YT\?\.PlayerState\?\.PLAYING/);

  // 2. Passive heartbeat anchor stabilization (< 2.5s jitter suppressed), no 1000ms YT seek loop, & remote pause override
  assert.match(lounge, /isUnchangedPassiveJitter/);
  assert.match(lounge, /anchorDelta < 2\.5/);
  assert.match(lounge, /const isRemotePause = payload\.type === 'PAUSE' \|\| payload\.isPlaying === false/);
  assert.match(lounge, /capturedSeq = playbackSeqRef\.current/);
  assert.doesNotMatch(lounge, /const driftThreshold = recentSeek \? 0\.6 : 1\.2/);

  // 3. +/-10s delta seek & debounced scrubber preview/pointer-up commit
  assert.match(vinylStage, /handleDeltaSeek/);
  assert.match(vinylStage, /handleScrubPointerDown/);
  assert.match(vinylStage, /scrubPreviewSeconds/);

  // 4. Realtime reconnect / online / visibilitychange playback re-sync
  assert.match(lounge, /refreshPersistedRoomState\(true\)/);
  assert.match(lounge, /window\.addEventListener\('online', handleReconnectSync\)/);
  assert.match(lounge, /document\.addEventListener\('visibilitychange', handleVisibilityResync\)/);

  // 5. service_role exempted cleanly in membership and chat triggers
  assert.match(triggerMigration, /CREATE OR REPLACE FUNCTION public\.guard_membership_fields/);
  assert.match(triggerMigration, /CREATE OR REPLACE FUNCTION public\.guard_chat_metadata/);
  assert.match(triggerMigration, /auth\.role\(\) = 'service_role'/);
  assert.match(triggerMigration, /Membership role is server-controlled and cannot be edited directly/);
});

test('ADMIN ROLE PERSISTENCE & COALESCED DELTA SEEK BUFFERING RECOVERY', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const stateRoute = readFileSync('src/pages/api/rooms/[id]/state.ts', 'utf8');
  const touchMigration = readFileSync('supabase/migrations/20261210_preserve_cohost_in_touch_membership.sql', 'utf8');

  // 1. Admin role persists across state API, touch_room_membership RPC, and client promotedRolesRef
  assert.match(stateRoute, /role:\s*m\.role === 'host'/);
  assert.match(touchMigration, /public\.room_memberships\.role IN \('host', 'cohost', 'admin'\)/);
  assert.match(lounge, /promotedRolesRef/);
  assert.match(lounge, /isAdminOrHost/);
  assert.match(lounge, /selfStickyRole/);

  // 2. Coalesced +/-10s delta seek (1200ms target window + 220ms debounce) & buffering-exit alignment
  assert.match(lounge, /pendingDeltaTargetRef/);
  assert.match(lounge, /deltaDebounceTimerRef/);
  assert.match(lounge, /expiresAt:\s*now \+ 1200/);
  assert.match(lounge, /},\s*220\);/);
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(vinylStage, /seekByDeltaRef\.current\(deltaSeconds\)/);
  assert.match(persistentHost, /wasBufferingRef/);
  assert.match(persistentHost, /expectedAfterBuffer/);

  // 3. Real-browser stress fixes: authoritative play state check, serialized RPC chain, clock-skew compensation, and paused track switching
  const clockMigration = readFileSync('supabase/migrations/20261210_get_server_now_ms.sql', 'utf8');
  assert.match(lounge, /getAuthoritativeIsPlaying/);
  assert.match(lounge, /playbackSyncChainRef/);
  assert.match(lounge, /seekToRef\.current\(settledTarget, true\)/);
  assert.match(lounge, /preservePlayState/);
  assert.match(persistentHost, /getAuthoritativeIsPlayingRef\.current\(\)/);
  assert.match(vinylStage, /previousTrack\(true\)/);
  assert.match(persistentHost, /tick\.action === 'none' && !tick\.clearInFlight/);
  assert.match(stateRoute, /get_server_now_ms/);
  assert.match(clockMigration, /CREATE OR REPLACE FUNCTION public\.get_server_now_ms/);
});

test('CHAT DELIVERY FOR PROMOTED ADMINS, CHRONOLOGICAL SORTING, SYSTEM PILL DEDUP, & RETRY', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const chatMigration = readFileSync('supabase/migrations/20261211_fix_chat_send_permissions.sql', 'utf8');

  // 1. Constraint and trigger permit promoted cohost / admin roles
  assert.match(chatMigration, /chat_messages_user_role_check/);
  assert.match(chatMigration, /CHECK\s*\(user_role IN \('host', 'cohost', 'admin', 'listener'\)\)/);
  assert.match(chatMigration, /CREATE OR REPLACE FUNCTION public\.guard_chat_metadata/);

  // 2. Chronological sorting, system notice deduplication, error logging, and retry action
  assert.match(lounge, /mergeAndSortChatMessages/);
  assert.match(lounge, /console\.error\('\[NOCTURNE Chat\] Message delivery failed:'/);
  assert.match(lounge, /retryChatMessage/);
  assert.match(socialDock, /sortedMessages/);
  assert.match(socialDock, /retryChatMessage\(msg\.id\)/);
  assert.match(socialDock, />\s*Retry\s*</);
});

test('CHUNKED PROGRESSIVE PLAYLIST IMPORT (SPOTIFY PLAYLIST/ALBUM/TRACK, YOUTUBE, & YT MUSIC)', () => {
  // 1. Live URL detection across Spotify (playlist, album, track), YouTube, YT Music, and non-playlist URLs
  assert.deepEqual(detectPlaylistUrl('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'), {
    provider: 'spotify',
    kind: 'playlist',
    displayProvider: 'Spotify',
    playlistId: '37i9dQZF1DXcBWIGoYBM5M',
  });
  assert.deepEqual(detectPlaylistUrl('spotify:playlist:37i9dQZF1DX0XUsuxWHRQd'), {
    provider: 'spotify',
    kind: 'playlist',
    displayProvider: 'Spotify',
    playlistId: '37i9dQZF1DX0XUsuxWHRQd',
  });
  assert.deepEqual(detectPlaylistUrl('https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy?si=xyz'), {
    provider: 'spotify',
    kind: 'album',
    displayProvider: 'Spotify',
    playlistId: '4aawyAB9vmqN3uQ7FjRGTy',
  });
  assert.deepEqual(detectPlaylistUrl('spotify:album:4aawyAB9vmqN3uQ7FjRGTy'), {
    provider: 'spotify',
    kind: 'album',
    displayProvider: 'Spotify',
    playlistId: '4aawyAB9vmqN3uQ7FjRGTy',
  });
  assert.deepEqual(detectPlaylistUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=123'), {
    provider: 'spotify',
    kind: 'track',
    displayProvider: 'Spotify',
    playlistId: '4cOdK2wGLETKBW3PvgPWqT',
  });
  assert.deepEqual(detectPlaylistUrl('spotify:track:4cOdK2wGLETKBW3PvgPWqT'), {
    provider: 'spotify',
    kind: 'track',
    displayProvider: 'Spotify',
    playlistId: '4cOdK2wGLETKBW3PvgPWqT',
  });
  assert.deepEqual(detectPlaylistUrl('https://www.youtube.com/playlist?list=PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI'), {
    provider: 'youtube',
    kind: 'playlist',
    displayProvider: 'YouTube',
    playlistId: 'PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI',
  });
  assert.deepEqual(detectPlaylistUrl('https://music.youtube.com/playlist?list=OLAK5uy_n9abc1234567890'), {
    provider: 'youtube',
    kind: 'album',
    displayProvider: 'YT Music',
    playlistId: 'OLAK5uy_n9abc1234567890',
  });
  assert.deepEqual(
    detectPlaylistUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI'),
    {
      provider: 'youtube',
      kind: 'playlist',
      displayProvider: 'YouTube',
      playlistId: 'PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI',
    }
  );
  assert.equal(detectPlaylistUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), null);

  // 2. Fetch & Resolve-Batch API endpoints enforce bounds and support Spotify playlist/album/track
  const fetchApi = readFileSync('src/pages/api/playlists/fetch.ts', 'utf8');
  const resolveBatchApi = readFileSync('src/pages/api/playlists/resolve-batch.ts', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const queueMigration = readFileSync('supabase/migrations/20261211_raise_playlist_queue_limit.sql', 'utf8');

  assert.match(fetchApi, /MAX_PLAYLIST_TRACKS\s*=\s*200/);
  assert.match(fetchApi, /open\.spotify\.com\/embed\/\$\{kind\}\//);
  assert.match(fetchApi, /api\.spotify\.com\/v1\/albums\//);
  assert.match(fetchApi, /api\.spotify\.com\/v1\/tracks\//);
  assert.match(fetchApi, /truncatedByEmbedLimit/);
  assert.match(fetchApi, /nextPageToken/);

  assert.match(resolveBatchApi, /MAX_BATCH_SIZE\s*=\s*20/);
  assert.match(resolveBatchApi, /RESOLVE_CONCURRENCY\s*=\s*4/);
  assert.match(resolveBatchApi, /searchYouTubeTracks/);

  // 3. Single room search box delegates external URLs to importer (never runs broken YouTube search)
  assert.match(roomPage, /<QueueDock embeddedMobileTab \/>/);
  assert.match(roomPage, /<QueueDock \/>/);
  assert.match(lounge, /addTracksBatch\s*:\s*\(/);
  assert.match(lounge, /emitPlaylistImportNotice/);
  assert.match(lounge, /250 - queueRef\.current\.length/);
  assert.match(queueDock, /if \(clean\.length < 2 \|\| detectPlaylistUrl\(clean\) \|\| parseYouTubeVideoId\(clean\)\)/);
  assert.match(queueDock, /handleComposerChange/);
  assert.match(queueDock, /\/api\/playlists\/fetch/);
  assert.match(queueDock, /\/api\/playlists\/resolve-batch/);
  assert.match(queueDock, /Import All/);
  assert.match(queueDock, /Import Track/);
  assert.match(queueDock, /Stop/);
  assert.match(queueDock, /AbortController/);
  assert.doesNotMatch(queueDock, /isMobileDrawerOpen/);
  assert.match(socialDock, /msg\.isSystem === true/);
  assert.match(queueMigration, /v_total >= 250/);
});

test('UNIFIED ROOM LIFECYCLE, OPT-IN SAVING, REUSABLE PLAYLISTS, MINIMIZED BADGES, & DORMANT RELAUNCH', () => {
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const liveGrid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const playlistsLib = readFileSync('src/lib/savedPlaylists.ts', 'utf8');
  const myRoomsApi = readFileSync('src/pages/api/rooms/my.ts', 'utf8');
  const saveApi = readFileSync('src/pages/api/rooms/[id]/save.ts', 'utf8');
  const endApi = readFileSync('src/pages/api/rooms/[id]/end.ts', 'utf8');
  const stateApi = readFileSync('src/pages/api/rooms/[id]/state.ts', 'utf8');
  const dormancyMigration = readFileSync('supabase/migrations/20261212_room_dormancy_and_playlists.sql', 'utf8');

  // 1. Minimized-room directory badge replaces Tune In with Hosting (Return) / In room (Return)
  assert.match(card, /Hosting \(Return\)/);
  assert.match(card, /In room \(Return\)/);
  assert.match(card, /isCurrentActive/);
  assert.match(roomsPage, /activeSessionRole=\{isMinimizedHere/);
  assert.match(liveGrid, /activeSessionRole=\{isCurrentActive/);
  assert.match(hero, /Currently participating in:/);

  // 2. Opt-in saving only (no auto-save on createRoom) + accurate creator attribution + Remove/Copy Link
  const createRoomBlock = lounge.slice(
    lounge.indexOf('const createRoom = async'),
    lounge.indexOf('const launchStarterTape = async')
  );
  assert.doesNotMatch(createRoomBlock, /upsertSavedRoom/);
  assert.match(myRoomsApi, /\.eq\('is_saved', true\)/);
  assert.match(saveApi, /is_saved:\s*saved/);
  assert.match(roomsPage, /Nocturne Curated/);
  assert.match(roomsPage, /Created by You/);
  assert.match(roomsPage, /unsaveRoom\(/);
  assert.match(roomsPage, /aria-label=\{`Remove \$\{entry\.title\}`\}/);
  assert.match(roomsPage, /aria-label=\{`Copy link for /);

  // 3. Reusable Saved Playlists store & QueueDock UI
  assert.match(playlistsLib, /nocturne_saved_playlists_v1/);
  assert.match(lounge, /saveCurrentQueueAsPlaylist\s*:/);
  assert.match(lounge, /loadSavedPlaylistIntoQueue\s*:/);
  assert.match(lounge, /deleteSavedPlaylist\s*:/);
  assert.match(lounge, /queuePlaylistStatus\s*:/);
  assert.match(lounge, /linkedPlaylistId\s*:/);
  assert.match(lounge, /leaveRoom\s*:/);
  assert.match(queueDock, /Saved Playlists/);
  assert.match(queueDock, /Saved \(/);
  assert.match(queueDock, /Save Queue/);
  assert.match(queueDock, /Load to Queue/);
  assert.doesNotMatch(queueDock, /aria-label="Save Playlist"/);

  // 4. Merged Leave / End Room dropdown, compact icon-only bookmark, smart End Room skip, & dormant relaunch
  assert.match(roomPage, /content=\{isRoomSaved\(currentRoom\.slug\) \? 'Saved in My Rooms' : 'Save room'\}/);
  assert.match(roomPage, /aria-label="Host exit options"/);
  assert.match(roomPage, /Leave Room/);
  assert.match(roomPage, /End Room/);
  assert.match(roomPage, /End this room\?/);
  assert.match(roomPage, /Everyone in the room will be disconnected\./);
  assert.doesNotMatch(roomPage, /Save queue as playlist/);
  assert.match(roomPage, /Public, listed when live/);
  assert.match(roomPage, /Private, invite-only/);
  assert.match(endApi, /is_active:\s*false/);
  assert.match(stateApi, /reactivate_dormant_room/);
  assert.match(stateApi, /claim_room_access_with_pass/);
  assert.match(dormancyMigration, /reactivate_dormant_room/);
  assert.match(dormancyMigration, /claim_room_access_with_pass/);
});

test('SMART PLAYLIST CHANGE-TRACKING: status transitions, update-in-place without duplicates, & per-room isolation', () => {
  const mkTrack = (ytId) => ({
    id: `tr-${ytId}`,
    sourceType: 'youtube',
    youtubeId: ytId,
    title: `Song ${ytId}`,
    artist: 'Artist',
    albumArt: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
    durationSeconds: 180,
    addedBy: { id: 'u1', name: 'Host' },
    addedAt: 'Just now',
    upvotes: 1,
    skipVotes: 0,
  });

  // 1. Empty -> Unsaved
  const emptyState = deriveQueuePlaylistState({
    queue: [],
    savedPlaylists: [],
    linkedPlaylistId: null,
    activeRoomId: 'room-a',
  });
  assert.equal(emptyState.status, 'empty');

  const q1 = [mkTrack('vid1'), mkTrack('vid2')];
  const unsavedState = deriveQueuePlaylistState({
    queue: q1,
    savedPlaylists: [],
    linkedPlaylistId: null,
    activeRoomId: 'room-a',
  });
  assert.equal(unsavedState.status, 'unsaved');

  // 2. Save in Room A -> Synced
  const firstSave = saveQueueToPlaylists({
    queue: q1,
    existingPlaylists: [],
    linkedPlaylistId: null,
    activeRoomId: 'room-a',
    name: 'Late Night Vibes',
  });
  assert.equal(firstSave.playlists.length, 1);
  assert.ok(firstSave.savedEntry);
  assert.equal(firstSave.savedEntry.sourceRoomId, 'room-a');
  assert.equal(firstSave.savedEntry.fingerprint, 'vid1,vid2');

  const syncedState = deriveQueuePlaylistState({
    queue: q1,
    savedPlaylists: firstSave.playlists,
    linkedPlaylistId: firstSave.savedEntry.id,
    activeRoomId: 'room-a',
  });
  assert.equal(syncedState.status, 'synced');

  // 3. Edit queue in Room A -> Modified -> Save updates in place (0 duplicates)
  const q1Edited = [...q1, mkTrack('vid3')];
  const modifiedState = deriveQueuePlaylistState({
    queue: q1Edited,
    savedPlaylists: firstSave.playlists,
    linkedPlaylistId: firstSave.savedEntry.id,
    activeRoomId: 'room-a',
  });
  assert.equal(modifiedState.status, 'modified');

  const inPlaceUpdate = saveQueueToPlaylists({
    queue: q1Edited,
    existingPlaylists: firstSave.playlists,
    linkedPlaylistId: firstSave.savedEntry.id,
    activeRoomId: 'room-a',
    name: 'Late Night Vibes',
  });
  assert.equal(inPlaceUpdate.playlists.length, 1);
  assert.equal(inPlaceUpdate.savedEntry?.id, firstSave.savedEntry.id);
  assert.equal(inPlaceUpdate.savedEntry?.trackCount, 3);
  assert.equal(inPlaceUpdate.savedEntry?.fingerprint, 'vid1,vid2,vid3');

  // 4. Switch to Room B (no auto-link to Room A's playlist) -> saves as separate playlist
  const roomBUnsaved = deriveQueuePlaylistState({
    queue: q1Edited,
    savedPlaylists: inPlaceUpdate.playlists,
    linkedPlaylistId: null,
    activeRoomId: 'room-b',
  });
  assert.equal(roomBUnsaved.status, 'unsaved');
  assert.equal(roomBUnsaved.linkedPlaylist, null);

  const roomBSave = saveQueueToPlaylists({
    queue: q1Edited,
    existingPlaylists: inPlaceUpdate.playlists,
    linkedPlaylistId: null,
    activeRoomId: 'room-b',
    name: 'Room B Mix',
  });
  assert.equal(roomBSave.playlists.length, 2);
  assert.notEqual(roomBSave.savedEntry?.id, firstSave.savedEntry.id);
  assert.equal(roomBSave.savedEntry?.sourceRoomId, 'room-b');
});

test('HTTP 494 FIX: never writes saved playlists/rooms to Supabase user_metadata, auto-heals bloated JWTs, & surfaces starter launch errors', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const playlistsLib = readFileSync('src/lib/savedPlaylists.ts', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const liveGrid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');

  // 1. No user_metadata sync writes for saved_playlists / saved_rooms
  assert.doesNotMatch(lounge, /syncUserMetadataPlaylistsBestEffort|syncUserMetadataSavedRoomsBestEffort/);
  assert.doesNotMatch(playlistsLib, /updateUser|user_metadata/);

  // 2. Startup auto-heal clears legacy bloated keys back to null
  assert.match(lounge, /healBloatedUserMetadataIfNeeded/);
  assert.match(lounge, /saved_playlists:\s*null/);
  assert.match(lounge, /saved_rooms:\s*null/);
  assert.match(lounge, /nocturne_saved_playlists:\s*null/);
  assert.match(lounge, /nocturne_saved_rooms:\s*null/);
  assert.match(lounge, /response\.status === 494/);

  // 3. Starter room launch always resets loading state in finally and surfaces errors
  for (const src of [hero, liveGrid, roomsPage]) {
    assert.match(src, /launchError/);
    assert.match(src, /setLaunchError/);
    assert.match(src, /finally\s*\{/);
  }
  assert.match(card, /if \(disabled \|\| isLoading\) return;/);
});

test('QUEUE AUDIT: chunked playlist imports survive stale snapshots and sleep/wake until confirmed in remote DB', () => {
  const mkTrack = (id, position) => ({
    id,
    sourceType: 'youtube',
    youtubeId: `yt_${id}`.padEnd(11, '0').slice(0, 11),
    title: `Song ${id}`,
    artist: 'Artist',
    albumArt: '/artwork/noc-01.svg',
    durationSeconds: 180,
    addedBy: { id: 'u1', name: 'Host' },
    addedAt: 'Just now',
    position,
    upvotes: 1,
    skipVotes: 0,
  });

  const existing = [mkTrack('t1', 0)];
  const chunk1 = [mkTrack('t2', 1), mkTrack('t3', 2)];
  const chunk2 = [mkTrack('t4', 3), mkTrack('t5', 4)];
  const localDuringImport = [...existing, ...chunk1, ...chunk2];

  // 1. Mid-import or before DB catches up, stale remote only has t1 -> preserveLocalOrder keeps all 5 in order
  const midImport = reconcileIncomingQueueSnapshot({
    remoteQueue: [mkTrack('t1', 0)],
    localQueue: localDuringImport,
    pendingImportedTrackIds: ['t2', 't3', 't4', 't5'],
    preserveLocalOrder: true,
    activeTrackId: 't1',
  });
  assert.deepEqual(midImport.queue.map((t) => t.id), ['t1', 't2', 't3', 't4', 't5']);
  assert.equal(midImport.activeIndex, 0);

  // 2. After mutation window expires (e.g., sleep/wake), remote still only shows t1..t3 -> pending t4..t5 still preserved!
  const partialSync = reconcileIncomingQueueSnapshot({
    remoteQueue: [mkTrack('t1', 0), mkTrack('t2', 1), mkTrack('t3', 2)],
    localQueue: localDuringImport,
    pendingImportedTrackIds: ['t2', 't3', 't4', 't5'],
    preserveLocalOrder: false,
    activeTrackId: 't2',
  });
  assert.deepEqual(partialSync.queue.map((t) => t.id), ['t1', 't2', 't3', 't4', 't5']);
  assert.deepEqual(partialSync.confirmedImportedIds.sort(), ['t2', 't3']);
  assert.equal(partialSync.activeIndex, 1);

  // 3. Monotonic queue position after middle deletion avoids collisions (0, 4 -> next is 5, not length 2)
  assert.equal(computeNextSequentialPosition([mkTrack('t1', 0), mkTrack('t5', 4)]), 5);

  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  assert.match(lounge, /isImportingPlaylistRef/);
  assert.match(lounge, /queueMutationVersionRef/);
  assert.match(lounge, /pendingImportedTrackIdsRef/);
  assert.match(queueDock, /setPlaylistImporting\(true\)/);
  assert.match(queueDock, /setPlaylistImporting\(false\)/);
});

test('PRIVATE ROOMS AUDIT: direct invite link calls exact-invite RPC while public directory stays unlisted', () => {
  const stateApi = readFileSync('src/pages/api/rooms/[id]/state.ts', 'utf8');
  const roomsApi = readFileSync('src/pages/api/rooms/index.ts', 'utf8');
  const migration = readFileSync('supabase/migrations/20261213_private_invite_and_queue_audit.sql', 'utf8');

  assert.match(stateApi, /join_room_by_exact_invite/);
  assert.doesNotMatch(stateApi, /admin\.auth\.getUser|admin\s*\.from\('room_memberships'\)/);
  assert.match(roomsApi, /\.eq\('is_private', false\)/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.join_room_by_exact_invite/);
  assert.match(migration, /current_user IN \('service_role', 'postgres', 'supabase_admin'\)/);
  assert.match(migration, /CREATE POLICY "Host or cohost can update queue track positions"/);
});

test('QUEUE & PLAYBACK AUDIT: double-advance guard, queue reorder persistence, and universal YouTube error auto-skip', () => {
  // 1. Duplicate ENDED trigger within 2s is ignored for the same track, allowed for next track
  const stamp = { trackKey: 'tr-1:abcdefghijk', at: 10000 };
  assert.equal(shouldIgnoreDuplicateEndAdvance(stamp, 'tr-1:abcdefghijk', 10500), true);
  assert.equal(shouldIgnoreDuplicateEndAdvance(stamp, 'tr-2:zzzzzzzzzzz', 10500), false);
  assert.equal(shouldIgnoreDuplicateEndAdvance(stamp, 'tr-1:abcdefghijk', 12500), false);

  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  const mini = readFileSync('src/components/layout/MiniPlayer.tsx', 'utf8');
  const queueApi = readFileSync('src/pages/api/rooms/[id]/queue.ts', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');

  // 2. PersistentMediaHost protects ENDED and auto-skip on code 2 / restricted codes without duplicate players
  assert.match(persistentHost, /if \(code === 101 \|\| code === 150 \|\| code === 100 \|\| code === 2\)/);
  assert.match(persistentHost, /code === 2\)[\s\S]*?autoSkipTimeoutRef\.current = setTimeout/);
  assert.match(persistentHost, /skipTrackRef\.current\(true, \{ fromEnded: true \}\)/);
  assert.match(persistentHost, /onError:/);
  assert.doesNotMatch(mini, /new window\.YT\.Player/);
  assert.match(lounge, /tabActionsRef\.current\.skipTrack\(true, \{ fromEnded: true \}\)/);

  // 3. Reorder route requires active cohost membership and updates positions atomically
  assert.match(queueApi, /\.eq\('is_active', true\)/);
});

test('PLAYLIST URL EDGE CASES: handles tracking params, locale paths, Shorts, and YT Music playlists', () => {
  assert.equal(
    detectPlaylistUrl('https://open.spotify.com/intl-en/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc123')?.playlistId,
    '37i9dQZF1DXcBWIGoYBM5M'
  );
  assert.equal(
    detectPlaylistUrl('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=xyz')?.kind,
    'track'
  );
  assert.equal(
    detectPlaylistUrl('https://music.youtube.com/playlist?list=OLAK5uy_n1234567890&si=abc')?.provider,
    'youtube'
  );
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
});

test('LIKED SONGS PLAYLIST: toggles liked state, persists Liked Songs playlist without duplicates, and updates VinylStage', () => {
  const trackA = {
    id: 'tr-a',
    sourceType: 'youtube',
    youtubeId: 'dQw4w9WgXcQ',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    albumArt: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    durationSeconds: 213,
  };
  const trackB = {
    id: 'tr-b',
    sourceType: 'youtube',
    youtubeId: 'A7ZxRs45tTg',
    title: 'Midnight Song',
    artist: 'Artist B',
    albumArt: 'https://i.ytimg.com/vi/A7ZxRs45tTg/hqdefault.jpg',
    durationSeconds: 195,
  };

  // 1. Like Track A -> creates "Liked Songs"
  const first = toggleTrackInLikedSongsPlaylist([], trackA);
  assert.equal(first.liked, true);
  assert.equal(first.playlists.length, 1);
  assert.equal(first.playlists[0].name, 'Liked Songs');
  assert.equal(first.playlists[0].trackCount, 1);
  assert.equal(isTrackLikedInPlaylists(first.playlists, trackA), true);
  assert.equal(isTrackLikedInPlaylists(first.playlists, trackB), false);

  // 2. Like Track B -> prepends Track B to top without duplicating Liked Songs
  const second = toggleTrackInLikedSongsPlaylist(first.playlists, trackB);
  assert.equal(second.liked, true);
  assert.equal(second.playlists.length, 1);
  assert.equal(second.playlists[0].tracks.map((t) => t.youtubeId).join(','), 'A7ZxRs45tTg,dQw4w9WgXcQ');

  // 3. Unlike Track A -> removes Track A while keeping Track B
  const third = toggleTrackInLikedSongsPlaylist(second.playlists, trackA);
  assert.equal(third.liked, false);
  assert.equal(isTrackLikedInPlaylists(third.playlists, trackA), false);
  assert.equal(isTrackLikedInPlaylists(third.playlists, trackB), true);

  // 4. Unlike Track B -> removes empty Liked Songs entry cleanly
  const fourth = toggleTrackInLikedSongsPlaylist(third.playlists, trackB);
  assert.equal(fourth.liked, false);
  assert.equal(fourth.playlists.length, 0);

  const vinyl = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  assert.match(vinyl, /toggleLikeCurrentTrack/);
  assert.match(vinyl, /isCurrentTrackLiked/);
  assert.match(vinyl, /Saved to Liked Songs/);
  assert.match(vinyl, /Removed from Liked Songs/);
  assert.match(vinyl, /fill-\[#E11D48\]/);
});

test('QA AUDIT: ghost presence cleanup, phantom +Add guard, admin playback sync, & autoplay transition debounce', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const migration = readFileSync('supabase/migrations/20261214_admin_playback_and_room_presence.sql', 'utf8');

  // 1. Ghost presence & stale rooms cleanup on room switch + 0-listener DB expiration
  assert.match(lounge, /const cleanupPreviousRoomBeforeSwitch = useCallback/);
  assert.match(lounge, /cleanupPreviousRoomBeforeSwitch\(slugOrId\)/);
  assert.match(lounge, /cleanupPreviousRoomBeforeSwitch\(newRoom\.id\)/);
  assert.match(migration, /COALESCE\(m\.active_count, 0\) > 0/);
  assert.match(migration, /INTERVAL '45 seconds'/);

  // 2. Phantom +Add guard against invalid/unresolvable tracks
  assert.match(queueDock, /if \(!res\.ok \|\| !info \|\| info\.valid === false\)/);
  assert.match(queueDock, /isAddingUrl \|\| isSearching \|\| isFetchingPlaylist/);
  assert.match(lounge, /if \(inferredSource === 'youtube' && !trackPartial\.youtubeId\?\.trim\(\)\)/);

  // 3. Promoted Admin playback sync in host-curated mode (client + RPC + Realtime RLS)
  assert.match(lounge, /const senderIsHostOrAdmin = Boolean/);
  assert.match(migration, /rm\.role IN \('host', 'cohost', 'admin'\)/);

  // 4. Autoplay transition debounce (no false flash on transient PAUSED during cue/load)
  assert.doesNotMatch(vinylStage, /setYouTubePlaybackBlockedRef\.current\(true\)/);
  assert.match(vinylStage, /2500\);/);
});

test('HOST LEAVE: no stale host in People, no auto-pause broadcast, & clean host transfer', () => {
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const migration = readFileSync('supabase/migrations/20261215_transfer_host_on_leave.sql', 'utf8');

  // 1. room/[id].tsx no longer re-injects departed currentRoom.host into allParticipants
  assert.doesNotMatch(roomPage, /list\.unshift\(currentRoom\.host\)/);

  // 2. Leaving/switching suppresses PAUSE playback broadcasts before pausing local players
  assert.match(lounge, /suppressPlaybackBroadcastRef/);
  assert.match(lounge, /if \(suppressPlaybackBroadcastRef\.current\) return;/);

  // 3. Departed host triggers 5s grace-period host transfer & DB RPCs transfer host cleanly
  assert.match(lounge, /hostAbsenceTimerRef/);
  assert.match(lounge, /claim_abandoned_host/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.leave_room_membership/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.claim_abandoned_host/);
});

test('EPHEMERAL CHAT: 15-minute auto-deletion, first_joined_at visibility gate, & live pruning', () => {
  const migration = readFileSync('supabase/migrations/20261216_ephemeral_chat_15m.sql', 'utf8');
  const stateApi = readFileSync('src/pages/api/rooms/[id]/state.ts', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');

  // 1. DB migration adds first_joined_at, purge_expired_chat_messages, and enforces RLS gate
  assert.match(migration, /ADD COLUMN IF NOT EXISTS first_joined_at timestamptz/);
  assert.match(migration, /purge_expired_chat_messages/);
  assert.match(migration, /INTERVAL '15 minutes'/);
  assert.match(migration, /created_at >= rm\.first_joined_at/);

  // 2. State API purges expired messages, resolves firstJoinedAt, and filters chatMessages
  assert.match(stateApi, /purge_expired_chat_messages/);
  assert.match(stateApi, /first_joined_at/);
  assert.match(stateApi, /firstJoinedAt:/);

  // 3. LoungeContext enforces 15m TTL + firstJoinedAt cutoff + 15s pruning timer
  assert.match(lounge, /currentUserFirstJoinedAtRef/);
  assert.match(lounge, /CHAT_TTL_MS = 15 \* 60 \* 1000/);
  assert.match(lounge, /15_000/);

  // 4. SocialDock displays subtle ephemeral notice
  assert.match(socialDock, /Messages auto-delete after 15m/);
});

test('CHAT PILLS: normal user messages containing "added" render as user bubbles, not system pills', () => {
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  assert.doesNotMatch(socialDock, /msg\.text\.includes\(['"]added['"]\)/);
  assert.match(socialDock, /msg\.isSystem === true \|\|/);
});

test('EXPRESSIVE EMOJI: high-detail Apple CDN sprites with native fallback & 10 room reactions', () => {
  const emojiComp = readFileSync('src/components/ui/ExpressiveEmoji.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');

  assert.match(emojiComp, /emoji-datasource-apple@15\.1\.2\/img\/apple\/64/);
  assert.match(emojiComp, /onError=\{?\(\) => setHasError\(true\)/);
  assert.match(emojiComp, /drop-shadow-\[0_2px_6px_rgba\(0,0,0,0\.35\)\]/);
  for (const label of ['Love', 'Fire', 'Laugh', 'Adore', 'Emotional', 'Mind Blown', 'Applause', 'Vibing', '100', 'Dead']) {
    assert.match(emojiComp, new RegExp(label));
  }

  assert.match(vinylStage, /EXPRESSIVE_REACTIONS/);
  assert.match(vinylStage, /<ExpressiveEmoji emoji=\{burst\.emoji\} size=\{32\} \/>/);
  assert.match(socialDock, /w-10 h-10/);
  assert.match(socialDock, /<ExpressiveEmoji emoji=\{emoji\} label=\{matched\?\.label\} size=\{24\} \/>/);
});

test('TACTILE MICRO-CRAFT: ambient aura, vinyl slipcover cards, sliding tab pills, & live 3-bar equalizer', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const slipcover = readFileSync('src/components/ui/VinylSlipcover.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');

  assert.match(css, /@keyframes eqBounce/);
  assert.match(css, /nocturne-eq-bar/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);

  assert.match(slipcover, /group-hover:translate-x-3 group-hover:rotate-45 group-active:translate-x-2/);
  assert.match(slipcover, /<TrackArtwork/);

  assert.match(vinylStage, /buildAmbientOrbGradient/);
  assert.match(vinylStage, /layoutId="stage-mode-pill"/);
  assert.match(vinylStage, /h-\[44px\] flex-nowrap items-center/);

  assert.match(roomPage, /translate-x-\[200%\]/);
  assert.match(queueDock, /<BarVisualizer/);
  assert.match(socialDock, /dark:bg-\[#E8E8E6\] dark:text-\[#0A0A0B\]/);
});

test('4-TIER BUTTON SYSTEM & THEME-SAFE SEGMENTED PILLS', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const slipcover = readFileSync('src/components/ui/VinylSlipcover.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');

  assert.match(css, /\.nocturne-segment-pill/);
  assert.match(css, /\.nocturne-segment-tab-active/);
  assert.match(css, /\.btn-nocturne-primary/);
  assert.match(css, /\.btn-nocturne-glass/);
  assert.match(css, /\.btn-nocturne-danger/);
  assert.match(css, /\.btn-nocturne-ghost/);
  assert.match(css, /\.btn-nocturne-sheen/);

  // Theme-safe segment pill behind z-10 labels (no broken dark:bg-white/12)
  assert.match(vinylStage, /nocturne-segment-pill/);
  assert.doesNotMatch(vinylStage, /dark:bg-white\/12/);
  assert.match(roomPage, /nocturne-segment-pill/);
  assert.doesNotMatch(roomPage, /dark:bg-white\/12/);

  // Visible vinyl disc peeking ~22% at rest
  assert.match(slipcover, /-right-5/);

  // Unified primary/danger/glass migration across room, queue, and hero
  assert.match(roomPage, /<TearButton|btn-nocturne-danger/);
  assert.doesNotMatch(queueDock, /bg-\[#8B5CF6\] hover:bg-\[#7C3AED\]/);
  assert.match(hero, /btn-nocturne-primary/);
});

test('LAYER 2 CRAFT & POLISH: turntable inertia/scrubbing, vibe pills, sleeve stickers, SharePassModal, grain, spotlight, Pass consolidation, & mood/queue fixes', () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const shareModal = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');

  // 1. UI SFX removed cleanly
  assert.doesNotMatch(header, /studioSfx|Mute studio SFX/);
  assert.doesNotMatch(vinylStage, /studioSfx|playClick/);
  assert.doesNotMatch(lounge, /studioSfx|playPop/);

  // 2. Consolidated single Pass button in room header (no duplicate header Copy button)
  assert.match(roomPage, /<span>Pass<\/span>/);
  assert.doesNotMatch(roomPage, /title="Copy Invite Link"/);

  // 3. Queued YouTube stream system pill + ?mood= query init
  assert.match(lounge, /sendChatMessage\(`Queued \$\{inferredSource === 'youtube' \? 'YouTube stream' : 'track'\}: "\$\{newTrack\.title\}"`, \{ isSystem: true \}\)/);
  assert.match(socialDock, /Queued.*YouTube stream.*track/);
  assert.match(roomPage, /if \(!router\.isReady \|\| userOverrodeMoodRef\.current\) return;/);

  // 4. Layer 2 craft features intact
  assert.match(vinylStage, /handleVinylPointerDown/);
  assert.match(vinylStage, /vinylVelocityRef/);
  assert.match(vinylStage, /hoverScrubPercent/);
  assert.match(vinylStage, /★ CERTIFIED/);
  assert.match(vinylStage, /h-\[44px\] flex-nowrap items-center/);

  assert.match(lounge, /activeVibePill/);
  assert.match(lounge, /sleeveStickers/);
  assert.match(lounge, /sleeve_sticker/);

  assert.match(shareModal, /Room Invite/);
  assert.match(shareModal, /nocturne-pass-tilt/);
  assert.match(roomPage, /SharePassModal/);

  assert.match(css, /\.nocturne-film-grain/);
  assert.match(css, /\.nocturne-spotlight-card/);
  assert.match(css, /@keyframes nocturneCardEnter/);
});

test('SESSION RECEIPT & MOBILE MEDIA SESSION + WAKE RESYNC', () => {
  const receipt = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');

  assert.match(receipt, /SESSION RECEIPT/);
  assert.match(receipt, /nocturne-receipt-paper/);
  assert.match(receipt, /nocturne-printer-bezel/);

  assert.match(css, /\.nocturne-receipt-paper/);
  assert.match(css, /#F5F2EB/);
  assert.match(css, /#FFFDF8/);

  assert.match(roomPage, /SessionRecapModal/);
  assert.match(roomPage, /playedHistory/);
  assert.match(roomPage, /totalListenedSeconds/);
  assert.match(roomPage, /<span>Recap<\/span>/);
  assert.match(receipt, /SAVED · FULL QUEUE/);
  assert.match(receipt, /SAVED · PLAYED/);
  assert.match(roomsPage, /My saved setlists/);
  assert.match(lounge, /launchSavedPlaylistRoom/);

  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(lounge, /512x512/);
  assert.match(lounge, /seekbackward/);
  assert.match(lounge, /seekforward/);
  assert.match(persistentHost, /window\.addEventListener\('online', handleVisibilityChange\)/);
  assert.match(persistentHost, /Math\.abs\(livePlayerTime - targetSec\) > 1\.8/);
});

test('DEVICE-AWARE MICRO-TRANSITIONS: toggle squash, hold-to-clear, desktop magnetism, mobile search expand, save morphs, popovers, & liquid heart', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');

  // 1. Toggle squash & Header nav underline glide
  assert.match(css, /cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/);
  assert.match(css, /\.nocturne-switch-thumb/);
  assert.match(header, /layoutId="kissa-header-active-tab"/);
  assert.doesNotMatch(recapModal, /nocturne-segment-pill/);

  // 2. Hold-to-confirm for Clear Queue (850ms)
  assert.match(queueDock, /startClearHold/);
  assert.match(queueDock, /cancelClearHold/);
  assert.match(queueDock, /850/);
  assert.match(queueDock, /duration-\[850ms\]/);
  assert.match(queueDock, /Hold\.\.\./);
  assert.doesNotMatch(queueDock, /Clear\?/);

  // 3. Desktop-only magnetic hero buttons
  assert.match(hero, /\(hover:\s*hover\) and \(pointer:\s*fine\)/);
  assert.match(hero, /translate3d\(/);
  assert.match(hero, /computeMagneticPull/);

  // 4. Unified search/code input on /rooms
  assert.match(roomsPage, /aria-label="Search rooms or paste a code"/);
  assert.match(roomsPage, /placeholder="Search rooms or paste a code"/);
  assert.match(roomsPage, /aria-label="Clear search"/);

  // 5. Button-to-progress morphs
  assert.match(queueDock, /Saved ✓/);
  assert.match(recapModal, /SAVING ALL/);
  assert.match(recapModal, /SAVED · FULL QUEUE/);
  assert.match(createModal, /Opening…/);
  assert.match(createModal, /Saved ✓/);

  // 6. Origin-aware popovers
  assert.match(css, /\.nocturne-popover-tr/);
  assert.match(css, /\.nocturne-popover-tl/);
  assert.match(css, /\.nocturne-popover-br/);
  assert.match(header, /nocturne-popover-tr/);
  assert.match(queueDock, /nocturne-popover-tr/);
  assert.match(queueDock, /nocturne-popover-tl/);
  assert.match(vinylStage, /nocturne-popover-tr/);
  assert.match(vinylStage, /nocturne-popover-br/);
  assert.match(roomPage, /nocturne-popover-tr/);
  assert.match(roomPage, /nocturne-drawer-snap-popup/);

  // 7. Liquid heart reaction burst
  assert.match(css, /@keyframes liquidHeart/);
  assert.match(css, /\.animate-liquid-heart/);
  assert.match(css, /\.animate-liquid-heart-ring/);
  assert.match(vinylStage, /animate-liquid-heart/);
  assert.match(vinylStage, /animate-liquid-heart-ring/);
});

test('CREATION MUTEX & ORPHANED HOST LIVE ROOM CLEANUP: prevents duplicate rooms on double-click & ghost 1 person live', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const roomsApi = readFileSync('src/pages/api/rooms/index.ts', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const grid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');

  // 1. Synchronous mutex refs & exposed isCreatingRoom lock
  assert.match(lounge, /isCreatingRoomRef\s*=\s*useRef<boolean>\(false\)/);
  assert.match(lounge, /inFlightCreateRoomPromiseRef/);
  assert.match(lounge, /isCreatingRoom:\s*boolean/);
  assert.match(lounge, /Router\.events\.on\('routeChangeComplete'/);
  assert.match(lounge, /armRoomCreationLock/);
  assert.match(lounge, /releaseRoomCreationLock/);

  // 2. Orphaned active host room & membership cleanup on creation/rejoin + channel teardown
  assert.match(lounge, /deactivateOrphanedHostRooms/);
  assert.match(roomsApi, /staleHostRooms/);
  assert.match(roomsApi, /is_active:\s*false/);
  assert.match(lounge, /staleChannel\.untrack\(\)/);
  assert.match(lounge, /supabase\.removeChannel\(staleChannel\)/);

  // 3. UI launch triggers disable immediately and display Launching...
  assert.match(hero, /isCreatingRoom/);
  assert.match(hero, /Launching\.\.\./);
  assert.match(grid, /isCreatingRoom/);
  assert.match(roomsPage, /isCreatingRoom/);
  assert.match(roomsPage, /launchingTapeId/);
  assert.match(card, /Launching\.\.\./);
  assert.match(createModal, /isCreatingRoom/);
  assert.match(recapModal, /onSaveSetlist/);
});

test('UX & MOTION PRINCIPLES: blurred icon crossfade, staggered cascade, focus modal backdrop, & touch hit-area polish', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const shareModal = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');
  const grid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');

  // 1. Blurred icon crossfade & reduced-motion support
  assert.match(css, /@keyframes nocturneIconBlurIn/);
  assert.match(css, /\.nocturne-icon-swap/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*\.nocturne-icon-swap/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*\.nocturne-stagger-item/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*\.nocturne-modal-backdrop/);
  assert.match(vinylStage, /nocturne-icon-swap/);
  assert.match(queueDock, /nocturne-icon-swap/);
  assert.match(recapModal, /nocturne-(?:icon-(?:blur-)?swap|receipt-live-dot)/);
  assert.match(shareModal, /nocturne-icon-(?:blur-)?swap/);
  assert.match(header, /nocturne-icon-swap/);

  // 2. Staggered entrance cascade capped at 8 * 28ms (rooms uses opacity: 1 hairline rows)
  assert.match(css, /@keyframes nocturneFadeSlideUp/);
  assert.match(css, /\.nocturne-stagger-item/);
  assert.match(css, /min\(var\(--stagger-i,\s*0\),\s*8\)\s*\*\s*28ms/);
  assert.match(grid, /nocturne-stagger-item/);
  assert.match(roomsPage, /RoomIndexRow/);
  assert.match(queueDock, /nocturne-stagger-item/);
  assert.match(recapModal, /nocturne-(?:stagger-item|receipt-section|receipt-emerge)/);

  // 3. Stage-the-Focus modal backdrop blur
  assert.match(css, /@keyframes nocturneBackdropDim/);
  assert.match(css, /\.nocturne-modal-backdrop/);
  assert.match(shareModal, /nocturne-(?:dialog|modal)-backdrop/);
  assert.match(recapModal, /nocturne-(?:dialog|modal)-backdrop/);
  assert.match(createModal, /nocturne-create-backdrop/);

  // 4. Fitts's Law mobile hit-area polish + preserved 44px transport row
  assert.match(vinylStage, /h-\[44px\]/);
  assert.match(vinylStage, /min-h-\[40px\] min-w-\[40px\]/);
  assert.match(header, /min-h-\[40px\] min-w-\[40px\]/);
  assert.match(roomPage, /min-h-\[40px\]/);
});

test('CIRCULAR THEME REVEAL, SMART URL/CODE BADGES, MOBILE SWIPE-TO-REMOVE, & EMPTY-STATE RISE', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');

  // 1. Circular View-Transition theme reveal & Listener Pass trigger cleanup
  assert.match(lounge, /flushSync/);
  assert.match(lounge, /startViewTransition/);
  assert.match(lounge, /runThemeTransition/);
  assert.match(lounge, /clipPath:\s*\[/);
  assert.match(lounge, /::view-transition-new\(root\)/);
  assert.match(lounge, /prefers-reduced-motion:\s*reduce/);
  const themeTx = readFileSync('src/lib/themeTransition.ts', 'utf8');
  assert.match(themeTx, /rect\.left \+ rect\.width \/ 2/);
  assert.match(header, /toggleTheme\(e\.currentTarget\)/);
  assert.match(css, /::view-transition-new\(root\)/);
  assert.match(css, /html\.theme-transitioning/);
  const pillTriggerSection = header.slice(
    header.indexOf('title="Open Listener Pass"') - 260,
    header.indexOf('title="Open Listener Pass"') + 320
  );
  assert.doesNotMatch(pillTriggerSection, /KeyRound/);

  // 2. Smart live input recognition in HeroSection & QueueDock
  assert.match(hero, /Invite link detected/);
  assert.match(hero, /Code entered/);
  assert.match(queueDock, /Playlist/);
  assert.match(queueDock, /Video link/);

  // 3. Mobile swipe-to-remove on Up Next & smooth empty-state rise
  assert.match(queueDock, /Math\.abs\(dx\) > 14 && Math\.abs\(dx\) > Math\.abs\(dy\) \* 1\.4/);
  assert.match(queueDock, /swipeOffset <= -76/);
  assert.match(queueDock, /touch-pan-y/);
  assert.match(css, /@keyframes nocturneEmptyRise/);
  assert.match(css, /\.nocturne-empty-rise/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*\.nocturne-empty-rise/);
  assert.match(queueDock, /nocturne-empty-rise/);
});

test('SEGMENTED PILL SYMMETRY, RESERVED STICKER SLOT, & ZERO LAYOUT JITTER', () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const shareModal = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');

  // 1. Borderless underline navigation links Home | Rooms | My rooms in Header.tsx
  const navBlock = header.slice(
    header.indexOf('aria-label="Main Navigation"'),
    header.indexOf('</nav>')
  );
  assert.match(navBlock, /label="Home"/);
  assert.match(navBlock, /label="Rooms"/);
  assert.match(navBlock, /label="My rooms"/);

  // 2. Borderless Video | Artwork text toggle + reserved non-shifting Sticker slot + 44px transport bar
  assert.match(vinylStage, /title="Video View"[\s\S]{0,1400}title="Artwork View"/);
  assert.match(vinylStage, /layoutId="stage-mode-pill"/);
  assert.match(vinylStage, /aria-hidden=\{viewMode !== 'artwork'\}/);
  assert.match(vinylStage, /h-\[44px\]/);

  // 3. No btn-nocturne-ghost border jitter inside segmented tab controls & locked Copy button widths
  assert.doesNotMatch(
    roomPage.slice(roomPage.lastIndexOf("setMobileTab('queue')"), roomPage.lastIndexOf("setMobileTab('people')") + 350),
    /btn-nocturne-ghost/
  );
  assert.match(header, /min-w-\[88px\]/);
  assert.match(shareModal, /min-w-\[11[26]px\]/);
  assert.match(recapModal, /receipt-tear-stub/);
});

test('UNIFIED END-OF-ROOM SETLIST SAVE FLOW: streamlined End Room modal, Played vs Full Queue scope pill, & Save Setlist labels', () => {
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');

  // 1. Streamlined End Room confirmation (no redundant Save queue as playlist toggle)
  assert.doesNotMatch(roomPage, /saveQueueOnEnd|endPlaylistNameDraft|Save queue as playlist/);
  assert.match(roomPage, /fullQueueTracks:\s*capturedFullQueue/);

  // 2. Unified SessionRecapModal bidirectional rip-to-save (Full Queue vs Played Only)
  assert.match(recapModal, /SAVED · FULL QUEUE/);
  assert.match(recapModal, /SAVED · PLAYED/);
  assert.match(recapModal, /onSaveSetlist\(\[\.\.\.tracksToSave\], scope\)/);

  // 3. Consistent Save Setlist tooltip/aria-label in QueueDock
  assert.match(queueDock, /title="Save Setlist"/);
  assert.match(queueDock, /aria-label="Save Setlist"/);
});

test('DEEP MOBILE UI/UX AUDIT & MOBILE QUEUE REDESIGN: SessionRecapModal 44px buttons, inline expanding rows, drag reorder, & SlidersHorizontal tools drawer', () => {
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const loungeContext = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');

  // 1. SessionRecapModal minimal two-element UI (close + tear stub)
  assert.doesNotMatch(recapModal, /Download PNG|Copy Setlist|Save Setlist/);

  // 2. Inline expanding track row, SlidersHorizontal queue tools drawer, & physical drag-to-reorder
  assert.doesNotMatch(queueDock, /createPortal\(/, 'Mobile queue must not use a full-screen portal modal for track actions');
  assert.match(queueDock, /SlidersHorizontal/);
  assert.match(queueDock, /aria-label="Toggle queue tools"/);
  assert.match(queueDock, /GripVertical/);
  assert.match(queueDock, /touch-none/);
  assert.match(queueDock, /scale-\[1\.01\] shadow-lg z-20 bg-\[var\(--kissa-surface\)\] ring-1 ring-\[#DF4A38\]\/45/);
  assert.match(queueDock, /grid-rows-\[1fr\]/);
  assert.match(queueDock, /grid-rows-\[0fr\]/);
  assert.match(queueDock, /opacity-55/);
  assert.match(queueDock, /Play Now/);
  assert.match(queueDock, /Move to Top/);
  assert.match(queueDock, /reorderUpcomingTrack/);
  assert.match(loungeContext, /reorderUpcomingTrack/);
  assert.match(queueDock, /z-\[90\]/);

  // 3. Mobile header room title readability (without redundant Live pill) & VinylStage track title full-width row on mobile
  assert.match(roomPage, /min-w-\[60px\]/);
  assert.doesNotMatch(roomPage, />Live<\/span>/);
  assert.match(vinylStage, /flex-col sm:flex-row sm:items-center sm:justify-between/);
  assert.match(vinylStage, /h-\[44px\]/);

  // 4. Mobile >= 16px input font sizing (prevents iOS auto-zoom) & 42-44px modal touch controls
  assert.match(socialDock, /text-base lg:text-xs/);
  assert.match(queueDock, /text-\[16px\] md:text-\[13px\]/);
  assert.match(createModal, /text-base sm:text-sm/);
  assert.match(createModal, /min-h-\[44px\]/);
});

test('STUDIO KEYCARD (Header.tsx): portal backdrop staging, inline name edit, serial strip, & collapsible link device accordion', () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');

  // 1. Portaled popover with light unblurred mobile dim, unblurred transparent desktop backdrop, & responsive staging
  assert.match(header, /import \{ createPortal \} from 'react-dom'/);
  assert.match(header, /createPortal\(/);
  assert.match(header, /bg-black\/35 sm:bg-transparent sm:backdrop-blur-none/);
  assert.match(header, /w-\[calc\(100vw-2rem\)\] max-w-\[380px\] sm:w-\[370px\]/);

  // 2. Compact header strip & inline editable listener name (no fake stamp / middot overload)
  assert.match(header, /Listener Pass/);
  assert.doesNotMatch(header, /NOCTURNE · LISTENER PASS/);
  assert.match(header, /Pencil/);
  assert.match(header, /aria-label="Edit display name inline"/);
  assert.match(header, /aria-label="Save display name"/);

  // 3. Stamped serial code plate & icon swap copy feedback
  assert.match(header, /tracking-\[0\.18em\]/);
  assert.match(header, /Copied ✓/);
  assert.match(header, /nocturne-icon-swap/);
  assert.match(header, /Keeps your name and saved rooms synced across devices\./);

  // 4. Collapsible Link Another Device accordion + 16px mobile input font & 40px touch targets
  assert.match(header, /ArrowLeftRight/);
  assert.match(header, /Link Another Device/);
  assert.match(header, /grid-rows-\[0fr\]/);
  assert.match(header, /grid-rows-\[1fr\]/);
  assert.match(header, /text-base sm:text-sm/);
  assert.match(header, /min-h-\[40px\]/);
});

test('LIVE ROOM ROSTER (room/[id].tsx): IN THE ROOM header, live dot, inline Pencil rename, Copy Invite Link footer & preserved presence logic', () => {
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');

  // 1. Portaled Base UI Anodized Hardware Listener Pass popover above video (z-[70])
  assert.match(roomPage, /import \{ Popover \} from '@base-ui\/react\/popover'/);
  assert.match(roomPage, /aria-label="Live Room Roster"/);
  assert.match(roomPage, /side="bottom" align="end" sideOffset=\{10\} className="z-\[70\]"/);
  assert.match(roomPage, /w-\[336px\] sm:w-\[356px\] rounded-\[20px\] overflow-hidden nocturne-pass-chassis/);
  assert.match(roomPage, /nocturne-popover-tr/);
  assert.match(css, /180ms cubic-bezier\(0\.22, 1, 0\.36, 1\)/);

  // 2. Warm editorial Listener Pass header + live LED + calm sentence-case section labels (zero fake tech jargon)
  assert.match(roomPage, /Listener Pass/);
  assert.match(roomPage, />[\s\n]*Host[\s\n]*<\/p>/);
  assert.match(roomPage, /In the room/);
  assert.doesNotMatch(roomPage, /NOCTURNE AUDIO SYSTEM|ON DECK \/\/|IN THE LOUNGE \/\/|44\.1 KHZ/);
  assert.match(roomPage, /\{allParticipants\.length\} listening/);
  assert.doesNotMatch(roomPage, /aria-label="Close Live Room Roster"/);
  assert.match(roomPage, /min-h-\[34px\] min-w-\[34px\]/);

  // 3. Hardware vinyl host disc, engraved HOST nameplate, listener discs & inline Pencil rename
  assert.match(roomPage, /nocturne-pass-host-disc/);
  assert.match(roomPage, /nocturne-pass-listener-disc/);
  assert.match(roomPage, /nocturne-pass-nameplate/);
  assert.match(roomPage, /nocturne-stagger-item/);
  assert.match(roomPage, /Pencil/);
  assert.match(roomPage, /aria-label="Edit display name"/);
  assert.match(roomPage, /text-base sm:text-sm/);

  // 4. Tactile hardware keycap invite CTA & .nocturne-icon-swap
  assert.match(roomPage, /Copy Pass Link/);
  assert.match(roomPage, /Pass Link Copied/);
  assert.match(roomPage, /nocturne-icon-swap/);

  // 5. Core presence / role controls preserved untouched
  assert.match(lounge, /syncPresence/);
  assert.match(lounge, /untrack/);
  assert.match(roomPage, /Make Admin/);
  assert.match(roomPage, /Make Host/);
});

test('DARK MODE HEADER ISOLATION: explicit dark header surface/border and Light-scoped .btn-nocturne-chrome', () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');

  // 1. Header & rooms use Warm Listening Bar classes (never broken dark:bg-[var(--...)]/opacity)
  assert.match(header, /nocturne-kissa-header/);
  assert.match(header, /border-\[var\(--kissa-hairline\)\]/);
  assert.doesNotMatch(header, /dark:bg-\[var\(--[^)]+\)\]\//);

  // 2. Rooms header & VinylStage footer bar avoid broken var() opacity modifiers
  assert.match(rooms, /nocturne-kissa/);
  assert.doesNotMatch(vinylStage, /(?:bg|text|border)-\[var\(--[^)]+\)\]\//);

  // 3. .btn-nocturne-chrome rules in globals.css must be strictly scoped to Light Mode
  const chromeMatches = css.match(/[^}\n]*\.btn-nocturne-chrome[^\{]*\{/g) || [];
  assert.ok(chromeMatches.length >= 2, 'Expected base and hover .btn-nocturne-chrome rules in globals.css');
  for (const selector of chromeMatches) {
    assert.match(selector, /html\.light|data-theme='light'/);
  }
});

test('STEP 2 BLOCKERS: no nocturne.fm, blank videoId iframe guard, mobile vinyl centering, & in-room theme toggle', () => {
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const sharePass = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const recap = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');

  // 1. Zero hardcoded nocturne.fm strings in runtime share/display components
  assert.doesNotMatch(roomPage, /nocturne\.fm/);
  assert.doesNotMatch(sharePass, /nocturne\.fm/);
  assert.doesNotMatch(recap, /nocturne\.fm/);
  assert.match(roomPage, /getRoomDisplayUrl/);
  assert.match(sharePass, /getRoomShareUrl/);
  assert.match(recap, /\/\{roomSlug\}/);

  // 2. Blank videoId iframe guard & Tap to Unmute guard across PersistentMediaHost and VinylStage
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(persistentHost, /if \(!activeYtId \|\| !currentRoomIdRef\.current\) return;/);
  assert.match(vinylStage, /viewMode === 'video' && !currentTrack\?\.youtubeId/);
  assert.match(vinylStage, /No video queued yet/);
  assert.match(vinylStage, /Boolean\(currentTrack\?\.youtubeId\) && \(showTapToUnmute \|\| isAutoplayMutedFallback\)/);

  // 3. Mobile 360px vinyl sleeve + peeking disc centering offset & persistent offscreen non-zero YouTube container
  assert.match(vinylStage, /-translate-x-\[23px\] sm:-translate-x-\[35px\] lg:-translate-x-\[45px\]/);
  assert.match(persistentHost, /left:\s*'-9999px'/);
  assert.match(vinylStage, /registerVideoSlot\(videoSlotRef\.current/);

  // 4. In-room theme toggle on both desktop bar and mobile room options menu
  assert.match(roomPage, /toggleTheme\(\{ x, y \}\)/);
  assert.match(roomPage, /aria-label="Switch theme"/);
  assert.match(roomPage, /Appearance/);

  // 5. Portaled Roster popover & unified Header identity + above-nav z-index
  assert.match(roomPage, /side="bottom" align="end" sideOffset=\{10\} className="z-\[70\]"/);
  assert.match(header, /z-\[130\]/);
  assert.doesNotMatch(header, /Listener #/);
  assert.match(header, /isEditingNameRef\.current = false/);

  // 6. Identity-hydrated fetch gating & immediate room ownership registration
  assert.match(lounge, /isIdentityHydrated/);
  assert.match(lounge, /inFlightSavedRoomsRef/);
  assert.match(lounge, /inFlightDirectoryPromiseRef/);
});

test('STEP 3 CURATED SLEEVE SYSTEM: starter mix catalogNumber, coverImage, no middots, & TrackArtwork', async () => {
  const { STARTER_TAPES } = await import('../src/data/starterTapes.ts');
  const artwork = readFileSync('src/components/shared/TrackArtwork.tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');
  const slipcover = readFileSync('src/components/ui/VinylSlipcover.tsx', 'utf8');
  const ytSearch = readFileSync('src/lib/server/youtubeSearch.ts', 'utf8');

  // 1. All 6 mixes have NO. 01..NO. 06, cohesive local 1:1 /artwork/mix-*.jpg coverImage, and zero middots in totalDurationLabel
  assert.equal(STARTER_TAPES.length, 6);
  STARTER_TAPES.forEach((tape, idx) => {
    const expectedCatalog = `NO. ${String(idx + 1).padStart(2, '0')}`;
    assert.equal(tape.catalogNumber, expectedCatalog);
    assert.match(tape.coverImage, /^\/artwork\/mix-[a-z0-9-]+\.jpg$/);
    assert.equal(tape.coverAspect, '16:9');
    assert.doesNotMatch(tape.totalDurationLabel, /·/);
  });

  // 2. TrackArtwork handles 16:9 scale-100 vs 4:3 scale-[1.34], naturalWidth <= 120 guard, and rounded-[6px] sleeve framing
  assert.match(artwork, /rounded-\[6px\]/);
  assert.match(artwork, /scale-\[1\.34\]/);
  assert.match(artwork, /scale-100/);
  assert.match(artwork, /img\.naturalWidth <= 120/);
  assert.match(artwork, /loading=\{priority \? 'eager' : 'lazy'\}/);
  assert.match(artwork, /width=\{resolvedWidth\}/);
  assert.match(artwork, /height=\{resolvedHeight\}/);

  // 3. Consumers wired cleanly & server-side HEAD thumbnail check added
  assert.match(slipcover, /<TrackArtwork/);
  assert.doesNotMatch(slipcover, /scale-\[1\.25\]/);
  assert.match(card, /catalogNumber/);
  assert.doesNotMatch(card, /Starter mix/);
  assert.match(ytSearch, /resolveBestYouTubeThumbnail/);
});

test('STEP 4 LISTENING BAR & PRESS: warm tokens, 4-tier keycaps, pill parity, no nested main/button', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const grid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');

  // 1. Warm analog tokens & zero neon pink/red primary button glow/gradient
  assert.match(css, /--bg-canvas:\s*#000000;/);
  assert.match(css, /--bg-canvas:\s*#F5F2EB;/);
  assert.match(css, /--kissa-canvas:\s*#12100E;/);
  assert.match(css, /--kissa-canvas:\s*#F3EFE6;/);
  assert.match(header, /nocturne-kissa-header/);
  const primarySection = css.slice(
    css.indexOf('.btn-nocturne-primary,'),
    css.indexOf('.btn-nocturne-sheen')
  );
  assert.doesNotMatch(primarySection, /linear-gradient/);
  assert.doesNotMatch(primarySection, /rgba\(244,\s*63,\s*94/);

  // 2. No nested <main> in rooms.tsx & no nested role="button" on RoomDirectoryCard
  assert.doesNotMatch(rooms, /<main[\s>]/);
  assert.doesNotMatch(card, /role="button"/);

  // 3. Hardware mood filter keys with gliding layoutId="rooms-mood-active-pill" on /rooms + motion pill on /
  assert.match(rooms, /layoutId="rooms-mood-active-pill"/);
  assert.match(rooms, /nocturne-hw-key-vermilion/);
  assert.match(rooms, /nocturne-hw-key/);
  assert.match(grid, /layoutId="home-mood-pill"/);
  assert.match(grid, /linear-gradient\(to right, transparent, var\(--bg-canvas\)\)/);

  // 4. Shortened mobile join placeholder & zero Starter mix / Room Pass copy
  assert.match(hero, /placeholder="Room code or link"/);
  assert.doesNotMatch(rooms, /Starter mix|starter mix/);
  assert.doesNotMatch(header, /Room Pass/);
});

test('STEP 5 LIVE ROOM CRAFT: empty onboarding, semantic vermilion, Artwork parity, theme-aware avatars & zero nested mains', () => {
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const shareModal = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');

  // 1. Zero-dead-end empty stage & QueueDock focus wiring
  assert.match(vinylStage, /Nothing spinning yet/);
  assert.match(vinylStage, /nocturne:focus-queue-search/);
  assert.match(vinylStage, /Load a curated mix/);
  assert.match(queueDock, /nocturne:focus-queue-search/);
  assert.match(roomPage, /nocturne:focus-queue-search/);

  // 2. Copy glossary lock: Artwork everywhere, Room Invite (no Room Pass), plain-English visibility copy
  assert.doesNotMatch(vinylStage, />Cover<|title="Cover View"/);
  assert.match(vinylStage, /<span[^>]*>Artwork<\/span>/);
  assert.match(shareModal, /Room Invite/);
  assert.doesNotMatch(shareModal, /Room Pass/);
  assert.match(createModal, /Listed in directory/);
  assert.match(createModal, /Invite link only/);
  assert.match(header, /Keeps your name and saved rooms synced across devices\./);

  // 3. Single-listener invite nudge in Hardware Listener Pass & Mobile People tab
  assert.match(roomPage, /Awaiting sync, tap to invite/);
  assert.match(roomPage, /You&apos;re listening solo — invite friends to listen in sync/);

  // 4. Touch-safe muted vermilion destructive actions at rest
  assert.match(roomPage, /text-\[#A8281D\] dark:text-\[#F26D5E\][\s\S]{0,260}End Room/);
  assert.match(queueDock, /text-\[#A8281D\] dark:text-\[#F26D5E\][\s\S]{0,260}Remove/);

  // 5. Theme-aware avatars & zero nested <main> tags & zero dark:bg-[var(
  assert.doesNotMatch(roomPage, /<main\b|<\/main>/);
  assert.doesNotMatch(roomPage, /bg-\[#181324\]|bg-\[#1E1B2E\]|bg-\[#291B22\]|bg-\[#1D1622\]|bg-\[#1A162B\]/);
  for (const [name, content] of [
    ['room/[id].tsx', roomPage],
    ['VinylStage.tsx', vinylStage],
    ['QueueDock.tsx', queueDock],
    ['SocialDock.tsx', socialDock],
  ]) {
    assert.doesNotMatch(content, /dark:bg-\[var\(/, `${name} must not use Tailwind v3 broken dark:bg-[var( modifier`);
  }
});

test('STEP 6 MOBILE 360×800: >=40px touch targets, >=16px inputs, Stamp parity, concise placeholder & Roster bounds', () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const grid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');

  // 1. >= 40px mobile touch targets on controls, pills, tabs, and icon buttons
  assert.match(header, /min-h-\[40px\] min-w-\[40px\]/);
  assert.match(grid, /min-h-\[40px\] h-10 sm:min-h-\[36px\] sm:h-9 px-3\.5/);
  assert.match(rooms, /min-h-\[40px\] min-w-\[40px\]/);
  assert.match(vinylStage, /setViewMode\('artwork'\)[\s\S]{0,600}layoutId="stage-mode-pill"/);
  assert.match(roomPage, /setMobileTab\('queue'\)[\s\S]{0,120}min-h-\[40px\] h-10/);
  assert.match(socialDock, /min-h-\[40px\] min-w-\[40px\] w-10 h-10/);

  // 2. >= 16px mobile input font sizing in rooms.tsx & QueueDock.tsx
  assert.match(rooms, /text-\[16px\] md:text-\[13\.5px\]/);
  assert.match(queueDock, /text-\[16px\] md:text-\[13px\]/);
  assert.match(queueDock, /text-\[16px\] md:text-xs/);

  // 3. Borderless Stamp touch parity, concise placeholder & responsive Roster popover
  assert.match(vinylStage, /min-h-\[40px\] min-w-\[40px\] w-10 h-10 sm:min-h-0 sm:min-w-0 sm:w-8 sm:h-8 rounded-\[4px\][\s\S]{0,220}<Sticker/);
  assert.match(vinylStage, /w-1\.5 h-1\.5 rounded-full bg-\[#B53024\] dark:bg-\[#E55343\]/);
  assert.match(queueDock, /placeholder="Song or link\.\.\."/);
  assert.match(roomPage, /w-\[336px\] sm:w-\[356px\] rounded-\[20px\] overflow-hidden nocturne-pass-chassis/);
});

test('STEP 7 MOTION & RECEIPT PNG: PlayingEqualizer, sliding pills, ambient wash, shimmers & CORS-safe receipt export', () => {
  const eq = readFileSync('src/components/shared/PlayingEqualizer.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const miniPlayer = readFileSync('src/components/layout/MiniPlayer.tsx', 'utf8');
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');

  // 1. PlayingEqualizer pure CSS scaleY, isPlaying gating & prefers-reduced-motion
  assert.match(eq, /data-playing=\{isPlaying \? 'true' : 'false'\}/);
  assert.match(eq, /nocturne-eq-bar-v2/);
  assert.match(css, /@keyframes nocturneEqScale1/);
  assert.match(css, /\.nocturne-eq-bar-v2\.is-playing/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*\.nocturne-eq-bar-v2\.is-playing/);
  assert.match(queueDock, /<BarVisualizer/);
  assert.match(miniPlayer, /<PlayingEqualizer isPlaying=\{isActivelySpinning\}/);

  // 2. Sliding indicators across segmented controls & header nav underline
  assert.match(header, /layoutId="kissa-header-active-tab"/);
  assert.match(vinylStage, /nocturne-segment-pill/);
  assert.match(roomPage, /nocturne-segment-pill/);

  // 3. Zero CORS canvas scraping on YouTube artwork + ambient wash is pure CSS GPU blur
  assert.match(vinylStage, /buildAmbientOrbGradient/);
  assert.doesNotMatch(vinylStage, /getImageData|crossOrigin=/);
  assert.doesNotMatch(recapModal, /getImageData|drawImage|crossOrigin=/);

  // 4. Shimmers, hairline loading rows & badge pop
  assert.match(css, /\.nocturne-shimmer/);
  assert.match(css, /\.nocturne-badge-pop/);
  assert.match(rooms, /animate-pulse/);
  assert.match(queueDock, /nocturne-shimmer/);
  assert.match(queueDock, /nocturne-badge-pop/);
  assert.match(roomPage, /nocturne-badge-pop/);

  // 5. SessionRecapModal zero nocturne.fm & clean archival receipt
  assert.doesNotMatch(recapModal, /nocturne\.fm/);
  assert.doesNotMatch(recapModal, /Download PNG/);

  // 6. Desktop Play/Pause locked to 44px
  assert.match(vinylStage, /w-\[44px\] h-\[44px\] rounded-full/);
});

test('STEP 8 A11Y, FONTS & SEO: semantic slider/button, ARIA labels, unused fonts removed & zero nocturne.fm', () => {
  const doc = readFileSync('src/pages/_document.tsx', 'utf8');
  const home = readFileSync('src/pages/index.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');

  // 1. Accessible Seek playback slider & real <button> for desktop Up Next
  assert.match(vinylStage, /role="slider"[\s\S]{0,160}aria-label="Seek playback"/);
  assert.match(vinylStage, /ArrowLeft/);
  assert.match(vinylStage, /ArrowRight/);
  assert.match(queueDock, /aria-expanded=\{isQueueExpanded\}/);
  assert.match(queueDock, /<button[\s\S]{0,120}onClick=\{\(\) => setIsQueueExpanded\(!isQueueExpanded\)\}/);
  assert.match(queueDock, /upcomingQueue\.length > 0 && currentTrack \? \(\s*<BarVisualizer/);

  // 2. Explicit aria-labels on icon-only transport/chat/back controls
  assert.match(vinylStage, /aria-label=\{isFullscreen \? 'Exit fullscreen' : 'Fullscreen stage'\}/);
  assert.match(vinylStage, /aria-label="Previous track"/);
  assert.match(vinylStage, /aria-label=\{isPlaying \? 'Pause' : 'Play'\}/);
  assert.match(vinylStage, /aria-label="Skip track"/);
  assert.match(vinylStage, /aria-label=\{isMuted \? 'Unmute' : 'Mute'\}/);
  assert.match(socialDock, /aria-label="Send message"/);
  assert.match(roomPage, /href="\/rooms"[\s\S]{0,60}aria-label="Back to rooms"/);

  // 3. Unused Google Fonts removed & warm theme-color tokens
  assert.doesNotMatch(doc, /Plus\+Jakarta\+Sans|Material\+Symbols/);
  assert.match(doc, /content="#000000"/);
  assert.match(doc, /'#F5F2EB'/);

  // 4. OG/Twitter meta tags without nocturne.fm
  for (const [name, src] of [
    ['index.tsx', home],
    ['rooms.tsx', rooms],
    ['room/[id].tsx', roomPage],
  ]) {
    assert.match(src, /property="og:title"/, `${name} missing og:title`);
    assert.match(src, /name="twitter:card"/, `${name} missing twitter:card`);
    assert.doesNotMatch(src, /nocturne\.fm/, `${name} must not contain nocturne.fm`);
  }
});

test('STEP 9 FINAL POLISH: zero Axe mismatches, emerald-800/400 contrast, focusable chat log, & ytimg preconnect', () => {
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const doc = readFileSync('src/pages/_document.tsx', 'utf8');

  // 1. label-content-name-mismatch fixes include visible text verbatim (no conflicting aria-labels)
  assert.match(header, /open Listener Pass/);
  assert.doesNotMatch(roomPage, /aria-label="Open Live Room Roster"/);
  assert.doesNotMatch(vinylStage, /aria-label="Room mood atmosphere"/);
  assert.match(roomPage, /toggle room visibility/);
  assert.match(vinylStage, /aria-label="-10s, seek back"/);
  assert.match(vinylStage, /aria-label="\+10s, seek forward"/);

  // 2. color-contrast: zero raw text-[#10B981] or text-[#8B5CF6] & warm analog Change button
  for (const [name, src] of [
    ['Header.tsx', header],
    ['HeroSection.tsx', hero],
    ['rooms.tsx', rooms],
    ['SocialDock.tsx', socialDock],
    ['VinylStage.tsx', vinylStage],
  ]) {
    assert.doesNotMatch(src, /text-\[#10B981\]|text-\[#8B5CF6\]/, `${name} must not use raw low-contrast emerald/violet text`);
  }
  assert.match(hero, /min-w-0 max-w-full/);
  assert.match(rooms, /bg-\[#DF4A38\]/);

  // 3. scrollable-region-focusable on SocialDock chat log
  assert.match(socialDock, /tabIndex=\{0\}[\s\S]{0,80}aria-label="Room chat messages"/);

  // 4. LCP/CLS helpers: ytimg preconnect
  assert.match(doc, /rel="preconnect" href="https:\/\/i\.ytimg\.com"/);
});

test('STEP 10 MANUS P1 FIXES: receipt parity, deterministic YT errors, neutral join copy, chat Escape & polish', () => {
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const shareModal = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');

  // 1. Shared buildReceiptTracks() & getCapturedListenedSeconds() for pre/post-end receipt parity
  assert.match(roomPage, /const buildReceiptTracks = \(\) =>/);
  assert.match(roomPage, /const getCapturedListenedSeconds = \(\) =>/);
  assert.match(roomPage, /const capturedTracks = buildReceiptTracks\(\);/);

  // 2. Deterministic YouTube error handling without transient "Skipping to next track..." flash
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.doesNotMatch(persistentHost, /Video restricted by uploader\. Skipping to next track/);
  assert.match(persistentHost, /Unavailable — Retry or Skip/);
  assert.match(persistentHost, /shouldIgnoreYouTubeError\(/);
  assert.match(vinylStage, /ytErrorNotice/);

  // 3. Neutral join microcopy (no false "Ready to join")
  assert.doesNotMatch(hero, /Ready to join/);
  assert.match(hero, /Code entered/);
  assert.match(hero, /Invite link detected/);

  // 4. SocialDock Escape closes inline editor & returns focus to Change button
  assert.match(socialDock, /changeNameBtnRef/);
  assert.match(socialDock, /e\.key === 'Escape'/);
  assert.match(socialDock, /changeNameBtnRef\.current\?\.focus\(\)/);

  // 5. Copy & card de-densification polish
  assert.match(shareModal, /same track at the same timestamp/);
  assert.match(rooms, /Save any room to keep its playlist/);
  assert.doesNotMatch(card, /line-clamp-2/);
});

test('STEP 11 SIGNATURE PASS TILT & FEATURED MIX HERO: CSS-var tilt/foil, zero setState spam, 16:9 slot & disc spin gating', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const shareModal = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');

  // 1. CSS-variable tilt/foil gated behind (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)
  assert.match(css, /\.nocturne-pass-tilt/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\)/);
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*\.nocturne-pass-tilt[\s\S]*transform: none !important/);

  // 2. Zero React setState spam for tilt coordinates on Header & SharePassModal
  assert.match(header, /nocturne-pass-tilt/);
  assert.match(header, /setProperty\('--rx'/);
  assert.doesNotMatch(header, /setTilt\(/);
  assert.match(shareModal, /nocturne-pass-tilt/);
  assert.match(shareModal, /setProperty\('--rx'/);
  assert.doesNotMatch(shareModal, /setTilt\(/);

  // 3. Wide 16:9 Featured Mix hero slot on /
  assert.match(hero, /aspect-\[16\/9\]/);

  // 4. Vinyl disc spin strictly gated on isPlayingRef + prefers-reduced-motion
  assert.match(vinylStage, /const targetVelocity = isPlayingRef\.current \? 20 : 0;/);
  assert.match(vinylStage, /prefers-reduced-motion: reduce/);
});

test('STEP 13: persisted receipt listenedSeconds across re-entry, Aayat load guard (0s start), & champagne/pearl foil', () => {
  // 1. Receipt persistence round-trip across re-entry & clear on End Room
  const backing = new Map();
  const mockStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
    removeItem: (k) => backing.delete(k),
  };
  const aayat = {
    id: 'tr-aayat',
    sourceType: 'youtube',
    youtubeId: 'vKDsAB1ccn0',
    title: 'Aayat',
    artist: 'Arijit Singh',
    albumArt: 'https://i.ytimg.com/vi/vKDsAB1ccn0/maxresdefault.jpg',
    durationSeconds: 248,
  };
  savePersistedReceiptState('my-room', { listenedSeconds: 6, playedHistory: [aayat] }, mockStorage);
  const reentered = loadPersistedReceiptState('MY-ROOM', mockStorage);
  assert.equal(reentered.listenedSeconds, 6);
  assert.equal(reentered.playedHistory.length, 1);
  assert.equal(reentered.playedHistory[0].youtubeId, 'vKDsAB1ccn0');

  clearPersistedReceiptState('my-room', mockStorage);
  const afterClose = loadPersistedReceiptState('my-room', mockStorage);
  assert.equal(afterClose.listenedSeconds, 0);
  assert.equal(afterClose.playedHistory.length, 0);

  // 2. Fresh track load resets end-parked offset (e.g. 248/248 -> 0s)
  assert.equal(
    resolveFreshTrackStartSeconds({ requestedSeconds: 248, durationSeconds: 248, isPlaying: true }),
    0
  );
  assert.equal(
    resolveFreshTrackStartSeconds({ requestedSeconds: 247, durationSeconds: 248, isPlaying: true }),
    0
  );
  assert.equal(
    resolveFreshTrackStartSeconds({ requestedSeconds: 42, durationSeconds: 248, isPlaying: true }),
    42
  );

  // 3. Premature/unready YT errors are ignored while verified fatal embed errors after ready are surfaced
  assert.equal(
    shouldIgnoreYouTubeError({
      isPlayerReady: false,
      currentYoutubeId: 'vKDsAB1ccn0',
      targetVideoId: 'vKDsAB1ccn0',
      playerState: -1,
      errorCode: 150,
      msSinceLoadStart: 200,
    }),
    true
  );
  assert.equal(
    shouldIgnoreYouTubeError({
      isPlayerReady: true,
      currentYoutubeId: 'vKDsAB1ccn0',
      targetVideoId: 'vKDsAB1ccn0',
      playerState: 2,
      errorCode: 150,
      msSinceLoadStart: 1200,
    }),
    false
  );

  // 4. VinylStage hides End of Queue while loading/playing and shows Loading track…
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  assert.match(vinylStage, /Loading track…/);
  assert.match(vinylStage, /isQueueFinished && !isTrackLoading && !isPlaying/);

  // 5. Champagne/pearl foil in globals.css (no vermilion rgb(226 122 93 / 0.10))
  const css = readFileSync('src/styles/globals.css', 'utf8');
  assert.match(css, /rgb\(255 251 240 \/ 0\.24\)/);
  assert.match(css, /rgb\(232 214 176 \/ 0\.12\)/);
  assert.doesNotMatch(css, /rgb\(226 122 93 \/ 0\.10\)/);
});

test('STEP 12 POLISH: 360px min-w-0 containment, locked 16:9 hero, heading-order, closed-room 410 & Room opened copy', () => {
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const grid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const stateApi = readFileSync('src/pages/api/rooms/[id]/state.ts', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const mappers = readFileSync('src/lib/server/mappers.ts', 'utf8');

  assert.match(hero, /overflow-x-clip/);
  assert.match(hero, /<h2 className="font-syne/);
  assert.match(grid, /overflow-x-clip/);
  assert.match(grid, /bg-\[#B53024\] dark:bg-\[#E55343\]/);
  assert.match(rooms, /<h2 className="sr-only">Rooms directory<\/h2>/);
  assert.match(stateApi, /status: 'closed'/);
  assert.match(stateApi, /ended_at/);
  assert.match(lounge, /response\.status === 410/);
  assert.match(mappers, /replace\(\/\^Lounge "/);
});

test('LIVE ROOM FIXES: queue touch/active contrast, Video stage pure background, & non-blocking Leave Room', () => {
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');

  // 1. Queue rows use theme-aware hover/active & -webkit-tap-highlight-color: transparent
  assert.match(css, /\.nocturne-queue-row[\s\S]*-webkit-tap-highlight-color:\s*transparent/);
  assert.match(queueDock, /nocturne-queue-row/);
  assert.match(queueDock, /dark:hover:bg-white\/\[0\.06\] dark:active:bg-white\/\[0\.10\]/);
  assert.doesNotMatch(queueDock, /hover:bg-\[#F3F1EC\]/);

  // 2. Ambient wash & mood overlays strictly gated off in Video mode (!isVideoVisible)
  assert.match(vinylStage, /\{!isFullscreen && !isVideoVisible && \(/);
  assert.match(vinylStage, /\{!isFullscreen && !isVideoVisible && resolvedMood && \(/);
  assert.match(vinylStage, /!isFullscreen && !isVideoVisible && \([\s\S]*?buildAmbientOrbGradient/);

  // 3. Non-blocking Leave / End Room with keepalive + AbortController/timeout & isLeavingRef guard
  assert.match(roomPage, /if \(isLeavingRef\.current\) return;/);
  assert.match(roomPage, /Promise\.race\(\[\s*leaveRoom\(\)/);
  assert.match(lounge, /keepalive:\s*true/);
  assert.match(lounge, /Promise\.race\(\[\s*Promise\.allSettled\(cleanupTasks\)/);
});

test('STEP 14: unified playbackStatus, advancing-only receipt clock, 404 vs timeout guard, & full-opacity cards', () => {
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const vinyl = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const share = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');

  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(lounge, /export type PlaybackStatus = 'idle' \| 'loading' \| 'playing' \| 'muted' \| 'paused' \| 'unavailable'/);
  assert.match(persistentHost, /setPlaybackStatus\(isMutedNow \? 'muted' : advancingNow \? 'playing' : 'loading'\)/);
  assert.match(share, /playbackStatus === 'loading'/);
  assert.match(share, /Loading: \$\{trackTitle\}/);
  assert.match(roomPage, /!isPlaybackAdvancing \|\| \(playbackStatus !== 'playing' && playbackStatus !== 'muted'\)/);
  assert.match(roomPage, /if \(roomLoadState !== 'loading'\) \{\s*setIsLookupTimedOut\(false\);\s*return;\s*\}/);
  assert.doesNotMatch(card, /nocturne-stagger-item/);
});

test('OLED BLACK & UNIQUE-ID IDENTITY: pure #000000 tokens + zero display-name equality checks for You/Host', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const doc = readFileSync('src/pages/_document.tsx', 'utf8');
  const recap = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const lounge = readFileSync('src/context/LoungeContext.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');

  // 1. True OLED Black palette tokens
  assert.match(css, /--bg-canvas:\s*#000000;/);
  assert.match(css, /--bg-surface:\s*#0F0F10;/);
  assert.match(css, /--bg-recessed:\s*#0A0A0B;/);
  assert.match(css, /--border-subtle:\s*#242426;/);
  assert.match(css, /--text-primary:\s*#F5F5F4;/);
  assert.match(css, /--text-muted:\s*#A1A1AA;/);
  assert.match(doc, /content="#000000"/);
  assert.match(css, /\.nocturne-printer-bezel[\s\S]*?#0E0E10/);

  // 2. Zero display-name identity checks (You / Host / Admin) when two users share a name
  assert.doesNotMatch(roomPage, /p\.name === clientName|m\.name === clientName/);
  assert.doesNotMatch(queueDock, /host\.name === clientName/);
  assert.doesNotMatch(lounge, /host\.name === clientName|m\.name === clientName|targetUserName === clientNameRef/);
});

test('PHASE 1 FOUNDATION: motion tokens, reduced-motion/hover guards, root providers, live title, & zero Tailwind v4', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const app = readFileSync('src/pages/_app.tsx', 'utf8');
  const doc = readFileSync('src/pages/_document.tsx', 'utf8');
  const tooltip = readFileSync('src/components/ui/Tooltip.tsx', 'utf8');

  // 1. Motion tokens & Tailwind v3 safety
  assert.match(css, /--ease-out:\s*cubic-bezier\(0\.23,\s*1,\s*0\.32,\s*1\)/);
  assert.match(css, /--ease-in-out:\s*cubic-bezier\(0\.77,\s*0,\s*0\.175,\s*1\)/);
  assert.match(css, /--ease-drawer:\s*cubic-bezier\(0\.32,\s*0\.72,\s*0,\s*1\)/);
  assert.doesNotMatch(css, /@theme\b|@import\s+["']tailwindcss["']/);
  assert.doesNotMatch(css, /transition:\s*all\b|will-change:\s*all\b|cubic-bezier\(0\.42,\s*0,\s*1,\s*1\)/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)/);
  assert.match(css, /\[data-instant\]\s*\{\s*transition-duration:\s*0ms;/);

  // 2. Root providers mounted once in _app.tsx & Base UI delay > 0
  assert.equal((app.match(/<HotkeysProvider\b/g) || []).length, 1);
  assert.equal((app.match(/<NocturneTooltipProvider\b/g) || []).length, 1);
  assert.equal((app.match(/<NocturneToaster\b/g) || []).length, 1);
  assert.match(app, /initiallyActiveScopes=\{\['\*'\]\}/);
  assert.doesNotMatch(tooltip, /delay=\{0\}/);
  assert.match(doc, /content="dark light"/);

  // 3. Live document title gates ▸ strictly on verified advancing playback
  assert.equal(
    resolveLiveDocumentTitle({
      isActiveRoom: true,
      isPlaying: true,
      isPlaybackAdvancing: true,
      playbackStatus: 'playing',
      trackTitle: 'Aayat',
      fallbackTitle: 'My Room | NOCTURNE',
    }),
    '▸ Aayat · NOCTURNE'
  );
  assert.equal(
    resolveLiveDocumentTitle({
      isActiveRoom: true,
      isPlaying: true,
      isPlaybackAdvancing: false,
      playbackStatus: 'loading',
      trackTitle: 'Aayat',
      fallbackTitle: 'My Room | NOCTURNE',
    }),
    'My Room | NOCTURNE'
  );
  assert.equal(
    resolveLiveDocumentTitle({
      isActiveRoom: true,
      isPlaying: false,
      isPlaybackAdvancing: false,
      playbackStatus: 'paused',
      trackTitle: 'Aayat',
      fallbackTitle: 'My Room | NOCTURNE',
    }),
    'My Room | NOCTURNE'
  );
});

test('PHASE 2A: MotionConfig, circular theme transition, LetterSwap, secure roomCode, & Header/Footer/Home polish', () => {
  const app = readFileSync('src/pages/_app.tsx', 'utf8');
  const themeTx = readFileSync('src/lib/themeTransition.ts', 'utf8');
  const letterSwap = readFileSync('src/components/ui/LetterSwap.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const footer = readFileSync('src/components/layout/Footer.tsx', 'utf8');
  const hero = readFileSync('src/components/home/HeroSection.tsx', 'utf8');
  const grid = readFileSync('src/components/home/LiveLoungesGrid.tsx', 'utf8');

  // 1. Root MotionConfig from framer-motion
  assert.match(app, /import\s*\{\s*MotionConfig\s*\}\s*from\s*'framer-motion'/);
  assert.doesNotMatch(app, /motion\/react/);
  assert.match(app, /<MotionConfig\s+reducedMotion="user">/);

  // 2. Circular View Transitions helper
  assert.match(themeTx, /flushSync\(\(\) => \{\s*applyThemeSync\(\);\s*\}\)/);
  assert.match(themeTx, /\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(themeTx, /theme-switching/);

  // 3. LetterSwap accessibility
  assert.match(letterSwap, /aria-hidden="true"/);

  // 4. Header/Footer/Homepage wiring
  assert.match(header, /layoutId="kissa-header-active-tab"/);
  assert.match(header, /window\.scrollY > 12/);
  assert.match(header, /<Tooltip\b/);
  assert.match(footer, /<LetterSwap\b/);
  assert.match(hero, /extractRoomCode/);
  assert.match(hero, /aria-label="Clear room code"/);
  assert.match(grid, /layoutId="home-mood-pill"/);

  // 5. extractRoomCode security & normalization cases
  assert.equal(extractRoomCode('ishq-late-nights'), 'ishq-late-nights');
  assert.equal(extractRoomCode('  ISHQ-LATE-NIGHTS  '), 'ishq-late-nights');
  assert.equal(
    extractRoomCode('https://nocturne-listen.vercel.app/room/ishq-late-nights?ref=pass#top'),
    'ishq-late-nights'
  );
  assert.equal(extractRoomCode('/room/midnight-analog/'), 'midnight-analog');
  assert.equal(extractRoomCode('https://evil.example/room/ishq-late-nights'), '');
  assert.equal(extractRoomCode('javascript:alert(1)'), '');
  assert.equal(extractRoomCode('../admin'), '');
  assert.equal(extractRoomCode('ishq%2Fadmin'), '');
  assert.equal(extractRoomCode(''), '');
  assert.equal(extractRoomCode('   '), '');
  assert.equal(
    extractRoomCode('https://preview.example/room/ishq-late-nights', 'https://preview.example'),
    'ishq-late-nights'
  );
  assert.equal(
    extractRoomCode('https://user:pass@nocturne-listen.vercel.app/room/ishq-late-nights'),
    ''
  );
});

test('PHASE 2B: /rooms directory, CreateRoom Dialog/Drawer + VirtualKeyboardProvider, Sonner toast, & 404/410/loading views', () => {
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const card = readFileSync('src/components/rooms/RoomDirectoryCard.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');

  // 1. /rooms removes duplicate tablist, preserves opacity: 1 hairline curated rows, and empty-state reset CTA
  assert.doesNotMatch(rooms, /layoutId="rooms-tab-pill"/);
  assert.match(rooms, /<AnimatePresence mode="wait" initial=\{false\}>/);
  assert.match(rooms, /Clear filters/);
  assert.doesNotMatch(card, /nocturne-stagger-item/);
  assert.match(card, /nocturne-card-pressable/);
  assert.match(card, /nocturne-art-outline/);

  // 2. CreateRoomModal uses Base UI Dialog & Drawer + VirtualKeyboardProvider + fallback inset + finalFocus + sonner
  assert.match(createModal, /from '@base-ui\/react\/dialog'/);
  assert.match(createModal, /from '@base-ui\/react\/drawer'/);
  assert.doesNotMatch(createModal, /from ['"]vaul['"]/);
  assert.match(createModal, /Drawer\.VirtualKeyboardProvider/);
  assert.match(createModal, /var\(--drawer-keyboard-inset,\s*0px\)/);
  assert.match(createModal, /finalFocus=\{triggerRef\}/);
  assert.match(createModal, /data-base-ui-swipe-ignore/);
  assert.match(createModal, /toast\.success\(/);
  assert.match(createModal, /Listed in directory/);
  assert.match(createModal, /Invite link only/);

  // 3. /room/[id].tsx entry/error views & untouched invariants
  assert.match(roomPage, /extractRoomCode/);
  assert.match(roomPage, /aria-label="Try another room code or invite link"/);
  assert.match(roomPage, /Session archived/);
  assert.match(roomPage, /Open a new room/);
  assert.match(roomPage, /9500/);
  assert.match(roomPage, /totalListenedSeconds/);
  assert.match(roomPage, /playbackStatus/);
});

test('PHASE 3A: Top Bar, useMediaSession, ListenerAvatarGroup, VinylStage polish, scoped hotkeys, & zero TW v3 in src/', () => {
  const mediaSession = readFileSync('src/hooks/useMediaSession.ts', 'utf8');
  const avatarGroup = readFileSync('src/components/lounge/ListenerAvatarGroup.tsx', 'utf8');
  const shortcutsModal = readFileSync('src/components/lounge/KeyboardShortcutsModal.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');

  // 1. useMediaSession invariants
  assert.match(mediaSession, /ms\.setActionHandler\(action,\s*handler\)/);
  assert.match(mediaSession, /setSafe\('play',\s*null\)/);
  assert.match(mediaSession, /setSafe\('pause',\s*null\)/);
  assert.match(mediaSession, /isPlaybackAdvancing\s*&&\s*\(playbackStatus === 'playing' \|\| playbackStatus === 'muted'\)/);

  // 2. ListenerAvatarGroup immutable-ID identity
  assert.match(avatarGroup, /key=\{p\.id\}/);
  assert.match(avatarGroup, /p\.id === selfAuthUid\) \|\| p\.id === selfClientId/);
  assert.doesNotMatch(avatarGroup, /p\.name ===|clientName/);
  assert.match(avatarGroup, /layoutId="listener-avatar-tooltip"/);

  // 3. KeyboardShortcutsModal & scoped hotkeys
  assert.match(shortcutsModal, /from '@base-ui\/react\/dialog'/);
  assert.match(roomPage, /useHotkeys\(/);
  assert.match(roomPage, /enabled:\s*hotkeysEnabled/);
  assert.match(roomPage, /!anyModalOpen/);
  assert.match(roomPage, /<Tooltip\b/);

  // 4. VinylStage polish: NumberFlow, stage-mode-pill, >=36px scrub bar; PersistentMediaHost hosts useMediaSession
  const persistentHost = readFileSync('src/components/layout/PersistentMediaHost.tsx', 'utf8');
  assert.match(vinylStage, /from '@number-flow\/react'/);
  assert.match(vinylStage, /layoutId="stage-mode-pill"/);
  assert.match(vinylStage, /min-h-\[36px\]/);
  assert.match(persistentHost, /useMediaSession\(/);

  // 5. Zero raw-var /opacity TW v3 silent-drop classes in room/[id].tsx
  assert.doesNotMatch(roomPage, /\[var\(--[^)]+\)\]\//);
});

test('PHASE 3B: QueueDock, SocialDock, BarVisualizer, & persisted Lounge normalization', () => {
  const mappers = readFileSync('src/lib/server/mappers.ts', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const barVisualizer = readFileSync('src/components/lounge/BarVisualizer.tsx', 'utf8');
  const globalsCss = readFileSync('src/styles/globals.css', 'utf8');

  // 1. mappers.ts normalizes historical "Lounge \"...\" opened." -> "Room \"...\" opened." on read
  assert.match(
    mappers,
    /rawText\.replace\(\/\^Lounge "\(\[\^"\]\+\)" opened\\\.\//
  );

  // 2. BarVisualizer.tsx uses transform: scaleY (not height), respects prefers-reduced-motion, gates on isPlaybackAdvancing
  assert.match(barVisualizer, /isPlaybackAdvancing\s*&&\s*\(playbackStatus === 'playing' \|\| playbackStatus === 'muted'\)/);
  assert.match(barVisualizer, /nocturne-bar-vis/);
  assert.match(globalsCss, /\.nocturne-bar-vis[\s\S]*?transform:\s*scaleY/);
  assert.match(globalsCss, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.nocturne-bar-vis\.is-playing/);
  assert.doesNotMatch(globalsCss, /\.nocturne-bar-vis[\s\S]*?animation:\s*eqBar/);

  // 3. QueueDock.tsx: useAutoAnimate, NumberFlow, Undo toast restore, BarVisualizer, h3, no opacity-25
  assert.match(queueDock, /useAutoAnimate/);
  assert.match(queueDock, /<NumberFlow\b/);
  assert.match(queueDock, /label:\s*'Undo'/);
  assert.match(queueDock, /Track restored/);
  assert.match(queueDock, /<BarVisualizer\b/);
  assert.match(queueDock, /Paste a YouTube link/);
  assert.doesNotMatch(queueDock, /<h4\b/);
  assert.doesNotMatch(queueDock, /opacity-25/);

  // 4. SocialDock.tsx: immutable senderId grouping, use-stick-to-bottom, zero text-amber-700
  assert.match(socialDock, /useStickToBottom/);
  assert.match(socialDock, /New messages/);
  assert.match(socialDock, /senderId === prevSenderId/);
  assert.doesNotMatch(socialDock, /userName === prevUserName/);
  assert.doesNotMatch(socialDock, /text-amber-700/);
});

test('PHASE 4A: SharePassModal Listener Pass (Base UI Dialog, rAF tilt, QR flip, TW v3) & TearButton End Room', () => {
  const shareModal = readFileSync('src/components/lounge/SharePassModal.tsx', 'utf8');
  const tearButton = readFileSync('src/components/lounge/TearButton.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const globalsCss = readFileSync('src/styles/globals.css', 'utf8');

  // 1. SharePassModal: Base UI Dialog, render prop, finalFocus, touch-action: none strictly on card face, rAF, extractRoomCode
  assert.match(shareModal, /from '@base-ui\/react\/dialog'/);
  assert.match(shareModal, /render=\{/);
  assert.match(shareModal, /finalFocus=\{finalFocus\}/);
  assert.match(shareModal, /nocturne-pass-tilt-stage touch-none/);
  assert.doesNotMatch(shareModal, /Dialog\.Backdrop[^>]*touch-none/);
  assert.match(shareModal, /activePointerIdRef/);
  assert.match(shareModal, /requestAnimationFrame/);
  assert.match(shareModal, /extractRoomCode\(roomSlug\)/);
  assert.match(shareModal, /<QRCodeSVG/);
  assert.doesNotMatch(shareModal, /text-\[var\(--text-primary\)\]\/85/);
  assert.doesNotMatch(globalsCss, /\.nocturne-pass-foil[\s\S]*?#ff00|rgb\(255,\s*0/i);

  // 2. TearButton: drag threshold, keyboard 2-step confirm, aria-live, vibrate(12), error recovery, reduced-motion
  assert.match(tearButton, /TEAR_THRESHOLD\s*=\s*0\.72/);
  assert.match(tearButton, /aria-live="polite"/);
  assert.match(tearButton, /navigator\.vibrate\(12\)/);
  assert.match(tearButton, /setErrorText/);
  assert.match(tearButton, /touch-none/);
  assert.match(globalsCss, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.nocturne-pass-tilt-stage/);

  // 3. room/[id].tsx: TearButton gated strictly by isHost inside End Room dialog, finalFocus on Pass & Leave
  assert.match(roomPage, /\{isHost && \(\s*<BaseDialog\.Root open=\{isEndModalOpen\}/);
  assert.match(roomPage, /<TearButton[\s\S]*?onConfirm=\{executeEndRoom\}/);
  assert.match(roomPage, /finalFocus=\{passBtnRef\}/);
});

test('PHASE 4B REDESIGN: Archival Paper Thermal Receipt + Bidirectional Rip-to-Save Setlist', () => {
  const recapModal = readFileSync('src/components/lounge/SessionRecapModal.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const globalsCss = readFileSync('src/styles/globals.css', 'utf8');

  // 1. Base UI Dialog with render prop and finalFocus
  assert.match(recapModal, /from '@base-ui\/react\/dialog'/);
  assert.match(recapModal, /render=\{/);
  assert.match(recapModal, /finalFocus=\{finalFocus\}/);
  assert.match(roomPage, /ref=\{recapBtnRef\}/);
  assert.match(roomPage, /finalFocus=\{!recapModalData\?\.afterEnd \? recapBtnRef : undefined\}/);

  // 2. Only two interactive elements: close button + tear stub (no old buttons or $ icon)
  assert.doesNotMatch(recapModal, /Download PNG|Copy Setlist|Save Setlist|Played \(\{tracks\.length\}\)|<Receipt\b/);
  assert.match(recapModal, /nocturne-printer-bezel/);
  assert.match(recapModal, /nocturne-printer-slit/);
  assert.match(recapModal, /nocturne-receipt-emerge/);
  assert.match(globalsCss, /#F5F2EB/);
  assert.match(globalsCss, /@media \(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.nocturne-receipt-emerge/);

  // 3. NumberFlow rollover & unified color-coded tracklist
  assert.match(recapModal, /from '@number-flow\/react'/);
  assert.match(recapModal, /<NumberFlow[\s\S]*?value=\{allTracks\.length\}/);
  assert.match(recapModal, /<NumberFlow[\s\S]*?value=\{listenerCount\}/);
  assert.match(recapModal, /● PLAYED|PLAYED/);
  assert.match(recapModal, /QUEUED/);
  assert.match(recapModal, /#B53024/);

  // 4. Bidirectional rip-to-save physics, pointerId lock, 0-played guard, touch-action isolation & keyboard fallback
  assert.match(recapModal, /<ol[\s\S]*?touchAction:\s*'pan-y'/);
  assert.doesNotMatch(recapModal, /Dialog\.Backdrop[^>]*(touch-none|touchAction:\s*'none')/);
  assert.match(recapModal, /data-testid="receipt-tear-stub"[\s\S]*?touchAction:\s*'none'/);
  assert.match(recapModal, /activePointerIdRef/);
  assert.match(recapModal, /NO PLAYED TRACKS YET/);
  assert.match(recapModal, /navigator\.vibrate\(12\)/);
  assert.match(recapModal, /ArrowRight/);
  assert.match(recapModal, /ArrowLeft/);
  assert.match(recapModal, /aria-live="polite"/);
  assert.match(recapModal, /onSaveSetlist\(\[\.\.\.tracksToSave\], scope\)/);
  assert.match(roomPage, /scope === 'played' \? `\$\{baseTitle\} \(Played\)` : baseTitle/);
  assert.match(roomPage, /getCapturedListenedSeconds/);
});

test('PASS 7F.4: Locked NOCTURNE wordmark matches commit 037ac50 on desktop Header, LandingTopBar, and LandingFooter', () => {
  const wordmark = readFileSync('src/components/ui/NocturneWordmark.tsx', 'utf8');
  const globalsCss = readFileSync('src/styles/globals.css', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const topBar = readFileSync('src/components/home/LandingTopBar.tsx', 'utf8');
  const landingFooter = readFileSync('src/components/home/LandingFooter.tsx', 'utf8');

  assert.match(wordmark, /nocturne-wordmark-locked/);
  assert.match(wordmark, />[\s\n]*NOCTURNE[\s\n]*</);
  assert.match(globalsCss, /\.nocturne-wordmark-locked\s*\{[\s\S]*?'Syne',\s*sans-serif/);
  assert.match(globalsCss, /\.nocturne-wordmark-locked\s*\{[\s\S]*?font-weight:\s*800/);
  assert.match(globalsCss, /\.nocturne-wordmark-locked\s*\{[\s\S]*?letter-spacing:\s*-0\.03em/);
  assert.match(globalsCss, /\.nocturne-wordmark-locked\s*\{[\s\S]*?text-transform:\s*uppercase/);

  assert.match(header, /<NocturneWordmark\b/);
  assert.match(topBar, /<NocturneWordmark\b/);
  assert.match(landingFooter, /<NocturneWordmark\b/);

  assert.doesNotMatch(header, /font-serif[^>]*>\s*nocturne\s*</);
  assert.doesNotMatch(topBar, /font-serif[^>]*>\s*nocturne\s*</);
  assert.doesNotMatch(landingFooter, /font-serif[^>]*>\s*nocturne\s*</);
});

test('PASS 7G: Persistent preview audio, HeroTurntableDeck active-room mode, and single-room guard', () => {
  const app = readFileSync('src/pages/_app.tsx', 'utf8');
  const previewCtx = readFileSync('src/context/PreviewAudioContext.tsx', 'utf8');
  const previewHost = readFileSync('src/components/layout/PersistentPreviewHost.tsx', 'utf8');
  const miniPlayer = readFileSync('src/components/layout/MiniPlayer.tsx', 'utf8');
  const deck = readFileSync('src/components/ui/tactile/HeroTurntableDeck.tsx', 'utf8');
  const guardCtx = readFileSync('src/context/ActiveRoomGuardContext.tsx', 'utf8');
  const guardModal = readFileSync('src/components/lounge/ActiveRoomGuardModal.tsx', 'utf8');
  const landingHero = readFileSync('src/components/home/LandingHero.tsx', 'utf8');
  const topBar = readFileSync('src/components/home/LandingTopBar.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const spinning = readFileSync('src/components/home/SpinningRoomsList.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');

  // 1. Root-level PreviewAudioProvider + PersistentPreviewHost + ActiveRoomGuardProvider in _app.tsx
  assert.match(app, /<PreviewAudioProvider>/);
  assert.match(app, /<PersistentPreviewHost\s*\/>/);
  assert.match(app, /<ActiveRoomGuardProvider>/);
  assert.match(previewHost, /registerSlot/);
  assert.match(previewCtx, /if \(hasActiveRoom\)\s*\{\s*destroyPlayer\(\)/);

  // 2. Desktop / suppresses floating mini player and HeroTurntableDeck binds directly to room state
  assert.match(miniPlayer, /isHomePage \? 'md:hidden ' : ''/);
  assert.match(miniPlayer, /Return to room/);
  assert.match(miniPlayer, /Open deck/);
  assert.match(deck, /usePreviewAudio/);
  assert.match(deck, /isRoomMode/);
  assert.match(deck, /Return to room/);
  assert.match(deck, /<Maximize2/);
  assert.doesNotMatch(deck, /new window\.YT\.Player/);

  // 3. Single-room guard wired across entry points & direct /room/[otherId] navigation
  assert.match(guardCtx, /ActiveRoomGuardModal/);
  assert.match(guardModal, /Already in \{activeRoomTitle\}/);
  assert.match(guardModal, /Leave or close your current room before joining another/);
  assert.match(guardModal, /Leave room/);
  assert.match(guardModal, /End room/);
  assert.match(landingHero, /guardRoomAction/);
  assert.match(topBar, /guardRoomAction/);
  assert.match(header, /guardRoomAction/);
  assert.match(spinning, /guardRoomAction/);
  assert.match(roomsPage, /guardRoomAction/);
  assert.match(roomPage, /setBlockedTargetSlug\(id\)/);
  assert.match(roomPage, /<ActiveRoomGuardModal/);
});

test('PASS 7G.1: Directory track resolution shows Title, Artist instead of Waiting for first track', async () => {
  const {
    resolveDirectoryRoomTrack,
    formatTrackDisplayLine,
  } = await import('../src/lib/roomTrackDisplay.ts');
  const roomsApi = readFileSync('src/pages/api/rooms/index.ts', 'utf8');
  const spinning = readFileSync('src/components/home/SpinningRoomsList.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');

  // 1. Server API hydrates currentTrack from room_playback + tracks (read-only)
  assert.match(roomsApi, /from\('room_playback'\)/);
  assert.match(roomsApi, /from\('tracks'\)/);
  assert.match(roomsApi, /currentTrack:\s*\{/);

  // 2. Playing room with server-projected currentTrack resolves to "Title, Artist"
  const playingRoom = {
    id: 'room-1',
    slug: 'ishq-late-nights',
    title: 'Ishq & Late Nights',
    currentTrackId: 'trk-1',
    currentTrack: {
      id: 'trk-1',
      title: 'Maula Mere Maula',
      artist: 'Roop Kumar Rathod',
    },
  };
  assert.deepEqual(formatTrackDisplayLine(resolveDirectoryRoomTrack(playingRoom)), {
    text: 'Maula Mere Maula, Roop Kumar Rathod',
    isEmpty: false,
  });

  // 3. Active-room overlay wins immediately when returning from /room/[id]
  const staleRoom = { id: 'room-2', slug: 'midnight-chai', title: 'Midnight Chai', currentTrackId: '' };
  const liveTrack = { id: 'trk-live', title: 'Qaafirana', artist: 'Arijit Singh' };
  assert.deepEqual(
    formatTrackDisplayLine(resolveDirectoryRoomTrack(staleRoom, { id: 'room-2', slug: 'midnight-chai' }, liveTrack)),
    { text: 'Qaafirana, Arijit Singh', isEmpty: false }
  );

  // 4. Queued room missing currentTrack falls back to matching/first queue item
  const queuedRoom = {
    id: 'room-3',
    slug: 'study-desk',
    title: 'Study Desk',
    currentTrackId: '',
    queue: [{ id: 'q-1', title: 'Kun Faya Kun' }],
  };
  assert.deepEqual(formatTrackDisplayLine(resolveDirectoryRoomTrack(queuedRoom)), {
    text: 'Kun Faya Kun',
    isEmpty: false,
  });

  // 5. Truly empty room still shows "Waiting for first track"
  const emptyRoom = { id: 'room-4', slug: 'empty-room', title: 'Empty Room', currentTrackId: '' };
  assert.deepEqual(formatTrackDisplayLine(resolveDirectoryRoomTrack(emptyRoom)), {
    text: 'Waiting for first track',
    isEmpty: true,
  });

  // 6. Both / and /rooms consume shared helper with live LoungeContext overlay
  assert.match(spinning, /resolveDirectoryRoomTrack\(room,\s*currentRoom,\s*currentTrack\)/);
  assert.match(roomsPage, /getLiveRoomTrackLine\(room,\s*currentRoom,\s*currentTrack\)/);
});

test('PASS 7H: Mobile Add (SearchModal) supports Spotify/YouTube playlists via shared importer without hitting 100-char search limit', async () => {
  const { detectPlaylistUrl } = await import('../src/lib/playlistParser.ts');
  const searchModal = readFileSync('src/components/lounge/SearchModal.tsx', 'utf8');
  const playlistImport = readFileSync('src/lib/playlistImport.ts', 'utf8');

  // 1. Long Spotify playlist URL (including ?si= query params > 100 chars) is detected as Spotify playlist
  const longSpotifyUrl =
    'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=9f3a8c7e1b2d4f5a6c7e8d9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d';
  assert.ok(longSpotifyUrl.length > 100);
  const parsed = detectPlaylistUrl(longSpotifyUrl);
  assert.deepEqual(parsed, {
    provider: 'spotify',
    kind: 'playlist',
    displayProvider: 'Spotify',
    playlistId: '37i9dQZF1DXcBWIGoYBM5M',
  });

  // 2. SearchModal routes detected playlists to shared playlistImport helpers and bypasses /api/youtube/search
  assert.match(searchModal, /detectPlaylistUrl/);
  assert.match(searchModal, /fetchPlaylistPreview/);
  assert.match(searchModal, /runProgressivePlaylistImport/);
  assert.match(searchModal, /if \(!term \|\| detectedVideoId \|\| detectedPlaylist\)/);
  assert.match(searchModal, /if \(term\.length > 100\)/);
  assert.match(searchModal, /Import All/);
  assert.match(searchModal, /Import Track/);
  assert.match(searchModal, /Stop/);

  // 3. Shared importer hits the exact same playlist endpoints as QueueDock
  assert.match(playlistImport, /\/api\/playlists\/fetch/);
  assert.match(playlistImport, /\/api\/playlists\/resolve-batch/);
});

test('PASS 7I: Desktop top bars share Home surface token and stay above grain overlays across /, /rooms, and /room/[id]', () => {
  const topBar = readFileSync('src/components/home/LandingTopBar.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');

  // 1. All three desktop top bars reuse the exact same header class and kissa surface tokens
  for (const src of [topBar, header, roomPage]) {
    assert.match(src, /<header[^>]*nocturne-kissa-header/);
    assert.match(src, /var\(--kissa-canvas\)/);
    assert.match(src, /var\(--kissa-hairline\)/);
  }

  // 2. Desktop room header matches z-50 stacking of LandingTopBar and Header
  assert.match(roomPage, /<header className="nocturne-kissa-header[^"]*z-30 md:z-50"/);
  assert.match(topBar, /<header className="nocturne-kissa-header[^"]*z-50/);
  assert.match(header, /<header className="nocturne-kissa-header[^"]*z-50/);

  // 3. Elevated dark and light header surfaces in globals.css, with desktop grain below z-50 headers
  assert.match(css, /header\.nocturne-kissa-header\s*\{[\s\S]*?backdrop-filter:\s*blur\(14px\)/);
  assert.match(css, /html\.dark header\.nocturne-kissa-header[\s\S]*?rgba\(14,\s*12,\s*10,\s*0\.84\)/);
  assert.match(css, /html\.light header\.nocturne-kissa-header[\s\S]*?rgba\(235,\s*229,\s*217,\s*0\.86\)/);
  assert.match(css, /\.nocturne-grain\s*\{[\s\S]*?z-index:\s*35;/);
});

test('PASS 7J: Elevated top bar depth, locked NOCTURNE wordmark on /room/[id], and Enter a Room modal fixes', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');

  // 1. Elevated header surfaces & shadows (dark + light)
  assert.match(css, /header\.nocturne-kissa-header[\s\S]*?box-shadow:/);
  assert.match(css, /html\.dark header\.nocturne-kissa-header[\s\S]*?rgba\(255,\s*238,\s*214,\s*0\.13\)/);
  assert.match(css, /html\.light header\.nocturne-kissa-header[\s\S]*?rgba\(45,\s*36,\s*26,\s*0\.18\)/);

  // 2. Room header uses locked NocturneWordmark (no lowercase serif nocturne) + 3-tier hardware groups + Ticket icon
  assert.match(roomPage, /import\s+\{\s*NocturneWordmark\s*\}\s+from\s+'@\/components\/ui\/NocturneWordmark'/);
  assert.match(roomPage, /<NocturneWordmark\s*\/>/);
  assert.doesNotMatch(roomPage, /nocturne-back-link[^>]*>\s*nocturne\s*</);
  assert.match(roomPage, /nocturne-header-tray/);
  assert.match(roomPage, /nocturne-header-chip/);
  assert.match(roomPage, /nocturne-header-status-public/);
  assert.match(roomPage, /nocturne-header-leave/);
  assert.match(roomPage, /<Ticket\b/);

  // 3. CreateRoomModal autofill clipping, warm surface, Public toggle alignment, & copy polish
  assert.match(css, /\.nocturne-create-shell\s*\{[\s\S]*?background:\s*#F5F0E6;/);
  assert.match(css, /html\.dark \.nocturne-create-shell[\s\S]*?background:\s*#1A1714;/);
  assert.match(css, /\.nocturne-input-autofill:-webkit-autofill/);
  assert.match(createModal, /overflow-hidden rounded-\[12px\][\s\S]*?id="room-title-input"/);
  assert.match(createModal, /autoComplete="off"/);
  assert.match(createModal, /checked=\{isPublic\}/);
  assert.match(createModal, /onCheckedChange=\{\(checked\)\s*=>\s*setIsPublic\(checked\)\}/);
  assert.match(createModal, /placeholder="YouTube video link"/);
  assert.match(createModal, /\/\{slugPreview\}-xxxx/);

  // 4. Volume readout fits 100% cleanly without clipping
  assert.match(vinylStage, /w-10 whitespace-nowrap shrink-0 text-right/);
});

test('PASS 7K: Unified desktop fluid frame, symmetric /rooms crate, collapsed empty Spinning now, full-width /room/[id], and conditional MiniPlayer padding', () => {
  const topBar = readFileSync('src/components/home/LandingTopBar.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const footer = readFileSync('src/components/home/LandingFooter.tsx', 'utf8');
  const homePage = readFileSync('src/pages/index.tsx', 'utf8');
  const hero = readFileSync('src/components/home/LandingHero.tsx', 'utf8');
  const spinningList = readFileSync('src/components/home/SpinningRoomsList.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const sleeveCard = readFileSync('src/components/ui/tactile/VinylSleeveCard.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');

  // 1. Shared widened desktop container across /, /rooms, top bars, and footer
  for (const src of [topBar, header, footer, homePage, hero, spinningList, roomsPage]) {
    assert.match(src, /max-w-\[1480px\]/);
    assert.doesNotMatch(src, /max-w-\[1160px\]/);
  }
  assert.match(footer, /\bmt-auto\b/);

  // 2. Symmetric 3-column desktop Curated mixes grid + unified header + conditional Spinning now
  assert.match(roomsPage, /grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 xl:gap-x-10/);
  assert.doesNotMatch(roomsPage, /lg:grid-cols-4/);
  assert.match(roomsPage, /filteredRooms\.length > 0 &&/);
  assert.doesNotMatch(roomsPage, /No live rooms right now, launch a curated mix below or start your own/);
  assert.match(sleeveCard, /max-w-\[304px\] mb-2\.5/);
  assert.match(sleeveCard, /w-\[66%\]/);

  // 3. Conditional desktop MiniPlayer clearance on /rooms (no permanent dead pb-16)
  assert.match(roomsPage, /usePreviewAudio/);
  assert.match(roomsPage, /hasDesktopMiniPlayer \? 'pb-20' : 'pb-6'/);
  assert.doesNotMatch(roomsPage, /pt-8 sm:pt-12 pb-16/);

  // 4. Full-width desktop /room/[id] workspace + responsive right rail + wider stage player deck
  assert.match(roomPage, /w-full max-w-\[1920px\] mx-auto flex flex-col lg:flex-row/);
  assert.match(roomPage, /w-\[360px\] xl:w-\[390px\] 2xl:w-\[420px\]/);
  assert.match(vinylStage, /lg:max-w-\[1160px\] xl:max-w-\[1280px\]/);

  // 5. Pass 7J header depth rules remain intact
  assert.match(css, /header\.nocturne-kissa-header[\s\S]*?backdrop-filter:\s*blur\(14px\)/);
  assert.match(css, /html\.dark header\.nocturne-kissa-header[\s\S]*?rgba\(14,\s*12,\s*10,\s*0\.84\)/);
  assert.match(css, /html\.light header\.nocturne-kissa-header[\s\S]*?rgba\(235,\s*229,\s*217,\s*0\.86\)/);
});

test('PASS 7L: 3-plane surface tokens, vinyl rim lighting, ambient pools, and high-contrast room controls', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const sleeveCard = readFileSync('src/components/ui/tactile/VinylSleeveCard.tsx', 'utf8');
  const turntable = readFileSync('src/components/ui/tactile/HeroTurntableDeck.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');

  // 1. Three-plane surface tokens and reusable classes (no card backdrop-filter blur)
  for (const token of ['--kissa-plane-0', '--kissa-plane-1', '--kissa-plane-2', '--kissa-plane-2-top', '--kissa-ink-control']) {
    assert.ok(css.includes(token), `globals.css must define ${token}`);
  }
  assert.match(css, /\.nocturne-plane-tray\s*\{/);
  assert.match(css, /\.nocturne-plane-rail\s*\{/);
  const planeCardBlock = css.match(/\.nocturne-plane-card\s*\{[^}]*\}/)?.[0] || '';
  assert.ok(planeCardBlock.length > 0, '.nocturne-plane-card must exist');
  assert.doesNotMatch(planeCardBlock, /backdrop-filter/);
  assert.match(css, /\.nocturne-rooms-ambient\s*\{/);

  // 2. Vinyl disc rim highlight, satin sheen cones, and sleeve pocket shadow
  assert.match(css, /\.nocturne-vinyl-disc\s*\{[\s\S]*?rgba\(239,\s*236,\s*228,\s*0\.24\)/);
  assert.match(css, /\.vinyl-grooves\s*\{[\s\S]*?rgba\(239,\s*236,\s*228,\s*0\.20\)/);
  assert.doesNotMatch(sleeveCard, /nocturne-plane-card/);
  assert.match(sleeveCard, /linear-gradient\(90deg,\s*rgba\(0,0,0,0\.82\)/);
  assert.match(sleeveCard, /nocturne-vinyl-disc/);
  assert.doesNotMatch(sleeveCard, /md:light:/);

  // 3. Ambient pools & stepped surfaces on /, /rooms, and /room/[id] (zero overlay in video mode)
  assert.match(turntable, /rgba\(239,\s*236,\s*228,\s*0\.14\)/);
  assert.match(roomsPage, /nocturne-rooms-ambient/);
  assert.match(roomPage, /<aside className="nocturne-plane-rail/);
  assert.match(vinylStage, /!isFullscreen && !isVideoVisible && \([\s\S]*?rgba\(239,\s*236,\s*228,\s*0\.055\)/);

  // 4. High-contrast light/dark transport, empty state, composer, and chat footer controls
  assert.match(vinylStage, /text-\[#2C2620\] dark:text-\[#DFD9CE\][\s\S]*?-10s/);
  assert.match(vinylStage, /nocturne-plane-key[\s\S]*?track\.title/);
  assert.match(queueDock, /nocturne-plane-key[\s\S]*?Paste a YouTube link/);
  assert.match(socialDock, /text-\[#3D352D\] hover:text-\[#181512\] dark:text-\[#C8C2B9\]/);
  assert.match(socialDock, /lg:bg-\[#181512\] lg:text-\[#F3EFE6\] lg:dark:bg-\[#EFECE4\] lg:dark:text-\[#12100E\]/);
  assert.doesNotMatch(socialDock, /opacity-50 cursor-not-allowed/);
});

test('PASS 7M: Static noise PNG replaces feTurbulence, unified motion tokens, scoped layoutId pills, and vinyl compositor isolation', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const motionMod = readFileSync('src/lib/motion.ts', 'utf8');
  const app = readFileSync('src/pages/_app.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const topBar = readFileSync('src/components/home/LandingTopBar.tsx', 'utf8');
  const hero = readFileSync('src/components/home/LandingHero.tsx', 'utf8');
  const turntable = readFileSync('src/components/ui/tactile/HeroTurntableDeck.tsx', 'utf8');
  const spinningList = readFileSync('src/components/home/SpinningRoomsList.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const createModal = readFileSync('src/components/lounge/CreateRoomModal.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');

  // 1. Live feTurbulence eliminated from grain classes and replaced by static PNG texture at z-index 35
  assert.doesNotMatch(css, /feTurbulence/);
  assert.ok(existsSync('public/textures/nocturne-grain.png'), 'public/textures/nocturne-grain.png must exist');
  assert.match(css, /\.nocturne-grain\s*\{[\s\S]*?url\('\/textures\/nocturne-grain\.png'\)[\s\S]*?background-repeat:\s*repeat;/);
  assert.match(css, /\.nocturne-film-grain\s*\{[\s\S]*?url\('\/textures\/nocturne-grain\.png'\)[\s\S]*?background-repeat:\s*repeat;/);
  assert.match(css, /\.nocturne-grain\s*\{[\s\S]*?z-index:\s*35;/);

  // 2. Shared motion tokens & CSS variables + root MotionConfig
  for (const symbol of ['NOCTURNE_EASE', 'NOCTURNE_SPRING_TAB', 'NOCTURNE_SPRING_TACTILE', 'NOCTURNE_VIEWPORT']) {
    assert.ok(motionMod.includes(symbol), `src/lib/motion.ts must export ${symbol}`);
  }
  assert.match(css, /--nocturne-ease:\s*cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/);
  assert.match(app, /<MotionConfig\s+reducedMotion="user">/);

  // 3. Scoped LayoutGroup + layoutId sliding indicators (zero cross-route collision)
  assert.match(header, /<LayoutGroup id="kissa-header-nav">/);
  assert.match(header, /layoutId="kissa-header-active-tab"/);
  assert.match(topBar, /<LayoutGroup id="landing-topbar">/);
  assert.match(roomsPage, /<LayoutGroup id="rooms-mood-filter">/);
  assert.match(roomsPage, /layoutId="rooms-mood-active-pill"/);
  assert.match(createModal, /<LayoutGroup id="create-room-modal">/);
  assert.match(createModal, /layoutId="create-modal-tab-pill"/);
  assert.match(createModal, /<LayoutGroup id="create-room-modal-mood">/);
  assert.match(createModal, /layoutId="create-modal-mood-pill"/);
  assert.match(vinylStage, /<LayoutGroup id="vinyl-stage-mode">/);

  // 4. GPU-only mount/viewport reveals + vinyl compositor layer isolation + transition-all cleanup
  assert.match(hero, /initial=\{\{\s*opacity:\s*0,\s*y:\s*12\s*\}\}/);
  assert.match(spinningList, /whileInView=\{\{\s*opacity:\s*1,\s*y:\s*0\s*\}\}/);
  assert.match(roomsPage, /layout="position"/);
  assert.match(turntable, /backfaceVisibility:\s*'hidden'/);
  assert.match(vinylStage, /backfaceVisibility:\s*'hidden'/);
  assert.doesNotMatch(vinylStage, /transition-all/);
});

test('PASS 7N: Dual-theme NOCTURNE spider & partial gossamer silk overlay on desktop homepage', () => {
  const spider = readFileSync('src/components/home/NocturneSpider.tsx', 'utf8');
  const topBar = readFileSync('src/components/home/LandingTopBar.tsx', 'utf8');
  const homePage = readFileSync('src/pages/index.tsx', 'utf8');
  const motionMod = readFileSync('src/lib/motion.ts', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const wordmark = readFileSync('src/components/ui/NocturneWordmark.tsx', 'utf8');

  // 1. Wordmark stays locked and untouched; silk/spider mounted externally with hidden md:block + pointer-events-none
  assert.match(wordmark, /nocturne-wordmark-locked/);
  assert.doesNotMatch(wordmark, /NocturneSpider|NocturneWordmarkSilk/);
  assert.match(topBar, /<NocturneWordmarkSilk visible=\{Boolean\(spiderAssetSrc\)\}/);
  assert.match(topBar, /<NocturneHangingSpider assetSrc=\{spiderAssetSrc\}/);
  assert.match(spider, /hidden md:block pointer-events-none/);

  // 2. Single dual-theme raster asset with zero invert / hue-rotate / dark src swap / SVG spider fallback
  assert.doesNotMatch(spider, /invert\(|hue-rotate\(|brightness\(|contrast\(|dark:src|\bfilter:/);
  assert.match(spider, /<img[\s\S]*?src=\{assetSrc\}/);
  assert.match(spider, /onError=\{\(\) => setFailedSrc\(assetSrc\)\}/);
  assert.ok(existsSync('public/assets/README.md'), 'public/assets/README.md drop-in guide must exist');

  // 3. GPU-only silk physics via NOCTURNE_SPRING_SILK + reduced motion + clean centering wrapper
  assert.match(motionMod, /NOCTURNE_SPRING_SILK/);
  assert.match(spider, /useScroll/);
  assert.match(spider, /useSpring/);
  assert.match(spider, /useReducedMotion/);
  assert.match(spider, /scaleY:/);
  assert.doesNotMatch(spider, /animate=\{\{[^}]*\b(height|top)\b/);
  assert.match(css, /@keyframes nocturne-spider-sway/);
  assert.match(css, /--kissa-silk-main:/);

  // 4. Zero-404 static asset detection in index.tsx getStaticProps
  assert.match(homePage, /export const getStaticProps/);
  assert.match(homePage, /nocturne-spider\.webp/);
  assert.match(homePage, /nocturne-spider\.png/);
});

test('PASS 7O: Pure CSS dual-track crate marquee & 3 artifact-driven showcase bands on /', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const marquee = readFileSync('src/components/home/CrateMarqueeStrip.tsx', 'utf8');
  const bands = readFileSync('src/components/home/LandingShowcaseBands.tsx', 'utf8');
  const homePage = readFileSync('src/pages/index.tsx', 'utf8');

  // 1. Pure CSS marquee keyframes, duplicate aria-hidden track, hover pause, reduced-motion fallback
  assert.match(css, /@keyframes nocturne-marquee[\s\S]*?translate3d\(-50%,\s*0,\s*0\)/);
  assert.match(css, /\.nocturne-marquee-shell:hover \.nocturne-marquee-track[\s\S]*?animation-play-state:\s*paused/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.nocturne-marquee-track/);
  assert.match(marquee, /aria-hidden="true"[\s\S]*?nocturne-marquee-duplicate/);
  assert.match(marquee, /PROPERTY_ITEMS/);
  assert.match(marquee, /USE_CASE_ITEMS/);
  assert.doesNotMatch(marquee, /requestAnimationFrame\(|setInterval\(|setTimeout\(/);

  // 2. 3 real-feature artifact bands using shared motion tokens, scoped demo LayoutGroup, zero iframes
  assert.match(bands, /One room, heard at the same second/);
  assert.match(bands, /Paste once and queue the whole night/);
  assert.match(bands, /Share a room pass, keep the receipt/);
  assert.match(bands, /NOCTURNE_VIEWPORT/);
  assert.match(bands, /NOCTURNE_EASE/);
  assert.match(bands, /<LayoutGroup id="landing-demo-mode">/);
  assert.match(bands, /layoutId="landing-demo-mode"/);
  assert.doesNotMatch(bands, /<iframe|PersistentMediaHost/);
  assert.match(homePage, /<CrateMarqueeStrip\s*\/>/);
  assert.match(homePage, /<LandingShowcaseBands/);

  // 3. Zero transition-all and zero banned AI-slop punctuation in new Phase 5 components
  for (const src of [marquee, bands]) {
    assert.doesNotMatch(src, /transition-all/);
    assert.doesNotMatch(src, /[—–→·•]/);
  }
});

test('PASS 7P: Uppercase NOCTURNE titles, refreshed SSR metadata, micro-copy cleanup, and Band 3 Pass mood parity', () => {
  const app = readFileSync('src/pages/_app.tsx', 'utf8');
  const doc = readFileSync('src/pages/_document.tsx', 'utf8');
  const home = readFileSync('src/pages/index.tsx', 'utf8');
  const rooms = readFileSync('src/pages/rooms.tsx', 'utf8');
  const artwork = readFileSync('src/pages/artwork.tsx', 'utf8');
  const specimen = readFileSync('src/pages/specimen.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const socialDock = readFileSync('src/components/lounge/SocialDock.tsx', 'utf8');
  const bands = readFileSync('src/components/home/LandingShowcaseBands.tsx', 'utf8');
  const spinningList = readFileSync('src/components/home/SpinningRoomsList.tsx', 'utf8');

  // 1. Consistent uppercase NOCTURNE titles & refreshed Jazz Kissa descriptions
  assert.match(home, /NOCTURNE \| Listen to the same song, at the same second/);
  assert.doesNotMatch(home, /nocturne \| Listen/);
  assert.match(rooms, /<title>Listening rooms \| NOCTURNE<\/title>/);
  assert.doesNotMatch(rooms, /Listening rooms \| nocturne/);
  assert.match(artwork, /<title>Artwork prototypes \| NOCTURNE<\/title>/);
  assert.match(specimen, /<title>Typography specimen \| NOCTURNE<\/title>/);
  for (const src of [app, doc, home, rooms]) {
    assert.match(src, /property="og:site_name" content="NOCTURNE"/);
  }
  assert.match(home, /YouTube and Spotify playlist imports/);
  assert.doesNotMatch(app, /Independent electronic music culture-inspired/);

  // 2. Micro-copy & single empty headline on VinylStage
  assert.match(rooms, /placeholder="Search rooms or paste a code"/);
  assert.doesNotMatch(rooms, /Search rooms or paste a code\.\.\./);
  assert.match(socialDock, /placeholder="Say something"/);
  assert.doesNotMatch(socialDock, /Say something\.\.\./);
  assert.match(vinylStage, /const deckDisplayTitle = currentTrack\?\.title \|\| 'No track loaded';/);

  // 3. Band 3 Pass mood derives from STARTER_TAPES[1] + active room row shows Return
  assert.match(bands, /const RECEIPT_TAPE = STARTER_TAPES\[1\];/);
  assert.match(bands, /\{RECEIPT_TAPE\.mood\}/);
  assert.match(spinningList, /\? 'Return'\s*:\s*'Join'/);
});

test('PASS 7Q: Visible NOCTURNE web, unbroken silk dragline origin, hi-fi deck chassis, strobe platter, and glossy vinyl', () => {
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const spider = readFileSync('src/components/home/NocturneSpider.tsx', 'utf8');
  const turntable = readFileSync('src/components/ui/tactile/HeroTurntableDeck.tsx', 'utf8');
  const hero = readFileSync('src/components/home/LandingHero.tsx', 'utf8');
  const wordmark = readFileSync('src/components/ui/NocturneWordmark.tsx', 'utf8');

  // 1. Raised visible silk tokens & unbroken dragline originating at web knot inside wordmark container
  assert.match(css, /--kissa-silk-main:\s*rgba\(239,\s*236,\s*228,\s*0\.56\)/);
  assert.match(css, /--kissa-silk-sub:\s*rgba\(239,\s*236,\s*228,\s*0\.36\)/);
  assert.match(css, /--kissa-silk-glint:\s*rgba\(248,\s*245,\s*238,\s*0\.85\)/);
  assert.match(spider, /ANCHOR_LEFT_PX\s*=\s*14/);
  assert.match(spider, /ANCHOR_TOP_PX\s*=\s*24/);
  assert.match(spider, /backgroundColor:\s*'var\(--kissa-silk-main\)'/);
  assert.doesNotMatch(spider, /top-full/);
  assert.doesNotMatch(spider, /invert\(|hue-rotate\(|brightness\(|contrast\(|dark:src|\bfilter:/);
  assert.match(wordmark, /nocturne-wordmark-locked/);

  // 2. Stacked hi-fi deck chassis, strobe platter rim, shaded S-tonearm + cast shadow, and full-width faceplate
  assert.match(css, /\.nocturne-deck-chassis\s*\{/);
  assert.match(css, /\.nocturne-platter-strobe\s*\{/);
  assert.match(turntable, /nocturne-deck-chassis/);
  assert.match(turntable, /STROBE_ROWS/);
  assert.match(turntable, /kissa-arm-metal/);
  assert.match(turntable, /Soft cast shadow offset down-right/);
  assert.match(turntable, /displayThumb/);
  assert.doesNotMatch(css, /feTurbulence/);

  // 3. Clean hero placeholder copy (no trailing ellipsis)
  assert.match(hero, /placeholder="Name a room or paste a code"/);
  assert.doesNotMatch(hero, /placeholder="Name a room or paste a code\.\.\."/);
});

test('PASS 7R: Unified HeroTurntableDeck anodized faceplate, dual-row opposing marquee, 6 local 1:1 covers, and open /rooms crate', async () => {
  const { STARTER_TAPES } = await import('../src/data/starterTapes.ts');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const turntable = readFileSync('src/components/ui/tactile/HeroTurntableDeck.tsx', 'utf8');
  const marquee = readFileSync('src/components/home/CrateMarqueeStrip.tsx', 'utf8');
  const bands = readFileSync('src/components/home/LandingShowcaseBands.tsx', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const sleeveCard = readFileSync('src/components/ui/tactile/VinylSleeveCard.tsx', 'utf8');
  const spider = readFileSync('src/components/home/NocturneSpider.tsx', 'utf8');
  const wordmark = readFileSync('src/components/ui/NocturneWordmark.tsx', 'utf8');

  // 1. Unified dark/light anodized HeroTurntableDeck faceplate (no broken Tailwind /82 putty leak) + tonearm rest alignment
  assert.doesNotMatch(turntable, /dark:bg-\[#12100E\]\/82|bg-\[#E3DBCC\]\/55/);
  assert.match(turntable, /nocturne-deck-seam/);
  assert.match(turntable, /nocturne-deck-faceplate/);
  assert.match(turntable, /nocturne-deck-keycap/);
  assert.match(turntable, /dark:text-\[#B5AEA3\]/);
  assert.match(turntable, /dark:text-\[#C8C2B9\]/);
  assert.match(turntable, /CRADLE_X\.toFixed\(2\)/);
  assert.match(css, /\.nocturne-deck-faceplate\s*\{[\s\S]*?#13100E/);
  assert.match(css, /html\.light \.nocturne-deck-faceplate[\s\S]*?#DED6C6/);
  assert.match(css, /\.nocturne-hw-btn-primary\s*\{[\s\S]*?#E3DCD0/);

  // 2. Dual-row opposing editorial marquee (properties left, use cases right, zero mix titles) + tighter Band 1 top spacing
  assert.match(css, /@keyframes nocturne-marquee-reverse/);
  assert.match(css, /\.nocturne-marquee-track-reverse/);
  assert.match(marquee, /Exact second sync/);
  assert.match(marquee, /LONG-DISTANCE NIGHTS/);
  assert.match(marquee, /nocturne-marquee-track-reverse/);
  assert.doesNotMatch(marquee, /STARTER_TAPES|Raat Bhar Padhai|Udd Gaye|[—–→·•]/);
  assert.match(bands, /pt-10 pb-14 lg:pt-12 lg:pb-16/);

  // 3. All 6 local 1:1 sleeve covers exist on disk and are wired in starterTapes.ts; track thumbnails stay on YouTube
  const expectedCovers = [
    'mix-ishq-late-nights.jpg',
    'mix-toote-dil-rain.jpg',
    'mix-desi-house-party.jpg',
    'mix-raat-bhar-padhai.jpg',
    'mix-2000s-bollywood-gold.jpg',
    'mix-midnight-english-hits.jpg',
  ];
  for (let i = 0; i < expectedCovers.length; i++) {
    assert.ok(existsSync(`public/artwork/${expectedCovers[i]}`), `missing public/artwork/${expectedCovers[i]}`);
    assert.equal(STARTER_TAPES[i].coverImage, `/artwork/${expectedCovers[i]}`);
    assert.match(STARTER_TAPES[i].tracks[0].thumbnailUrl, /^https:\/\/i\.ytimg\.com\/vi\//);
  }

  // 4. Open borderless /rooms crate, conditional Spinning now, underline mood tabs, and locked assets intact
  assert.match(roomsPage, /filteredRooms\.length > 0 &&/);
  assert.doesNotMatch(roomsPage, /No live rooms right now, launch a curated mix below or start your own/);
  assert.match(roomsPage, /layoutId="rooms-mood-active-pill"[\s\S]*?-bottom-px h-\[2px\] bg-\[#E55343\]/);
  assert.doesNotMatch(sleeveCard, /nocturne-plane-card/);
  assert.match(sleeveCard, /aria-hidden="true"[\s\S]*?opacity-100 scale-100/);
  assert.match(wordmark, /nocturne-wordmark-locked/);
  assert.doesNotMatch(spider, /invert\(|hue-rotate\(|brightness\(|contrast\(|dark:src|\bfilter:/);
});

test('PASS 7T: SSR-safe tactile hydration, spider/h1 clearance, and unmasked desktop /rooms mood tabs', () => {
  const magnetic = readFileSync('src/components/ui/tactile/Magnetic.tsx', 'utf8');
  const elastic = readFileSync('src/components/ui/tactile/ElasticLine.tsx', 'utf8');
  const spider = readFileSync('src/components/home/NocturneSpider.tsx', 'utf8');
  const hero = readFileSync('src/components/home/LandingHero.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');

  // 1. Magnetic & ElasticLine start false on SSR and sync pointer capability in useEffect
  assert.match(magnetic, /useState\(false\)/);
  assert.match(magnetic, /useEffect\(\(\) => \{/);
  assert.match(elastic, /useState\(false\)/);
  assert.match(elastic, /useEffect\(\(\) => \{/);

  // 2. Spider hangs cleanly above h1 on desktop while keeping Pass 7Q anchor knot intact
  assert.match(spider, /ANCHOR_LEFT_PX\s*=\s*14/);
  assert.match(spider, /ANCHOR_TOP_PX\s*=\s*24/);
  assert.match(spider, /REST_DROP_PX\s*=\s*42/);
  assert.match(hero, /lg:self-end lg:pb-5/);

  // 3. Desktop /rooms mood tabs disable horizontal fade mask so English stays crisp
  assert.match(css, /@media \(min-width: 768px\)\s*\{\s*\.nocturne-scroll-fade\s*\{\s*-webkit-mask-image:\s*none;\s*mask-image:\s*none;\s*\}\s*\}/);
});

test('PASS 7U: Persistent NOCTURNE web and choreographed reel-up, perch, rappel, and tuck spider transitions', () => {
  const spider = readFileSync('src/components/home/NocturneSpider.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');
  const roomPage = readFileSync('src/pages/room/[id].tsx', 'utf8');
  const motionMod = readFileSync('src/lib/motion.ts', 'utf8');
  const wordmark = readFileSync('src/components/ui/NocturneWordmark.tsx', 'utf8');

  // 1. New silk choreography tokens exist in motion.ts without dropping prior exports
  assert.match(motionMod, /NOCTURNE_SPRING_SILK/);
  assert.match(motionMod, /NOCTURNE_EASE_SILK_REEL/);
  assert.match(motionMod, /NOCTURNE_EASE_SILK_RAPPEL/);
  assert.match(motionMod, /NOCTURNE_DURATION_SILK_REEL/);
  assert.match(motionMod, /NOCTURNE_DURATION_SILK_RAPPEL/);
  assert.match(motionMod, /NOCTURNE_DURATION_SILK_TUCK/);

  // 2. Header mounts persistent silk and spider externally around locked wordmark
  assert.match(wordmark, /nocturne-wordmark-locked/);
  assert.doesNotMatch(wordmark, /NocturneSpider|NocturneWordmarkSilk/);
  assert.match(header, /const spiderMode:\s*SpiderMode\s*=\s*isRoomsActive\s*\?\s*'perched'\s*:\s*'web-only';/);
  assert.match(header, /<NocturneWordmarkSilk visible \/>/);
  assert.match(header, /<NocturneHangingSpider[\s\S]*?assetSrc=\{DEFAULT_SPIDER_ASSET_SRC\}[\s\S]*?mode=\{spiderMode\}/);
  assert.match(roomPage, /<NocturneWordmarkSilk visible \/>/);
  assert.match(roomPage, /<NocturneHangingSpider[\s\S]*?assetSrc=\{DEFAULT_SPIDER_ASSET_SRC\}[\s\S]*?mode="web-only"/);

  // 3. GPU-only live pose capture, StrictMode-safe snapshot, dew-knot glint, and zero color filters
  assert.match(spider, /router\.events\.on\('routeChangeStart'/);
  assert.match(spider, /initialPrevRef/);
  assert.match(spider, /useTransform\(dropY,\s*\(val\)\s*=>\s*Math\.max\(0,\s*val \/ MAX_DROP_PX\)\)/);
  assert.match(spider, /emitKnotPulse/);
  assert.doesNotMatch(spider, /invert\(|hue-rotate\(|brightness\(|contrast\(|dark:src|\bfilter:|transition-all/);
  assert.doesNotMatch(spider, /animate=\{\{[^}]*\b(height|top|left|margin)\b/);
});

test('PASS 7V: Floating draggable velocity-snapping MiniPlayer with 5 dock anchors, ghost zone, and dual-theme anodized chassis', () => {
  const mini = readFileSync('src/components/layout/MiniPlayer.tsx', 'utf8');
  const motionMod = readFileSync('src/lib/motion.ts', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');

  // 1. Float physics tokens in motion.ts without removing existing exports
  assert.match(motionMod, /NOCTURNE_SPRING_FLOAT_SNAP/);
  assert.match(motionMod, /NOCTURNE_SPRING_FLOAT_LIFT/);
  assert.match(motionMod, /NOCTURNE_SPRING_FLOAT_TILT/);
  assert.match(motionMod, /NOCTURNE_FLOAT_TILT_MAX_DEG/);

  // 2. GPU-only MotionValues, safe localStorage inside useEffect, 5 dock anchors, threshold, Escape cancel, reduced motion
  assert.match(mini, /useMotionValue/);
  assert.match(mini, /useReducedMotion/);
  assert.match(mini, /localStorage\.getItem\(DOCK_STORAGE_KEY\)/);
  assert.match(mini, /DRAG_THRESHOLD_PX\s*=\s*5/);
  assert.match(mini, /'bottom-center'[\s\S]*?'bottom-right'[\s\S]*?'bottom-left'[\s\S]*?'top-right'[\s\S]*?'top-left'/);
  assert.match(mini, /button, a, input, \[role="slider"\], \[data-no-drag="true"\]/);
  assert.match(mini, /nocturne-mini-ghost/);
  assert.match(mini, /e\.key === 'Escape'/);
  assert.match(mini, /aria-label="Move mini player"/);
  assert.match(mini, /isDragging \? 'z-\[45\]' : 'z-40'/);
  assert.match(mini, /fixed bottom-\[calc\(4\.5rem\+env\(safe-area-inset-bottom\)\)\] md:bottom-4 inset-x-3 md:left-auto md:right-5 md:w-96/);
  assert.doesNotMatch(mini, /transition-all|[—–→·•]/);

  // 3. Dual-theme anodized CSS rules in globals.css scoped to desktop >= 768px
  assert.match(css, /\.nocturne-mini-chassis\s*\{/);
  assert.match(css, /\.nocturne-mini-chassis\[data-dragging='true'\]\s*\{/);
  assert.match(css, /\.nocturne-mini-ghost\s*\{/);
  assert.match(css, /\.nocturne-mini-keycap\s*\{/);
  assert.doesNotMatch(css, /feTurbulence/);
});

test('PASS 7W: Hardened 5 signature animations (theme ink-drop, keycap detent, rooms reflow, receipt feed, ambient backdrop)', () => {
  const motionMod = readFileSync('src/lib/motion.ts', 'utf8');
  const themeTx = readFileSync('src/lib/themeTransition.ts', 'utf8');
  const paletteMod = readFileSync('src/lib/artworkPalette.ts', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const roomsPage = readFileSync('src/pages/rooms.tsx', 'utf8');
  const bands = readFileSync('src/components/home/LandingShowcaseBands.tsx', 'utf8');
  const vinylStage = readFileSync('src/components/lounge/VinylStage.tsx', 'utf8');
  const queueDock = readFileSync('src/components/lounge/QueueDock.tsx', 'utf8');
  const topBar = readFileSync('src/components/home/LandingTopBar.tsx', 'utf8');
  const header = readFileSync('src/components/layout/Header.tsx', 'utf8');

  // 1. Motion tokens exported cleanly
  assert.match(motionMod, /NOCTURNE_DURATION_THEME_REVEAL\s*=\s*460/);
  assert.match(motionMod, /NOCTURNE_EASE_THEME_REVEAL/);
  assert.match(motionMod, /NOCTURNE_EASE_KEYCAP_DOWN/);
  assert.match(motionMod, /NOCTURNE_EASE_KEYCAP_UP/);
  assert.match(motionMod, /NOCTURNE_EASE_RECEIPT_FEED/);
  assert.match(motionMod, /NOCTURNE_SPRING_REFLOW/);
  assert.match(motionMod, /NOCTURNE_DURATION_AMBIENT_SHIFT\s*=\s*1\.6/);

  // 2. Circular ink-drop theme reveal hardened
  assert.match(themeTx, /startViewTransition/);
  assert.match(themeTx, /flushSync/);
  assert.match(themeTx, /skipTransition/);
  assert.match(themeTx, /data-theme-vt/);
  assert.match(themeTx, /prefers-reduced-motion:\s*reduce/);
  assert.match(themeTx, /\+\s*2;/);
  assert.match(themeTx, /rect\.left \+ rect\.width \/ 2/);
  assert.match(css, /html\[data-theme-vt='active'\]/);
  assert.match(css, /transition-property:\s*none\s*!important/);
  assert.match(css, /mix-blend-mode:\s*normal/);
  assert.match(topBar, /nocturne-theme-icon-swap/);
  assert.match(header, /nocturne-theme-icon-swap/);

  // 3. Asymmetric mechanical keycap detent (zero transition-all, wide vs square scales, disabled + reduced-motion guards)
  assert.match(css, /\.nocturne-keycap-detent\s*\{/);
  assert.match(css, /translateY\(1\.25px\) scale\(0\.968\)/);
  assert.match(css, /translateY\(1\.25px\) scale\(0\.986\)/);
  assert.match(css, /transition-duration:\s*160ms/);
  assert.match(css, /transition-duration:\s*60ms/);
  assert.match(css, /::after[\s\S]*?rgba\(217,\s*79,\s*58,\s*0\.42\)/);
  assert.match(vinylStage, /nocturne-keycap-detent/);
  assert.match(queueDock, /nocturne-keycap-detent-wide/);

  // 4. /rooms smooth popLayout reflow & scrollbar-gutter stability
  assert.match(css, /scrollbar-gutter:\s*stable/);
  assert.match(roomsPage, /relative overflow-x-clip grid/);
  assert.match(roomsPage, /<AnimatePresence mode="popLayout" initial=\{false\}>/);
  assert.match(roomsPage, /layout="position"/);
  assert.match(roomsPage, /NOCTURNE_SPRING_REFLOW/);
  assert.match(roomsPage, /zIndex:\s*0,\s*pointerEvents:\s*'none'/);

  // 5. Thermal printer receipt feed (slot lip, negative-bleed clipPath, separate hover lift, reduced motion)
  assert.match(css, /\.nocturne-receipt-slot-lip\s*\{/);
  assert.match(css, /\.nocturne-receipt-curl-sheen\s*\{/);
  assert.match(bands, /nocturne-receipt-slot-lip/);
  assert.match(bands, /useInView\(receiptColumnRef/);
  assert.match(bands, /inset\(0px -36px 100% -36px\)/);
  assert.match(bands, /inset\(0px -36px -36px -36px\)/);
  assert.match(bands, /whileHover=\{shouldReduceMotion \? undefined : \{ y: -4 \}\}/);

  // 6. Artwork-reactive ambient backdrop (HSL clamps, 12-sector bucketing, CORS allowlist, double-buffered zero-blur A/B)
  assert.match(paletteMod, /SECTOR_COUNT\s*=\s*12/);
  assert.match(paletteMod, /CACHE_MAX_ENTRIES\s*=\s*100/);
  assert.match(paletteMod, /MIN_SECONDARY_DISTANCE\s*=\s*45/);
  assert.match(paletteMod, /https:\/\/i\.ytimg\.com/);
  assert.match(paletteMod, /clamp\(primarySat \* 100, 22, 42\)/);
  assert.match(paletteMod, /clamp\(primaryLight \* 100, 32, 46\)/);
  assert.match(vinylStage, /getArtworkPalette/);
  assert.match(vinylStage, /requestIdRef/);
  assert.match(vinylStage, /NOCTURNE_DURATION_AMBIENT_SHIFT/);
  assert.match(vinylStage, /buildAmbientOrbGradient/);
  assert.doesNotMatch(vinylStage, /blur-3xl|blur-\[80px\]|blur-\[72px\]/);
});

test('PASS 7X: LandingFooter displays dynamic current year with visibility sync and hydration guard', () => {
  const footer = readFileSync('src/components/home/LandingFooter.tsx', 'utf8');

  assert.doesNotMatch(footer, /©\s*20\d{2}/);
  assert.match(footer, /new Date\(\)\.getFullYear\(\)/);
  assert.match(footer, /addEventListener\('visibilitychange',\s*syncYear\)/);
  assert.match(footer, /removeEventListener\('visibilitychange',\s*syncYear\)/);
  assert.match(footer, /<span suppressHydrationWarning>\{year\}<\/span>/);
  assert.doesNotMatch(footer, /[—–→·•]/);
});

test('PASS 8A: Real-spec SL-1200 HeroTurntableDeck with zero-friction animations and dual-theme hardware polish', () => {
  const deck = readFileSync('src/components/ui/tactile/HeroTurntableDeck.tsx', 'utf8');
  const css = readFileSync('src/styles/globals.css', 'utf8');
  const motionMod = readFileSync('src/lib/motion.ts', 'utf8');

  // 1. Hygiene: zero feTurbulence, zero transition-all, zero banned punctuation
  assert.doesNotMatch(deck, /feTurbulence|transition-all|[—–→·•]/);
  assert.doesNotMatch(css, /feTurbulence/);
  assert.match(motionMod, /NOCTURNE_SPRING_TONEARM/);
  assert.match(motionMod, /NOCTURNE_SPRING_VINYL_SWAP/);

  // 2. Real SL-1200 + 12-inch LP ratios & locked SVG coordinate space
  assert.match(deck, /0\.918 \* R_PLATTER/);
  assert.match(deck, /0\.880 \* R_PLATTER/);
  assert.match(deck, /0\.363 \* R_PLATTER/);
  assert.match(deck, /0\.301 \* R_PLATTER/);
  assert.match(deck, /0\.208 \* R_PLATTER/);
  assert.match(deck, /1\.295 \* R_PLATTER/);
  assert.match(deck, /1\.386 \* R_PLATTER/);
  assert.match(deck, /HEADSHELL_OFFSET_DEG = 22/);

  // 3. Hardware sub-assemblies: 4-row strobe, slanted turret, dead-wax, pressing ring, dynamic mood, cueing lever, 4-color leads, static pitch fader
  assert.match(deck, /STROBE_ROWS/);
  assert.match(deck, /STROBE_WEDGE_PATH/);
  assert.match(deck, /NCT-001 A/);
  assert.match(deck, /STEREO MASTER/);
  assert.match(deck, /R_PRESSING_RING/);
  assert.match(deck, /getMoodAccentColor/);
  assert.match(deck, /NOCTURNE PRESSING  STEREO  33 1\/3 RPM/);
  assert.match(deck, /SIDE A  SYNCED MASTER/);
  assert.match(deck, /MK-I DIRECT DRIVE/);
  assert.match(deck, /QUARTZ LOCK/);
  assert.match(deck, /NO\. 0417/);
  assert.match(deck, /Purely decorative static cueing lift lever \(pointer-events-none, no click handler\)/);
  assert.match(deck, /#F0EDE6/);
  assert.match(deck, /#4D84B8/);
  assert.match(deck, /#C94B3B/);
  assert.match(deck, /#4FA368/);
  assert.match(deck, /PITCH %/);
  assert.match(deck, /Set platter visual speed to \$\{rpm\} RPM/);

  // 4. Friction-free animations & stationary bowtie isolation
  assert.match(deck, /nocturne-vinyl-bowtie/);
  assert.match(css, /\.nocturne-vinyl-bowtie[\s\S]*?--deck-mx/);
  assert.match(deck, /setProperty\('--deck-mx'/);
  assert.match(deck, /setProperty\('--deck-my'/);
  assert.match(deck, /useReducedMotion\(\)/);
  assert.match(deck, /animate\(armAngleRef\.current, armTargetDeg/);
  assert.match(deck, /rotate\(\$\{latest\.toFixed\(3\)\} \$\{PIVOT_X\.toFixed\(2\)\} \$\{PIVOT_Y\.toFixed\(2\)\}\)/);
  assert.match(deck, /nocturne-strobe-active/);
  assert.match(deck, /recoilPhase/);
  assert.match(deck, /METER_SEGMENTS/);
  assert.match(deck, /meterPeakRefs/);
  assert.match(deck, /NOCTURNE_SPRING_VINYL_SWAP/);
  assert.match(deck, /handleScrubPointerMove/);
  assert.match(deck, /nocturne-deck-readout-well/);
  assert.match(deck, /nocturne-deck-scrub-rail/);
  assert.match(deck, /nocturne-deck-meter-well/);
  assert.match(css, /\.nocturne-turntable-lp\s*\{/);
  assert.match(css, /@keyframes nocturne-strobe-warmup/);
});
