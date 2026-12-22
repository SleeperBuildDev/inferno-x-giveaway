# Design System Master File — INFERNO X Giveaway

> **LOGIC:** Adapted from UI/UX Pro Max (`--variance 7 --motion 9 --density 4`) to the official **INFERNO X Obsidian & Electric Gold** luxury event brand identity.
> Built **Mobile-First (`390×844` Telegram In-App WebView)**, scaling cleanly to Desktop (`1440×900`).

---

**Project:** INFERNO X — 12-Month Telegram Premium Live Giveaway  
**Category:** Interactive 3D Live Event & Provably Fair Countdown  
**Design Dials:** Variance 7/10 (Balanced / Architectural) | Motion 9/10 (Cinematic GSAP + WebGL) | Density 4/10 (Generous 3D Breathing Space)

---

## Global Rules

### Color Palette (Obsidian Void & Electric Inferno Gold)

> **STRICT RULE:** ZERO plain flat white or light-grey backgrounds anywhere. Every surface lives in the obsidian cosmic spectrum with luminous hairline gold elevation.

| Role | Value | CSS Variable | Usage |
|------|-------|--------------|-------|
| Canvas / Void | `#050507` | `--color-void` | Root viewport, WebGL backdrop |
| Deep Surface | `#0C0D12` | `--color-surface` | Drawers, modals, elevated panels |
| Elevated Surface | `#13151E` | `--color-surface-raised` | Inputs, secondary controls, ticket cards |
| Frosted Glass | `rgba(12, 13, 18, 0.72)` | `--color-glass` | Floating HUDs, HeaderBar, EntryDock |
| Glass Hairline | `rgba(255, 225, 26, 0.22)` | `--color-hairline-gold` | Primary glass borders |
| Subtle Hairline | `rgba(255, 255, 255, 0.10)` | `--color-hairline-subtle` | Secondary dividers |
| Brand Electric Gold | `#FFE11A` | `--color-gold` | Primary CTA, winner accents, active rings |
| Molten Amber Glow | `#FFB800` | `--color-amber` | Ignition glow, secondary metallic highlights |
| Solar Ember Orange | `#FF6B00` | `--color-ember` | Hyperdrive pulse, high-urgency accents |
| Signal White | `#FFFFFF` | `--color-ink` | Primary headings, countdown numerals (19.6:1 contrast on `#050507`) |
| Muted Steel | `#9CA3AF` | `--color-ink-muted` | Supporting labels, metadata (7.5:1 contrast on `#0C0D12`) |
| On Gold Ink | `#050507` | `--color-on-gold` | Text & icons on `#FFE11A` buttons (15.1:1 contrast) |
| Verified Emerald | `#22C55E` | `--color-success` | Valid username preview, live sync indicator |
| Signal Crimson | `#F43F5E` | `--color-danger` | Validation errors, locked/destructive alerts |

---

### Typography (Strict Bilingual EN + Myanmar)

#### English (`[data-lang="en"]`)
- **Display & Wordmark:** `'Chakra Petch', sans-serif` (600, 700) — sharp architectural gaming/event energy
- **UI & Body:** `'Space Grotesk', sans-serif` (400, 500, 600, 700) — clean geometric clarity
- **Countdown, Hashes & Handles:** `'JetBrains Mono', monospace` (600, 700) with `font-variant-numeric: tabular-nums`

#### Burmese / Myanmar (`[data-lang="my"]`)
- **Display Headings:** `'MyanmarSquare', 'Pyidaungsu', sans-serif` (self-hosted `myanmarsquare.woff2`)
- **Accent / Subheads:** `'MyanmarPhetsot', 'Pyidaungsu', sans-serif` (self-hosted `myanmarphetsot.woff2`)
- **Body & Controls:** `'Pyidaungsu', sans-serif` (self-hosted `pyidaungsu.woff2`)
- **NON-NEGOTIABLE BURMESE TYPOGRAPHY RULES:**
  1. `letter-spacing: 0 !important` on ALL Burmese text elements — tracking breaks Myanmar conjunct clusters.
  2. Generous `line-height: 1.55` on headings/badges and `line-height: 1.8` on body copy.
  3. Never clip stacked Burmese sub-consonants/medials with tight `overflow: hidden` or fixed line heights.

---

### Spatial Architecture (Mobile-First `390×844` -> Desktop `1440×900`)

- **Viewport Lock:** `100dvh` full-bleed stage with `0px` horizontal overflow.
- **Safe Area Insets:** Top HUD respects `env(safe-area-inset-top)`; Bottom EntryDock respects `env(safe-area-inset-bottom)`.
- **Central 3D Stage Preservation:** HeaderBar (`~52px`) + CountdownHUD (`~76px`) at top and EntryDock (`~136px`) at bottom leave `~520px+` of unobstructed vertical space on `390×844` for the 3D INFERNO X Solar Core and orbiting `@username` planets.
- **Touch Targets:** Every interactive control uses `min-h-[44px]` (`min-w-[44px]` for icon buttons), `cursor-pointer`, and `16px` input font size to prevent iOS/Telegram WebView auto-zoom.

---

### Motion & Stage Escalation Choreography

| Stage | Window | HUD & Surface Treatment |
|-------|--------|-------------------------|
| `calm` | `> 10 min` | Quiet obsidian glass, steady gold hairlines, serene solar core |
| `ignition` | `<= 10 min` | Warm molten amber border aura, rhythmic countdown pulse |
| `hyperdrive` | `<= 60s` | Intense amber-gold kinetic aura; at `T-15s`, `"ENTRIES LOCKED — DRAW IMMINENT"` banner |
| `final10` | `<= 10s` | Monumental centered GSAP shockwave digit burst (`10..1`) + radial gold flash + micro-shake |
| `roulette` | `00:00:00` (~7.5s) | Cinema top/bottom framing + decelerating `@username` candidate ticker synced with 3D spotlight |
| `crowned` | Post-draw | Radiant obsidian-gold Coronation Card, Crown emblem, verifiable SHA-256 Draw Hash, Replay button |

- **Reduced Motion (`prefers-reduced-motion: reduce`):** Disables camera/screen shake, pulse loops, and kinetic digit blasts; renders clean crossfades and static high-contrast state indicators.

---

## Pre-Delivery Checklist

- [x] ZERO flat white or light-grey backgrounds anywhere
- [x] ZERO emojis used as UI icons (100% Lucide SVG icons)
- [x] `cursor-pointer` + visible gold focus rings (`focus-visible:ring-2 focus-visible:ring-[#FFE11A]`) on all interactive controls
- [x] `min-h-[44px]` touch targets and `16px` input font size for Telegram WebView
- [x] Contrast >= 4.5:1 across all text and muted labels
- [x] Bilingual EN + Burmese (`letter-spacing: 0 !important`, generous line-heights, self-hosted WOFF2)
- [x] `prefers-reduced-motion` fully respected across CSS, GSAP, and WebGL
- [x] `0px` horizontal overflow at `390×844` and `1440×900`
