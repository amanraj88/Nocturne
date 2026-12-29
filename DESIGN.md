# NOCTURNE — Warm Listening Bar Design System

> **Single Source of Truth (Passes 7A–7D).** Every visual, typographic, color, motion, hardware, and anti-slop decision for NOCTURNE is defined here. Strict Tailwind CSS `3.4.14` only.

---

## 1. Aesthetic Direction

**Flat Canvas, Tactile Instruments — Warm Nocturnal Japanese *Jazz Kissa* Listening Bar + Dieter Rams Print Editorial.**

NOCTURNE pairs a calm, unboxed editorial canvas (zero generic SaaS card grids or `01/02/03` brochure blocks) with real physical depth, subtle warm tungsten atmospheric pools, machined anodized hardware controls, and spring-animated vinyl sleeves:

- Unhurried editorial typography paired with crisp `1px` warm hairlines (`ElasticLine` on primary page breaks).
- Atmospheric canvas glow (`.nocturne-kissa-stage`) casting warm tungsten light across dark espresso `#0E0D0C` and soft sunlight paper warmth across archival newsprint `#F3EFE6`.
- Machined anodized hardware controls (`.nocturne-hw-btn`, `.nocturne-hw-well`, `.nocturne-hw-key-vermilion`, `.nocturne-hw-key`) with subtle specular top chamfers, recessed wells, and crisp spring detents.
- Tactile physical craft reserved for **NOCTURNE's listening instruments & artifacts**:
  1. **Hero Turntable Deck & Vinyl Crate** (CSS micro-grooved `.nocturne-vinyl-disc`, articulated tonearm, sliding record sleeves).
  2. **Media / Vinyl Stage** (sleeve art, vertical vermilion playhead needle, live status).
  3. **Listener Pass** (hardware keycard / device pass).
  4. **Session Receipt** (warm archival thermal paper with serrated tear edge).

---

## 2. Color Palette & Signal Discipline

### Dark Mode — Warm Espresso-Obsidian (Default)

| Role | Token | Value |
| :--- | :--- | :--- |
| Canvas | `--kissa-canvas` | `#12100E` |
| Elevated Surface | `--kissa-surface` | `#1A1714` |
| Warm Umber Hover | `--kissa-hover` | `rgba(239, 236, 228, 0.045)` |
| Warm Hairline | `--kissa-hairline` | `rgba(239, 236, 228, 0.09)` |
| Primary Ink | `--kissa-ink` | `#EFECE4` |
| Muted Ink | `--kissa-muted` | `#9E978E` |

### Light Mode — Warm Archival Newsprint

| Role | Token | Value |
| :--- | :--- | :--- |
| Canvas | `--kissa-canvas` | `#F3EFE6` |
| Elevated Surface | `--kissa-surface` | `#EAE4D7` |
| Warm Hover | `--kissa-hover` | `rgba(24, 21, 18, 0.04)` |
| Warm Hairline | `--kissa-hairline` | `rgba(24, 21, 18, 0.10)` |
| Primary Ink | `--kissa-ink` | `#181512` |
| Muted Ink | `--kissa-muted` | `#6E675E` |

### Signal Accent — Studio Vermilion (`#DF4A38`, hover `#C93E2D`)

Studio Vermilion is strictly rationed to four meaningful signals:
1. Live status dot (`Spinning right now`, active room presence).
2. Primary hero call-to-action (`Start listening →`).
3. Vertical playhead needle on the playback timeline.
4. Active track marker in queue and receipt views.

Never use `#DF4A38` for decorative gradients, neon outer glows, or secondary pills.

---

## 3. Typography

Loaded via `next/font/google` in `src/pages/_app.tsx` and mapped to Tailwind `3.4.14` variables `--font-serif` and `--font-sans`:

- **Editorial Serif (`Newsreader`, weights 400 / 500, normal & italic — `font-serif`):**
  - Page headlines, room titles, and current track titles.
- **Humanist Sans (`DM Sans`, weights 400 / 500 / 600 — `font-sans`):**
  - UI controls, body copy, navigation links, and calm sentence-case section headings (`Spinning right now`, `Up next`, `Room chat`).
- **Monospace (`JetBrains Mono`, `font-mono tabular-nums`):**
  - **ONLY** for real numerical data: durations, timestamps, listener counts, track indices, and room codes.

### Locked Elements (Do Not Restyle)

- **`NOCTURNE` Brand Wordmark (`src/components/ui/NocturneWordmark.tsx` + `.nocturne-wordmark-locked` in `src/styles/globals.css`):**
  - Permanently frozen to the pre-Pass-7 mobile design at commit `037ac50`: uppercase `NOCTURNE` in `'Syne', sans-serif`, weight `800`, tracking `-0.03em`, normal style.
  - Must **never** be restyled to `Newsreader`, `DM Sans`, or lowercase `nocturne` unless the user explicitly instructs it.

---

## 4. Anti-Slop Guardrails (Mandatory Across All Pages)

1. **ZERO** eyebrow status pills above H1 headlines.
2. **ZERO** `01 / 02 / 03` marketing feature grids or floating rounded card grids.
3. **ZERO** fake audio-engineering jargon (`44.1 kHz`, `LP-01`, `sub-millisecond`, `compression artifacts`, `SAMPLE-ACCURATE BROADCAST`).
4. **ZERO** ALL-CAPS slash headers (`ON DECK // HOST`). Use calm sentence case.
5. **ZERO** radial cursor spotlight presets. Use tactile hairline hover bands (`layoutId`), subtle paper tilt on physical receipts/passes, and hardware bevels reserved strictly for the 3 physical artifacts.
6. **ZERO** dead routes or synthetic filler rooms — empty states must be honest and actionable.

---

## 5. Motion, Accessibility & Technical Constraints

- **Tailwind CSS `3.4.14` only:** No Tailwind v4 syntax (`@theme`, `@import "tailwindcss"`, `bg-(--var)`, `shadow-xs`, `outline-hidden`). Never pair `var(--...)` with Tailwind opacity modifiers (`bg-[var(--x)]/50`); use pre-baked alpha tokens or explicit hex opacities.
- **Motion:** Import from `framer-motion` (`v11`). Animate `transform`, `opacity`, `clip-path`, or `filter` explicitly with `--ease-out`, `--ease-in-out`, or `--ease-drawer`. Wrap hover transforms in `@media (hover: hover) and (pointer: fine)` and honor `prefers-reduced-motion: reduce`.
- **Touch & Layout:** Preserve `40px+` mobile touch targets, `16px` minimum input font-size on mobile (`< 768px`), `scrollOverflow: 0` at `360×800`, and `0` Axe violations.
- **Analog Grain:** Subtle `.nocturne-grain` (`opacity: 0.03`, `pointer-events-none`) adds tactile paper/film texture without blocking clicks.

---

## 6. Pass Rollout Plan (Passes 7A–7D)

- **Pass 7A:** `DESIGN.md` foundation, `Newsreader` + `DM Sans` loading, scoped warm *Jazz Kissa* theme tokens in `globals.css`, and de-slopped Homepage (`/`).
- **Pass 7B:** Harmonized `/rooms` directory, `CreateRoomModal`, and `Header` to the Warm Listening Bar system.
- **Pass 7C:** Harmonized `/room/[id]` live stage, `VinylStage`, `QueueDock`, `SocialDock`, and physical artifacts (`Listener Pass`, `TearButton`, `SessionRecapModal`) while keeping all YouTube/playback-sync invariants intact.
- **Pass 7D (Current):** Tactile Instrument & Vinyl Crate Upgrade (`/` + `/rooms` + shared motion primitives): `.nocturne-kissa-stage` warm tungsten atmospheric canvas, machined `.nocturne-hw-*` controls, CSS `.nocturne-vinyl-disc`, lazy Web Audio micro-detents (`tactileAudio.ts`), `HeroTurntableDeck`, `VinylSleeveCard` crates on `/` and `/rooms`, `SlidingNumber`, `Magnetic`, `ElasticLine`, and animated `layoutId` mood hardware keys.
