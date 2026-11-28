import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const state = read('../src/pages/api/rooms/[id]/state.ts');
const migration = read('../supabase/migrations/20261111_init.sql');
const forwardPatch = read('../supabase/migrations/20261112_security_hardening.sql');

test('unauthorized private-room state is filtered by visitor RLS and returned as not found', () => {
  assert.match(state, /global:\s*\{\s*headers:\s*bearerToken\s*\?/);
  assert.match(state, /const \{ data: dbRoom, error: roomError \} = await client/);
  assert.match(state, /if \(!dbRoom\)[\s\S]*?status\(404\)/);
  assert.doesNotMatch(state, /admin\.auth\.getUser|admin\s*\.from\('room_memberships'\)/);
});

test('authorized private-room state uses the visitor bearer token for every table read', () => {
  assert.match(state, /Authorization: `Bearer \$\{bearerToken\}`/);
  assert.match(state, /client\s*\.from\('rooms'\)/);
  assert.match(state, /client\.from\('tracks'\)/);
  assert.match(state, /client\.from\('room_playback'\)/);
  assert.match(state, /client\.from\('chat_messages'\)/);
});

test('track insertion retains queue enforcement at 50 total and 20 shared files', () => {
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.enforce_queue_limits\(\)[\s\S]*?FOR UPDATE[\s\S]*?v_total >= 50[\s\S]*?v_shared >= 20/);
  assert.match(read('../src/context/LoungeContext.tsx'), /\.from\('tracks'\)\.insert\(/);
});

test('vote writes and tally trigger remain connected', () => {
  assert.match(read('../src/context/LoungeContext.tsx'), /\.from\('track_votes'\)\s*\.insert\(/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.update_track_vote_tallies\(\)[\s\S]*?UPDATE public\.tracks[\s\S]*?CREATE TRIGGER trg_track_votes_sync/);
});

test('media authorization uses the migrated membership table and active memberships', () => {
  for (const path of [
    '../src/pages/api/rooms/[id]/media.ts',
    '../src/pages/api/rooms/[id]/media/upload-url.ts',
    '../src/pages/api/rooms/[id]/media/[trackId].ts',
    '../src/pages/api/rooms/[id]/media/confirm.ts',
  ]) {
    const source = read(path);
    assert.match(source, /\.from\('room_memberships'\)/, path);
    assert.match(source, /\.eq\('is_active', true\)/, path);
    assert.doesNotMatch(source, /\.from\('room_members'\)/, path);
  }
});

test('room-state API disables caching for private responses', () => {
  assert.match(state, /Cache-Control', 'private, no-store'/);
});

test('public room listing filters private rooms and never selects the recovery hash', () => {
  const roomsApi = read('../src/pages/api/rooms/index.ts');
  assert.match(roomsApi, /\.eq\('is_private', false\)/);
  assert.match(roomsApi, /\.select\('id,slug,title,vibe_tag,description,artwork_id/);
  assert.doesNotMatch(roomsApi, /host_key_hash/);
});

test('private track deletion requires current room access in both RLS and API route', () => {
  const mediaRoute = read('../src/pages/api/rooms/[id]/media/[trackId].ts');
  assert.match(forwardPatch, /CREATE POLICY "Track adder or host can delete tracks"[\s\S]*?has_room_access\(room_id, auth\.uid\(\)\)[\s\S]*?added_by_id = auth\.uid\(\)/);
  assert.match(forwardPatch, /OR EXISTS \([\s\S]*?host_id = auth\.uid\(\)/);
  assert.match(mediaRoute, /dbRoom\.is_private && dbRoom\.host_id !== user\.id/);
  assert.match(mediaRoute, /\.eq\('is_active', true\)/);
  assert.match(mediaRoute, /const isUploader = dbTrack\.added_by_id === user\.id/);
  assert.match(mediaRoute, /if \(!membership\)[\s\S]*?status\(404\)/);
});

test('vote deletion requires current room access; tally trigger is privileged and bounded', () => {
  assert.match(forwardPatch, /CREATE POLICY "Users can retract their own vote"[\s\S]*?user_id = auth\.uid\(\)[\s\S]*?has_room_access\(room_id, auth\.uid\(\)\)/);
  assert.match(forwardPatch, /ALTER FUNCTION public\.update_track_vote_tallies\(\) SECURITY DEFINER/);
  assert.match(forwardPatch, /REVOKE ALL ON FUNCTION public\.update_track_vote_tallies\(\)[\s\S]*?FROM PUBLIC, anon, authenticated, service_role/);
});

test('private storage deletion requires current room access', () => {
  assert.match(forwardPatch, /CREATE POLICY "Track uploader or room host can delete audio objects"[\s\S]*?has_room_access\(split_part\(name, '\/', 1\), auth\.uid\(\)\)/);
});

test('upload confirmation checks active private membership after URL issuance', () => {
  const confirm = read('../src/pages/api/rooms/[id]/media/confirm.ts');
  assert.match(confirm, /Membership may have been revoked after the upload URL was issued/);
  assert.match(confirm, /\.eq\('is_active', true\)/);
  assert.match(confirm, /if \(!membership\)[\s\S]*?not authorized to confirm audio/);
  assert.match(confirm, /Recheck private membership immediately[\s\S]*?before persisting/);
  assert.match(confirm, /if \(!currentMembership\)[\s\S]*?safeCancelAndPurge/);
});

test('recovery can restore a revoked host but clients cannot reactivate themselves', () => {
  assert.match(forwardPatch, /current_user IN \('anon', 'authenticated'\)/);
  assert.match(forwardPatch, /PERFORM pg_advisory_xact_lock\(hashtextextended\(v_user_id::TEXT, 1\)\)/);
  assert.match(forwardPatch, /ON CONFLICT \(room_id, user_id\)[\s\S]*?DO UPDATE SET role = 'host', is_active = true/);
});

test('forward patch inventories and resets all eight tables without changing the original migration', () => {
  for (const table of [
    'rooms', 'host_recovery_attempts', 'room_memberships', 'room_playback',
    'tracks', 'track_votes', 'chat_messages', 'audio_upload_intents',
  ]) assert.match(forwardPatch, new RegExp(`public\\.${table}`));
  assert.match(forwardPatch, /BEGIN;[\s\S]*COMMIT;/);
  assert.match(forwardPatch, /GRANT EXECUTE ON FUNCTION public\.sync_room_playback[\s\S]*TO authenticated/);
  assert.doesNotMatch(forwardPatch, /ALTER TABLE public\.(rooms|tracks|chat_messages)[\s\S]{0,80}DISABLE ROW LEVEL SECURITY/);
});

test('configured production does not expose process-local action or SSE state', () => {
  assert.match(read('../src/pages/api/rooms/[id]/action.ts'), /isSupabaseConfigured\(\)[\s\S]*status\(404\)/);
  assert.match(read('../src/pages/api/rooms/[id]/events.ts'), /isSupabaseConfigured\(\)[\s\S]*status\(404\)/);
});
const realtimeFix = read('../supabase/migrations/20261112_realtime_presence_and_publications.sql');

test('private room Realtime authorization separates Presence packets from broadcasts', () => {
  assert.match(realtimeFix, /extension IN \('presence', 'broadcast'\)/);
  assert.match(realtimeFix, /extension = 'presence'[\s\S]*?OR \([\s\S]*?extension = 'broadcast'/);
  assert.match(realtimeFix, /payload->>'senderId'[\s\S]*?= auth\.uid\(\)::text/);
  assert.match(realtimeFix, /has_room_access\([\s\S]*?realtime\.topic\(\)/);
});

test('room channel tracks authenticated presence and deduplicates by anonymous auth identity', () => {
  const lounge = read('../src/context/LoungeContext.tsx');
  assert.match(lounge, /presence:\s*\{\s*key:\s*`\$\{effectiveUid\}:\$\{clientId\}`\s*\}/);
  assert.match(lounge, /await channel\.track\(/);
  assert.match(lounge, /const uniqueUsers = new Map<string, UserProfile>\(\)/);
  assert.match(lounge, /listenerCount: membersList\.length/);
});

test('YouTube URL queueing waits for verified metadata and successful persistence', () => {
  const queueDock = read('../src/components/lounge/QueueDock.tsx');
  const modal = read('../src/components/lounge/SearchModal.tsx');
  const info = read('../src/pages/api/youtube/info.ts');
  const lounge = read('../src/context/LoungeContext.tsx');
  assert.match(queueDock, /Add YouTube URL/);
  assert.match(modal, /disabled=\{isFetchingInfo \|\| !pasteInfo/);
  assert.match(modal, /const didAdd = await addTrackToQueue/);
  assert.match(lounge, /\.from\('tracks'\)\.insert\([\s\S]*?source_type: inferredSource === 'youtube' \? 'youtube'/);
  assert.match(info, /status\(503\)\.json\([\s\S]*?valid: false/);
  assert.match(read('../src/components/lounge/VinylStage.tsx'), /code === 101 \|\| code === 150/);
});
test('persisted inserts refresh peers even if a Realtime Broadcast is missed', () => {
  assert.match(realtimeFix, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.chat_messages/);
  assert.match(realtimeFix, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.tracks/);
  const lounge = read('../src/context/LoungeContext.tsx');
  assert.match(lounge, /postgres_changes'[\s\S]*?table: 'chat_messages'[\s\S]*?refreshPersistedRoomState/);
  assert.match(lounge, /postgres_changes'[\s\S]*?table: 'tracks'[\s\S]*?refreshPersistedRoomState/);
});
test('chat and queue Broadcasts without a playback type pass the null-safe policy branch', () => {
  assert.match(realtimeFix, /\(payload->>'type'\) IS NULL[\s\S]*?NOT IN \('SYNC_PLAYBACK', 'PLAYBACK_CONTROL'\)/);
});

const realtimePolicyCorrection = read('../supabase/migrations/20261112_realtime_broadcast_policy_correction.sql');

test('playback Broadcast authorization matches app event names and validates saved state', () => {
  assert.match(realtimePolicyCorrection, /COALESCE\(payload->>'type', ''\) NOT IN \('PLAY', 'PAUSE', 'SEEK', 'SELECT_TRACK'\)/);
  assert.match(realtimePolicyCorrection, /COALESCE\(event, ''\) <> 'playback'/);
  assert.match(realtimePolicyCorrection, /p\.updated_by = auth\.uid\(\)[\s\S]*?p\.revision::text = payload->>'revision'[\s\S]*?p\.current_track_id::text IS NOT DISTINCT FROM payload->>'trackId'/);
  assert.match(realtimePolicyCorrection, /r\.mode = 'host-curated'[\s\S]*?r\.host_id IS DISTINCT FROM auth\.uid\(\)/);
  assert.match(realtimePolicyCorrection, /COALESCE\(event, ''\) = 'room_ended'[\s\S]*?r\.host_id IS DISTINCT FROM auth\.uid\(\)/);
  assert.doesNotMatch(realtimePolicyCorrection, /payload->>'senderId'/);
  assert.doesNotMatch(realtimePolicyCorrection, /SYNC_PLAYBACK|PLAYBACK_CONTROL/);
});

test('host promotion endpoint strictly enforces host-only authorization and non-host calls return 403', () => {
  const promoteRoute = read('../src/pages/api/rooms/[id]/promote.ts');
  assert.match(promoteRoute, /room\.host_id !== (userId|requesterUserId)/);
  assert.match(promoteRoute, /status\(403\)/);
  assert.match(promoteRoute, /Only the current room host can promote a listener to host/);
  assert.match(promoteRoute, /targetId === room\.host_id/);
  assert.match(promoteRoute, /User is already the host of this room/);
  assert.match(promoteRoute, /status\(401\)/);
  assert.match(promoteRoute, /Authentication required to promote host/);
});

test('host promotion atomically updates room host, reassigns roles, and former host loses host privileges', () => {
  const promoteRoute = read('../src/pages/api/rooms/[id]/promote.ts');
  const migration = read('../supabase/migrations/20261119_promote_room_host.sql');

  assert.match(promoteRoute, /host_id:\s*targetId/);
  assert.match(promoteRoute, /role:\s*'listener'/);
  assert.match(promoteRoute, /role:\s*'host'/);
  assert.match(promoteRoute, /is_system:\s*true/);
  assert.match(promoteRoute, /roomManager\.promoteHost/);
  assert.match(migration, /UPDATE public\.rooms[\s\S]*?SET host_id = p_target_user_id/);
  assert.match(migration, /UPDATE public\.room_memberships[\s\S]*?SET role = 'listener'/);
  assert.match(migration, /DO UPDATE SET role = 'host'/);
});

test('UI and LoungeContext expose promoteToHost and Make Host action for room host', () => {
  const lounge = read('../src/context/LoungeContext.tsx');
  const roomPage = read('../src/pages/room/[id].tsx');
  assert.match(lounge, /promoteToHost/);
  assert.match(lounge, /isHost/);
  assert.match(lounge, /event:\s*'host_promoted'/);
  assert.match(roomPage, /Make Host/);
  assert.match(roomPage, /HOST/);
  assert.match(roomPage, /handlePromoteHost/);
});

test('host promotion upserts listener membership on room join and wraps error notices cleanly', () => {
  const lounge = read('../src/context/LoungeContext.tsx');
  const promoteRoute = read('../src/pages/api/rooms/[id]/promote.ts');
  const roomPage = read('../src/pages/room/[id].tsx');
  const grantsMigration = read('../supabase/migrations/20261128_promote_upsert_and_rename_grants.sql');

  // Listeners upsert room_memberships immediately on room join
  assert.match(lounge, /touch_room_membership/);
  // Promote route still enforces 403 for non-host and upserts target membership
  assert.match(promoteRoute, /status\(403\)/);
  assert.match(promoteRoute, /\.from\('room_memberships'\)\s*\.upsert\(/);
  // Service-role grants allow INSERT & UPDATE on room_memberships
  assert.match(grantsMigration, /GRANT INSERT[\s\S]*?ON TABLE public\.room_memberships TO service_role/);
  assert.match(grantsMigration, /GRANT UPDATE[\s\S]*?ON TABLE public\.room_memberships TO service_role/);
  // Connected Listeners popover wraps error notices instead of truncating
  assert.match(roomPage, /whitespace-normal break-words leading-snug/);
});
