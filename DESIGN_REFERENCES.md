# DESIGN_REFERENCES — `LoomVoice` (*Raw Linen & Natural Dye Atelier*)

## 1. Visual Direction Lock
**Direction Name:** **Raw Linen & Natural Dye Atelier**  
**Palette Family (Domain-Authentic OKLCH — Zero Navy+Teal, Zero Generic Gray Cards):**
- **Canvas Ground (Unbleached Linen):** `oklch(0.968 0.012 85)` — warm tactile paper/cotton tone, never sterile `#FFFFFF` or `#F3F4F6`.
- **Surface Elevated (Carded Cotton):** `oklch(0.986 0.008 88)` — subtle tonal step separated strictly by `1px` hairlines (zero drop shadows).
- **Surface Recessed (Warp Frame):** `oklch(0.935 0.016 82)` — loom bed behind the interactive weave canvas.
- **Primary Ink (Walnut Charcoal):** `oklch(0.215 0.018 58)` — crisp editorial legibility (`> 12:1` WCAG AAA against linen ground).
- **Muted Ink (Raw Flax):** `oklch(0.455 0.018 65)` — secondary metadata & spec captions (`>= 5.8:1` WCAG AA).
- **Hairline Border (Warp Rule):** `oklch(0.845 0.018 80)` — hue-tinted structural `1px` rules.
- **Primary Accent (Natural Indigo Vat):** `oklch(0.365 0.095 258)` — single restrained accent for active actions, focus rings, and selected shaft state (`>= 8.2:1` against linen!).
- **Botanical Thread Pigments (Strictly Inside Loom Swatches & Cloth):**
  - Madder Terracotta: `oklch(0.515 0.135 32)`
  - Weld Ochre: `oklch(0.685 0.125 82)`
  - Woad Sage: `oklch(0.515 0.068 148)`
  - Cochineal Plum: `oklch(0.405 0.125 352)`

**Typography:**
- Editorial Serif Display: `Newsreader` (or `Georgia, "Iowan Old Style", serif` fallback with `next/font/google` — high-craft archival warmth)
- UI Sans: `Instrument Sans` / `Inter` system fallback
- Technical Spec / Draft Numbers: `IBM Plex Mono` (`font-variant-numeric: tabular-nums`)

---

## 2. Three Gallery References
1. **`Siiimple` — Archival Textile & Editorial Print Monographs** (`https://siiimple.com/`)
   - *Borrowed:* generous linen breathing room, editorial serif headlines paired with crisp uppercase mono spec labels, restrained single-accent navigation.
2. **`Site Inspire` — Museum Collection Index & Craft Catalogs** (`https://www.siteinspire.com/`)
   - *Borrowed:* hairline-bordered catalog strips (`01 / 02 / 03`), numbered archival specimen cards, calm asymmetric two-column workspace framing.
3. **`Linear` / `Vercel` Technical Draft Craft** (`https://linear.app/`)
   - *Borrowed:* continuous `1px` structural gridlines, tight `2–4px` concentric radii, `⌘K` keyboard-first palette trigger, zero decorative drop shadows, crisp tabular metrics.

---

## 3. Applied Craft Patterns (8 of 16 Field-Observed Patterns)
1. **Two-tone inline editorial emphasis** (charcoal serif paired with italic natural-indigo accent word).
2. **Continuous `1px` hairline structural gridlines** dividing loom header, control rail, interactive draft canvas, and archive strip.
3. **Hairline-topped numbered spec strips** (`01 · INPUT`, `02 · WEAVE DRAFT`, `03 · EXPORT & CO-WEAVE`) replacing generic rounded icon cards.
4. **Tonal OKLCH surface layering** with zero blurred `box-shadow` soup.
5. **Tight `2–4px` technical corners** with concentric nested radii (`child <= parent`).
6. **Asymmetric desktop studio split** (compact `340px` authoring/acoustic rail + wide interactive 4-quadrant woven canvas).
7. **Domain-authentic signature micro-interaction:** live shuttle sweep + strummable warp/weft cloth plucking with real Web Audio synthesis and synchronized highlight ring (keyboard `Space` / Arrow alternative for `WCAG 2.5.7`).
8. **Header-integrated `⌘K` command trigger & live weaveability badge** (`maxFloat <= 5` · `Basic $0.00/mo`).

---

## 4. Accessibility & Core Web Vitals Commitments
- Logical CSS properties everywhere (`margin-inline-start`, `padding-inline-end`, `text-align: start`, zero physical `left`/`right`).
- Targets `>= 24×24 CSS px` (`44×44` primary controls), `:focus-visible` `2px` indigo ring with `>= 3:1` contrast, `prefers-reduced-motion: reduce` honored, GPU-composited `transform`/`opacity` transitions only (zero `transition: all`).
- Responsive QA gates: Desktop `1440×900` and Mobile `390×844` with `overflow: false`.
