```markdown
<div align="center">

# NOCTURNE

Watch and listen to YouTube together in real time. Create a room, paste a link or playlist, and stay locked to the exact same second with live chat and background playback built in.

[![Live Demo](https://img.shields.io/badge/Live-nocturne--listen.vercel.app-7c3aed?style=flat-square)](https://nocturne-listen.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-Pages_Router-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tests](https://img.shields.io/badge/Tests-79_Passing-10b981?style=flat-square)](#tests--benchmarks)

[Live App](https://nocturne-listen.vercel.app/) · [How Sync Works](#how-the-sync-works) · [Drift Benchmarks](#measured-sync-drift) · [Local Setup](#running-it-locally)

</div>
<img width="1903" height="1105" alt="image" src="https://github.com/user-attachments/assets/a8c9819a-a6f1-40c1-b289-544e2563448e" />

---

## Why I built this

Most watch-party sites feel bloated, force everyone through a login wall, or lose sync the moment someone scrubs or switches tabs on their phone. I wanted something fast that works off a single shareable link—built with **Next.js**, **Supabase Realtime**, and the **YouTube IFrame API**.

## What it does

- **Tight playback sync:** Play, pause, scrub, and track changes stay aligned across desktop and mobile without anyone needing to create an account.
- **Playlist imports from Spotify, YouTube & YT Music:** Paste a public playlist, album, or track link directly into the room search bar. Large playlists (up to 250 tracks) import in progressive chunks so playback starts in a few seconds instead of timing out.
- **Saved playlists without duplicates:** Save any room queue locally and load it into another room in one click. Each saved playlist tracks its tracklist fingerprint, so editing a playlist updates it in place rather than creating copies.
- **Persistent rooms & mini-player:** Minimize a room to keep audio running while browsing the lobby, switch between **Public** and **Private** visibility, or bookmark rooms in **My Rooms** to reopen them later.
- **Host & co-host controls:** Promote listeners to **Admin** to share queue and playback control, lock the queue when needed, and chat in real time with server-ordered timestamps.

## How the sync works

Syncing two YouTube embeds sounds straightforward until network lag and player events get in the way. If you just broadcast the host's current timestamp every few seconds, listeners fall behind by the WebSocket delay—and when a listener's player fires `onStateChange` after seeking, it echoes that event back to the room and triggers an infinite seek loop.

```text
Host Action (Play / Pause / Scrub)
  │
  ├─► Broadcasts { basePositionSeconds, revision, updatedAt } via Supabase Realtime
  │
  ▼
Listener Client
  ├─► 1. Drops stale packets (packet.revision <= currentRevision)
  ├─► 2. Computes target = basePositionSeconds + (Date.now() - updatedAt) / 1000
  ├─► 3. Nudges playback rate (1.06x / 0.94x) for minor drift, or seeks if > 1.5s
  └─► 4. Suppresses echo events during seek deadband (lastSeekTimestampRef)
```

- **Latency math instead of blind timestamps:** Every playback event sends `basePositionSeconds`, a `revision` counter, and the wall-clock `updatedAt` timestamp. Listeners compute `basePositionSeconds + (now - updatedAt) / 1000`, so a 300 ms WebSocket delay doesn't leave them 300 ms behind.
- **Echo suppression & rate nudging:** Small drift gets absorbed smoothly by nudging playback speed (`1.06x` / `0.94x`), while larger jumps use a 1.5-second deadband (`lastSeekTimestampRef`) and host-only broadcast guards to stop listener buffer events from bouncing back.
- **Out-of-order packet filtering:** If the host toggles play and pause three times in a second, listeners discard any packet carrying an older `revision` number.
- **Mobile tab recovery:** Mobile browsers pause background tabs and block unmuted autoplay when you switch back. Listening to `visibilitychange` jumps mobile listeners straight to the live elapsed second and surfaces a one-tap unmute button if the browser blocks audio.

## Measured sync drift

To see how tight the sync actually is outside local testing, I wrote a Playwright benchmark (`tests/live-browser-sync-benchmark.mjs`) that launches two separate Chromium instances connected over Supabase Realtime with real YouTube embeds playing ($N = 10$ samples per scenario):

| Scenario | Lowest Drift | Average Drift | Highest Drift | Time to Settle |
| --- | --- | --- | --- | --- |
| **Joining mid-track (+15s)** | 1,115 ms | 1,128 ms | 1,131 ms | 6.0 s |
| **Host scrubbing (+30s)** | 120 ms | 129 ms | 206 ms | 530 ms |
| **Rapid play/pause burst (3x in 1.5s)** | 109 ms | 504 ms | 1,629 ms | 179 ms |
| **Skipping to next track** | 79 ms | 662 ms | 1,008 ms | 1.07 s |
| **Mobile tab switch (5s hidden)** | 0 ms | 543 ms | 568 ms | 3.5 s |
| **300 ms simulated network lag** | 340 ms | 1,055 ms | 2,458 ms | 455 ms |
| **Host refreshing the page** | 439 ms | 655 ms | 661 ms | 3.5 s |

*(YouTube streams video in ~2-second HLS/DASH keyframe chunks, so sub-second drift on seeks and tab returns is about as tight as the IFrame API allows.)*

## Running it locally

1. Clone the repo and install dependencies:

```bash
git clone [https://github.com/amanraj88/NOCTURNE.git](https://github.com/amanraj88/NOCTURNE.git)
cd NOCTURNE
npm install
```

2. Create a `.env.local` file in the root directory:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=

# Optional: higher YouTube search quota & 101-200 track Spotify pagination
YOUTUBE_API_KEY=
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
```

3. Apply the SQL migrations in `supabase/migrations/` to your Supabase project, then start the dev server:

```bash
npm run dev
```

<details>
<summary><strong>Environment variables breakdown</strong></summary>

| Variable | Required | What it does |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL for Realtime channels and Postgres |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public client key for anonymous room sessions |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-side key for role promotion and room cleanup |
| `CRON_SECRET` | Yes | Auth token for scheduled inactive-room cleanup |
| `YOUTUBE_API_KEY` | Optional | Uses YouTube Data API for search and playlist pagination (falls back to InnerTube) |
| `SPOTIFY_CLIENT_ID` / `SECRET` | Optional | Unlocks 101–200 track Spotify pagination (falls back to the public embed parser) |

</details>

## Tests & benchmarks

```bash
# Type check + 79 unit, RLS security, playlist, and sync tests
npx tsc --noEmit
node --test tests/targeted-fixes.test.mjs tests/playback-sync.test.mjs tests/permissions-regressions.test.mjs tests/cleanup-security.test.mjs

# Fast Monte Carlo sync simulation (50 trials/scenario)
node tests/sync-telemetry-benchmark.mjs

# Live two-browser Chromium + Supabase benchmark
node tests/live-browser-sync-benchmark.mjs
```

```
