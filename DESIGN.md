# NOCTURNE — Design System ("Listening Bar & Press")

> **Single Source of Truth.** Every visual, component, contrast, copy, and motion decision in NOCTURNE is locked here. All changes under `src/**/*.tsx` and `src/styles/globals.css` must conform to this contract.

---

## 1. Brand Essence & Restraint Rule

- **Direction:** **Listening Bar & Press** — late-night listening lounge × independent vinyl press × quiet Hi-Fi precision.
- **Mood:** Warm, tactile, unhurried, editorial. Never neon-cyberpunk, never generic SaaS glassmorphism, never noisy AI-template chrome.
- **Anti-Skeuomorphism Rule:** Do **not** spread analog textures, wood grain, heavy bevels, or simulated paper folds across every container. Restrict the analog signature to **three deliberate moments only**:
  1. Crisp `rounded-[6px]` vinyl album sleeves (with subtle `ring-1 ring-inset` edge definition and clean, text-free `1:1` art).
  2. The precision playback needle scrubber (vermilion progress needle + live position indicator).
  3. Tactile primary keycap buttons (quiet top inset highlight on Dark primary keycap only).
- **Everything else** (cards, toolbars, docks, dialogs, filter bars, popovers) stays flat, quiet, and crisp with hairline borders.

---

## 2. Warm Analog Palette & WCAG 2.1 Contrast Contract

> **Verification Requirement:** The contrast ratios below are computed from the locked hex values. Every live DOM state (default, hover, focus, active, disabled, error, popover, and modal) must still be verified via automated Axe / computed-style checks in both themes.

### Dark Mode — "Midnight Vinyl" (Default Theme)

| Role | Token / Value | Notes / Computed Contrast |
| :--- | :--- | :--- |
| Canvas | `#0B0A09` | App background |
| Raised Surface | `#141311` | Cards, panels, docks, popovers |
| Recessed Well | `#1D1B18` | Segmented tracks, inputs, secondary buttons |
| Hairline Border | `rgba(245, 242, 235, 0.10)` | Hover: `rgba(245, 242, 235, 0.20)` |
| Primary Ink | `#F5F2EB` | `>= 15.4:1` across all 3 surfaces |
| Secondary Ink | `#ABA49A` | `>= 7.0:1` across all 3 surfaces |
| Muted Ink | `#968F86` | `>= 5.4:1` across all 3 surfaces |
| Signal Accent ("Needle Vermilion") | `#E55343` | `>= 4.6:1` — semantic live/active states only |

### Light Mode — "Archival Sleeve"

| Role | Token / Value | Notes / Computed Contrast |
| :--- | :--- | :--- |
| Canvas | `#F5F2EB` | App background |
| Raised Surface | `#FCFBF8` | Cards, panels, docks, popovers + `0 1px 2px rgba(24, 21, 18, 0.05)` contact shadow |
| Recessed Well | `#EAE5DC` | Segmented tracks, inputs, secondary buttons |
| Hairline Border | `rgba(24, 21, 18, 0.11)` | Hover: `rgba(24, 21, 18, 0.22)` |
| Primary Ink | `#181512` | `>= 14.5:1` across all 3 surfaces |
| Secondary Ink | `#5C564E` | `>= 5.8:1` across all 3 surfaces |
| Muted Ink | `#625C54` | `>= 5.3:1` across all 3 surfaces |
| Signal Accent ("Needle Vermilion") | `#B53024` | `>= 4.9:1` — semantic live/active states only |

### Signal Accent Discipline ("Needle Vermilion")
- **ZERO** broad neon outer glows.
- **ZERO** magenta/pink/violet gradients on buttons, borders, or hero chrome.
- **ZERO** decorative red/green dots on non-live buttons (never put a red dot on `Start a Room`).
- Appears **strictly** for genuine live/active telemetry:
  1. Playback progress needle & scrubbed playhead.
  2. Active 3-bar equalizer on the currently playing track row.
  3. Real `Live` / `Synced` status indicators.

### Destructive & Status Tokens (Touch-Safe, Dual-Theme)
- **Destructive quiet text/icon (menus, always visible before hover on mobile):** `text-[#A8281D] dark:text-[#F26D5E]` (`>= 5.6:1`).
- **Destructive confirm button (inside confirmation dialogs with consequence copy):** `bg-[#B53024] dark:bg-[#C93628] text-[#FCFBF8]` (`>= 5.0:1`).
- **Error:** `text-rose-700 dark:text-rose-300` (never unguarded `text-rose-300`).
- **Success / Synced:** `text-emerald-700 dark:text-emerald-400` (never unguarded `text-emerald-400`).
- **Warning:** `text-amber-700 dark:text-amber-300` (never unguarded `text-amber-300`).
- **Avatars:** Must use theme-aware background/text pairs (never hardcoded dark hex circles such as `bg-[#181324]` on Light Mode).

### Tailwind v3 Safety Rule
- **NEVER** combine CSS custom properties with Tailwind v3 opacity modifiers (e.g., `dark:bg-[var(--bg-canvas)]/95` breaks silently in Tailwind v3). Always use explicit hex colors with opacity or dedicated CSS classes / custom properties with pre-baked alpha.

---

## 3. Component Anatomy & Button System (4 Tiers)

### Semantic Border Radii
| Element Type | Radius |
| :--- | :--- |
| Action buttons, inputs, select triggers | `rounded-[10px]` |
| Cards, panels, modals, popovers | `rounded-[14px]` |
| Album sleeves (`1:1` art) | `rounded-[6px]` + `ring-1 ring-inset ring-black/[0.08] dark:ring-white/[0.10]` |
| Navigation tabs, mode toggles, mood filters | `rounded-full` |
| Circular audio transport controls | `rounded-full` |

### Sizes, Padding & Touch Targets
- **Compact desktop toolbar:** `h-9` (`36px`), `px-3`, `text-[13px] font-medium`.
- **Standard CTA / control:** `h-10` (`40px`), `px-4`, `text-sm font-medium`.
- **Mobile primary / transport lock:** `min-h-[44px]` (`44px`), `px-4` to `px-5`, `text-sm font-medium`.
  - Keep `VinylStage` transport row height locked at `h-[44px]` across `Artwork` and `Video` modes.
  - Keep mobile `<input>` font size at `text-[16px] md:text-sm` to prevent iOS Safari auto-zoom.
- **No nested interactive controls:** Never place a `<button>` inside `<article role="button">` or `<button>`. Use a single semantic trigger or stretched-link pattern.
- **One `<main>` per page:** `_app.tsx` owns the single `<main>` landmark; page views must not nest a second `<main>`.

### Mandatory Interactive States (Every Interactive Control)
- **Focus-visible:**
  ```
  focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181512] dark:focus-visible:ring-[#F5F2EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F2EB] dark:focus-visible:ring-offset-[#0B0A09]
  ```
- **Pressed:** `active:scale-[0.98] transition-transform duration-100` (suppressed under `prefers-reduced-motion: reduce`).
- **Disabled:** `disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none` (must remain clearly legible against both `#0B0A09`/`#141311` and `#F5F2EB`/`#FCFBF8`).
- **Icon-only controls:** Must always carry an explicit `aria-label` (never `title`-only).

### 4 Button Tiers
1. **Primary Keycap (max 1 per viewport section):**
   - Dark: `bg-[#F5F2EB] text-[#141210] hover:bg-[#E7E2D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]`
   - Light: `bg-[#181512] text-[#F5F2EB] hover:bg-[#2C2722]`
   - Zero glow, zero red dot, zero gradient.
2. **Secondary:**
   - Dark: `bg-[#1D1B18] text-[#F5F2EB] border border-white/[0.10] hover:bg-[#26231F] hover:border-white/[0.20]`
   - Light: `bg-[#EAE5DC] text-[#181512] border border-black/[0.11] hover:bg-[#DFD9CE] hover:border-black/[0.22]`
3. **Ghost / Utility:**
   - Borderless at rest, `hover:bg-black/[0.05] dark:hover:bg-white/[0.06]`.
4. **Destructive:**
   - Quiet text/icon in menus & lists (always visible before hover on touch): `text-[#A8281D] dark:text-[#F26D5E]`.
   - Solid confirmation CTA inside dialogs: `bg-[#B53024] dark:bg-[#C93628] text-[#FCFBF8]`.

### Key Layout Patterns
- **`/rooms` Directory:** Clear title/subtitle hierarchy, `Discover | My Rooms` segmented tabs visible on both desktop and mobile, single-row mood filter bar with visible Light Mode borders (`border-black/[0.11] dark:border-white/[0.10]`) and right-edge scroll fade mask on mobile, archival mix cards with prominent mood/category metadata and quiet `NO. 01` / `NO. 02` catalog tags.
- **Empty Live Room Onboarding:** Calm, centered empty stage with one unmistakable `Add a song` primary keycap CTA, 1-line explanation of synced YouTube listening, and 1-tap starter track chips (never mount an empty YouTube `<iframe>` when no `videoId` is queued).
- **Theme Toggle:** Accessible in both global header and inside `/room/[id]`.
- **Popovers & Mobile Sheets:** Anchor directly to their trigger wrapper on desktop; render above `MobileBottomNav` on mobile with proper `z-index`. Pressing `Escape` during inline edit cancels edit mode first without closing the entire popover.

---

## 4. Typography & Copy Glossary

### Loaded Fonts (Current Baseline in `src/pages/_document.tsx` & `tailwind.config.ts`)
- **Display:** `Syne` (600, 700, 800) — restricted strictly to the `NOCTURNE` wordmark and primary display headlines (`tracking-[-0.03em]`).
- **UI Sans:** `Inter` (400, 500, 600, 700) — primary font for controls, labels, lists, and body copy. (`Plus Jakarta Sans` 500–800 is also currently loaded as `font-headline`/`font-display`; consolidate or reserve deliberately in Step 2+.)
- **Monospace:** `JetBrains Mono` (400, 500) with `tabular-nums` — track indices, catalog tags (`NO. 01`), durations, timestamps, and room codes.
- **Icons:** Lucide icons (avoid relying on `Material Symbols Outlined` unless explicitly needed).
- **Minimum readable metadata size:** `12px` (`text-xs`). Never use sub-`12px` body or actionable labels.

### Locked Copy Glossary
- **Zero decorative middle dots (`·`)** in UI copy, headers, metadata strips, or catalog badges. Use spacing, typography weight, or plain words.
- **`Listener Pass`** — cross-device identity and saved-rooms key (never `Room Pass`). Header pill, inline edit, chat, queue, and roster must resolve to the same display name.
- **`Room Code` / `Invite Link`** — room entry code/URL. Always derive from real runtime origin (`window.location.origin` or `NEXT_PUBLIC_APP_URL`); **never** hardcode `nocturne.fm`.
- **`Artwork`** — cover view mode label across **all** breakpoints (never `Cover` on mobile vs `Artwork` on desktop).
- **`Start a Room`** — create a new room.
- **`Tune In`** — open a curated mix or live room.
- **`Join`** — enter an existing room via code or invite link.
- **Catalog Tag + Mood Pairing** — keep mood/category (`Romantic`, `Sad`, `Party`, `Study`, `English`) prominent as primary scannable metadata; display `NO. 01`, `NO. 02`, … as a quiet secondary editorial tag replacing repetitive `"Starter mix"` labels.
- **`Public` / `Private`** — always pair the toggle with a 1-line plain-English explanation right at the control (e.g., Public: listed in Rooms directory; Private: invite link only).

---

## 5. Motion Principles

Functional, tactile, zero decorative bloat. All non-essential transitions must honor `@media (prefers-reduced-motion: reduce)`.

| Interaction | Duration & Easing | Notes |
| :--- | :--- | :--- |
| Keycap press detent | `100–120ms` ease-out | `active:scale-[0.98]` |
| Sliding segmented pill indicator | `200–250ms` `cubic-bezier(0.22, 1, 0.36, 1)` | Fixed equal-width cells so pill never resizes |
| `Copy` → `Copied ✓` morph | `150ms` ease-out | Opacity + subtle scale/blur dissolve |
| Active playing 3-bar equalizer | Subtle loop | Strictly on the active playing track row only |
| Theme toggle reveal | `380ms` circular `clip-path` | Preserves existing `flushSync` + `theme-transitioning` View Transition from exact click coordinates |

---

## 6. Curated Mix Sleeve Registry (`src/data/starterTapes.ts` + `<TrackArtwork />`)

All 6 curated mixes use verified, real YouTube `1280×720` (`maxresdefault.jpg`) song thumbnails rendered through the shared **`<TrackArtwork />`** component (`src/components/shared/TrackArtwork.tsx`). No custom/AI cover images are placed in `public/covers/`.

- `16:9` thumbnails (`maxresdefault.jpg` / `mqdefault.jpg`) render at `scale-100` (zero over-zooming).
- `4:3` fallbacks (`sddefault.jpg` / `hqdefault.jpg`) render at `scale-[1.34]` inside `overflow-hidden` to trim letterbox bars.
- `onLoad` checks `img.naturalWidth <= 120` to catch YouTube grey placeholders and falls back cleanly to `hqdefault.jpg` → warm analog empty sleeve (`#EAE5DC` light / `#1D1B18` dark).
- Sleeve geometry: `rounded-[6px]`, `ring-1 ring-inset ring-black/[0.10] dark:ring-white/[0.10]`, Light Mode contact shadow `0 1px 3px rgba(24,21,18,0.12)`, subtle rest harmonization (`saturate-[0.88] contrast-[1.03] dark:saturate-[0.85] dark:contrast-[1.05]`), transitioning smoothly on hover or active playback.

| Catalog | Slug (`id`) | Title | Mood | Chosen Real Song | Verified Cover URL (`16:9`, `scale-100`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NO. 01` | `ishq-and-late-nights` | Ishq & Late Nights | Romantic | Aayat | `https://i.ytimg.com/vi/vKDsAB1ccn0/maxresdefault.jpg` |
| `NO. 02` | `toote-dil-and-rain` | Toote Dil & Rain | Sad | Mann Bharryaa 2.0 | `https://i.ytimg.com/vi/1poXN3jF3Bw/maxresdefault.jpg` |
| `NO. 03` | `desi-house-party` | Desi House Party | Party | Love Dose | `https://i.ytimg.com/vi/FRWYs1sKfms/maxresdefault.jpg` |
| `NO. 04` | `raat-bhar-padhai` | Raat Bhar Padhai | Study | Aaftaab | `https://i.ytimg.com/vi/U77d9912lrw/maxresdefault.jpg` |
| `NO. 05` | `2000s-bollywood-gold` | 2000s Bollywood Gold | Romantic | Bakhuda Tumhi Ho | `https://i.ytimg.com/vi/-kI769Xigik/maxresdefault.jpg` |
| `NO. 06` | `midnight-english-hits` | Midnight English Hits | English | Save Your Tears | `https://i.ytimg.com/vi/XXYlFuWEuKI/maxresdefault.jpg` |

---

## 7. Stitch MCP Reference Exploration

- **Stitch Project:** `NOCTURNE — Listening Bar & Press` (`projects/8711998533425790650`)
- **Generated Design System:** `NOCTURNE` (`assets/98883bbe7c034c8b8e092199076914ae`)
- **Reference Screens:**
  1. **De-crowded `/rooms` Directory Header + Filter Bar + Archival Mix Cards:** `projects/8711998533425790650/screens/222e3903afb74c1aa3df5bdc6606d1d5`
     - Slim `52px` header (`NOCTURNE`, `Home | Rooms`, `Listener Pass`, theme toggle), clear title/subtitle hierarchy, warm-ivory `+ New Room` keycap CTA + quiet `Refresh` secondary button, single-row `Discover | My Rooms` + search + bordered mood pills, slim `Live Now` row with semantic `#E55343` indicator, and 3-column archival mix cards (`NO. 01`–`NO. 06`, prominent mood metadata, clean `1:1` sleeves, `12 tracks  60m` with zero middle dots, `Tune In` secondary buttons).
  2. **Empty Live Room Onboarding Stage + Queue:** `projects/8711998533425790650/screens/dcf6d0570a324a09ab32264d5c036d99`
     - Calm 2-column room layout with zero blank YouTube iframe, quiet `6px` empty matte vinyl sleeve (`NO. 00`), `"Nothing spinning yet"` + 1-line synced YouTube explanation, single warm-ivory `Add a song` primary keycap CTA, 1-tap starter track chips, locked `44px` transport bar with `#E55343` needle scrubber, and right queue dock (`Queue (0) | Chat | People (1)`, search/link input + `+ Add`, `Load a curated mix`, `Room Code` + `Copy Invite Link`).
