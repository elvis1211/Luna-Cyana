---
name: Nexus
description: A lantern-lit night auction market on midnight navy, with brush headlines, parchment lot tickets and brushed gold controls.
colors:
  midnight: "#070d1a"
  night: "#0a1120"
  surface: "#111a2e"
  surface-high: "#1b2740"
  outline: "#2b3a58"
  cloth-blue: "#1c3268"
  lantern-amber: "#e8a92e"
  antique-gold: "#cf8f1f"
  glow: "#f6cf78"
  gold-ink: "#1c1204"
  rust: "#8f3b22"
  burnt-orange: "#b8492c"
  parchment: "#d6c198"
  parchment-ink: "#231a0c"
  text: "#f3e7cf"
  text-muted: "#cdbd9e"
  text-subtle: "#ab9d84"
  success: "#8fbf7a"
  error: "#e8966c"
typography:
  display:
    fontFamily: "Knewave, Patrick Hand, cursive"
    use: "h1 and section h2 only"
  title:
    fontFamily: "Vollkorn, Georgia, serif"
    fontWeight: 600
    use: "lot names, card titles, large figures"
  hand:
    fontFamily: "Patrick Hand, Be Vietnam Pro, sans-serif"
    use: "navigation, buttons, tags, short captions"
  body:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    use: "descriptions, forms, prices, data"
rounded:
  xs: "1px"
  sm: "2px"
  md: "3px"
  lg: "4px"
  xl: "5px"
---

# Design System: Nexus

## World

A private auction market at night. The ground is midnight navy with film grain and warm light falling from the upper right. Objects are physical: painted boards, cloth tags, paper tickets, hanging lanterns. Nothing is glossy or pill-shaped by default.

The reference is a lantern-lit market poster. Nexus takes its palette, lettering and materials, not its food or its signage. The lantern emblem holds a gavel.

## Color

- **Midnight and night** are the page. **Surface** colors carry panels.
- **Lantern amber** means action or current value: primary buttons, live prices, the active nav stroke.
- **Parchment** is reserved for lot identity. Do not use it for general panels.
- **Rust and burnt orange** are for urgency and hand-painted underlines. **Cloth blue** is for neutral tags.
- Colors come from `src/index.css`, which remaps the Tailwind `amber`, `stone`, `zinc`, `neutral`, `red`, `emerald`, `sky`, `white` and `black` scales. `--nx-*` in `src/styles/nexusTheme.css` holds the semantic names.

## Typography

Decorative and practical type stay clearly apart:

| Voice | Face | Where |
| --- | --- | --- |
| Brush | Knewave | `h1`, `h2.font-display`, logo, closing quote |
| Vintage serif | Vollkorn | Lot names (`h1.nx-title` when a lot name is the page heading), `h3`, big numbers |
| Hand | Patrick Hand | Navigation, buttons, tags, lot category lines |
| Clean sans | Be Vietnam Pro | Descriptions, forms, tables, prices |

Prices and data never use brush or hand lettering. Knewave does not cover full Vietnamese diacritics, so Vietnamese brush headings fall back to Patrick Hand; check this when the interface moves to Vietnamese.

## Components

All material classes are in `src/index.css`. Each draws its shape in `::before`, so the rough edge never distorts the text on top.

| Class | Use |
| --- | --- |
| `nx-gold` | Primary action, a hand-swept stroke of gold paint |
| `nx-ghost` | Secondary action, a painted navy board |
| `nx-paper` | Parchment lot ticket; it rescopes `--nx-text*` and `--nx-primary` so children stay readable |
| `nx-tag` + `nx-tag-rust`, `nx-tag-ink`, `nx-tag-gold` | Cloth status tags |
| `nx-plate` | Navy board with a hand-drawn gold border |
| `nx-stroke` | Rust brush underline |
| `nx-dry` | Dry-brush filter for one hero headline, at 1024px and wider only |

`Lantern` (`src/components/common/Lantern.tsx`) is the emblem and the empty-image fallback. Pass `lit` for the glowing version.

Rough edges and dry brush come from the SVG filters `#nx-rough` and `#nx-brush` in `frontend/index.html`.

## Page rules

- **Guest home** is the only page allowed to perform: lantern string, framed lot, large dry-brush headline.
- **Working pages** (lists, bidding, cart, payment, wallet, dashboards, forms) keep their standard layout and controls. The world reaches them through type, palette and materials only.
- **Lot cards** read as ticket then image then facts then action, or image then ticket on the auction grid.
- Use one lit glow per region. Motion is limited to a slow lantern flicker, disabled under `prefers-reduced-motion`.
- Keep body text at 4.5:1 contrast or better, including on parchment. Photos are slightly dimmed and warmed so they sit in the night scene.
