<div align="center">

<h1>NOCTURNE</h1>

<p>Put on a YouTube link or Spotify playlist, share one room, hear the same second together</p>

<p>
  <a href="https://nocturne-listen.vercel.app/">Live app</a> |
  <a href="https://nocturne-listen.vercel.app/rooms">Rooms</a> |
  <a href="#run-it-locally">Local setup</a>
</p>

<img src="docs/screenshots/desktop-home.png" alt="NOCTURNE desktop homepage with turntable preview deck and curated vinyl sleeves" width="100%" />

</div>

NOCTURNE is a shared listening room built around a single YouTube stream so friends can listen together without signing up just to join. Paste a link or drop into an open room, and playback stays aligned across desktop and mobile. On desktop it uses a warm Jazz Kissa turntable and vinyl crate layout, while phones get a separate, faster mobile interface.

## What's inside

- **Synced rooms:** one root-mounted YouTube player (`PersistentMediaHost.tsx`) stays alive across routes so audio doesn't drop when moving around or switching between vinyl and video views
- **Persistent preview deck:** the homepage turntable plays real YouTube previews through `PersistentPreviewHost.tsx` and keeps going across `/`, `/rooms`, and `/rooms?tab=my`
- **Active room turntable and guard:** returning to `/` while inside a room hands the hero turntable straight to your live room with a `Return to room` control, and `ActiveRoomGuardContext.tsx` blocks joining a second room until you leave or end the current one
- **Spotify and YouTube imports:** paste a single link, playlist, album, or search query from either the desktop queue dock or the mobile Add drawer (`playlistImport.ts` shares preview fetching and chunked batch resolution)
- **Persistent rooms and directory:** public and private rooms live in Supabase, with live `Title, Artist` track hydration so active rooms don't show empty placeholder text
- **Two real layouts:** desktop (`>= 768px`) pairs `Newsreader` and `DM Sans` with the turntable deck, vinyl sleeves, Listener Pass keycard, and tear-off session receipt, while mobile (`< 768px`) uses a compact bottom-nav layout
- **Locked wordmark:** uppercase `NOCTURNE` in `Syne` 800 stays identical on desktop and mobile (`NocturneWordmark.tsx` and `.nocturne-wordmark-locked`)
- **Tab-return stability:** switching to another app and coming back while audio is actively playing won't trigger an unnecessary rewind seek

## How it's built

| Part | Stack | What it handles |
| --- | --- | --- |
| App framework | Next.js `14.2.15` (Pages Router), React `18.3.1`, TypeScript `5.6.3` | Routing, SSR shell, API routes |
| Styling and motion | Tailwind CSS `3.4.14`, Framer Motion `11.11.11` | Responsive desktop and mobile layouts, spring physics |
| UI primitives | Base UI, Lucide icons, Sonner, `@number-flow/react`, `react-hotkeys-hook` | Drawers, dialogs, toasts, rolling timers, room hotkeys |
| Playback | YouTube IFrame API, Web Audio API | Synced room stream, homepage preview deck, tactile audio cues |
| Backend and sync | Supabase (Postgres, Realtime, Anonymous Auth) | Room persistence, memberships, presence, broadcast events |
| Hosting | Vercel | Production builds and scheduled room cleanup cron |
| Tests | Node built-in test runner (`node --test`), Playwright (dev) | Unit, sync math, RLS security, and live browser benchmarks |

## Architecture at a glance

| File | Role |
| --- | --- |
| `src/pages/_app.tsx` | Mounts `LoungeProvider`, `PreviewAudioProvider`, `ActiveRoomGuardProvider`, and both persistent media hosts once at the root |
| `src/components/layout/PersistentMediaHost.tsx` | Keeps the single active-room YouTube iframe alive and aligns it over the video slot without reparenting |
| `src/components/layout/PersistentPreviewHost.tsx` | Pins the isolated homepage preview iframe so preview audio survives route changes |
| `src/context/LoungeContext.tsx` | Manages active room state, Realtime broadcasts, queue mutations, chat, roles, and Listener Pass sync |
| `src/context/PreviewAudioContext.tsx` | Lazy-loads preview audio on Play, polls progress, handles auto-skip, and destroys itself when a room becomes active |
| `src/context/ActiveRoomGuardContext.tsx` | Intercepts room switches and launches with a single modal offering `Return to room`, `Leave room`, or host `End room` |
| `src/lib/playbackSync.ts` | Handles monotonic sequence filtering, timeline anchor math, accumulated seeks, and soft `1.06x` / `0.94x` drift catch-up |
| `src/lib/roomTrackDisplay.ts` | Resolves `Title, Artist` for directory rows with live active-room overlay and clean empty fallback |
| `src/lib/playlistImport.ts` | Shared Spotify and YouTube playlist preview and progressive batch importer used by mobile Add |
| `src/pages/api/rooms/index.ts` | Lists active public rooms with batched `room_playback` and `tracks` hydration, and creates rooms via RPC |
| `src/pages/api/rooms/[id]/state.ts` | Returns room metadata, queue, playback anchor, recent chat, and active participants |
| `src/pages/api/playlists/fetch.ts` | Parses Spotify, YouTube, and YouTube Music playlist, album, and track links |
| `src/pages/api/playlists/resolve-batch.ts` | Resolves imported Spotify tracks to playable YouTube video IDs in bounded batches |
| `src/pages/api/youtube/search.ts` | Cached YouTube keyword search with 2 to 100 character query bounds |

## Hard bugs fixed along the way

<details>
<summary>Five real issues that bit during development</summary>

- **Active rooms showing `Waiting for first track`:** `GET /api/rooms` mapped rows through `mapDbRoomToRoom` with `currentTrackId: ''` and never queried `room_playback` or `tracks`. Fixed with a batched read-only lookup on the server plus `roomTrackDisplay.ts` so both other visitors and the active listener see `Title, Artist` right away
- **Roughly 1s rewind when switching back to Brave:** `PersistentMediaHost.tsx` ran `seekToRef.current(Math.floor(targetSec), true)` on every `visibilitychange` after `> 300ms`, truncating fractional seconds even when audio was playing cleanly. Fixed so actively playing tabs only seek when drift actually exceeds `4.5s`
- **Mobile Add rejecting Spotify playlists (`between 2 and 100 characters`):** `SearchModal.tsx` only checked `parseYouTubeVideoId()` and forwarded long Spotify playlist URLs straight to `/api/youtube/search`. Fixed by running `detectPlaylistUrl()` first and sharing `playlistImport.ts` with the same endpoints `QueueDock.tsx` uses
- **Audio cutting out on route changes:** earlier versions mounted the iframe inside the page view, so navigating dropped the stream. Hoisting `PersistentMediaHost.tsx` and `PersistentPreviewHost.tsx` to `_app.tsx` stopped reloads and let the hero turntable take over active rooms without creating a second iframe
- **Seek echoes and small-drift jitter:** buffering callbacks from listeners used to bounce back as competing seeks. Adding monotonic `seq` checks, a cooldown window, and soft `1.06x` / `0.94x` playback-rate catch-up in `playbackSync.ts` keeps rooms steady without constant hard seeks

</details>

## Run it locally

1. Clone and install:

```bash
git clone https://github.com/amanraj88/Nocturne.git
cd Nocturne
npm install
```

2. Copy `.env.example` to `.env.local` and fill in your keys:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
CRON_SECRET=

# Optional
NEXT_PUBLIC_APP_URL=
YOUTUBE_API_KEY=
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
```

3. Apply the 22 SQL migrations in `supabase/migrations/` to your Supabase project, then start the app:

```bash
npm run dev
```

4. Check types and run the test suites:

```bash
npx tsc --noEmit
node --test tests/targeted-fixes.test.mjs tests/playback-sync.test.mjs tests/cleanup-security.test.mjs
node --test tests/permissions-regressions.test.mjs
```

If you want to run the sync benchmarks as well, check `tests/sync-telemetry-benchmark.mjs` and `tests/live-browser-sync-benchmark.mjs`.

## Notes

Built and maintained by [amanraj88](https://github.com/amanraj88/Nocturne). Live at [nocturne-listen.vercel.app](https://nocturne-listen.vercel.app/).
