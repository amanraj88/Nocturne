<div align="center">

<h1>NOCTURNE</h1>

<p>Put on a YouTube link or Spotify playlist, share one room, hear the same second together</p>

<p>
  <a href="https://nocturne-listen.vercel.app/"><img src="https://img.shields.io/badge/Live-nocturne--listen.vercel.app-E55343?style=flat-square" alt="Live app" /></a>
  <img src="https://img.shields.io/badge/Next.js-14.2.15-181512?style=flat-square" alt="Next.js 14.2.15" />
  <img src="https://img.shields.io/badge/TypeScript-5.6.3-181512?style=flat-square" alt="TypeScript 5.6.3" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4.14-181512?style=flat-square" alt="Tailwind CSS 3.4.14" />
  <img src="https://img.shields.io/badge/Supabase-Postgres_%2B_Realtime-181512?style=flat-square" alt="Supabase" />
</p>

<p>
  <a href="https://nocturne-listen.vercel.app/">Live app</a> |
  <a href="https://nocturne-listen.vercel.app/rooms">Rooms</a> |
  <a href="#quick-start">Quick start</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/home-dark.jpg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/screenshots/home-light.jpg" />
  <img src="./docs/screenshots/home-dark.jpg" alt="NOCTURNE desktop home page with turntable deck, curated sleeves, and dual-theme spider web overlay" width="100%" />
</picture>

</div>

NOCTURNE is a shared listening room built around one YouTube stream so friends can listen together without signing up just to join. Paste a link or drop into an open room, and playback stays aligned across desktop and mobile. On desktop it runs a warm Jazz Kissa turntable and vinyl crate layout in both dark (`#12100E`) and light (`#F3EFE6`) themes. Phones get a separate, faster bottom-nav layout.

## What's inside

- **Synced rooms:** one root-mounted YouTube player (`PersistentMediaHost.tsx`) stays alive across routes so audio doesn't drop when moving around or switching between vinyl artwork and video views
- **Persistent preview deck:** the brushed-anodized homepage turntable plays real YouTube previews through `PersistentPreviewHost.tsx` and keeps going across `/`, `/rooms`, and `/rooms?tab=my`
- **Active room turntable and single-room guard:** returning to `/` while inside a room hands the hero turntable straight to your live room with a `Return to room` control, and `ActiveRoomGuardContext.tsx` blocks joining a second room until you leave or end the current one
- **Spotify and YouTube imports:** paste a single track, playlist, album, or search query from either the desktop queue dock or the mobile Add drawer (`playlistImport.ts` shares preview fetching and chunked batch resolution)
- **Open crate and custom artwork:** `/rooms` drops boxed cards for borderless vinyl sleeves backed by 6 local 35mm film-grain `1:1` covers in `public/artwork/`, with inline live counts and underline mood filters
- **Editorial landing showcase:** below the fold on `/` sits a pure CSS dual-row opposing marquee and 3 artifact bands previewing synced Artwork/Video switching, playlist queuing, the Listener Pass keycard, and a tear-off thermal Session Receipt
- **Locked wordmark and dual-theme spider:** uppercase `NOCTURNE` in `Syne` 800 stays identical across desktop and mobile (`NocturneWordmark.tsx` and `.nocturne-wordmark-locked`), while one charcoal-pewter spider asset hangs from its web across both dark and light modes with zero CSS color filters
- **Tab-return stability:** switching to another app and coming back while audio is actively playing won't trigger an unnecessary rewind seek

## Screenshots

### Rooms crate (dark and light)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/rooms-dark.jpg" />
  <source media="(prefers-color-scheme: light)" srcset="./docs/screenshots/rooms-light.jpg" />
  <img src="./docs/screenshots/rooms-dark.jpg" alt="NOCTURNE rooms crate showing six borderless vinyl sleeves with cohesive 35mm covers and underline mood tabs" width="100%" />
</picture>

### Lower showcase, artifacts, and mobile

| Dual-row marquee and Artwork/Video band | Listener Pass and Session Receipt |
| --- | --- |
| <img src="./docs/screenshots/home-showcase-dark.jpg" alt="NOCTURNE dual-row opposing marquee and synced Artwork or Video preview band" width="100%" /> | <img src="./docs/screenshots/home-receipt-dark.jpg" alt="NOCTURNE Listener Pass keycard and serrated thermal Session Receipt cards" width="100%" /> |

<div align="center">
  <img src="./docs/screenshots/mobile-home-dark.jpg" alt="NOCTURNE mobile home screen with curated mix hero and bottom navigation bar" width="260" />
  &nbsp;&nbsp;
  <img src="./docs/screenshots/mobile-rooms-dark.jpg" alt="NOCTURNE mobile Discover rooms layout with bottom navigation bar" width="260" />
</div>

## Architecture

Both YouTube players mount once in `src/pages/_app.tsx` so navigating never reloads audio. Room state, chat, and playback anchors live in Supabase Postgres and broadcast over Realtime, while `playbackSync.ts` keeps drift steady with monotonic sequence checks and soft playback-rate catch-up.

```mermaid
flowchart LR
  subgraph Client["Next.js Pages Router (_app.tsx)"]
    UI["Desktop & Mobile Views"]
    LC["LoungeContext"]
    PC["PreviewAudioContext"]
    AG["ActiveRoomGuardContext"]
    PMH["PersistentMediaHost (Room IFrame)"]
    PPH["PersistentPreviewHost (Preview IFrame)"]
    PS["playbackSync.ts / playlistImport.ts"]
  end

  subgraph Server["API Routes (src/pages/api)"]
    RAPI["/api/rooms & /api/rooms/[id]/*"]
    PAPI["/api/playlists/fetch & resolve-batch"]
    YAPI["/api/youtube/search & info"]
  end

  subgraph Ext["External Services"]
    SB["Supabase (Postgres, Realtime, Anon Auth)"]
    YT["YouTube IFrame API"]
    SP["Spotify API / Metadata"]
  end

  UI --> LC
  UI --> PC
  UI --> AG
  LC --> PMH
  PC --> PPH
  LC --> PS
  PMH --> YT
  PPH --> YT
  LC --> RAPI
  LC <--> SB
  PS --> PAPI
  PS --> YAPI
  RAPI --> SB
  PAPI --> SP
  YAPI --> YT
```

### Stack

| Part | Stack | What it handles |
| --- | --- | --- |
| Framework | Next.js `14.2.15`, React `18.3.1`, TypeScript `5.6.3` | Pages Router, SSR shell, API routes |
| Styling and motion | Tailwind CSS `3.4.14`, Framer Motion `11.11.11` | Responsive desktop and mobile layouts, spring transitions |
| UI primitives | Base UI, Lucide icons, Sonner, `@number-flow/react`, `react-hotkeys-hook` | Drawers, dialogs, toasts, rolling timers, room hotkeys |
| Playback | YouTube IFrame API, Web Audio API | Synced room stream, homepage preview deck, tactile cues |
| Backend and sync | Supabase (Postgres, Realtime, Anonymous Auth) | Room persistence, memberships, presence, broadcasts |
| Hosting | Vercel | Production builds and scheduled cleanup cron (`/api/rooms/cleanup`) |
| Tests | Node built-in test runner (`node --test`), Playwright (dev) | Unit, sync math, RLS security, and browser checks |

## Engineering notes

<details>
<summary>Six real bugs that bit during development</summary>

- **Putty-grey dark turntable faceplate:** `HeroTurntableDeck.tsx` used an invalid Tailwind v3 arbitrary opacity step (`dark:bg-[#12100E]/82`), which Tailwind silently dropped so the light background bled through in dark mode. Moved the seam, faceplate, and keycap styles into explicit CSS classes in `src/styles/globals.css`
- **Active rooms showing `Waiting for first track`:** `GET /api/rooms` mapped rows with `currentTrackId: ''` and never queried `room_playback` or `tracks`. Fixed with a batched read-only lookup plus `roomTrackDisplay.ts` so both visitors and the active listener see `Title, Artist` right away
- **Roughly 1s rewind when switching back to Brave:** `PersistentMediaHost.tsx` called `seekToRef.current(Math.floor(targetSec), true)` on `visibilitychange` after `> 300ms`, truncating fractional seconds even when audio was playing cleanly. Fixed so actively playing tabs only seek when drift exceeds `4.5s`
- **Mobile Add rejecting Spotify playlists (`between 2 and 100 characters`):** `SearchModal.tsx` only checked `parseYouTubeVideoId()` and forwarded long Spotify URLs straight to `/api/youtube/search`. Fixed by running `detectPlaylistUrl()` first and sharing `playlistImport.ts` with `QueueDock.tsx`
- **Audio cutting out on route changes:** earlier builds mounted the iframe inside the page view, so navigating dropped the stream. Hoisting `PersistentMediaHost.tsx` and `PersistentPreviewHost.tsx` to `_app.tsx` stopped reloads and let the hero turntable take over active rooms without creating a second iframe
- **Seek echoes and small-drift jitter:** buffering callbacks from listeners used to bounce back as competing seeks. Monotonic `seq` checks, a cooldown window, and soft `1.06x` / `0.94x` playback-rate catch-up in `playbackSync.ts` keep rooms steady without constant hard seeks

</details>

## Quick start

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

3. Apply the 22 SQL migrations in `supabase/migrations/` to your Supabase project (see `DEPLOYMENT.md` for the checklist), then start the dev server:

```bash
npm run dev
```

### Typecheck and tests

```bash
npx tsc --noEmit
node --test tests/targeted-fixes.test.mjs tests/playback-sync.test.mjs tests/cleanup-security.test.mjs
node --test tests/permissions-regressions.test.mjs
```

Sync benchmarks also live in `tests/sync-telemetry-benchmark.mjs` and `tests/live-browser-sync-benchmark.mjs`.

## Notes

Built and maintained by [amanraj88](https://github.com/amanraj88/Nocturne). Live at [nocturne-listen.vercel.app](https://nocturne-listen.vercel.app/).
