---
description: Enforce mobile-first (< 768px) tabbed sheets, shrink-0 navbar spacing, and zero stacked desktop columns
globs:
  - "src/components/**/*.tsx"
  - "src/pages/**/*.tsx"
  - "src/styles/**/*.css"
alwaysApply: true
---

# Mobile-First Architecture (`< 768px`)

1. **Tabbed Sheets Over Stacked Desktop Columns:**
   - Do NOT stack desktop multi-column docks simultaneously in a vertical column on mobile (`< 768px` / `< lg`).
   - Pair the primary viewport stage with a spacious single tabbed sheet switcher (e.g., `Chat` | `Queue`) sized comfortably (`flex-1 min-h-[240px]`), and keep desktop side-by-side layouts gated behind `lg:flex` / `md:flex`.
   - Move secondary controls (`Copy Invite`, `Save`, `Public/Private`, `Mood`, `Ambience`, `Leave/End`) into a `"⋯"` bottom sheet on `< md` (`md:hidden`) so mobile headers never wrap or crowd.

2. **`shrink-0` Navbar & Viewport-Safe Popovers:**
   - Apply `shrink-0` to brand wordmarks, primary nav links (`Home`, `Rooms`), and utility pills with `gap-2 sm:gap-3` minimum spacing and clean truncation (`max-w-[96px] sm:max-w-[150px] truncate`) so elements never collide at `360px` width.
   - Anchor mobile dropdowns/popovers using `fixed inset-x-3 top-14` / `top-16` (switching to `sm:absolute sm:inset-x-auto` on `sm+`) to prevent off-screen clipping.

3. **Uncluttered Mobile Controls & Zero Overflow:**
   - Hide horizontal sliders redundant with hardware controls (such as horizontal volume bars) on `< sm`, keeping a clean single mute/unmute icon button.
   - Scroll horizontal filter pill strips with `flex-nowrap overflow-x-auto no-scrollbar pr-4` and ensure zero horizontal scroll overflow on `360px–414px` viewports.
