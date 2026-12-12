# Design system: the homepage art is the north star (2026-12-12)

Deaven likes the homepage hero art (deep ink-green panel, layered emerald glows, faint 44px grid, a scan line, glowing
score pins, Bricolage Grotesque) better than the rest of the app, so the app now takes its language from the art.
Light stays the default: a pale green-tinted canvas with the same grid texture and deep green accents. Dark is the hero
panel itself. Tokens live in `web/app/globals.css` (Tailwind 4 `@theme inline`), and fonts load in `web/app/layout.tsx`.

## Tokens
| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | #f2f6f3 | #05140f | page canvas (with grid + glow) |
| `--surface` / `--raised` | #ffffff | #0a1f18 / #0f2a21 | cards, menus |
| `--hover` | #e9f2ed | #143428 | hover fills |
| `--text` / `--muted` / `--faint` | #08261c / #44584f / #5f7369 | #ecfdf5 / #a7c4b8 / #7f9c90 | text; all AA on their surfaces |
| `--accent` / `--accent-ink` | #047857 / #fff | #34d399 / #032018 | buttons, links, focus |
| `--hot` `--strong` `--med` | #c81e33 #c2410c #a16207 | #fb7185 #fb923c #fcd34d | score badges and signal chips |
| `--ink` / `--ink-2` | #05140f / #071d16 | same | hero panel, top bar, tab bar, ink sections |
| `--glow` | #34d399 | same | scan line, pins, glows |
| `--grid` | emerald 7% | mint 5% | 44px grid texture |
| `--shadow` (`shadow-card`) | green-tinted soft drop | deep drop | cards |
| `shadow-glow` | emerald glow | same | primary buttons |
| `--radius-card` | 1.25rem (cards); 32px (panels and sections) | | |
| `font-display` | Bricolage Grotesque 600–800 | | h1, h2, logo, step numbers |
| `font-sans` | Inter | | everything else |

## Surfaces and utilities
- **`.ink-panel`:** the hero's surface (ink gradient, emerald glow, white 5% grid). Used for the top bar, the phone tab
  bar and the "How it works" section.
- **`.scan-edge`:** a 1px emerald sweep along the bottom edge of an ink section (the hero's scan line, small).
- **`.lift`:** cards rise 2px on hover and pick up an emerald edge glow, like the pins. Used on deal cards, market
  tiles, tool tiles and the deal carousel.
- **`.reveal`:** sections fade and lift in on scroll (`Reveal` in components/Hook.tsx).
- **Motion:** the hero rise-in, the scan line, the pins, the feed rotation, the drawer and sheet slides. Everything
  stops under `prefers-reduced-motion`.

## How each surface changed
- **Navigation:** the white admin sidebar became an ink-green top bar in the hero's style, with emerald active pills;
  phones get an ink tab bar. See navigation.md.
- **Page background (every page):** the flat grey-blue became a pale green canvas with the hero's grid texture and two
  soft emerald glows.
- **Deal cards / market tiles / tool tiles:** 1.25rem radius, green-tinted shadow and the hover lift. Hot score badges
  glow like the pins.
- **Buttons:** primary buttons are emerald with the glow shadow. The theme colour on phones is ink.
- **Headings:** h1 and h2 use Bricolage Grotesque across all pages (markets, deals, tools, assistant).
- **Chat:** same tokens. Composer and cards sit on white panels over the textured canvas; the "Preview: the assistant
  isn't connected yet" label stays on every reply.
- **Home:**
  - The hero art is kept as is.
  - Under it: a compact carousel of the hottest deal in each market (it replaces the big top-deals grid Deaven said was
    "too much").
  - An ink "How it works" section with three real photos in brand duotone.
  - The Ask AI panel with markets as chips and tool tiles.
- **Dark theme:** it's the hero panel (ink background, emerald accent).

Contrast: body text on light is #08261c on #fff (about 15:1) and muted text #44584f (about 7:1). Emerald #047857 on
white is about 5.5:1. On dark, #ecfdf5 on #05140f is about 18:1, and accent #34d399 on ink is about 10:1.
