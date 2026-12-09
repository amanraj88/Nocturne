<div align="center">

# NOCTURNE

**Real-time social listening rooms with sub-second YouTube sync, multi-platform playlist imports, and zero forced sign-ups.**

[![Live Demo](https://img.shields.io/badge/Live-nocturne--listen.vercel.app-7c3aed?style=flat-square)](https://nocturne-listen.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-Pages_Router-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/Tests-79_Passing-10b981?style=flat-square)](#tests--benchmarks)

[Open Live App →](https://nocturne-listen.vercel.app/) · [Architecture & Sync](#how-the-sync-works) · [Sync Benchmarks](#measured-sync-drift) · [Run Locally](#running-it-locally)

</div>

<img width="952" height="553" alt="image" src="https://github.com/user-attachments/assets/eb67fd50-0aee-4169-88ed-40d89e276edc" />

---

## Why I built this

Most watch-party apps feel bloated, force every guest through an account wall, or drift out of sync the moment someone scrubs or switches tabs on mobile. NOCTURNE is built around a single rule: **paste a link, share the room URL, and hear the exact same second together**—backed by **Next.js**, **Supabase Realtime**, and the **YouTube IFrame API**.

## Key Features

- **Frame-Accurate Playback Sync:** Host play, pause, scrub, and skip events propagate over Supabase Realtime with latency compensation and soft rate nudging (`1.06x` / `0.94x`) so listeners stay locked without jarring audio jumps.
- **2-Step Chunked Playlist Importer:** Paste public links from **Spotify** (playlists, albums, or single tracks), **YouTube**, or **YouTube Music**. Large playlists (up to **250 tracks**) stream into the room queue in progressive chunks so playback starts in seconds without hitting serverless timeouts.
- **Smart Saved Playlists & Rooms:**
  - **Change-Tracked Playlists:** Save any room queue locally and load it into any other room in one click. Tracks queue fingerprints (`videoId` sequences) so editing a saved playlist updates it in place instead of spawning duplicates.
  - **Persistent Rooms & Background Mini-Player:** Minimize any room to keep music playing in the background while browsing, toggle **Public** or **Private** visibility, or bookmark rooms in **My Rooms** to relaunch later.
- **Host & Admin Controls:** Promote listeners to **Admin** (co-host playback & queue permissions), lock queues, and chat live with server-ordered timestamps and one-tap message retry.

---

## How the sync works

Syncing two YouTube embeds sounds straightforward until network jitter and player events collide. Broadcasting raw timestamps leaves listeners behind by the WebSocket delay—and when a listener's player fires `onStateChange` after seeking, it echoes back and triggers an infinite seek loop.

```text
Host Action (Play / Pause / Scrub)
  │
  ├─► Broadcasts { basePositionSeconds, revision, updatedAt } via Supabase Realtime
  │
  ▼
Listener Client
  ├─► 1. Drops stale packets (packet.revision <= currentRevision)
  ├─► 2. Computes target = basePositionSeconds + (Date.now() - updatedAt) / 1000
  ├─► 3. Applies soft rate nudge (1.06x / 0.94x) for minor drift, or seeks if > 1.5s
  └─► 4. Suppresses echo events during seek deadband (lastSeekTimestampRef)
Latency math over blind timestamps: Listeners calculate exact elapsed wall-clock time since updatedAt, eliminating WebSocket transit lag.Echo suppression & rate nudging: Minor drift is absorbed smoothly via playback speed adjustment; larger jumps use a 1.5-second deadband and host-only broadcast guards to prevent feedback loops.Out-of-order packet filtering: Monotonic revision counters discard delayed packets during rapid play/pause bursts.Mobile tab recovery: Listening to visibilitychange jumps mobile listeners straight to the live elapsed second when returning to a suspended tab, surfacing a one-tap unmute control if autoplay is blocked.Measured sync driftMeasured via an automated two-browser Playwright benchmark (tests/live-browser-sync-benchmark.mjs) running real YouTube embeds connected over Supabase Realtime ($N = 10$ samples per scenario):ScenarioLowest DriftAverage DriftHighest DriftTime to SettleJoining mid-track (+15s)1,115 ms1,128 ms1,131 ms6.0 sHost scrubbing (+30s)120 ms129 ms206 ms530 msRapid play/pause burst (3x in 1.5s)109 ms504 ms1,629 ms179 msSkipping to next track79 ms662 ms1,008 ms1.07 sMobile tab switch (5s hidden)0 ms543 ms568 ms3.5 s300 ms simulated network lag340 ms1,055 ms2,458 ms455 msHost refreshing the page439 ms655 ms661 ms3.5 sNote: YouTube delivers streams in ~2-second HLS/DASH keyframe segments, making sub-second drift on seeks and tab returns near the physical floor of the IFrame API.Running it locallyClone and install dependencies:Bashgit clone https://github.com/amanraj74/NOCTURNE.git
cd NOCTURNE
npm install
Configure .env.local:Code snippetNEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=

# Optional: higher YouTube search quota & 101–200 track Spotify pagination
YOUTUBE_API_KEY=
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
Apply database migrations & start the dev server:Run the SQL files in supabase/migrations/ in your Supabase SQL Editor, then start Next.js:Bashnpm run dev
VariableRequiredPurposeNEXT_PUBLIC_SUPABASE_URLYesSupabase project URL for Realtime & PostgresNEXT_PUBLIC_SUPABASE_ANON_KEYYesPublic client key for anonymous room sessionsSUPABASE_SERVICE_ROLE_KEYYesServer-side key for role promotion & room cleanupCRON_SECRETYesProtects scheduled inactive-room cleanup endpointsYOUTUBE_API_KEYOptionalEnables YouTube Data API search/playlist pagination (falls back to InnerTube)SPOTIFY_CLIENT_ID / SECRETOptionalUnlocks 101–200 track Spotify playlist pagination (falls back to public embed parser)Tests & benchmarksBash# Type check + 79 unit, RLS security, playlist, and sync tests
npx tsc --noEmit
node --test tests/targeted-fixes.test.mjs tests/playback-sync.test.mjs tests/permissions-regressions.test.mjs tests/cleanup-security.test.mjs

# Fast Monte Carlo sync simulation (50 trials/scenario)
node tests/sync-telemetry-benchmark.mjs

# Live two-browser Chromium + Supabase benchmark
node tests/live-browser-sync-benchmark.mjs
